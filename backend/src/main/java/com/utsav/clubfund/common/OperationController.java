package com.utsav.clubfund.common;

import com.utsav.clubfund.donation.Donation;
import com.utsav.clubfund.donation.DonationDtos;
import com.utsav.clubfund.donation.DonationRepository;
import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/operations")
public class OperationController {
    private static final Map<String, String> WORKFLOW_CREATE_PERMISSIONS = Map.ofEntries(
        Map.entry("EXPENSE", "EXPENSE_REQUEST"), Map.entry("HANDOVER", "HANDOVER_REQUEST"),
        Map.entry("PAYMENT", "EXPENSE_PAYMENT_RECORD"), Map.entry("AGREEMENT", "VENDOR_MANAGE"),
        Map.entry("FUNDS", "FUND_PROPOSE"), Map.entry("BUDGET", "BUDGET_MANAGE"),
        Map.entry("CLOSING", "REGISTER_CLOSE"), Map.entry("REVERSAL", "REVERSAL_REQUEST"),
        Map.entry("ROLES", "ROLE_ASSIGN"), Map.entry("BATCH", "SUBMISSION_CREATE"),
        Map.entry("IN_KIND", "IN_KIND_RECORD")
    );
    private static final Map<String, String> WORKFLOW_REVIEW_PERMISSIONS = Map.ofEntries(
        Map.entry("EXPENSE", "EXPENSE_APPROVE"), Map.entry("HANDOVER", "HANDOVER_RECORD"),
        Map.entry("PAYMENT", "EXPENSE_PAYMENT_VERIFY"), Map.entry("AGREEMENT", "EXPENSE_PAYMENT_VERIFY"),
        Map.entry("ONLINE", "ONLINE_VERIFY"), Map.entry("FUNDS", "FUND_CONFIRM"),
        Map.entry("BUDGET", "BUDGET_MANAGE"), Map.entry("CLOSING", "CLOSE_CONFIRM"),
        Map.entry("REVERSAL", "REVERSAL_APPROVE"), Map.entry("ROLES", "ROLE_ASSIGN"),
        Map.entry("BATCH", "HANDOVER_RECORD"), Map.entry("IN_KIND", "DONATION_APPROVE")
    );
    private static final Map<String, String> DIRECTORY_OPERATION_PERMISSIONS = Map.of(
        "donor", "DONOR_SEARCH", "donor-rename", "DONOR_RENAME",
        "donor-merge", "DONOR_MERGE", "vendor", "VENDOR_MANAGE"
    );
    private final JdbcTemplate jdbc;
    private final DonationRepository donations;
    private final UserAccountRepository users;

    public OperationController(JdbcTemplate jdbc, DonationRepository donations, UserAccountRepository users) {
        this.jdbc = jdbc; this.donations = donations; this.users = users;
    }

    @GetMapping("/{key}")
    public OperationResponse lookup(@AuthenticationPrincipal @NonNull UUID actorId, @PathVariable String key,
                                    @RequestParam(required = false) UUID festivalId) {
        var rows = jdbc.query("""
            SELECT resource_type, resource_id, expires_at FROM idempotency_keys
            WHERE actor_user_id = ? AND idempotency_key = ?
            """, (rs, row) -> new OperationRow(rs.getString(1), rs.getObject(2, UUID.class), rs.getObject(3, OffsetDateTime.class)), actorId, key);
        if (rows.isEmpty()) return new OperationResponse("UNKNOWN", null, null);
        OperationRow row = rows.getFirst();
        if (row.expiresAt().isBefore(OffsetDateTime.now(ZoneOffset.UTC))) return new OperationResponse("EXPIRED", row.resourceType(), null);
        UUID resourceId = row.resourceId();
        if (resourceId == null) return new OperationResponse("PROCESSING", row.resourceType(), null);
        if ("donation".equals(row.resourceType())) {
            Donation donation = donations.findById(resourceId).orElse(null);
            if (donation == null) return new OperationResponse("UNKNOWN", row.resourceType(), null);
            if (festivalId != null && !festivalId.equals(donation.getFestivalId())) throw ApiException.notFound("Operation not found.");
            var permissions = users.findPermissionCodesForFestival(actorId, donation.getFestivalId());
            if (!donation.getCollectedBy().equals(actorId) && !permissions.contains("DONATION_VIEW_ALL")) {
                throw ApiException.forbidden("You cannot view this donation.");
            }
            if (!permissions.contains("DONATION_VIEW_OWN") && !permissions.contains("DONATION_VIEW_ALL")) {
                throw ApiException.forbidden("You no longer have permission to view this donation.");
            }
            String collectorName = users.findById(donation.getCollectedBy()).map(user -> user.getFullName()).orElse("Former member");
            return new OperationResponse("COMPLETED", row.resourceType(), DonationDtos.response(donation, collectorName));
        }
        if ("donation-decision".equals(row.resourceType())) {
            Donation donation = donations.findById(resourceId).orElse(null);
            if (donation == null) return new OperationResponse("UNKNOWN", row.resourceType(), null);
            requireMatchingFestival(festivalId, donation.getFestivalId());
            if (!users.findPermissionCodesForFestival(actorId, donation.getFestivalId()).contains("DONATION_APPROVE")) {
                throw ApiException.forbidden("You no longer have permission to review donations.");
            }
            return new OperationResponse("COMPLETED", row.resourceType(), null);
        }
        if ("workflow-request".equals(row.resourceType()) || "workflow-decision".equals(row.resourceType())) {
            List<WorkflowOperation> operations = jdbc.query("""
                SELECT festival_id, category, created_by FROM workflow_requests WHERE id = ?
                """, (rs, rowNum) -> new WorkflowOperation(rs.getObject("festival_id", UUID.class),
                    rs.getString("category"), rs.getObject("created_by", UUID.class)), resourceId);
            if (operations.isEmpty()) return new OperationResponse("UNKNOWN", row.resourceType(), null);
            WorkflowOperation operation = operations.getFirst();
            requireMatchingFestival(festivalId, operation.festivalId());
            var scopedPermissions = users.findPermissionCodesForFestival(actorId, operation.festivalId());
            String required = "workflow-request".equals(row.resourceType())
                ? WORKFLOW_CREATE_PERMISSIONS.get(operation.category())
                : WORKFLOW_REVIEW_PERMISSIONS.get(operation.category());
            if (required == null || !scopedPermissions.contains(required)
                || ("workflow-request".equals(row.resourceType()) && !actorId.equals(operation.createdBy()))) {
                throw ApiException.forbidden("You no longer have permission to view this workflow operation.");
            }
            return new OperationResponse("COMPLETED", row.resourceType(), null);
        }
        var permissions = festivalId == null ? users.findPermissionCodes(actorId)
            : users.findPermissionCodesForFestival(actorId, festivalId);
        if ("membership-decision".equals(row.resourceType()) && !permissions.contains("MEMBERSHIP_REVIEW")) {
            throw ApiException.forbidden("You no longer have permission to review membership requests.");
        }
        if ("festival".equals(row.resourceType()) && !permissions.contains("FESTIVAL_MANAGE")) {
            throw ApiException.forbidden("You no longer have permission to manage festivals.");
        }
        if ("commitment".equals(row.resourceType()) || "commitment-revision".equals(row.resourceType())) {
            List<UUID> commitmentFestivals = jdbc.query("SELECT festival_id FROM contribution_commitments WHERE id = ?",
                (rs, rowNum) -> rs.getObject("festival_id", UUID.class), resourceId);
            if (commitmentFestivals.isEmpty()) return new OperationResponse("UNKNOWN", row.resourceType(), null);
            UUID commitmentFestival = commitmentFestivals.getFirst();
            requireMatchingFestival(festivalId, commitmentFestival);
            if (!users.findPermissionCodesForFestival(actorId, commitmentFestival).contains("COMMITMENT_MANAGE")) {
                throw ApiException.forbidden("You no longer have permission to manage commitments.");
            }
        }
        String directoryPermission = DIRECTORY_OPERATION_PERMISSIONS.get(row.resourceType());
        if (directoryPermission != null) {
            if (!permissions.contains(directoryPermission)) {
                throw ApiException.forbidden("You no longer have permission to view this directory operation.");
            }
            if (festivalId != null) {
                String relation = switch (row.resourceType()) {
                    case "vendor" -> "SELECT EXISTS(SELECT 1 FROM vendor_festivals WHERE festival_id = ? AND vendor_id = ?)";
                    default -> "SELECT EXISTS(SELECT 1 FROM donor_festivals WHERE festival_id = ? AND donor_id = ?)";
                };
                Boolean linked = jdbc.queryForObject(relation, Boolean.class, festivalId, resourceId);
                if (!Boolean.TRUE.equals(linked)) throw ApiException.notFound("Operation not found.");
            }
        }
        return new OperationResponse("COMPLETED", row.resourceType(), null);
    }

    private void requireMatchingFestival(UUID requestedFestivalId, UUID resourceFestivalId) {
        if (requestedFestivalId != null && !requestedFestivalId.equals(resourceFestivalId)) {
            throw ApiException.notFound("Operation not found.");
        }
    }

    public record OperationResponse(String state, String resourceType, Object resource) { }
    private record OperationRow(String resourceType, UUID resourceId, OffsetDateTime expiresAt) { }
    private record WorkflowOperation(UUID festivalId, String category, UUID createdBy) { }
}
