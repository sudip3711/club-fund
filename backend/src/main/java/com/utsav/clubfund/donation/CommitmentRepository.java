package com.utsav.clubfund.donation;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface CommitmentRepository extends JpaRepository<Commitment, UUID> {
    Optional<Commitment> findByFestivalIdAndDonorIdAndStatus(UUID festivalId, UUID donorId, String status);
    Optional<Commitment> findByIdAndFestivalIdAndDonorId(UUID id, UUID festivalId, UUID donorId);
}
