package com.utsav.clubfund.donation;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DonationRepository extends JpaRepository<Donation, UUID> {
    @Query("SELECT COALESCE(SUM(d.amount), 0) FROM Donation d WHERE d.festivalId = :festivalId AND d.status = 'APPROVED' AND d.reversedAt IS NULL")
    BigDecimal sumApproved(@Param("festivalId") UUID festivalId);
    @Query("SELECT COALESCE(SUM(d.amount), 0) FROM Donation d WHERE d.festivalId = :festivalId AND d.collectedBy = :collectorId AND d.status = 'APPROVED' AND d.reversedAt IS NULL")
    BigDecimal sumApprovedByCollector(@Param("festivalId") UUID festivalId, @Param("collectorId") UUID collectorId);
    long countByFestivalIdAndStatus(UUID festivalId, String status);
    long countByFestivalIdAndCollectedByAndStatus(UUID festivalId, UUID collectorId, String status);
    List<Donation> findTop5ByFestivalIdOrderByCreatedAtDesc(UUID festivalId);
    List<Donation> findTop5ByFestivalIdAndCollectedByOrderByCreatedAtDesc(UUID festivalId, UUID collectorId);
    List<Donation> findTop30ByFestivalIdAndCollectedByOrderByCreatedAtDesc(UUID festivalId, UUID collectorId);
    List<Donation> findTop100ByFestivalIdOrderByCreatedAtDesc(UUID festivalId);
    List<Donation> findTop30ByFestivalIdAndStatusOrderByCreatedAtAsc(UUID festivalId, String status);
    Optional<Donation> findByIdAndFestivalId(UUID id, UUID festivalId);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Donation d WHERE d.id = :id AND d.festivalId = :festivalId")
    Optional<Donation> findForUpdate(@Param("id") UUID id, @Param("festivalId") UUID festivalId);
    boolean existsByOnlineReferenceNormalized(String normalizedReference);

    @Query(value = "SELECT EXTRACT(YEAR FROM d.collection_date)::int AS contribution_year, d.amount FROM donations d WHERE d.donor_id = :donorId AND d.status = 'APPROVED' AND d.reversed_at IS NULL ORDER BY d.collection_date DESC, d.created_at DESC LIMIT 1", nativeQuery = true)
    List<Object[]> findLastApprovedContribution(@Param("donorId") UUID donorId);
}
