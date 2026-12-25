package com.utsav.clubfund.festival;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.donation.CommitmentRepository;
import com.utsav.clubfund.donation.DonationRepository;
import com.utsav.clubfund.user.UserAccountRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FestivalServiceFestivalScopeTest {
    @Test
    void userAssignedToAnotherFestivalCannotReadDashboard() {
        FestivalRepository festivals = mock(FestivalRepository.class);
        UserAccountRepository users = mock(UserAccountRepository.class);
        UUID actorId = UUID.randomUUID();
        UUID festivalId = UUID.randomUUID();
        UUID assignedFestivalId = UUID.randomUUID();
        when(festivals.findById(festivalId)).thenReturn(Optional.of(mock(Festival.class)));
        when(users.findRoleCodes(actorId)).thenReturn(java.util.List.of("CASHIER"));
        when(users.findPermissionCodes(actorId)).thenReturn(java.util.Set.of("DONATION_VIEW_ALL"));
        when(users.hasAccessibleFestival(actorId, assignedFestivalId)).thenReturn(true);
        when(users.hasAccessibleFestival(actorId, festivalId)).thenReturn(false);
        FestivalService service = new FestivalService(festivals, mock(DonationRepository.class),
            mock(CommitmentRepository.class), mock(JdbcTemplate.class), users,
            mock(AuditService.class), mock(IdempotencyService.class));

        ApiException exception = assertThrows(ApiException.class, () -> service.dashboard(festivalId, actorId));

        assertEquals(404, exception.status().value());
        verify(users).hasAccessibleFestival(actorId, festivalId);
        verify(users, never()).findPermissionCodes(actorId);
        verify(users, never()).findPermissionCodesForFestival(actorId, festivalId);
    }
}
