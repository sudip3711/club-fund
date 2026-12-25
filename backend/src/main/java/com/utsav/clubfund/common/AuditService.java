package com.utsav.clubfund.common;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;
import java.time.OffsetDateTime;
import java.util.List;

@Service
public class AuditService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public AuditService(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public List<AuditDtos.AuditEntry> list(UUID actorId, String query) {
        String search = query == null ? "" : query.trim();
        if (search.length() > 120) throw ApiException.badRequest("Audit search text is too long.");
        String like = "%" + search.replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("""
            SELECT a.id, COALESCE(u.full_name, 'System') AS actor_name, a.action, a.entity_type, a.entity_id,
                   a.before_values::text, a.after_values::text, a.reason, a.via_admin_panel, a.occurred_at
            FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_user_id
            WHERE (? = '' OR a.action ILIKE ? OR a.entity_type ILIKE ? OR COALESCE(u.full_name, '') ILIKE ? OR COALESCE(a.reason, '') ILIKE ?)
            ORDER BY a.occurred_at DESC LIMIT 300
            """, (rs, rowNum) -> new AuditDtos.AuditEntry(rs.getObject("id", UUID.class), rs.getString("actor_name"),
                rs.getString("action"), rs.getString("entity_type"), rs.getObject("entity_id", UUID.class),
                rs.getString("before_values"), rs.getString("after_values"), rs.getString("reason"),
                rs.getBoolean("via_admin_panel"), rs.getObject("occurred_at", OffsetDateTime.class)), search, like, like, like, like);
    }

    @Transactional
    public void record(UUID actorId, String action, String entityType, UUID entityId, Object before, Object after, String reason, boolean viaAdminPanel) {
        jdbc.update("""
            INSERT INTO audit_logs(id, actor_user_id, action, entity_type, entity_id, before_values, after_values, reason, via_admin_panel)
            VALUES (?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?)
            """, UUID.randomUUID(), actorId, action, entityType, entityId, json(before), json(after), reason, viaAdminPanel);
    }

    private String json(Object value) {
        if (value == null) return null;
        try { return mapper.writeValueAsString(value); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("Unable to serialize audit values", exception); }
    }
}
