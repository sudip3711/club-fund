package com.utsav.clubfund.donation;

import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import com.utsav.clubfund.common.StrictStringDeserializer;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.NonNull;

import java.time.OffsetDateTime;
import java.time.LocalDate;
import java.util.UUID;

public final class DonationDtos {
    private DonationDtos() { }

    public record CreateRequest(@NotNull @NonNull UUID donorId, UUID commitmentId,
                                @NotBlank @JsonDeserialize(using = StrictStringDeserializer.class) String amount,
                                @NotNull LocalDate collectionDate,
                                @NotBlank String method, @Size(max = 160) String onlineReference, @Size(max = 500) String note) { }
    public record DecisionRequest(@NotBlank String decision, @Size(max = 500) String reason) { }
    public record DonationResponse(UUID id, String number, UUID donorId, String donorName, String amount, String method,
                                   String status, String collectedByName, OffsetDateTime createdAt, LocalDate collectionDate, String onlineReference) { }
    public record ReviewResponse(UUID id, String donorName, String amount, String method, String collectedByName,
                                 OffsetDateTime createdAt, String onlineReference, String status, boolean canDecide) { }

    public static DonationResponse response(Donation donation, String collectorName) {
        String number = donation.getReceiptNumber() == null ? donation.getEntryNumber() : donation.getReceiptNumber();
        return new DonationResponse(donation.getId(), number, donation.getDonorId(), donation.getDonorNameSnapshot(),
            com.utsav.clubfund.common.Money.string(donation.getAmount()), donation.getMethod(), donation.getStatus(), collectorName,
            donation.getCreatedAt(), donation.getCollectionDate(), donation.getOnlineReference());
    }
}
