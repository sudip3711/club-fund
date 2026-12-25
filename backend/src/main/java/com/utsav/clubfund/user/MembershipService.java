package com.utsav.clubfund.user;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.notification.NotificationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class MembershipService {
    private static final UUID MEMBER_ROLE = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private final UserAccountRepository users;
    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final IdempotencyService idempotency;
    private final NotificationService notifications;

    public MembershipService(UserAccountRepository users, JdbcTemplate jdbc, AuditService audit, IdempotencyService idempotency,
                             NotificationService notifications) {
        this.users = users; this.jdbc = jdbc; this.audit = audit; this.idempotency = idempotency; this.notifications = notifications;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('MEMBERSHIP_REVIEW')")
    public List<AuthDtos.MemberResponse> pending() {
        return users.findByStatusOrderByCreatedAtAsc(MemberStatus.PENDING_APPROVAL).stream().map(user -> new AuthDtos.MemberResponse(
            user.getId(), user.getFullName(), PhoneNumbers.mask(user.getPhoneE164()), user.getStatus().name(), List.of(), java.util.Set.of(), user.isMustChangePassword()
        )).toList();
    }

    @Transactional
    @PreAuthorize("hasAuthority('MEMBERSHIP_REVIEW')")
    public AuthDtos.MemberResponse decide(@NonNull UUID actorId, @NonNull UUID requestId, String decision, String reason, String key) {
        if (!"APPROVE".equals(decision) && !"REJECT".equals(decision)) throw ApiException.badRequest("Decision must be APPROVE or REJECT.");
        if ("REJECT".equals(decision) && (reason == null || reason.isBlank())) throw ApiException.badRequest("Add a reason before rejecting a membership request.");
        String canonical = "membership:" + requestId + ":" + decision + ":" + (reason == null ? "" : reason.trim());
        var replay = idempotency.claim(actorId, key, canonical, "membership-decision");
        if (replay.isPresent()) return response(Objects.requireNonNull(replay.get()));
        UserAccount applicant = users.findById(requestId).orElseThrow(() -> ApiException.notFound("Membership request not found."));
        if (applicant.getId().equals(actorId)) throw ApiException.forbidden("You cannot approve your own membership request.");
        if (applicant.getStatus() != MemberStatus.PENDING_APPROVAL) throw ApiException.conflict("This membership request has already been reviewed.");
        String previous = applicant.getStatus().name();
        applicant.setStatus("APPROVE".equals(decision) ? MemberStatus.ACTIVE : MemberStatus.REJECTED);
        users.saveAndFlush(applicant);
        if ("APPROVE".equals(decision)) {
            jdbc.update("INSERT INTO user_roles(id, user_id, role_id, assigned_by) VALUES (?, ?, ?, ?)", UUID.randomUUID(), applicant.getId(), MEMBER_ROLE, actorId);
        }
        audit.record(actorId, "MEMBERSHIP_" + decision, "USER", applicant.getId(), Map.of("status", previous),
            Map.of("status", applicant.getStatus().name()), reason, false);
        String result = "APPROVE".equals(decision) ? "approved" : "rejected";
        notifications.notifyUser(applicant.getId(), "MEMBERSHIP", "Membership request " + result,
            "Your request to join the club was " + result + (reason == null || reason.isBlank() ? "." : ": " + reason.trim()),
            "/profile");
        idempotency.complete(actorId, key, applicant.getId());
        return response(Objects.requireNonNull(applicant.getId()));
    }

    private AuthDtos.MemberResponse response(@NonNull UUID userId) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.notFound("Member not found."));
        return new AuthDtos.MemberResponse(user.getId(), user.getFullName(), PhoneNumbers.mask(user.getPhoneE164()), user.getStatus().name(),
            users.findRoleCodes(userId), users.findPermissionCodes(userId), user.isMustChangePassword());
    }
}
