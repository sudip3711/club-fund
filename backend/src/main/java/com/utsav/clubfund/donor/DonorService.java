package com.utsav.clubfund.donor;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.common.Money;
import com.utsav.clubfund.festival.FestivalRepository;
import com.utsav.clubfund.user.PhoneNumbers;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.Locale;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class DonorService {
    private final DonorRepository donors;
    private final FestivalRepository festivals;
    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final IdempotencyService idempotency;
    private final Map<UUID, Deque<Instant>> searchAttempts = new ConcurrentHashMap<>();

    public DonorService(DonorRepository donors, FestivalRepository festivals, JdbcTemplate jdbc, AuditService audit, IdempotencyService idempotency) {
        this.donors = donors; this.festivals = festivals; this.jdbc = jdbc; this.audit = audit; this.idempotency = idempotency;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public DonorDtos.DonorPageResponse list(@NonNull UUID festivalId, int pageNumber, int pageSize) {
        if (pageNumber < 0) throw ApiException.badRequest("Donor page cannot be negative.");
        if (pageSize < 1 || pageSize > 100) throw ApiException.badRequest("Donor page size must be between 1 and 100.");
        requireFestival(festivalId);
        Page<Donor> donorPage = donors.findAllByFestivalAndStatus(festivalId, "ACTIVE", PageRequest.of(pageNumber, pageSize));
        List<Donor> activeDonors = donorPage.getContent();
        if (activeDonors.isEmpty()) return new DonorDtos.DonorPageResponse(List.of(), pageNumber, pageSize, donorPage.getTotalElements(), donorPage.getTotalPages());
        String placeholders = String.join(",", activeDonors.stream().map(ignored -> "?").toList());
        Object[] donorIds = activeDonors.stream().map(donor -> donor.getId()).toArray();
        Map<UUID, ContributionSummary> latestContributions = new HashMap<>();
        String latestContributionSql = Objects.requireNonNull("""
            SELECT DISTINCT ON (owner.id) owner.id, EXTRACT(YEAR FROM donation.collection_date)::int, donation.amount
            FROM donors owner
            JOIN donors historical ON historical.id = owner.id OR historical.merged_into_id = owner.id
            JOIN donations donation ON donation.donor_id = historical.id
            WHERE owner.status = 'ACTIVE' AND donation.status = 'APPROVED' AND donation.reversed_at IS NULL
              AND owner.id IN (%s) AND donation.festival_id = ?
            ORDER BY owner.id, donation.collection_date DESC, donation.created_at DESC, donation.id DESC
            """.formatted(placeholders));
        Object[] latestContributionArgs = java.util.Arrays.copyOf(donorIds, donorIds.length + 1);
        latestContributionArgs[donorIds.length] = festivalId;
        jdbc.query(latestContributionSql, rs -> {
                latestContributions.put(
                    rs.getObject(1, UUID.class),
                    new ContributionSummary(rs.getInt(2), rs.getBigDecimal(3)));
            }, latestContributionArgs);

        List<DonorDtos.DonorResponse> items = activeDonors.stream()
            .map(donor -> response(donor, latestContributions.get(donor.getId())))
            .toList();
        return new DonorDtos.DonorPageResponse(items, donorPage.getNumber(), donorPage.getSize(),
            donorPage.getTotalElements(), donorPage.getTotalPages());
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public DonorDtos.DonorResponse get(@NonNull UUID festivalId, @NonNull UUID donorId) {
        requireFestival(festivalId);
        requireDonorInFestival(festivalId, donorId);
        Donor donor = donors.findById(donorId).filter(value -> "ACTIVE".equals(value.getStatus()))
            .orElseThrow(() -> ApiException.notFound("Donor not found."));
        return response(donor, festivalId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public List<DonorDtos.DonorResponse> search(@NonNull UUID festivalId, @NonNull UUID actorId, String input) {
        requireFestival(festivalId);
        if (input == null || input.trim().length() < 2) return List.of();
        String query = Donor.normalizeName(input);
        String digits = input.trim().replaceAll("\\D", "");
        if (query.length() < 2 && digits.length() < 2) return List.of();
        checkSearchRate(actorId);
        return donors.search(festivalId, query, digits).stream().map(donor -> response(donor, festivalId)).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_CREATE')")
    public List<DonorDtos.DonorResponse> searchUnlinked(@NonNull UUID festivalId, @NonNull UUID actorId, String input) {
        requireFestival(festivalId);
        if (input == null || input.trim().length() < 2) return List.of();
        String query = Donor.normalizeName(input);
        String digits = input.trim().replaceAll("\\D", "");
        if (query.length() < 2 && digits.length() < 2) return List.of();
        checkSearchRate(actorId);
        return donors.searchUnlinked(festivalId, query, digits).stream()
            .map(donor -> response(donor, festivalId))
            .toList();
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONOR_CREATE')")
    public DonorDtos.DonorResponse linkToFestival(@NonNull UUID festivalId, @NonNull UUID donorId, @NonNull UUID actorId) {
        requireFestival(festivalId);
        Donor donor = donors.findById(donorId).filter(value -> "ACTIVE".equals(value.getStatus()))
            .orElseThrow(() -> ApiException.notFound("Donor not found."));
        int linked = jdbc.update("""
            INSERT INTO donor_festivals(festival_id, donor_id)
            VALUES (?, ?)
            ON CONFLICT DO NOTHING
            """, festivalId, donorId);
        if (linked > 0) {
            audit.record(actorId, "DONOR_LINKED_TO_FESTIVAL", "DONOR", donorId, null,
                Map.of("festivalId", festivalId), null, false);
        }
        return response(donor, festivalId);
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONOR_CREATE')")
    public DonorDtos.DonorResponse create(@NonNull UUID festivalId, @NonNull UUID actorId, DonorDtos.CreateRequest request, String key) {
        requireFestival(festivalId);
        String name = request.name().trim().replaceAll("\\s+", " ");
        if (name.isBlank()) throw ApiException.badRequest("Enter the donor's name.");
        String normalizedName = normalizeName(name);
        String phone = blankToNull(request.phone());
        String digits = phone == null ? "" : phone.replaceAll("\\D", "");
        String canonical = "donor:" + festivalId + ":" + name + ":" + digits + ":" + blankToNull(request.locality()) + ":" + blankToNull(request.notes()) + ":" + request.confirmSimilarMatch();
        var replay = idempotency.claim(actorId, key, canonical, "donor");
        if (replay.isPresent()) {
            Donor existing = donors.findById(Objects.requireNonNull(replay.get())).orElseThrow(() -> ApiException.notFound("Donor not found."));
            linkDonorToFestival(festivalId, existing.getId());
            return response(existing, festivalId);
        }
        List<String> matches = jdbc.query("""
            SELECT d.name FROM donors d
            WHERE d.status = 'ACTIVE'
              AND ((? <> '' AND regexp_replace(COALESCE(d.phone, ''), '[^0-9]', '', 'g') = ?)
                OR similarity(d.name_normalized, ?) > 0.56)
            ORDER BY d.name LIMIT 5
            """, (rs, row) -> rs.getString(1), digits, digits, normalizedName);
        if (!matches.isEmpty() && !request.confirmSimilarMatch()) {
            throw ApiException.conflict("Possible duplicate donor: " + String.join(", ", matches) + ". Link an existing shared donor to this festival, or confirm that this is a different person.");
        }
        Donor donor = new Donor(UUID.randomUUID(), name, phone, blankToNull(request.locality()), blankToNull(request.notes()), actorId);
        donors.saveAndFlush(donor);
        linkDonorToFestival(festivalId, donor.getId());
        audit.record(actorId, "DONOR_CREATED", "DONOR", donor.getId(), null,
            Map.of("festivalId", festivalId, "name", name, "locality", blankToNull(request.locality()) == null ? "" : request.locality().trim()), null, false);
        idempotency.complete(actorId, key, donor.getId());
        return response(donor, festivalId);
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONOR_EDIT_DETAILS')")
    public DonorDtos.DonorResponse updateContact(@NonNull UUID festivalId, @NonNull UUID actorId, @NonNull UUID donorId, DonorDtos.ContactUpdateRequest request) {
        requireDonorInFestival(festivalId, donorId);
        Donor donor = donors.findById(donorId).orElseThrow(() -> ApiException.notFound("Donor not found."));
        String oldPhone = donor.getPhone();
        String oldLocality = donor.getLocality();
        String oldNotes = donor.getNotes();
        donor.updateContact(blankToNull(request.phone()), blankToNull(request.locality()), blankToNull(request.notes()), actorId);
        donors.saveAndFlush(donor);
        audit.record(actorId, "DONOR_CONTACT_UPDATED", "DONOR", donorId,
            Map.of("phone", oldPhone == null ? "" : PhoneNumbers.mask(oldPhone), "locality", oldLocality == null ? "" : oldLocality,
                "notes", oldNotes == null ? "" : oldNotes),
            Map.of("phone", donor.getPhone() == null ? "" : PhoneNumbers.mask(donor.getPhone()),
                "locality", donor.getLocality() == null ? "" : donor.getLocality(), "notes", donor.getNotes() == null ? "" : donor.getNotes()), null, false);
        return response(donor, festivalId);
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONOR_RENAME')")
    public DonorDtos.DonorResponse rename(@NonNull UUID festivalId, @NonNull UUID actorId, @NonNull UUID donorId,
                                         DonorDtos.RenameRequest request, String key) {
        requireDonorInFestival(festivalId, donorId);
        String name = request.name().trim().replaceAll("\\s+", " ");
        String reason = request.reason().trim();
        if (name.isBlank()) throw ApiException.badRequest("Enter the donor's name.");
        if (reason.isBlank()) throw ApiException.badRequest("Add a reason for renaming this donor.");
        var replay = idempotency.claim(actorId, key, "donor-rename:" + festivalId + ":" + donorId + ":" + normalizeName(name) + ":" + reason, "donor-rename");
        if (replay.isPresent()) return donors.findById(Objects.requireNonNull(replay.get())).map(donor -> response(donor, festivalId))
            .orElseThrow(() -> ApiException.notFound("Donor not found."));
        Donor donor = donors.findById(donorId).filter(value -> "ACTIVE".equals(value.getStatus()))
            .orElseThrow(() -> ApiException.notFound("Donor not found."));
        String previousName = donor.getName();
        donor.rename(name, actorId);
        donors.saveAndFlush(donor);
        audit.record(actorId, "DONOR_RENAMED", "DONOR", donorId,
            Map.of("name", previousName), Map.of("name", name), reason, false);
        idempotency.complete(actorId, key, donorId);
        return response(donor, festivalId);
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONOR_MERGE')")
    public DonorDtos.DonorResponse merge(@NonNull UUID festivalId, @NonNull UUID actorId, DonorDtos.MergeRequest request, String key) {
        requireFestival(festivalId);
        UUID sourceId = Objects.requireNonNull(request.sourceDonorId());
        UUID targetId = Objects.requireNonNull(request.targetDonorId());
        if (sourceId.equals(targetId)) throw ApiException.badRequest("Choose two different donor records.");
        requireDonorInFestival(festivalId, sourceId);
        requireDonorInFestival(festivalId, targetId);
        String reason = request.reason().trim();
        if (reason.isBlank()) throw ApiException.badRequest("Enter a reason for merging these donor records.");
        String canonical = "donor-merge:" + festivalId + ":" + sourceId + ":" + targetId + ":" + reason;
        var replay = idempotency.claim(actorId, key, canonical, "donor-merge");
        if (replay.isPresent()) return donors.findById(Objects.requireNonNull(replay.get())).map(donor -> response(donor, festivalId))
            .orElseThrow(() -> ApiException.notFound("The merged donor record was not found."));

        List<DonorState> locked = jdbc.query("SELECT id, status, name FROM donors WHERE id IN (?, ?) ORDER BY id FOR UPDATE",
            (rs, row) -> new DonorState(rs.getObject("id", UUID.class), rs.getString("status"), rs.getString("name")), sourceId, targetId);
        Map<UUID, DonorState> states = new HashMap<>();
        for (DonorState state : locked) states.put(state.id(), state);
        DonorState source = states.get(sourceId);
        DonorState target = states.get(targetId);
        if (source == null || target == null) throw ApiException.notFound("One of the donor records was not found.");
        if (!"ACTIVE".equals(source.status()) || !"ACTIVE".equals(target.status())) {
            throw ApiException.conflict("Both donor records must be active before they can be merged.");
        }

        jdbc.update("""
            INSERT INTO donor_festivals(festival_id, donor_id)
            SELECT festival_id, ? FROM donor_festivals WHERE donor_id = ?
            ON CONFLICT DO NOTHING
            """, targetId, sourceId);

        List<SourceCommitment> sourceCommitments = jdbc.query("""
            SELECT c.id, c.festival_id, c.expected_amount, c.status, f.status AS festival_status
            FROM contribution_commitments c JOIN festivals f ON f.id = c.festival_id
            WHERE c.donor_id = ? ORDER BY c.festival_id, c.created_at, c.id FOR UPDATE OF c
            """, (rs, row) -> new SourceCommitment(rs.getObject("id", UUID.class), rs.getObject("festival_id", UUID.class),
            rs.getBigDecimal("expected_amount"), rs.getString("status"), rs.getString("festival_status")), sourceId);
        for (SourceCommitment sourceCommitment : sourceCommitments) {
            if (!"ACTIVE".equals(sourceCommitment.status())
                || !Set.of("ACTIVE", "PLANNING").contains(sourceCommitment.festivalStatus())) continue;
            List<TargetCommitment> targetCommitments = jdbc.query(
                "SELECT id, expected_amount FROM contribution_commitments WHERE festival_id = ? AND donor_id = ? AND status = 'ACTIVE' FOR UPDATE",
                (rs, row) -> new TargetCommitment(rs.getObject("id", UUID.class), rs.getBigDecimal("expected_amount")),
                sourceCommitment.festivalId(), targetId);
            if (!targetCommitments.isEmpty()) {
                TargetCommitment targetCommitment = targetCommitments.getFirst();
                BigDecimal combined = targetCommitment.expectedAmount().add(sourceCommitment.expectedAmount());
                jdbc.update("UPDATE contribution_commitments SET expected_amount = ?, updated_by = ?, updated_at = now(), version = version + 1 WHERE id = ?",
                    combined, actorId, targetCommitment.id());
                audit.record(actorId, "COMMITMENT_REVISED_BY_DONOR_MERGE", "COMMITMENT", targetCommitment.id(),
                    Map.of("expectedAmount", Money.string(targetCommitment.expectedAmount())),
                    Map.of("expectedAmount", Money.string(combined), "mergedDonorId", sourceId), reason, false);
            } else {
                UUID combinedId = UUID.randomUUID();
                jdbc.update("""
                    INSERT INTO contribution_commitments(id, festival_id, donor_id, expected_amount, status, created_by, updated_by)
                    VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)
                    """, combinedId, sourceCommitment.festivalId(), targetId, sourceCommitment.expectedAmount(), actorId, actorId);
                audit.record(actorId, "COMMITMENT_CREATED_BY_DONOR_MERGE", "COMMITMENT", combinedId, null,
                    Map.of("festivalId", sourceCommitment.festivalId(), "donorId", targetId,
                        "expectedAmount", Money.string(sourceCommitment.expectedAmount()), "mergedDonorId", sourceId), reason, false);
            }
            jdbc.update("UPDATE contribution_commitments SET status = 'CANCELLED', updated_by = ?, updated_at = now(), version = version + 1 WHERE id = ? AND status = 'ACTIVE'",
                actorId, sourceCommitment.id());
        }
        jdbc.update("UPDATE donors SET merged_into_id = ?, updated_by = ?, updated_at = now(), version = version + 1 WHERE merged_into_id = ? AND status = 'MERGED'",
            targetId, actorId, sourceId);
        jdbc.update("UPDATE donors SET status = 'MERGED', merged_into_id = ?, updated_by = ?, updated_at = now(), version = version + 1 WHERE id = ? AND status = 'ACTIVE'",
            targetId, actorId, sourceId);
        jdbc.update("INSERT INTO donor_merge_history(id, source_donor_id, surviving_donor_id, actor_id, reason) VALUES (?, ?, ?, ?, ?)",
            UUID.randomUUID(), sourceId, targetId, actorId, reason);
        audit.record(actorId, "DONOR_MERGED", "DONOR", sourceId,
            Map.of("status", source.status(), "name", source.name()),
            Map.of("status", "MERGED", "mergedIntoId", targetId, "targetName", target.name()), reason, false);
        idempotency.complete(actorId, key, targetId);
        Donor retained = donors.findById(targetId).orElseThrow(() -> ApiException.notFound("The target donor was not found."));
        return response(retained, festivalId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_VIEW_FULL')")
    public List<DonorDtos.HistoryEntry> history(@NonNull UUID festivalId, @NonNull UUID donorId) {
        requireDonorInFestival(festivalId, donorId);
        return jdbc.query("""
            SELECT donation.id, COALESCE(donation.receipt_number, donation.entry_number), f.name, f.year, donation.amount::text, donation.method, donation.status,
                   u.full_name, donation.collection_date, donation.created_at
            FROM donors owner
            JOIN donors historical ON historical.id = owner.id OR historical.merged_into_id = owner.id
            JOIN donations donation ON donation.donor_id = historical.id
            JOIN festivals f ON f.id = donation.festival_id JOIN users u ON u.id = donation.collected_by
            WHERE owner.id = ? AND donation.festival_id = ? ORDER BY donation.created_at DESC LIMIT 300
            """, (rs, rowNum) -> new DonorDtos.HistoryEntry(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                rs.getInt(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getObject(9, java.time.LocalDate.class),
                rs.getObject(10, java.time.OffsetDateTime.class)), donorId, festivalId);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_VIEW_FULL')")
    public DonorDtos.DonorSummary summary(@NonNull UUID festivalId, @NonNull UUID donorId) {
        requireDonorInFestival(festivalId, donorId);
        BigDecimal lifetime = Objects.requireNonNullElse(jdbc.queryForObject("""
            SELECT COALESCE(SUM(donation.amount), 0)
            FROM donors owner
            JOIN donors historical ON historical.id = owner.id OR historical.merged_into_id = owner.id
            JOIN donations donation ON donation.donor_id = historical.id
            WHERE owner.id = ? AND donation.festival_id = ? AND donation.status = 'APPROVED' AND donation.reversed_at IS NULL
            """, BigDecimal.class, donorId, festivalId), BigDecimal.ZERO);
        List<DonorDtos.DonorYearSummary> years = jdbc.query("""
            SELECT EXTRACT(YEAR FROM donation.collection_date)::int AS year,
                   COALESCE(SUM(donation.amount), 0)::text AS approved_total, COUNT(*) AS donation_count
            FROM donors owner
            JOIN donors historical ON historical.id = owner.id OR historical.merged_into_id = owner.id
            JOIN donations donation ON donation.donor_id = historical.id
            WHERE owner.id = ? AND donation.festival_id = ? AND donation.status = 'APPROVED' AND donation.reversed_at IS NULL
            GROUP BY EXTRACT(YEAR FROM donation.collection_date)::int ORDER BY year DESC
            """, (rs, row) -> new DonorDtos.DonorYearSummary(rs.getInt("year"), rs.getString("approved_total"), rs.getLong("donation_count")), donorId, festivalId);
        return new DonorDtos.DonorSummary(Money.string(lifetime), years);
    }

    private DonorDtos.DonorResponse response(Donor donor, UUID festivalId) {
        ContributionSummary contribution = null;
        List<Object[]> history = jdbc.query("""
            SELECT EXTRACT(YEAR FROM donation.collection_date)::int, donation.amount
            FROM donors owner
            JOIN donors historical ON historical.id = owner.id OR historical.merged_into_id = owner.id
            JOIN donations donation ON donation.donor_id = historical.id
            WHERE owner.id = ? AND owner.status = 'ACTIVE' AND donation.festival_id = ?
              AND donation.status = 'APPROVED' AND donation.reversed_at IS NULL
            ORDER BY donation.collection_date DESC, donation.created_at DESC LIMIT 1
            """, (rs, row) -> new Object[]{rs.getInt(1), rs.getBigDecimal(2)}, donor.getId(), festivalId);
        if (!history.isEmpty()) {
            contribution = new ContributionSummary((Integer) history.getFirst()[0], (BigDecimal) history.getFirst()[1]);
        }
        return response(donor, contribution);
    }

    private DonorDtos.DonorResponse response(Donor donor, ContributionSummary contribution) {
        String maskedPhone = donor.getPhone() == null ? null : PhoneNumbers.mask(donor.getPhone());
        return new DonorDtos.DonorResponse(donor.getId(), donor.getName(), maskedPhone, donor.getLocality(),
            contribution == null ? null : contribution.year(),
            contribution == null ? null : Money.string(contribution.amount()));
    }

    private void requireFestival(UUID festivalId) {
        festivals.findById(festivalId).orElseThrow(() -> ApiException.notFound("Festival not found."));
    }

    private void requireDonorInFestival(UUID festivalId, UUID donorId) {
        requireFestival(festivalId);
        Donor donor = donors.findById(donorId).filter(value -> "ACTIVE".equals(value.getStatus()))
            .orElseThrow(() -> ApiException.notFound("Donor not found."));
        if (!donors.existsInFestival(donor.getId(), festivalId)) throw ApiException.notFound("Donor not found in this festival.");
    }

    private void linkDonorToFestival(UUID festivalId, UUID donorId) {
        jdbc.update("""
            INSERT INTO donor_festivals(festival_id, donor_id)
            VALUES (?, ?)
            ON CONFLICT DO NOTHING
            """, festivalId, donorId);
    }

    private record ContributionSummary(Integer year, BigDecimal amount) { }
    private record DonorState(UUID id, String status, String name) { }
    private record SourceCommitment(UUID id, UUID festivalId, BigDecimal expectedAmount, String status, String festivalStatus) { }
    private record TargetCommitment(UUID id, BigDecimal expectedAmount) { }

    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
    private String normalizeName(String value) {
        return value.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ").replaceAll("[\\p{Punct}]", "");
    }

    private void checkSearchRate(UUID actorId) {
        Instant now = Instant.now();
        Instant cutoff = now.minusSeconds(60);
        Deque<Instant> attempts = searchAttempts.computeIfAbsent(actorId, ignored -> new ArrayDeque<>());
        synchronized (attempts) {
            while (!attempts.isEmpty() && attempts.peekFirst().isBefore(cutoff)) attempts.removeFirst();
            if (attempts.size() >= 120) throw ApiException.tooManyRequests("You have searched donors too often. Wait a minute and try again.");
            attempts.addLast(now);
        }
    }
}
