package com.utsav.clubfund.festival;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class FestivalDtos {
    private FestivalDtos() { }
    public record FestivalResponse(UUID id, String name, int year, LocalDate startDate, LocalDate endDate, String status) { }
    public record CreateFestivalRequest(@NotBlank @Size(max = 120) String name, @Min(2000) @Max(2200) int year,
                                        @NotNull LocalDate startDate, @NotNull LocalDate endDate) { }
    public record DashboardResponse(String approvedDonations, long pendingDonations,
                                    long approvedDonationCount, List<com.utsav.clubfund.donation.DonationDtos.DonationResponse> recentDonations,
                                    WeeklyCollections weeklyCollections, String availableBalance, String totalExpenses) { }
    public record WeeklyCollections(LocalDate weekStart, LocalDate weekEnd, LocalDate asOfDate,
                                    String total, List<DailyCollection> days) { }
    public record DailyCollection(LocalDate date, String amount, long entries) { }
    public record CommitmentSummary(UUID commitmentId, String expectedAmount, String approvedAmount, String pendingAmount,
                                    String remainingAmount, String remainingIfPendingApprovedAmount, String excessAmount, String status) { }
}
