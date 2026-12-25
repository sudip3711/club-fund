package com.utsav.clubfund.festival;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface FestivalRepository extends JpaRepository<Festival, UUID> {
    List<Festival> findAllByOrderByYearDescNameAsc();
}
