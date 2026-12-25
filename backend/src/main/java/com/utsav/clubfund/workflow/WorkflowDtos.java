package com.utsav.clubfund.workflow;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

public final class WorkflowDtos {
    private WorkflowDtos() { }

    public record CreateRequest(@NotBlank @Size(max = 24) String category,
                                @NotBlank @Size(max = 180) String subject,
                                @Size(max = 32) String amount,
                                Map<String, String> details) { }

    public record DecisionRequest(@NotBlank @Size(max = 16) String decision,
                                  @Size(max = 500) String reason) { }

    public record WorkflowResponse(UUID id, UUID festivalId, String category, String subject, String amount,
                                   Map<String, String> details, String status, UUID createdBy,
                                   String createdByName, UUID reviewedBy, String reviewedByName,
                                   String rejectionReason, OffsetDateTime createdAt, OffsetDateTime reviewedAt,
                                   boolean canDecide) { }

    public record AgreementPaymentOption(UUID agreementId, String vendor, String scope, String agreedAmount,
                                         String approvedPayments, String pendingPayments, String availableAmount) { }
}
