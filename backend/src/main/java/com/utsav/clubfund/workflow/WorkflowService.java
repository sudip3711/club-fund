package com.utsav.clubfund.workflow;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.common.Money;
import com.utsav.clubfund.notification.NotificationService;
import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;

@Service
public class WorkflowService {
    private static final Map<String, String> CREATE_PERMISSIONS = Map.ofEntries(
        Map.entry("EXPENSE", "EXPENSE_REQUEST"), Map.entry("HANDOVER", "HANDOVER_REQUEST"),
        Map.entry("PAYMENT", "EXPENSE_PAYMENT_RECORD"), Map.entry("AGREEMENT", "VENDOR_MANAGE"),
        Map.entry("FUNDS", "FUND_PROPOSE"), Map.entry("BUDGET", "BUDGET_MANAGE"), Map.entry("CLOSING", "REGISTER_CLOSE"),
        Map.entry("REVERSAL", "REVERSAL_REQUEST"), Map.entry("ROLES", "ROLE_ASSIGN"),
        Map.entry("BATCH", "SUBMISSION_CREATE"), Map.entry("IN_KIND", "IN_KIND_RECORD")
    );
    private static final Map<String, String> REVIEW_PERMISSIONS = Map.ofEntries(
        Map.entry("EXPENSE", "EXPENSE_APPROVE"), Map.entry("HANDOVER", "HANDOVER_RECORD"),
        Map.entry("PAYMENT", "EXPENSE_PAYMENT_VERIFY"), Map.entry("AGREEMENT", "EXPENSE_PAYMENT_VERIFY"), Map.entry("ONLINE", "ONLINE_VERIFY"),
        Map.entry("FUNDS", "FUND_CONFIRM"), Map.entry("BUDGET", "BUDGET_MANAGE"), Map.entry("CLOSING", "CLOSE_CONFIRM"),
        Map.entry("REVERSAL", "REVERSAL_APPROVE"), Map.entry("ROLES", "ROLE_ASSIGN"),
        Map.entry("BATCH", "HANDOVER_RECORD"), Map.entry("IN_KIND", "DONATION_APPROVE")
    );
    private static final Set<String> CATEGORIES = Set.of("EXPENSE", "HANDOVER", "PAYMENT", "AGREEMENT", "ONLINE", "FUNDS", "BUDGET", "CLOSING", "REVERSAL", "ROLES", "BATCH", "IN_KIND");
    private static final TypeReference<LinkedHashMap<String, String>> DETAIL_TYPE = new TypeReference<>() { };

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final UserAccountRepository users;
    private final IdempotencyService idempotency;
    private final AuditService audit;
    private final NotificationService notifications;

    public WorkflowService(JdbcTemplate jdbc, ObjectMapper mapper, UserAccountRepository users,
                           IdempotencyService idempotency, AuditService audit, NotificationService notifications) {
        this.jdbc = jdbc; this.mapper = mapper; this.users = users;
        this.idempotency = idempotency; this.audit = audit; this.notifications = notifications;
    }

    @Transactional
    @PreAuthorize("isAuthenticated()")
    public WorkflowDtos.WorkflowResponse create(@NonNull UUID festivalId, @NonNull UUID actorId,
                                                 WorkflowDtos.CreateRequest request, String key) {
        String category = normalizeCategory(request.category());
        requirePermission(actorId, festivalId, CREATE_PERMISSIONS.get(category));
        if ("EXPENSE".equals(category)) requireNonMemberExpenseCreator(actorId, festivalId);
        Map<String, String> details = new TreeMap<>(cleanDetails(request.details()));
        validateRoleProposal(category, actorId, details, false);
        BigDecimal amount = request.amount() == null || request.amount().isBlank() ? BigDecimal.ZERO : Money.positive(request.amount());
        String subject = request.subject().trim();
        String canonical = "workflow:" + festivalId + ":" + category + ":" + subject + ":" + Money.string(amount) + ":" + json(new TreeMap<>(details));
        var replay = idempotency.claim(actorId, key, canonical, "workflow-request");
        if (replay.isPresent()) return load(festivalId, Objects.requireNonNull(replay.get()), actorId);

        requireFestivalOpenForRequest(festivalId, category, details);
        UUID agreementId = "PAYMENT".equals(category) ? validatePaymentAgreement(festivalId, amount, details) : null;
        String detailsJson = json(details);

        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO workflow_requests(id, festival_id, category, subject, amount, details, created_by, agreement_id)
            VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, ?)
            """, id, festivalId, category, subject, amount, detailsJson, actorId, agreementId);
        if ("AGREEMENT".equals(category) || "PAYMENT".equals(category)) {
            associateVendorWithFestival(festivalId, details.getOrDefault("vendor", subject));
        }
        audit.record(actorId, category + "_REQUEST_CREATED", "WORKFLOW", id, null,
            Map.of("category", category, "subject", subject, "amount", Money.string(amount), "status", "PENDING"), null, false);
        String permission = REVIEW_PERMISSIONS.get(category);
        if (permission != null) notifications.notifyPermission(permission, category, "Request waiting for review",
            subject + " is ready for review.", "/approvals?category=" + category);
        idempotency.complete(actorId, key, id);
        return load(festivalId, id, actorId);
    }

    private void associateVendorWithFestival(UUID festivalId, String vendorName) {
        if (vendorName == null || vendorName.isBlank()) return;
        String normalizedName = vendorName.trim();
        jdbc.update("""
            INSERT INTO vendor_festivals(festival_id, vendor_id)
            SELECT ?, vendor.id FROM vendors vendor
            WHERE vendor.status = 'ACTIVE' AND lower(trim(vendor.name)) = lower(trim(?))
              AND (SELECT COUNT(*) FROM vendors candidate
                   WHERE candidate.status = 'ACTIVE' AND lower(trim(candidate.name)) = lower(trim(?))) = 1
            ON CONFLICT DO NOTHING
            """, festivalId, normalizedName, normalizedName);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public List<WorkflowDtos.WorkflowResponse> mine(@NonNull UUID festivalId, @NonNull UUID actorId) {
        return query("SELECT w.*, creator.full_name AS creator_name, reviewer.full_name AS reviewer_name FROM workflow_requests w " +
            "JOIN users creator ON creator.id = w.created_by LEFT JOIN users reviewer ON reviewer.id = w.reviewed_by " +
            "WHERE w.festival_id = ? AND w.created_by = ? ORDER BY w.created_at DESC LIMIT 200", actorId, festivalId, actorId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public List<WorkflowDtos.WorkflowResponse> records(@NonNull UUID festivalId, @NonNull UUID actorId, String categoryFilter) {
        String category = normalizeCategory(categoryFilter);
        boolean canReview = hasPermission(actorId, festivalId, REVIEW_PERMISSIONS.get(category));
        boolean canCreate = hasPermission(actorId, festivalId, CREATE_PERMISSIONS.get(category));
        if (!canReview && !canCreate) throw ApiException.forbidden("You do not have permission to view these requests.");
        String sql = "SELECT w.*, creator.full_name AS creator_name, reviewer.full_name AS reviewer_name FROM workflow_requests w " +
            "JOIN users creator ON creator.id = w.created_by LEFT JOIN users reviewer ON reviewer.id = w.reviewed_by " +
            "WHERE w.festival_id = ? AND w.category = ?" + (canReview ? "" : " AND w.created_by = ?") + " ORDER BY w.created_at DESC LIMIT 300";
        return canReview ? query(sql, actorId, festivalId, category) : query(sql, actorId, festivalId, category, actorId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public List<WorkflowDtos.AgreementPaymentOption> paymentOptions(@NonNull UUID festivalId, @NonNull UUID actorId) {
        Set<String> permissions = users.findPermissionCodesForFestival(actorId, festivalId);
        if (!permissions.contains("EXPENSE_PAYMENT_RECORD") && !permissions.contains("EXPENSE_PAYMENT_VERIFY") && !permissions.contains("VENDOR_MANAGE")) {
            throw ApiException.forbidden("You do not have permission to view agreement payment balances.");
        }
        return jdbc.query("""
            WITH agreements AS (
                SELECT id, festival_id, amount, created_at,
                       COALESCE(NULLIF(details->>'vendor', ''), subject) AS vendor,
                       COALESCE(NULLIF(details->>'scope', ''), subject) AS scope
                FROM workflow_requests
                WHERE festival_id = ? AND category = 'AGREEMENT' AND status = 'APPROVED'
            ), vendor_agreement_counts AS (
                SELECT LOWER(TRIM(vendor)) AS vendor_key, COUNT(*) AS agreement_count
                FROM agreements
                GROUP BY LOWER(TRIM(vendor))
            ), payment_totals AS (
                SELECT a.id AS agreement_id,
                       COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'APPROVED'), 0) AS approved_total,
                       COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'PENDING'), 0) AS pending_total
                FROM agreements a
                JOIN vendor_agreement_counts vc ON vc.vendor_key = LOWER(TRIM(a.vendor))
                LEFT JOIN workflow_requests p ON p.festival_id = a.festival_id AND p.category = 'PAYMENT'
                    AND (p.agreement_id = a.id OR (p.agreement_id IS NULL
                         AND LOWER(TRIM(COALESCE(p.details->>'vendor', ''))) = LOWER(TRIM(a.vendor))
                         AND vc.agreement_count = 1))
                GROUP BY a.id
            )
            SELECT a.id, a.vendor, a.scope, a.amount::text,
                   COALESCE(t.approved_total, 0)::text, COALESCE(t.pending_total, 0)::text,
                   GREATEST(a.amount - COALESCE(t.approved_total, 0) - COALESCE(t.pending_total, 0), 0)::text
            FROM agreements a
            LEFT JOIN payment_totals t ON t.agreement_id = a.id
            ORDER BY LOWER(a.vendor), a.created_at
            """, (rs, rowNum) -> new WorkflowDtos.AgreementPaymentOption(
                rs.getObject("id", UUID.class), rs.getString("vendor"), rs.getString("scope"),
                rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7)), festivalId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public List<WorkflowDtos.WorkflowResponse> reviewQueue(@NonNull UUID festivalId, @NonNull UUID actorId, String categoryFilter) {
        List<String> categories = CATEGORIES.stream().filter(category -> hasPermission(actorId, festivalId, REVIEW_PERMISSIONS.get(category)))
            .filter(category -> categoryFilter == null || categoryFilter.isBlank() || category.equals(normalizeCategory(categoryFilter)))
            .sorted().toList();
        if (categoryFilter != null && !categoryFilter.isBlank() && categories.isEmpty()) throw ApiException.forbidden("You do not have permission to review that request category.");
        if (categories.isEmpty()) return List.of();
        String marks = String.join(",", categories.stream().map(ignored -> "?").toList());
        List<Object> args = new ArrayList<>();
        args.add(festivalId); args.addAll(categories); args.add(actorId);
        String sql = "SELECT w.*, creator.full_name AS creator_name, reviewer.full_name AS reviewer_name FROM workflow_requests w " +
            "JOIN users creator ON creator.id = w.created_by LEFT JOIN users reviewer ON reviewer.id = w.reviewed_by " +
            "WHERE w.festival_id = ? AND w.category IN (" + marks + ") AND w.status = 'PENDING' AND w.created_by <> ? " +
            "ORDER BY w.created_at ASC LIMIT 200";
        return query(sql, actorId, args.toArray());
    }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public WorkflowDtos.WorkflowResponse get(@NonNull UUID festivalId, @NonNull UUID requestId, @NonNull UUID actorId) {
        WorkflowDtos.WorkflowResponse item = load(festivalId, requestId, actorId);
        if (!item.createdBy().equals(actorId) && !canReview(actorId, festivalId, item.category())) throw ApiException.notFound("Request not found.");
        return item;
    }

    @Transactional
    @PreAuthorize("isAuthenticated()")
    public WorkflowDtos.WorkflowResponse decide(@NonNull UUID festivalId, @NonNull UUID requestId, @NonNull UUID actorId,
                                                  WorkflowDtos.DecisionRequest request, String key) {
        String decision = request.decision().trim().toUpperCase(Locale.ROOT);
        if (!Set.of("APPROVE", "REJECT").contains(decision)) throw ApiException.badRequest("Decision must be APPROVE or REJECT.");
        String reason = request.reason() == null ? null : request.reason().trim();
        if ("REJECT".equals(decision) && (reason == null || reason.isBlank())) throw ApiException.badRequest("Add a reason before rejecting this request.");
        WorkflowDtos.WorkflowResponse existing = load(festivalId, requestId, actorId);
        requirePermission(actorId, festivalId, REVIEW_PERMISSIONS.get(existing.category()));
        if (existing.createdBy().equals(actorId)) throw ApiException.forbidden("You cannot review a request you submitted.");
        String canonical = "workflow-decision:" + festivalId + ":" + requestId + ":" + decision + ":" + (reason == null ? "" : reason);
        var replay = idempotency.claim(actorId, key, canonical, "workflow-decision");
        if (replay.isPresent()) return load(festivalId, Objects.requireNonNull(replay.get()), actorId);
        Map<String, Object> before = Map.of("status", existing.status());
        if ("APPROVE".equals(decision) && "ROLES".equals(existing.category())) applyRoleProposal(actorId, existing);
        if ("ONLINE".equals(existing.category())) applyOnlineDecision(actorId, festivalId, existing, decision, reason);
        int changed = jdbc.update("""
            UPDATE workflow_requests SET status = ?, reviewed_by = ?, reviewed_at = now(), rejection_reason = ?
            WHERE id = ? AND festival_id = ? AND status = 'PENDING' AND created_by <> ?
            """, "APPROVE".equals(decision) ? "APPROVED" : "REJECTED", actorId, "REJECT".equals(decision) ? reason : null,
            requestId, festivalId, actorId);
        if (changed != 1) throw ApiException.conflict("This request was already reviewed or is not available.");
        audit.record(actorId, existing.category() + "_" + decision, "WORKFLOW", requestId, before,
            Map.of("status", "APPROVE".equals(decision) ? "APPROVED" : "REJECTED"), reason, false);
        notifications.notifyUser(existing.createdBy(), existing.category(), "Request " + ("APPROVE".equals(decision) ? "approved" : "rejected"),
            existing.subject() + " was " + ("APPROVE".equals(decision) ? "approved" : "rejected") + (reason == null || reason.isBlank() ? "." : ": " + reason),
            "/approvals");
        idempotency.complete(actorId, key, requestId);
        return load(festivalId, requestId, actorId);
    }

    private void applyRoleProposal(UUID actorId, WorkflowDtos.WorkflowResponse item) {
        Map<String, String> details = item.details();
        String rawId = details.get("targetUserId");
        String requestedRole = details.getOrDefault("role", "").trim().toUpperCase(Locale.ROOT);
        UUID targetId;
        try { targetId = UUID.fromString(rawId == null ? "" : rawId); }
        catch (IllegalArgumentException exception) { throw ApiException.badRequest("Select a valid member for the role change."); }
        if (targetId.equals(actorId)) throw ApiException.forbidden("You cannot change your own role through a review.");
        if (!Set.of("MEMBER", "COMMITTEE", "CASHIER").contains(requestedRole)) throw ApiException.badRequest("Only Member, Committee, and Cashier role proposals can be approved here.");
        String status = jdbc.query("SELECT status FROM users WHERE id = ? FOR UPDATE", rs -> rs.next() ? rs.getString(1) : null, targetId);
        if (!"ACTIVE".equals(status)) throw ApiException.conflict("Only active club accounts can receive a role change.");
        List<String> before = users.findRoleCodes(targetId);
        if (before.contains("SUPER_ADMIN")) {
            Long admins = jdbc.queryForObject("SELECT COUNT(*) FROM users u JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL JOIN roles r ON r.id = ur.role_id WHERE u.status = 'ACTIVE' AND r.code = 'SUPER_ADMIN'", Long.class);
            if (admins != null && admins <= 1) throw ApiException.conflict("The last active Super Admin cannot be demoted.");
        }
        UUID roleId = jdbc.queryForObject("SELECT id FROM roles WHERE code = ?", UUID.class, requestedRole);
        jdbc.update("UPDATE user_roles SET revoked_at = now() WHERE user_id = ? AND revoked_at IS NULL", targetId);
        jdbc.update("INSERT INTO user_roles(id, user_id, role_id, assigned_by) VALUES (?, ?, ?, ?)", UUID.randomUUID(), targetId, roleId, actorId);
        jdbc.update("UPDATE users SET token_version = token_version + 1, updated_at = now() WHERE id = ?", targetId);
        audit.record(actorId, "ROLE_ASSIGNED", "USER", targetId, Map.of("roles", before), Map.of("roles", List.of(requestedRole)), "Approved role request", false);
        notifications.notifyUser(targetId, "ROLE", "Club role updated", "Your club role is now " + requestedRole.replace('_', ' ') + ".", "/profile");
    }

    private void applyOnlineDecision(UUID actorId, UUID festivalId, WorkflowDtos.WorkflowResponse item, String decision, String reason) {
        UUID donationId;
        try { donationId = UUID.fromString(item.details().getOrDefault("donationId", "")); }
        catch (IllegalArgumentException exception) { throw ApiException.badRequest("This online check is not linked to a valid donation."); }
        List<Object[]> found = jdbc.query("SELECT status, method, collected_by, donor_name_snapshot FROM donations WHERE id = ? AND festival_id = ? FOR UPDATE",
            (rs, row) -> new Object[]{rs.getString(1), rs.getString(2), rs.getObject(3, UUID.class), rs.getString(4)}, donationId, festivalId);
        if (found.isEmpty()) throw ApiException.notFound("The linked donation was not found.");
        Object[] donation = found.get(0);
        String status = (String) donation[0];
        String method = (String) donation[1];
        UUID collectorId = (UUID) donation[2];
        String donorName = (String) donation[3];
        if (!"PENDING".equals(status) || "CASH".equals(method)) throw ApiException.conflict("This online payment check is no longer available.");
        if ("APPROVE".equals(decision)) {
            int changed = jdbc.update("UPDATE donations SET online_verified_by = ?, online_verified_at = now(), updated_at = now() WHERE id = ? AND status = 'PENDING' AND online_verified_at IS NULL", actorId, donationId);
            if (changed != 1) throw ApiException.conflict("This online payment has already been verified.");
            audit.record(actorId, "ONLINE_PAYMENT_VERIFIED", "DONATION", donationId,
                Map.of("verified", false), Map.of("verified", true, "method", method), null, false);
            notifications.notifyUser(collectorId, "ONLINE", "Online payment verified", "The online payment for " + donorName + " is ready for donation approval.", "/approvals");
        } else {
            int changed = jdbc.update("UPDATE donations SET status = 'REJECTED', rejection_reason = ?, updated_at = now(), version = version + 1 WHERE id = ? AND status = 'PENDING'", reason, donationId);
            if (changed != 1) throw ApiException.conflict("The linked donation was already reviewed.");
            audit.record(actorId, "ONLINE_PAYMENT_REJECTED", "DONATION", donationId,
                Map.of("status", "PENDING"), Map.of("status", "REJECTED"), reason, false);
            notifications.notifyUser(collectorId, "DONATION", "Online payment rejected", "The online payment for " + donorName + " was rejected: " + reason, "/records");
        }
    }

    private void validateRoleProposal(String category, UUID actorId, Map<String, String> details, boolean review) {
        if (!"ROLES".equals(category)) return;
        String rawTarget = details.get("targetUserId");
        try {
            if (rawTarget == null || UUID.fromString(rawTarget).equals(actorId)) throw ApiException.badRequest("Choose another member for a role proposal.");
        } catch (IllegalArgumentException exception) { throw ApiException.badRequest("Choose a valid member for a role proposal."); }
        String role = details.getOrDefault("role", "").trim().toUpperCase(Locale.ROOT);
        if (!Set.of("MEMBER", "COMMITTEE", "CASHIER").contains(role)) throw ApiException.badRequest("Only Member, Committee, and Cashier roles can be proposed.");
    }

    private UUID validatePaymentAgreement(UUID festivalId, BigDecimal paymentAmount, Map<String, String> details) {
        String rawAgreementId = details.get("agreementId");
        if (rawAgreementId == null || rawAgreementId.isBlank()) {
            if (details.getOrDefault("vendor", "").isBlank()) throw ApiException.badRequest("Enter the vendor name for a one-time payment.");
            return null;
        }

        UUID agreementId;
        try { agreementId = UUID.fromString(rawAgreementId); }
        catch (IllegalArgumentException exception) { throw ApiException.badRequest("Choose a valid vendor agreement."); }

        List<Object[]> agreements = jdbc.query("""
            SELECT amount, status, COALESCE(NULLIF(details->>'vendor', ''), subject),
                   COALESCE(NULLIF(details->>'scope', ''), subject)
            FROM workflow_requests
            WHERE id = ? AND festival_id = ? AND category = 'AGREEMENT'
            FOR UPDATE
            """, (rs, rowNum) -> new Object[]{rs.getBigDecimal(1), rs.getString(2), rs.getString(3), rs.getString(4)}, agreementId, festivalId);
        if (agreements.isEmpty()) throw ApiException.badRequest("Choose an agreement from this festival.");
        Object[] agreement = agreements.get(0);
        BigDecimal agreedAmount = (BigDecimal) agreement[0];
        if (!"APPROVED".equals(agreement[1])) throw ApiException.conflict("Vendor payments can only use an approved agreement.");

        BigDecimal reservedPayments = jdbc.queryForObject("""
            SELECT COALESCE(SUM(p.amount), 0)
            FROM workflow_requests p
            WHERE p.festival_id = ? AND p.category = 'PAYMENT' AND p.status IN ('PENDING', 'APPROVED')
              AND (p.agreement_id = ? OR (p.agreement_id IS NULL
                   AND LOWER(TRIM(COALESCE(p.details->>'vendor', ''))) = LOWER(TRIM(?))
                   AND (SELECT COUNT(*) FROM workflow_requests a
                        WHERE a.festival_id = ? AND a.category = 'AGREEMENT' AND a.status = 'APPROVED'
                          AND LOWER(TRIM(COALESCE(NULLIF(a.details->>'vendor', ''), a.subject))) = LOWER(TRIM(?))) = 1))
            """, BigDecimal.class, festivalId, agreementId, agreement[2], festivalId, agreement[2]);
        BigDecimal available = agreedAmount.subtract(reservedPayments == null ? BigDecimal.ZERO : reservedPayments);
        if (paymentAmount.compareTo(available) > 0) {
            throw ApiException.conflict("This payment is higher than the remaining agreement balance of ₹" + Money.string(available.max(BigDecimal.ZERO)) + ".");
        }

        details.put("vendor", String.valueOf(agreement[2]));
        details.put("scope", String.valueOf(agreement[3]));
        return agreementId;
    }

    private void requireNonMemberExpenseCreator(UUID actorId, UUID festivalId) {
        List<String> roleCodes = users.findRoleCodes(actorId);
        List<String> festivalRoles = users.findFestivalRoleCodes(actorId, festivalId);
        boolean hasElevatedRole = roleCodes.stream().anyMatch(role -> Set.of("COMMITTEE", "CASHIER", "SUPER_ADMIN").contains(role))
            || festivalRoles.stream().anyMatch(role -> Set.of("FESTIVAL_COMMITTEE", "FESTIVAL_CASHIER").contains(role));
        boolean hasOnlyMemberRole = (roleCodes.contains("MEMBER") || festivalRoles.contains("FESTIVAL_MEMBER")) && !hasElevatedRole;
        if (hasOnlyMemberRole) throw ApiException.forbidden("Member accounts cannot create expense requests.");
    }

    private void requireFestivalOpenForRequest(UUID festivalId, String category, Map<String, String> details) {
        String status = jdbc.query("SELECT status FROM festivals WHERE id = ?", rs -> rs.next() ? rs.getString(1) : null, festivalId);
        if (status == null) throw ApiException.notFound("Festival not found.");

        boolean planningRequest = "PLANNING".equals(status) && Set.of("AGREEMENT", "BUDGET").contains(category);
        boolean settlementPayment = "PAYMENT".equals(category)
            && !details.getOrDefault("agreementId", "").isBlank()
            && Set.of("PLANNING", "CLOSED").contains(status);
        if (!"ACTIVE".equals(status) && !planningRequest && !settlementPayment) {
            throw ApiException.conflict("This festival is closed for new requests. Agreement payments can still be recorded to settle an approved agreement.");
        }
    }

    private void requirePermission(UUID actorId, UUID festivalId, String permission) {
        if (permission == null || !hasPermission(actorId, festivalId, permission)) throw ApiException.forbidden("You do not have permission to perform this action.");
    }
    private boolean canReview(UUID actorId, UUID festivalId, String category) { return hasPermission(actorId, festivalId, REVIEW_PERMISSIONS.get(category)); }
    private boolean hasPermission(UUID actorId, UUID festivalId, String code) {
        return code != null && users.findPermissionCodesForFestival(actorId, festivalId).contains(code);
    }

    private String normalizeCategory(String value) {
        String category = value == null ? "" : value.trim().toUpperCase(Locale.ROOT);
        if (!CATEGORIES.contains(category)) throw ApiException.badRequest("Choose a supported request category.");
        return category;
    }

    private Map<String, String> cleanDetails(Map<String, String> details) {
        if (details == null || details.isEmpty()) return Map.of();
        if (details.size() > 30) throw ApiException.badRequest("Too many request details were supplied.");
        Map<String, String> cleaned = new TreeMap<>();
        details.forEach((key, value) -> {
            if (key == null || key.isBlank() || key.length() > 48 || value == null || value.length() > 2000) throw ApiException.badRequest("A request field is invalid or too long.");
            cleaned.put(key, value.trim());
        });
        if (json(cleaned).length() > 12_000) throw ApiException.badRequest("The request details are too large.");
        return cleaned;
    }

    private List<WorkflowDtos.WorkflowResponse> query(@NonNull String sql, UUID actorId, Object... args) {
        return jdbc.query(sql, (rs, rowNum) -> response(rs, actorId), args);
    }

    private WorkflowDtos.WorkflowResponse load(UUID festivalId, UUID requestId, UUID actorId) {
        List<WorkflowDtos.WorkflowResponse> found = query("SELECT w.*, creator.full_name AS creator_name, reviewer.full_name AS reviewer_name FROM workflow_requests w " +
            "JOIN users creator ON creator.id = w.created_by LEFT JOIN users reviewer ON reviewer.id = w.reviewed_by " +
            "WHERE w.id = ? AND w.festival_id = ?", actorId, requestId, festivalId);
        if (found.isEmpty()) throw ApiException.notFound("Request not found.");
        return found.get(0);
    }

    private WorkflowDtos.WorkflowResponse response(java.sql.ResultSet rs, UUID actorId) throws java.sql.SQLException {
        String category = rs.getString("category");
        UUID owner = rs.getObject("created_by", UUID.class);
        String detailJson = rs.getString("details");
        Map<String, String> details;
        try { details = detailJson == null ? Map.of() : mapper.readValue(detailJson, DETAIL_TYPE); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("Unable to read workflow details", exception); }
        UUID reviewer = rs.getObject("reviewed_by", UUID.class);
        return new WorkflowDtos.WorkflowResponse(rs.getObject("id", UUID.class), rs.getObject("festival_id", UUID.class),
            category, rs.getString("subject"), Money.string(rs.getBigDecimal("amount")), details,
            rs.getString("status"), owner, rs.getString("creator_name"), reviewer, rs.getString("reviewer_name"),
            rs.getString("rejection_reason"), rs.getObject("created_at", OffsetDateTime.class),
            rs.getObject("reviewed_at", OffsetDateTime.class),
            hasPermission(actorId, rs.getObject("festival_id", UUID.class), REVIEW_PERMISSIONS.get(category)) && !owner.equals(actorId));
    }

    private String json(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("Unable to serialize request details", exception); }
    }
}
