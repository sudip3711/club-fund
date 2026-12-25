package com.utsav.clubfund.festival;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.common.Money;
import com.utsav.clubfund.donation.Commitment;
import com.utsav.clubfund.donation.CommitmentRepository;
import com.utsav.clubfund.donation.Donation;
import com.utsav.clubfund.donation.DonationRepository;
import com.utsav.clubfund.donation.DonationDtos;
import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class FestivalService {
    private static final ZoneId CLUB_TIME_ZONE = ZoneId.of("Asia/Kolkata");
    private final FestivalRepository festivals;
    private final DonationRepository donations;
    private final CommitmentRepository commitments;
    private final JdbcTemplate jdbc;
    private final UserAccountRepository users;
    private final AuditService audit;
    private final IdempotencyService idempotency;

    public FestivalService(FestivalRepository festivals, DonationRepository donations, CommitmentRepository commitments,
                           JdbcTemplate jdbc, UserAccountRepository users, AuditService audit, IdempotencyService idempotency) {
        this.festivals = festivals; this.donations = donations; this.commitments = commitments; this.jdbc = jdbc;
        this.users = users; this.audit = audit; this.idempotency = idempotency;
    }

    @Transactional(readOnly = true)
    public List<FestivalDtos.FestivalResponse> list(@NonNull UUID actorId) {
        if (hasClubAccess(actorId)) return festivals.findAllByOrderByYearDescNameAsc().stream().map(this::response).toList();
        return jdbc.query("""
            SELECT f.id, f.name, f.year, f.start_date, f.end_date, f.status
            FROM festivals f JOIN festival_user_roles fur ON fur.festival_id = f.id
            WHERE fur.user_id = ? AND fur.revoked_at IS NULL
            ORDER BY f.year DESC, f.name ASC
            """, (rs, rowNum) -> new FestivalDtos.FestivalResponse(rs.getObject("id", UUID.class),
                rs.getString("name"), rs.getInt("year"), rs.getObject("start_date", LocalDate.class),
                rs.getObject("end_date", LocalDate.class), rs.getString("status")), actorId);
    }

    @Transactional
    @PreAuthorize("hasAuthority('FESTIVAL_MANAGE')")
    public FestivalDtos.FestivalResponse create(@NonNull UUID actorId, FestivalDtos.CreateFestivalRequest request, String key) {
        if (request.endDate().isBefore(request.startDate())) throw ApiException.badRequest("The end date must be on or after the start date.");
        String canonical = request.name().trim() + "|" + request.year() + "|" + request.startDate() + "|" + request.endDate();
        var replay = idempotency.claim(actorId, key, "festival:" + canonical, "festival");
        if (replay.isPresent()) return festivals.findById(Objects.requireNonNull(replay.get())).map(this::response).orElseThrow(() -> ApiException.notFound("Festival not found."));
        Festival festival = new Festival(UUID.randomUUID(), request.name().trim(), request.year(), request.startDate(), request.endDate(), actorId);
        try { festivals.saveAndFlush(festival); }
        catch (org.springframework.dao.DataIntegrityViolationException exception) { throw ApiException.conflict("A festival with this name and year already exists."); }
        audit.record(actorId, "FESTIVAL_CREATED", "FESTIVAL", festival.getId(), null, Map.of("name", festival.getName(), "year", festival.getYear(), "status", festival.getStatus()), null, false);
        idempotency.complete(actorId, key, festival.getId());
        return response(festival);
    }

    @Transactional(readOnly = true)
    public FestivalDtos.DashboardResponse dashboard(@NonNull UUID festivalId, @NonNull UUID actorId) {
        requireFestivalAccess(actorId, festivalId);
        var permissions = users.findPermissionCodesForFestival(actorId, festivalId);
        boolean allRecords = permissions.contains("DONATION_VIEW_ALL");
        BigDecimal approved = allRecords ? donations.sumApproved(festivalId) : donations.sumApprovedByCollector(festivalId, actorId);
        long pending = allRecords ? donations.countByFestivalIdAndStatus(festivalId, "PENDING") : donations.countByFestivalIdAndCollectedByAndStatus(festivalId, actorId, "PENDING");
        long approvedCount = allRecords ? donations.countByFestivalIdAndStatus(festivalId, "APPROVED") : donations.countByFestivalIdAndCollectedByAndStatus(festivalId, actorId, "APPROVED");
        List<Donation> recent = allRecords ? donations.findTop5ByFestivalIdOrderByCreatedAtDesc(festivalId) : donations.findTop5ByFestivalIdAndCollectedByOrderByCreatedAtDesc(festivalId, actorId);
        List<DonationDtos.DonationResponse> mapped = recent.stream().map(donation -> DonationDtos.response(donation, displayName(donation.getCollectedBy()))).toList();
        BigDecimal donationsReceived = donations.sumApproved(festivalId);
        BigDecimal expenseEntries = sumWorkflow(festivalId, "category = 'EXPENSE'");
        BigDecimal vendorPayments = sumWorkflow(festivalId, "category = 'PAYMENT'");
        BigDecimal refunds = sumWorkflow(festivalId, "category = 'FUNDS' AND details->>'formType' IN ('refunds', 'refund')");
        BigDecimal otherCredits = sumWorkflow(festivalId, "category = 'FUNDS' AND details->>'formType' IN ('opening', 'other')");
        BigDecimal totalExpenses = expenseEntries.add(vendorPayments).add(refunds);
        BigDecimal availableBalance = donationsReceived.add(otherCredits).subtract(totalExpenses);
        return new FestivalDtos.DashboardResponse(Money.string(approved), pending, approvedCount, mapped,
            weeklyCollections(festivalId, actorId, allRecords), Money.string(availableBalance), Money.string(totalExpenses));
    }

    private BigDecimal sumWorkflow(UUID festivalId, String condition) {
        return Objects.requireNonNullElse(jdbc.queryForObject(
            "SELECT COALESCE(SUM(amount), 0) FROM workflow_requests WHERE festival_id = ? AND status = 'APPROVED' AND " + condition,
            BigDecimal.class, festivalId), BigDecimal.ZERO);
    }

    private FestivalDtos.WeeklyCollections weeklyCollections(UUID festivalId, UUID actorId, boolean allRecords) {
        LocalDate today = LocalDate.now(CLUB_TIME_ZONE);
        LocalDate weekStart = today.with(DayOfWeek.MONDAY);
        LocalDate weekEnd = weekStart.plusDays(6);
        String sql = """
            SELECT collection_date, COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS entries
            FROM donations
            WHERE festival_id = ? AND status = 'APPROVED' AND reversed_at IS NULL
              AND collection_date BETWEEN ? AND ?
            """ + (allRecords ? "" : " AND collected_by = ?") + " GROUP BY collection_date ORDER BY collection_date";
        List<Object> parameters = new ArrayList<>(List.of(festivalId, Date.valueOf(weekStart), Date.valueOf(weekEnd)));
        if (!allRecords) parameters.add(actorId);
        Map<LocalDate, FestivalDtos.DailyCollection> byDate = new HashMap<>();
        BigDecimal total = BigDecimal.ZERO;
        List<Object[]> aggregates = jdbc.query(sql, (rs, rowNum) -> new Object[]{
            rs.getDate("collection_date").toLocalDate(), rs.getBigDecimal("amount"), rs.getLong("entries")
        }, parameters.toArray());
        for (Object[] aggregate : aggregates) {
            LocalDate date = (LocalDate) aggregate[0];
            BigDecimal amount = (BigDecimal) aggregate[1];
            long entries = (long) aggregate[2];
            byDate.put(date, new FestivalDtos.DailyCollection(date, Money.string(amount), entries));
            total = total.add(amount);
        }
        List<FestivalDtos.DailyCollection> days = weekStart.datesUntil(weekEnd.plusDays(1))
            .map(date -> byDate.getOrDefault(date, new FestivalDtos.DailyCollection(date, "0", 0)))
            .toList();
        return new FestivalDtos.WeeklyCollections(weekStart, weekEnd, today, Money.string(total), days);
    }

    @Transactional(readOnly = true)
    public FestivalDtos.CommitmentSummary commitment(@NonNull UUID actorId, @NonNull UUID festivalId, @NonNull UUID donorId) {
        requireFestivalAccess(actorId, festivalId);
        Commitment commitment = commitments.findByFestivalIdAndDonorIdAndStatus(festivalId, donorId, "ACTIVE")
            .orElseThrow(() -> ApiException.notFound("No active commitment for this donor in this festival."));
        BigDecimal approved = Objects.requireNonNullElse(jdbc.queryForObject("""
            SELECT COALESCE(SUM(amount), 0) FROM donations
            WHERE festival_id = ? AND donor_id IN (SELECT id FROM donors WHERE id = ? OR merged_into_id = ?)
              AND commitment_id IS NOT NULL AND status = 'APPROVED' AND reversed_at IS NULL
            """, BigDecimal.class, festivalId, donorId, donorId), BigDecimal.ZERO);
        BigDecimal pending = Objects.requireNonNullElse(jdbc.queryForObject("""
            SELECT COALESCE(SUM(amount), 0) FROM donations
            WHERE festival_id = ? AND donor_id IN (SELECT id FROM donors WHERE id = ? OR merged_into_id = ?)
              AND commitment_id IS NOT NULL AND status = 'PENDING'
            """, BigDecimal.class, festivalId, donorId, donorId), BigDecimal.ZERO);
        BigDecimal remaining = commitment.getExpectedAmount().subtract(approved).max(BigDecimal.ZERO);
        BigDecimal remainingIfPendingApproved = remaining.subtract(pending).max(BigDecimal.ZERO);
        BigDecimal excess = approved.subtract(commitment.getExpectedAmount()).max(BigDecimal.ZERO);
        String status = excess.signum() > 0 ? "OVERPAID" : approved.signum() == 0 ? "NOT_PAID" : remaining.signum() == 0 ? "FULLY_PAID" : "PARTIALLY_PAID";
        return new FestivalDtos.CommitmentSummary(commitment.getId(), Money.string(commitment.getExpectedAmount()), Money.string(approved), Money.string(pending), Money.string(remaining), Money.string(remainingIfPendingApproved), Money.string(excess), status);
    }

    private FestivalDtos.FestivalResponse response(Festival festival) {
        return new FestivalDtos.FestivalResponse(festival.getId(), festival.getName(), festival.getYear(), festival.getStartDate(), festival.getEndDate(), festival.getStatus());
    }

    private void requireFestivalAccess(UUID actorId, UUID festivalId) {
        if (festivals.findById(festivalId).isEmpty()) throw ApiException.notFound("Festival not found.");
        if (!hasClubAccess(actorId) && !users.hasAccessibleFestival(actorId, festivalId)) throw ApiException.notFound("Festival not found.");
    }

    private boolean hasClubAccess(UUID actorId) {
        List<String> clubRoles = users.findRoleCodes(actorId);
        return clubRoles.contains("SUPER_ADMIN") || clubRoles.contains("COMMITTEE");
    }

    private String displayName(@NonNull UUID userId) { return users.findById(userId).map(user -> user.getFullName()).orElse("Former member"); }
}
