package com.utsav.clubfund.donor;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.UUID;

public interface DonorRepository extends JpaRepository<Donor, UUID> {
    @Query(value = """
        SELECT d.* FROM donors d
        JOIN donor_festivals df ON df.donor_id = d.id
        WHERE df.festival_id = :festivalId AND d.status = :status
        ORDER BY d.name, d.id
        """, countQuery = """
        SELECT COUNT(*) FROM donors d
        JOIN donor_festivals df ON df.donor_id = d.id
        WHERE df.festival_id = :festivalId AND d.status = :status
        """, nativeQuery = true)
    Page<Donor> findAllByFestivalAndStatus(@Param("festivalId") UUID festivalId, @Param("status") String status, Pageable pageable);

    @Query(value = """
        SELECT d.* FROM donors d
        JOIN donor_festivals df ON df.donor_id = d.id
        WHERE df.festival_id = :festivalId AND d.status = 'ACTIVE'
          AND (d.name_normalized ILIKE '%' || lower(:query) || '%'
               OR d.name_normalized % lower(:query)
               OR lower(COALESCE(d.locality, '')) LIKE '%' || lower(:query) || '%'
               OR (:digits <> '' AND regexp_replace(COALESCE(d.phone, ''), '[^0-9]', '', 'g') LIKE '%' || :digits || '%'))
        ORDER BY similarity(d.name_normalized, lower(:query)) DESC, d.name
        LIMIT 10
        """, nativeQuery = true)
    List<Donor> search(@Param("festivalId") UUID festivalId, @Param("query") String query, @Param("digits") String digits);

    @Query(value = """
        SELECT d.* FROM donors d
        WHERE d.status = 'ACTIVE'
          AND NOT EXISTS (
              SELECT 1 FROM donor_festivals df
              WHERE df.donor_id = d.id AND df.festival_id = :festivalId
          )
          AND (d.name_normalized ILIKE '%' || lower(:query) || '%'
               OR d.name_normalized % lower(:query)
               OR lower(COALESCE(d.locality, '')) LIKE '%' || lower(:query) || '%'
               OR (:digits <> '' AND regexp_replace(COALESCE(d.phone, ''), '[^0-9]', '', 'g') LIKE '%' || :digits || '%'))
        ORDER BY similarity(d.name_normalized, lower(:query)) DESC, d.name
        LIMIT 10
        """, nativeQuery = true)
    List<Donor> searchUnlinked(@Param("festivalId") UUID festivalId, @Param("query") String query, @Param("digits") String digits);

    @Query(value = """
        SELECT EXISTS (
            SELECT 1 FROM donor_festivals
            WHERE donor_id = :donorId AND festival_id = :festivalId
        )
        """, nativeQuery = true)
    boolean existsInFestival(@Param("donorId") UUID donorId, @Param("festivalId") UUID festivalId);
}
