package com.utsav.clubfund.donation;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.utsav.clubfund.common.StrictStringDeserializer;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.NonNull;
import java.util.UUID;

public final class CommitmentDtos {
    private CommitmentDtos() { }
    public record CreateRequest(@NotNull @NonNull UUID donorId, @JsonDeserialize(using = StrictStringDeserializer.class) String expectedAmount) { }
    public record RevisionRequest(@JsonDeserialize(using = StrictStringDeserializer.class) String expectedAmount, @Size(max = 500) String reason) { }
    public record CommitmentResponse(UUID id, UUID festivalId, UUID donorId, String expectedAmount, String status) { }
    public record CommitmentListItem(UUID id, UUID donorId, String donorName, String expectedAmount,
                                     String approvedAmount, String pendingAmount, String remainingAmount,
                                     String remainingIfPendingApprovedAmount, String excessAmount, String status) { }
}
