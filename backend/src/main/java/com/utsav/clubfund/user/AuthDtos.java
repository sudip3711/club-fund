package com.utsav.clubfund.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.Set;
import java.time.OffsetDateTime;
import java.util.UUID;

public final class AuthDtos {
    private AuthDtos() { }
    public record LoginRequest(@NotBlank @Size(max = 40) String phone, @NotBlank @Size(max = 100) String password) { }
    public record RegisterRequest(@NotBlank @Size(max = 120) String fullName, @NotBlank @Size(max = 40) String phone,
                                  @Size(max = 300) String address, @NotBlank @Size(min = 8, max = 64) String password) { }
    public record GoogleRegisterRequest(@NotBlank @Size(max = 120) String fullName, @NotBlank @Size(max = 40) String phone,
                                        @Size(max = 300) String address) { }
    public record PasswordChangeRequest(@NotBlank String currentPassword, @NotBlank @Size(min = 8, max = 64) String newPassword) { }
    public record LoginResponse(boolean mustChangePassword) { }
    public record RegistrationResponse(UUID userId, String status, String message) { }
    public record MemberResponse(UUID id, String fullName, String phone, String status, List<String> roles,
                                 Set<String> permissions, boolean mustChangePassword) { }
    public record ProfileUpdateRequest(@NotBlank @Size(max = 120) String fullName, @Size(max = 300) String address) { }
    public record ProfileResponse(UUID id, String fullName, String phone, String address, String status, List<String> roles,
                                  boolean mustChangePassword, OffsetDateTime createdAt, OffsetDateTime lastLoginAt) { }
}
