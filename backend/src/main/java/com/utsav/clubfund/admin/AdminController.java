package com.utsav.clubfund.admin;

import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasAuthority('ADMIN_PANEL_ACCESS')")
public class AdminController {
    private final UserAccountRepository users;
    private final String applicationName;

    public AdminController(UserAccountRepository users, @Value("${spring.application.name}") String applicationName) {
        this.users = users; this.applicationName = applicationName;
    }

    @GetMapping("/summary")
    public AdminSummary summary() {
        return new AdminSummary(users.countActiveUsers(), users.countPendingMemberships(), users.countLockedAccounts(),
            users.countActiveRole("SUPER_ADMIN"), users.countActiveRole("CASHIER"), "UP", "0.1.0", applicationName);
    }

    public record AdminSummary(long members, long pendingMemberships, long lockedAccounts, long activeSuperAdmins,
                               long activeCashiers, String database, String appVersion, String applicationName) { }
}
