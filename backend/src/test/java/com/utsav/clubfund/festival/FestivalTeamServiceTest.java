package com.utsav.clubfund.festival;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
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

class FestivalTeamServiceTest {
    @Test
    void festivalCommitteeCannotManageFestivalAssignments() {
        UserAccountRepository users = mock(UserAccountRepository.class);
        FestivalRepository festivals = mock(FestivalRepository.class);
        UUID actorId = UUID.randomUUID();
        UUID festivalId = UUID.randomUUID();
        when(users.findRoleCodes(actorId)).thenReturn(List.of());
        when(users.findFestivalRoleCodes(actorId, festivalId)).thenReturn(List.of("FESTIVAL_COMMITTEE"));
        FestivalTeamService service = new FestivalTeamService(mock(JdbcTemplate.class),
            festivals, users, mock(PasswordEncoder.class),
            mock(AuthService.class), mock(AuditService.class));

        ApiException exception = assertThrows(ApiException.class, () -> service.assignExisting(actorId,
            festivalId, new FestivalTeamDtos.ExistingMemberRequest(UUID.randomUUID(), "MEMBER")));

        assertEquals(403, exception.status().value());
        verify(users).findRoleCodes(actorId);
        verify(festivals, never()).existsById(festivalId);
    }
}
