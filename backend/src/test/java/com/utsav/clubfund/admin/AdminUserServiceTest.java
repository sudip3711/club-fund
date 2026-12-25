package com.utsav.clubfund.admin;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.notification.NotificationService;
import com.utsav.clubfund.user.AuthService;
import com.utsav.clubfund.user.UserAccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminUserServiceTest {
    @Test
    void onlySuperAdminCanChangeClubWideRoles() {
        UserAccountRepository users = mock(UserAccountRepository.class);
        UUID actorId = UUID.randomUUID();
        UUID targetId = UUID.randomUUID();
        when(users.findRoleCodes(actorId)).thenReturn(List.of("COMMITTEE"));
        AdminUserService service = new AdminUserService(mock(JdbcTemplate.class), users,
            mock(PasswordEncoder.class), mock(AuthService.class), mock(AuditService.class),
            mock(NotificationService.class));

        ApiException exception = assertThrows(ApiException.class,
            () -> service.changeRole(actorId, targetId, "CASHIER"));

        assertEquals(403, exception.status().value());
        verify(users, never()).findById(targetId);
    }
}
