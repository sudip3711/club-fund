package com.utsav.clubfund.notification;

import com.utsav.clubfund.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class NotificationService {
    private final JdbcTemplate jdbc;

    public NotificationService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Transactional(readOnly = true)
    public NotificationDtos.Inbox inbox(UUID userId) {
        List<NotificationDtos.Item> items = jdbc.query("""
            SELECT id, kind, title, body, href, created_at, read_at
            FROM user_notifications WHERE user_id = ?
            ORDER BY created_at DESC LIMIT 100
            """, (rs, rowNum) -> new NotificationDtos.Item(rs.getObject("id", UUID.class), rs.getString("kind"),
                rs.getString("title"), rs.getString("body"), rs.getString("href"),
                rs.getObject("created_at", OffsetDateTime.class), rs.getObject("read_at", OffsetDateTime.class)), userId);
        return new NotificationDtos.Inbox(items, unreadCount(userId));
    }

    @Transactional(readOnly = true)
    public long unreadCount(UUID userId) {
        Long count = jdbc.queryForObject("SELECT COUNT(*) FROM user_notifications WHERE user_id = ? AND read_at IS NULL", Long.class, userId);
        return count == null ? 0 : count;
    }

    @Transactional
    public void markRead(UUID userId, UUID notificationId) {
        int updated = jdbc.update("UPDATE user_notifications SET read_at = COALESCE(read_at, now()) WHERE id = ? AND user_id = ?", notificationId, userId);
        if (updated == 0) throw ApiException.notFound("Notification not found.");
    }

    @Transactional
    public void markAllRead(UUID userId) {
        jdbc.update("UPDATE user_notifications SET read_at = now() WHERE user_id = ? AND read_at IS NULL", userId);
    }

    @Transactional
    public void notifyPermission(String permissionCode, String kind, String title, String body, String href) {
        List<UUID> users = jdbc.query("""
            SELECT DISTINCT u.id FROM users u
            WHERE u.status = 'ACTIVE' AND (
                EXISTS (SELECT 1 FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id
                        JOIN permissions p ON p.id = rp.permission_id
                        WHERE ur.user_id = u.id AND ur.revoked_at IS NULL AND p.code = ?)
                OR EXISTS (SELECT 1 FROM user_permission_grants g JOIN permissions p ON p.id = g.permission_id
                           WHERE g.user_id = u.id AND g.revoked_at IS NULL AND p.code = ?)
            )
            """, (rs, rowNum) -> rs.getObject("id", UUID.class), permissionCode, permissionCode);
        users.forEach(userId -> notifyUser(userId, kind, title, body, href));
    }

    @Transactional
    public void notifyUser(UUID userId, String kind, String title, String body, String href) {
        String internalHref = href != null && href.startsWith("/") && !href.startsWith("//") ? href : "/notifications";
        jdbc.update("""
            INSERT INTO user_notifications(id, user_id, kind, title, body, href)
            VALUES (?, ?, ?, ?, ?, ?)
            """, UUID.randomUUID(), userId, kind, trim(title, 140), trim(body, 500), trim(internalHref, 240));
    }

    private String trim(String value, int max) {
        if (value == null || value.isBlank()) return "Update available";
        String cleaned = value.trim();
        return cleaned.length() <= max ? cleaned : cleaned.substring(0, max);
    }
}
