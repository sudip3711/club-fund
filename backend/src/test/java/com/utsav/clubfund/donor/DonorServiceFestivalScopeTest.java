package com.utsav.clubfund.donor;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.festival.Festival;
import com.utsav.clubfund.festival.FestivalRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DonorServiceFestivalScopeTest {
    @Test
    void getDoesNotExposeDonorOutsideItsLinkedFestival() {
        DonorRepository donors = mock(DonorRepository.class);
        FestivalRepository festivals = mock(FestivalRepository.class);
        UUID festivalId = UUID.randomUUID();
        UUID donorId = UUID.randomUUID();
        Donor donor = new Donor(donorId, "Donor", null, null, null, UUID.randomUUID());
        when(festivals.findById(festivalId)).thenReturn(Optional.of(mock(Festival.class)));
        when(donors.findById(donorId)).thenReturn(Optional.of(donor));
        when(donors.existsInFestival(donorId, festivalId)).thenReturn(false);

        DonorService service = new DonorService(donors, festivals, mock(JdbcTemplate.class),
            mock(AuditService.class), mock(IdempotencyService.class));

        assertThrows(ApiException.class, () -> service.get(festivalId, donorId));
        verify(donors).existsInFestival(donorId, festivalId);
    }
}
