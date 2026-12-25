package com.utsav.clubfund.vendor;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.UUID;

public final class VendorDtos {
    private VendorDtos() { }

    public record CreateRequest(@NotBlank @Size(max = 150) String name,
                                @Size(max = 32) String phone,
                                @Size(max = 160) String locality,
                                @Size(max = 500) String notes) { }

    public record VendorResponse(UUID id, String name, String phone, String locality, String notes,
                                 String status, OffsetDateTime createdAt) { }
}
