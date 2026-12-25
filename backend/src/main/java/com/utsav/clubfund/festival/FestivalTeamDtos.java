package com.utsav.clubfund.festival;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.UUID;

public final class FestivalTeamDtos {
    private FestivalTeamDtos() { }

    public record ExistingMemberRequest(@NotNull UUID userId, @NotBlank String role) { }

    public record NewMemberRequest(@NotBlank @Size(max = 120) String fullName,
                                   @NotBlank @Size(max = 40) String phone,
                                   @NotBlank @Size(min = 8, max = 64) String temporaryPassword,
                                   @Size(max = 300) String address,
                                   @NotBlank String role) { }

    public record PersonOption(UUID id, String fullName, String phone, String status) { }

    public record TeamMember(UUID id, String fullName, String phone, String role,
                             String status, OffsetDateTime assignedAt) { }
}
