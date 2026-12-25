package com.utsav.clubfund.admin;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasAnyAuthority('ADMIN_PANEL_ACCESS', 'MEMBER_MANAGE')")
public class AdminUserController {
    private final AdminUserService service;

    public AdminUserController(AdminUserService service) { this.service = service; }

    @GetMapping
    @PreAuthorize("hasAuthority('MEMBER_MANAGE')")
    public List<AdminDtos.UserResponse> list(@RequestParam(defaultValue = "") String query,
                                             @RequestParam(defaultValue = "ALL") String status,
                                             @RequestParam(defaultValue = "ALL") String role) {
        return service.list(query, status, role);
    }

    @GetMapping("/security")
    @PreAuthorize("hasAuthority('ACCOUNT_UNLOCK')")
    public List<AdminDtos.SecurityAccount> securityAccounts() { return service.securityAccounts(); }

    @PostMapping("/sessions/revoke-all")
    @PreAuthorize("hasAuthority('TOKEN_REVOKE')")
    public void revokeAllSessions(@AuthenticationPrincipal @NonNull UUID actorId) { service.revokeAllSessions(actorId); }

    @PostMapping("/{userId}/unlock")
    @PreAuthorize("hasAuthority('ACCOUNT_UNLOCK')")
    public AdminDtos.SecurityAccount unlock(@AuthenticationPrincipal @NonNull UUID actorId,
                                            @PathVariable @NonNull UUID userId) {
        return service.unlock(actorId, userId);
    }

    @PostMapping("/{userId}/sessions/revoke")
    @PreAuthorize("hasAuthority('TOKEN_REVOKE')")
    public void revokeSessions(@AuthenticationPrincipal @NonNull UUID actorId,
                               @PathVariable @NonNull UUID userId) {
        service.revokeSessions(actorId, userId);
    }

    @PostMapping("/{userId}/password/reset")
    @PreAuthorize("hasAuthority('PASSWORD_RESET')")
    public AdminDtos.UserResponse resetPassword(@AuthenticationPrincipal @NonNull UUID actorId,
                                                @PathVariable @NonNull UUID userId,
                                                @Valid @RequestBody AdminDtos.PasswordResetRequest request) {
        return service.resetPassword(actorId, userId, request.temporaryPassword());
    }

    @PostMapping
    @PreAuthorize("hasAuthority('USER_CREATE')")
    public AdminDtos.UserResponse create(@AuthenticationPrincipal @NonNull UUID actorId,
                                         @Valid @RequestBody AdminDtos.CreateUserRequest request) {
        return service.create(actorId, request);
    }

    @PatchMapping("/{userId}/status")
    @PreAuthorize("hasAuthority('MEMBER_MANAGE')")
    public AdminDtos.UserResponse setBlocked(@AuthenticationPrincipal @NonNull UUID actorId,
                                             @PathVariable @NonNull UUID userId,
                                             @Valid @RequestBody AdminDtos.UserStatusRequest request) {
        return service.setBlocked(actorId, userId, request.blocked(), request.reason());
    }

    @PatchMapping("/{userId}/role")
    @PreAuthorize("hasAuthority('ADMIN_PANEL_ACCESS')")
    public AdminDtos.UserResponse changeRole(@AuthenticationPrincipal @NonNull UUID actorId,
                                             @PathVariable @NonNull UUID userId,
                                             @Valid @RequestBody AdminDtos.UserRoleRequest request) {
        return service.changeRole(actorId, userId, request.role());
    }
}
