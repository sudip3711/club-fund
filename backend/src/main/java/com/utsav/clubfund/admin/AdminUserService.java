package com.utsav.clubfund.admin;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.notification.NotificationService;
import com.utsav.clubfund.user.AuthService;
import com.utsav.clubfund.user.MemberStatus;
import com.utsav.clubfund.user.PhoneNumbers;
import com.utsav.clubfund.user.UserAccount;
import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class AdminUserService {
    private static final List<String> ASSIGNABLE_ROLES = List.of("MEMBER", "COMMITTEE", "CASHIER", "SUPER_ADMIN");

    private final JdbcTemplate jdbc;
    private final UserAccountRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final AuditService audit;
    private final NotificationService notifications;

    public AdminUserService(JdbcTemplate jdbc, UserAccountRepository users, PasswordEncoder passwordEncoder,
                            AuthService authService, AuditService audit, NotificationService notifications) {
        this.jdbc = jdbc;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;
        this.audit = audit;
        this.notifications = notifications;
    }

    @Transactional(readOnly = true)
    public List<AdminDtos.UserResponse> list(String query, String status, String role) {
        MemberStatus selectedStatus = parseStatus(status);
        String selectedRole = normalizeRole(role);
        String search = query == null ? "" : query.trim();
        if (search.length() > 120) throw ApiException.badRequest("Search text is too long.");
        StringBuilder sql = new StringBuilder("""
            SELECT u.id, u.full_name, u.phone_e164, u.status, u.must_change_password, u.created_at, u.last_login_at,
                   COALESCE(string_agg(DISTINCT r.code, ',' ORDER BY r.code), '') AS roles
            FROM users u
            LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL
            LEFT JOIN roles r ON r.id = ur.role_id
            WHERE 1 = 1
            """);
        List<Object> parameters = new ArrayList<>();
        if (!search.isBlank()) {
            sql.append(" AND (u.full_name ILIKE ? OR u.phone_e164 ILIKE ?)");
            parameters.add(like(search)); parameters.add(like(search));
        }
        if (selectedStatus != null) {
            sql.append(" AND u.status = ?");
            parameters.add(selectedStatus.name());
        }
        if (selectedRole != null) {
            sql.append(" AND EXISTS (SELECT 1 FROM user_roles filter_ur JOIN roles filter_r ON filter_r.id = filter_ur.role_id WHERE filter_ur.user_id = u.id AND filter_ur.revoked_at IS NULL AND filter_r.code = ?)");
            parameters.add(selectedRole);
        }
        sql.append(" GROUP BY u.id ORDER BY CASE WHEN u.status = 'ACTIVE' THEN 0 WHEN u.status = 'PENDING_APPROVAL' THEN 1 ELSE 2 END, u.created_at DESC LIMIT 250");
        String statement = Objects.requireNonNull(sql.toString());
        return jdbc.query(statement, (rs, rowNum) -> new AdminDtos.UserResponse(
                rs.getObject("id", UUID.class), Objects.requireNonNull(rs.getString("full_name")), PhoneNumbers.mask(Objects.requireNonNull(rs.getString("phone_e164"))),
                Objects.requireNonNull(rs.getString("status")), Arrays.stream(Objects.requireNonNull(rs.getString("roles")).split(",")).filter(value -> !value.isBlank()).toList(),
                rs.getBoolean("must_change_password"), rs.getObject("created_at", OffsetDateTime.class),
                rs.getObject("last_login_at", OffsetDateTime.class)), parameters.toArray());
    }

    @Transactional(readOnly = true)
    public List<AdminDtos.SecurityAccount> securityAccounts() {
        return jdbc.query("""
            SELECT u.id, u.full_name, u.phone_e164, u.status, u.failed_login_count, u.locked_until, u.last_login_at,
                   COALESCE(string_agg(DISTINCT r.code, ',' ORDER BY r.code), '') AS roles
            FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL
            LEFT JOIN roles r ON r.id = ur.role_id
            WHERE u.failed_login_count > 0 OR u.locked_until IS NOT NULL OR u.status = 'BLOCKED'
            GROUP BY u.id ORDER BY u.locked_until DESC NULLS LAST, u.failed_login_count DESC, u.full_name LIMIT 300
            """, (rs, rowNum) -> new AdminDtos.SecurityAccount(rs.getObject("id", UUID.class), rs.getString("full_name"),
                PhoneNumbers.mask(rs.getString("phone_e164")), rs.getString("status"),
                Arrays.stream(rs.getString("roles").split(",")).filter(value -> !value.isBlank()).toList(),
                rs.getInt("failed_login_count"), rs.getObject("locked_until", OffsetDateTime.class),
                rs.getObject("last_login_at", OffsetDateTime.class)));
    }

    @Transactional
    public AdminDtos.SecurityAccount unlock(@NonNull UUID actorId, @NonNull UUID userId) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found."));
        int failures = user.getFailedLoginCount();
        OffsetDateTime lockedUntil = user.getLockedUntil();
        user.clearFailedLogins(); users.saveAndFlush(user);
        audit.record(actorId, "ACCOUNT_UNLOCKED", "USER", userId,
            Map.of("failedLoginCount", failures, "lockedUntil", lockedUntil == null ? "" : lockedUntil.toString()),
            Map.of("failedLoginCount", 0, "lockedUntil", ""), null, true);
        return securityAccount(userId);
    }

    @Transactional
    public void revokeSessions(@NonNull UUID actorId, @NonNull UUID userId) {
        if (actorId.equals(userId)) throw ApiException.conflict("Use Sign out to end your own session.");
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found."));
        int before = user.getTokenVersion();
        jdbc.update("UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE id = ?", userId);
        audit.record(actorId, "USER_SESSIONS_REVOKED", "USER", userId,
            Map.of("tokenVersion", before), Map.of("tokenVersion", before + 1), null, true);
        notifications.notifyUser(userId, "SECURITY", "Signed out by an administrator", "Your active sessions were ended by a club administrator.", "/login");
    }

    @Transactional
    public AdminDtos.UserResponse resetPassword(@NonNull UUID actorId, @NonNull UUID userId, String temporaryPassword) {
        if (actorId.equals(userId)) throw ApiException.conflict("Use your Profile screen to change your own password.");
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found."));
        if (user.getStatus() != MemberStatus.ACTIVE) throw ApiException.conflict("Only active users can receive a temporary password.");
        authService.validatePassword(temporaryPassword, user.getPhoneE164());
        List<String> roles = users.findRoleCodes(userId);
        user.setTemporaryPassword(passwordEncoder.encode(temporaryPassword), OffsetDateTime.now().plusHours(24));
        users.saveAndFlush(user);
        audit.record(actorId, "ADMIN_PASSWORD_RESET", "USER", userId, Map.of("mustChangePassword", false),
            Map.of("mustChangePassword", true, "expiresInHours", 24), null, true);
        notifications.notifyUser(userId, "SECURITY", "Temporary password set", "Sign in with the temporary password and choose a new password within 24 hours.", "/login");
        return toResponse(user, roles);
    }

    @Transactional
    public void revokeAllSessions(@NonNull UUID actorId) {
        int changed = jdbc.update("UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE status = 'ACTIVE' AND id <> ?", actorId);
        audit.record(actorId, "ALL_USER_SESSIONS_REVOKED", "USER", null, null,
            Map.of("revokedUserSessions", changed), null, true);
    }

    private AdminDtos.SecurityAccount securityAccount(UUID userId) {
        return jdbc.query("""
            SELECT u.id, u.full_name, u.phone_e164, u.status, u.failed_login_count, u.locked_until, u.last_login_at,
                   COALESCE(string_agg(DISTINCT r.code, ',' ORDER BY r.code), '') AS roles
            FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL LEFT JOIN roles r ON r.id = ur.role_id
            WHERE u.id = ? GROUP BY u.id
            """, rs -> rs.next() ? new AdminDtos.SecurityAccount(rs.getObject("id", UUID.class), rs.getString("full_name"),
                PhoneNumbers.mask(rs.getString("phone_e164")), rs.getString("status"), Arrays.stream(rs.getString("roles").split(",")).filter(value -> !value.isBlank()).toList(),
                rs.getInt("failed_login_count"), rs.getObject("locked_until", OffsetDateTime.class), rs.getObject("last_login_at", OffsetDateTime.class)) : null, userId);
    }

    @Transactional
    public AdminDtos.UserResponse create(@NonNull UUID actorId, AdminDtos.CreateUserRequest request) {
        String role = normalizeRole(request.role());
        if (!ASSIGNABLE_ROLES.contains(role)) throw ApiException.badRequest("Choose Member, Committee, Cashier, or Super Admin.");
        String phone = PhoneNumbers.normalize(request.phone());
        authService.validatePassword(request.temporaryPassword(), phone);
        if (users.existsByPhoneE164(phone)) throw ApiException.conflict("An account already uses this mobile number.");
        String name = request.fullName().trim();
        if (name.isBlank()) throw ApiException.badRequest("Enter the user's full name.");

        lockRole(role);
        UUID id = UUID.randomUUID();
        UserAccount user = new UserAccount(id, name, phone, passwordEncoder.encode(request.temporaryPassword()),
            blankToNull(request.address()), MemberStatus.ACTIVE, true);
        try { users.saveAndFlush(user); }
        catch (org.springframework.dao.DataIntegrityViolationException exception) {
            throw ApiException.conflict("An account already uses this mobile number.");
        }
        UUID roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = ?", UUID.class, role);
        jdbc.update("INSERT INTO user_roles(id, user_id, role_id, assigned_by) VALUES (?, ?, ?, ?)", UUID.randomUUID(), id, roleId, actorId);
        audit.record(actorId, "ADMIN_USER_CREATED", "USER", id, null,
            Map.of("name", name, "phone", PhoneNumbers.mask(phone), "role", role, "status", "ACTIVE", "mustChangePassword", true),
            "Created from admin panel", true);
        return toResponse(user, List.of(role));
    }

    @Transactional
    public AdminDtos.UserResponse setBlocked(@NonNull UUID actorId, @NonNull UUID userId, boolean blocked, String reason) {
        if (actorId.equals(userId) && blocked) throw ApiException.conflict("You cannot block your own account.");
        String cleanReason = blankToNull(reason);
        if (cleanReason != null && cleanReason.length() > 500) throw ApiException.badRequest("Reason must be 500 characters or fewer.");
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found."));
        if (blocked && user.getStatus() == MemberStatus.BLOCKED) return toResponse(user, users.findRoleCodes(userId));
        if (!blocked && user.getStatus() != MemberStatus.BLOCKED) return toResponse(user, users.findRoleCodes(userId));

        List<String> roleCodes = users.findRoleCodes(userId);
        if (blocked && roleCodes.contains("SUPER_ADMIN") && user.getStatus() == MemberStatus.ACTIVE) {
            lockRole("SUPER_ADMIN");
            Long activeAdmins = jdbc.queryForObject("""
                SELECT COUNT(*) FROM users u
                JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL
                JOIN roles r ON r.id = ur.role_id
                WHERE u.status = 'ACTIVE' AND r.code = 'SUPER_ADMIN'
                """, Long.class);
            if (activeAdmins != null && activeAdmins <= 1) throw ApiException.conflict("The last active Super Admin cannot be blocked.");
        }
        String before = user.getStatus().name();
        if (blocked) user.block(); else user.unblock();
        users.saveAndFlush(user);
        audit.record(actorId, blocked ? "ADMIN_USER_BLOCKED" : "ADMIN_USER_UNBLOCKED", "USER", userId,
            Map.of("status", before), Map.of("status", user.getStatus().name(), "tokenVersion", user.getTokenVersion()), cleanReason, true);
        return toResponse(user, roleCodes);
    }

    @Transactional
    public AdminDtos.UserResponse changeRole(@NonNull UUID actorId, @NonNull UUID userId, String requestedRole) {
        if (!users.findRoleCodes(actorId).contains("SUPER_ADMIN")) {
            throw ApiException.forbidden("Only a Super Admin can change club-wide roles.");
        }
        String role = normalizeRole(requestedRole);
        if (!ASSIGNABLE_ROLES.contains(role)) {
            throw ApiException.badRequest("Choose Member, Committee, Cashier, or Super Admin.");
        }

        String targetStatus = jdbc.query("SELECT status FROM users WHERE id = ? FOR UPDATE",
            rs -> rs.next() ? rs.getString(1) : null, userId);
        if (targetStatus == null) throw ApiException.notFound("User not found.");
        List<String> before = users.findRoleCodes(userId);
        if (before.size() == 1 && before.getFirst().equals(role)) {
            return users.findById(userId).map(user -> toResponse(user, before))
                .orElseThrow(() -> ApiException.notFound("User not found."));
        }

        if (before.contains("SUPER_ADMIN") && !"SUPER_ADMIN".equals(role) && "ACTIVE".equals(targetStatus)) {
            lockRole("SUPER_ADMIN");
            Long activeAdmins = jdbc.queryForObject("""
                SELECT COUNT(*) FROM users u
                JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL
                JOIN roles r ON r.id = ur.role_id
                WHERE u.status = 'ACTIVE' AND r.code = 'SUPER_ADMIN'
                """, Long.class);
            if (activeAdmins != null && activeAdmins <= 1) {
                throw ApiException.conflict("The last active Super Admin cannot be demoted.");
            }
        }

        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.notFound("User not found."));
        UUID roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = ?", UUID.class, role);
        jdbc.update("UPDATE user_roles SET revoked_at = now() WHERE user_id = ? AND revoked_at IS NULL", userId);
        jdbc.update("INSERT INTO user_roles(id, user_id, role_id, assigned_by) VALUES (?, ?, ?, ?)",
            UUID.randomUUID(), userId, roleId, actorId);
        int changed = jdbc.update("UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE id = ?", userId);
        if (changed != 1) throw ApiException.notFound("User not found.");
        audit.record(actorId, "ADMIN_USER_ROLE_CHANGED", "USER", userId,
            Map.of("roles", before), Map.of("roles", List.of(role)), "Changed by Super Admin", true);
        notifications.notifyUser(userId, "ROLE", "Club role updated",
            "Your club-wide role is now " + role.replace('_', ' ') + ". Festival-specific roles are unchanged.", "/profile");
        return toResponse(user, List.of(role));
    }

    private void lockRole(String role) {
        jdbc.queryForObject("SELECT id FROM roles WHERE code = ? FOR UPDATE", UUID.class, role);
    }

    private MemberStatus parseStatus(String status) {
        if (status == null || status.isBlank() || "ALL".equalsIgnoreCase(status)) return null;
        try { return MemberStatus.valueOf(status.trim().toUpperCase(Locale.ROOT)); }
        catch (IllegalArgumentException exception) { throw ApiException.badRequest("Choose a valid user status."); }
    }

    private String normalizeRole(String role) {
        if (role == null || role.isBlank() || "ALL".equalsIgnoreCase(role)) return null;
        return role.trim().toUpperCase(Locale.ROOT);
    }

    private String like(String text) { return "%" + text.replace("%", "\\%").replace("_", "\\_") + "%"; }
    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private AdminDtos.UserResponse toResponse(UserAccount user, List<String> roles) {
        return new AdminDtos.UserResponse(user.getId(), user.getFullName(), PhoneNumbers.mask(user.getPhoneE164()),
            user.getStatus().name(), roles, user.isMustChangePassword(), user.getCreatedAt(), user.getLastLoginAt());
    }
}
