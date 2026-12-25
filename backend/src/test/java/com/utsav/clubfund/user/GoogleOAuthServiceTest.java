package com.utsav.clubfund.user;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.security.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GoogleOAuthServiceTest {
    @Test
    void refusesGoogleLoginForAnIdentityThatHasNotBeenExplicitlyLinked() {
        UserAccountRepository users = mock(UserAccountRepository.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        JwtService jwtService = mock(JwtService.class);
        AuditService audit = mock(AuditService.class);
        String subject = "google-subject";
        when(jdbc.query(anyString(), org.mockito.ArgumentMatchers.<RowMapper<java.util.UUID>>any(), eq(subject)))
            .thenReturn(List.of());

        GoogleOAuthService service = new GoogleOAuthService(users, jdbc, jwtService, audit, true);

        ApiException error = assertThrows(ApiException.class, () -> service.login(subject, "member@example.com", "127.0.0.1"));

        assertEquals("This Google account is not linked to a club account.", error.getMessage());
        verify(users, never()).save(org.mockito.ArgumentMatchers.any());
        verify(jwtService, never()).issue(org.mockito.ArgumentMatchers.any(), org.mockito.ArgumentMatchers.anyInt());
    }
}
