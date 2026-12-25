package com.utsav.clubfund.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class SettingsDtos {
    private SettingsDtos() { }
    public record UpdateRequest(@NotBlank @Size(max = 120) String clubName,
                                @NotBlank @Size(max = 32) String verificationThreshold,
                                int backdatingDays,
                                @NotBlank @Size(max = 12) String receiptPrefix) { }
    public record SettingsResponse(String clubName, String verificationThreshold, int backdatingDays, String receiptPrefix) { }
    public record CollectionPolicy(String clubName, String verificationThreshold, int backdatingDays) { }
}
