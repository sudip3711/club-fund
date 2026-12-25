package com.utsav.clubfund.admin;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class AdminDtos {
    private AdminDtos() { }

    public record CreateUserRequest(@NotBlank @Size(max = 120) String fullName,
                                    @NotBlank @Size(max = 40) String phone,
                                    @NotBlank @Size(min = 8, max = 64) String temporaryPassword,
                                    @NotBlank @Size(max = 40) String role,
                                    @Size(max = 300) String address) { }

    public record UserStatusRequest(boolean blocked, @Size(max = 500) String reason) { }
    public record UserRoleRequest(@NotBlank @Size(max = 40) String role) { }
    public record PasswordResetRequest(@NotBlank @Size(min = 8, max = 64) String temporaryPassword) { }

    public record UserResponse(UUID id, String fullName, String phone, String status, List<String> roles,
                               boolean mustChangePassword, OffsetDateTime createdAt, OffsetDateTime lastLoginAt) { }
    public record SecurityAccount(UUID id, String fullName, String phone, String status, List<String> roles,
                                  int failedLoginCount, OffsetDateTime lockedUntil, OffsetDateTime lastLoginAt) { }
}
