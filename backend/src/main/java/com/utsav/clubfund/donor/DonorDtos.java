package com.utsav.clubfund.donor;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class DonorDtos {
    private DonorDtos() { }
    public record CreateRequest(@NotBlank @Size(max = 150) String name, @Size(max = 32) String phone,
                                @Size(max = 120) String locality, @Size(max = 500) String notes,
                                boolean confirmSimilarMatch) { }
    public record ContactUpdateRequest(@Size(max = 32) String phone, @Size(max = 120) String locality, @Size(max = 500) String notes) { }
    public record RenameRequest(@NotBlank @Size(max = 150) String name, @NotBlank @Size(max = 500) String reason) { }
    public record MergeRequest(@NotNull UUID sourceDonorId, @NotNull UUID targetDonorId, @NotBlank @Size(max = 500) String reason) { }
    public record DonorResponse(UUID id, String name, String phoneMasked, String locality,
                                Integer lastContributionYear, String lastContributionAmount) { }
    public record DonorPageResponse(List<DonorResponse> items, int page, int size, long totalElements, int totalPages) { }
    public record DonorYearSummary(int year, String approvedTotal, long donationCount) { }
    public record DonorSummary(String lifetimeApprovedTotal, List<DonorYearSummary> years) { }
    public record HistoryEntry(UUID id, String number, String festival, int year, String amount, String method,
                               String status, String collectedBy, LocalDate collectionDate, OffsetDateTime createdAt) { }
}
