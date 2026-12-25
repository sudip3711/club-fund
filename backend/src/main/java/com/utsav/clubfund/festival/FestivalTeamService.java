package com.utsav.clubfund.festival;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.user.AuthService;
import com.utsav.clubfund.user.MemberStatus;
import com.utsav.clubfund.user.PhoneNumbers;
import com.utsav.clubfund.user.UserAccount;
import com.utsav.clubfund.user.UserAccountRepository;
import org.jspecify.annotations.NonNull;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class FestivalTeamService {
    private static final Set<String> FESTIVAL_ROLES = Set.of("MEMBER", "COMMITTEE", "CASHIER");
    private final JdbcTemplate jdbc;
    private final FestivalRepository festivals;
    private final UserAccountRepository users;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final AuditService audit;

    public FestivalTeamService(JdbcTemplate jdbc, FestivalRepository festivals, UserAccountRepository users,
                               PasswordEncoder passwordEncoder, AuthService authService, AuditService audit) {
        this.jdbc = jdbc;
        this.festivals = festivals;
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;
        this.audit = audit;
    }

    @Transactional(readOnly = true)
    public List<FestivalTeamDtos.TeamMember> list(@NonNull UUID actorId, @NonNull UUID festivalId) {
        requireManager(actorId);
        requireFestival(festivalId);
        return jdbc.query("""
            SELECT u.id, u.full_name, u.phone_e164, u.status, r.code AS role, fur.assigned_at
            FROM festival_user_roles fur
            JOIN users u ON u.id = fur.user_id
            JOIN roles r ON r.id = fur.role_id
            WHERE fur.festival_id = ? AND fur.revoked_at IS NULL
            ORDER BY CASE r.code WHEN 'COMMITTEE' THEN 0 WHEN 'CASHIER' THEN 1 ELSE 2 END, u.full_name
            """, (rs, rowNum) -> new FestivalTeamDtos.TeamMember(
                rs.getObject("id", UUID.class), rs.getString("full_name"), PhoneNumbers.mask(rs.getString("phone_e164")),
                rs.getString("role"), rs.getString("status"), rs.getObject("assigned_at", OffsetDateTime.class)), festivalId);
    }

    @Transactional(readOnly = true)
    public List<FestivalTeamDtos.PersonOption> search(@NonNull UUID actorId, @NonNull UUID festivalId, String query) {
        requireManager(actorId);
        requireFestival(festivalId);
        String search = query == null ? "" : query.trim();
        if (search.length() < 2) return List.of();
        if (search.length() > 120) throw ApiException.badRequest("Search text is too long.");
        String like = "%" + search.replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("""
            SELECT u.id, u.full_name, u.phone_e164, u.status
            FROM users u
            WHERE u.status = 'ACTIVE'
              AND (u.full_name ILIKE ? ESCAPE '\\' OR u.phone_e164 ILIKE ? ESCAPE '\\')
              AND NOT EXISTS (
                  SELECT 1 FROM festival_user_roles fur
                  WHERE fur.user_id = u.id AND fur.festival_id = ? AND fur.revoked_at IS NULL
              )
            ORDER BY u.full_name, u.phone_e164
            LIMIT 20
            """, (rs, rowNum) -> new FestivalTeamDtos.PersonOption(
                rs.getObject("id", UUID.class), rs.getString("full_name"),
                PhoneNumbers.mask(rs.getString("phone_e164")), rs.getString("status")), like, like, festivalId);
    }

    @Transactional
    public FestivalTeamDtos.TeamMember assignExisting(@NonNull UUID actorId, @NonNull UUID festivalId,
                                                       FestivalTeamDtos.ExistingMemberRequest request) {
        requireManager(actorId);
        requireFestival(festivalId);
        String role = normalizeRole(request.role());
        UserAccount user = users.findById(request.userId()).orElseThrow(() -> ApiException.notFound("User not found."));
        if (user.getStatus() != MemberStatus.ACTIVE) throw ApiException.conflict("Only active accounts can be assigned to a festival.");
        return assign(actorId, festivalId, user, role, "FESTIVAL_ROLE_ASSIGNED");
    }

    @Transactional
    public FestivalTeamDtos.TeamMember createAndAssign(@NonNull UUID actorId, @NonNull UUID festivalId,
                                                        FestivalTeamDtos.NewMemberRequest request) {
        requireManager(actorId);
        requireFestival(festivalId);
        String role = normalizeRole(request.role());
        String phone = PhoneNumbers.normalize(request.phone());
        if (users.existsByPhoneE164(phone)) {
            throw ApiException.conflict("An account already uses this mobile number. Search for and select that account instead.");
        }
        String name = request.fullName().trim().replaceAll("\\s+", " ");
        if (name.isBlank()) throw ApiException.badRequest("Enter the person's full name.");
        authService.validatePassword(request.temporaryPassword(), phone);
        UserAccount user = new UserAccount(UUID.randomUUID(), name, phone, passwordEncoder.encode(request.temporaryPassword()),
            blankToNull(request.address()), MemberStatus.ACTIVE, true);
        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            throw ApiException.conflict("An account already uses this mobile number. Search for and select that account instead.");
        }
        return assign(actorId, festivalId, user, role, "FESTIVAL_ACCOUNT_CREATED");
    }

    @Transactional
    public void remove(@NonNull UUID actorId, @NonNull UUID festivalId, @NonNull UUID userId) {
        requireManager(actorId);
        requireFestival(festivalId);
        int changed = jdbc.update("""
            UPDATE festival_user_roles SET revoked_at = now()
            WHERE festival_id = ? AND user_id = ? AND revoked_at IS NULL
            """, festivalId, userId);
        if (changed == 0) throw ApiException.notFound("Festival team member not found.");
        audit.record(actorId, "FESTIVAL_ROLE_REVOKED", "FESTIVAL", festivalId,
            Map.of("userId", userId), Map.of("userId", userId), null, false);
    }

    private FestivalTeamDtos.TeamMember assign(UUID actorId, UUID festivalId, UserAccount user, String role, String action) {
        UUID roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = ?", UUID.class, role);
        try {
            jdbc.update("""
                INSERT INTO festival_user_roles(id, festival_id, user_id, role_id, assigned_by)
                VALUES (?, ?, ?, ?, ?)
                """, UUID.randomUUID(), festivalId, user.getId(), roleId, actorId);
        } catch (DataIntegrityViolationException exception) {
            throw ApiException.conflict("This account already has a role in this festival.");
        }
        audit.record(actorId, action, "FESTIVAL", festivalId, null,
            Map.of("userId", user.getId(), "name", user.getFullName(), "role", role), null, false);
        return new FestivalTeamDtos.TeamMember(user.getId(), user.getFullName(), PhoneNumbers.mask(user.getPhoneE164()),
            role, user.getStatus().name(), OffsetDateTime.now());
    }

    private void requireManager(UUID actorId) {
        List<String> clubRoles = users.findRoleCodes(actorId);
        if (!clubRoles.contains("SUPER_ADMIN") && !clubRoles.contains("COMMITTEE")) {
            throw ApiException.forbidden("Only a club administrator or club committee member can manage festival roles.");
        }
    }

    private void requireFestival(UUID festivalId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
    }

    private String normalizeRole(String role) {
        String normalized = role == null ? "" : role.trim().toUpperCase(Locale.ROOT);
        if (!FESTIVAL_ROLES.contains(normalized)) throw ApiException.badRequest("Choose Member, Committee, or Cashier.");
        return normalized;
    }

    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
