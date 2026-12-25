package com.utsav.clubfund.donation;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.common.Money;
import com.utsav.clubfund.donor.DonorRepository;
import com.utsav.clubfund.festival.Festival;
import com.utsav.clubfund.festival.FestivalRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class CommitmentService {
    private final CommitmentRepository commitments;
    private final DonorRepository donors;
    private final FestivalRepository festivals;
    private final IdempotencyService idempotency;
    private final AuditService audit;
    private final JdbcTemplate jdbc;

    public CommitmentService(CommitmentRepository commitments, DonorRepository donors, FestivalRepository festivals,
                             IdempotencyService idempotency, AuditService audit, JdbcTemplate jdbc) {
        this.commitments = commitments; this.donors = donors; this.festivals = festivals; this.idempotency = idempotency; this.audit = audit; this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public java.util.List<CommitmentDtos.CommitmentListItem> list(@NonNull UUID festivalId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
        return jdbc.query("""
            SELECT c.id, d.id AS donor_id, d.name, c.expected_amount,
                   COALESCE(SUM(x.amount) FILTER (WHERE x.status = 'APPROVED' AND x.reversed_at IS NULL), 0) AS approved_amount,
                   COALESCE(SUM(x.amount) FILTER (WHERE x.status = 'PENDING'), 0) AS pending_amount
            FROM contribution_commitments c JOIN donors d ON d.id = c.donor_id
            LEFT JOIN donors historical ON historical.id = d.id OR historical.merged_into_id = d.id
            LEFT JOIN donations x ON x.donor_id = historical.id AND x.festival_id = c.festival_id AND x.commitment_id IS NOT NULL
            WHERE c.festival_id = ? AND c.status = 'ACTIVE' AND d.status = 'ACTIVE'
            GROUP BY c.id, d.id, d.name ORDER BY d.name
            """, (rs, rowNum) -> {
                java.math.BigDecimal expected = rs.getBigDecimal("expected_amount");
                java.math.BigDecimal approved = rs.getBigDecimal("approved_amount");
                java.math.BigDecimal pending = rs.getBigDecimal("pending_amount");
                java.math.BigDecimal remaining = expected.subtract(approved).max(BigDecimal.ZERO);
                java.math.BigDecimal remainingIfPendingApproved = expected.subtract(approved).subtract(pending).max(BigDecimal.ZERO);
                java.math.BigDecimal excess = approved.subtract(expected).max(BigDecimal.ZERO);
                String status = excess.signum() > 0 ? "OVERPAID" : approved.signum() == 0 ? "NOT_PAID" : remaining.signum() == 0 ? "FULLY_PAID" : "PARTIALLY_PAID";
                return new CommitmentDtos.CommitmentListItem(rs.getObject("id", UUID.class), rs.getObject("donor_id", UUID.class),
                    rs.getString("name"), Money.string(expected), Money.string(approved), Money.string(pending),
                    Money.string(remaining), Money.string(remainingIfPendingApproved), Money.string(excess), status);
            }, festivalId);
    }

    @Transactional
    @PreAuthorize("hasAuthority('COMMITMENT_MANAGE')")
    public CommitmentDtos.CommitmentResponse create(@NonNull UUID festivalId, @NonNull UUID actorId, CommitmentDtos.CreateRequest request, String key) {
        Festival festival = festivals.findById(festivalId).orElseThrow(() -> ApiException.notFound("Festival not found."));
        if ("CLOSED".equals(festival.getStatus()) || "ARCHIVED".equals(festival.getStatus())) throw ApiException.conflict("Commitments cannot be changed after the festival closes.");
        var donor = donors.findById(request.donorId()).filter(found -> "ACTIVE".equals(found.getStatus())).orElseThrow(() -> ApiException.notFound("Donor not found."));
        if (!donors.existsInFestival(donor.getId(), festivalId)) throw ApiException.notFound("Donor not found in this festival.");
        BigDecimal amount = Money.positive(request.expectedAmount());
        String canonical = "commitment:" + festivalId + ":" + donor.getId() + ":" + Money.string(amount);
        var replay = idempotency.claim(actorId, key, canonical, "commitment");
        if (replay.isPresent()) return commitments.findById(Objects.requireNonNull(replay.get())).map(this::response).orElseThrow(() -> ApiException.notFound("Commitment not found."));
        if (commitments.findByFestivalIdAndDonorIdAndStatus(festivalId, donor.getId(), "ACTIVE").isPresent()) {
            throw ApiException.conflict("This donor already has a commitment for this festival. Revise the existing amount instead.");
        }
        Commitment commitment = new Commitment(UUID.randomUUID(), festivalId, donor.getId(), amount, actorId);
        try { commitments.saveAndFlush(commitment); }
        catch (DataIntegrityViolationException exception) { throw ApiException.conflict("This donor already has an active commitment for this festival."); }
        audit.record(actorId, "COMMITMENT_CREATED", "COMMITMENT", commitment.getId(), null,
            Map.of("festivalId", festivalId, "donorId", donor.getId(), "expectedAmount", Money.string(amount)), null, false);
        idempotency.complete(actorId, key, commitment.getId());
        return response(commitment);
    }

    @Transactional
    @PreAuthorize("hasAuthority('COMMITMENT_MANAGE')")
    public CommitmentDtos.CommitmentResponse revise(@NonNull UUID festivalId, @NonNull UUID commitmentId, @NonNull UUID actorId, String expectedAmount, String reason, String key) {
        BigDecimal amount = Money.positive(expectedAmount);
        if (reason == null || reason.isBlank()) throw ApiException.badRequest("Add a reason for changing the expected amount.");
        String canonical = "commitment-revise:" + festivalId + ":" + commitmentId + ":" + Money.string(amount) + ":" + reason.trim();
        var replay = idempotency.claim(actorId, key, canonical, "commitment-revision");
        if (replay.isPresent()) return commitments.findById(Objects.requireNonNull(replay.get())).map(this::response).orElseThrow(() -> ApiException.notFound("Commitment not found."));
        Commitment commitment = commitments.findById(commitmentId).filter(value -> value.getFestivalId().equals(festivalId))
            .orElseThrow(() -> ApiException.notFound("Commitment not found in this festival."));
        if (!"ACTIVE".equals(commitment.getStatus())) throw ApiException.conflict("A cancelled commitment cannot be revised.");
        String before = Money.string(commitment.getExpectedAmount());
        commitment.revise(amount, actorId);
        commitments.saveAndFlush(commitment);
        audit.record(actorId, "COMMITMENT_REVISED", "COMMITMENT", commitment.getId(), Map.of("expectedAmount", before),
            Map.of("expectedAmount", Money.string(amount)), reason.trim(), false);
        idempotency.complete(actorId, key, commitment.getId());
        return response(commitment);
    }

    private CommitmentDtos.CommitmentResponse response(Commitment commitment) {
        return new CommitmentDtos.CommitmentResponse(commitment.getId(), commitment.getFestivalId(), commitment.getDonorId(), Money.string(commitment.getExpectedAmount()), commitment.getStatus());
    }
}
