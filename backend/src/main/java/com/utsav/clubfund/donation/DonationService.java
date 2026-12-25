package com.utsav.clubfund.donation;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.common.Money;
import com.utsav.clubfund.notification.NotificationService;
import com.utsav.clubfund.donor.Donor;
import com.utsav.clubfund.donor.DonorRepository;
import com.utsav.clubfund.festival.Festival;
import com.utsav.clubfund.festival.FestivalRepository;
import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@Service
public class DonationService {
    private final DonationRepository donations;
    private final DonorRepository donors;
    private final FestivalRepository festivals;
    private final CommitmentRepository commitments;
    private final UserAccountRepository users;
    private final IdempotencyService idempotency;
    private final AuditService audit;
    private final NotificationService notifications;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public DonationService(DonationRepository donations, DonorRepository donors, FestivalRepository festivals,
                           CommitmentRepository commitments, UserAccountRepository users, IdempotencyService idempotency,
                           AuditService audit, NotificationService notifications, JdbcTemplate jdbc, ObjectMapper mapper) {
        this.donations = donations; this.donors = donors; this.festivals = festivals; this.commitments = commitments;
        this.users = users; this.idempotency = idempotency; this.audit = audit; this.notifications = notifications;
        this.jdbc = jdbc; this.mapper = mapper;
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONATION_CREATE')")
    public DonationDtos.DonationResponse create(@NonNull UUID festivalId, @NonNull UUID actorId, DonationDtos.CreateRequest request, String key) {
        Festival festival = festivals.findById(festivalId).orElseThrow(() -> ApiException.notFound("Festival not found."));
        Donor donor = donors.findById(request.donorId()).orElseThrow(() -> ApiException.notFound("Donor not found."));
        BigDecimal amount = Money.positive(request.amount());
        String method = request.method().trim().toUpperCase();
        if (!List.of("CASH", "UPI", "BANK_TRANSFER").contains(method)) throw ApiException.badRequest("Choose cash, UPI, or bank transfer.");
        String reference = blankToNull(request.onlineReference());
        if (!"CASH".equals(method) && reference == null) throw ApiException.badRequest("An online transaction reference is required.");
        if ("CASH".equals(method) && reference != null) throw ApiException.badRequest("Cash entries cannot have an online transaction reference.");
        if (reference != null && reference.length() > 160) throw ApiException.badRequest("The transaction reference is too long.");
        String normalizedReference = reference == null ? null : reference.replaceAll("\\s+", "").toLowerCase();
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Kolkata"));
        LocalDate collectionDate = Objects.requireNonNull(request.collectionDate());
        if (collectionDate.isAfter(today)) throw ApiException.badRequest("The collection date cannot be in the future.");
        int backdatingDays = Integer.parseInt(settingValue("backdatingDays", "7"));
        if (collectionDate.isBefore(today.minusDays(backdatingDays))) throw ApiException.badRequest("The collection date is outside the club's backdating limit.");
        boolean requiresOnlineVerification = !"CASH".equals(method) && amount.compareTo(verificationThreshold()) >= 0;
        String canonical = "donation:" + festivalId + ":" + donor.getId() + ":" + request.commitmentId() + ":" + Money.string(amount) + ":" + method + ":" + normalizedReference + ":" + collectionDate + ":" + blankToNull(request.note());
        var replay = idempotency.claim(actorId, key, canonical, "donation");
        if (replay.isPresent()) return donations.findByIdAndFestivalId(Objects.requireNonNull(replay.get()), festivalId).map(this::toResponse).orElseThrow(() -> ApiException.conflict("The saved operation is no longer available."));
        if (!"ACTIVE".equals(festival.getStatus())) throw ApiException.conflict("Collections are closed for this festival.");
        if (!"ACTIVE".equals(donor.getStatus())) throw ApiException.conflict("This donor is not active.");
        if (!donors.existsInFestival(donor.getId(), festivalId)) throw ApiException.notFound("Donor not found in this festival.");
        if (request.commitmentId() != null) commitments.findByIdAndFestivalIdAndDonorId(request.commitmentId(), festivalId, donor.getId())
            .filter(commitment -> "ACTIVE".equals(commitment.getStatus())).orElseThrow(() -> ApiException.notFound("Commitment not found for this donor and festival."));
        if (normalizedReference != null && donations.existsByOnlineReferenceNormalized(normalizedReference)) throw ApiException.conflict("This transaction reference is already recorded.");

        Donation donation = new Donation(UUID.randomUUID(), festivalId, donor.getId(), donor.getName(), request.commitmentId(), amount,
            method, reference, blankToNull(request.note()), collectionDate, requiresOnlineVerification, actorId);
        try { donations.saveAndFlush(donation); }
        catch (DataIntegrityViolationException exception) { throw ApiException.conflict("This transaction reference is already recorded or the request conflicts with a saved entry."); }
        audit.record(actorId, "DONATION_CREATED", "DONATION", donation.getId(), null,
            Map.of("festivalId", festivalId, "donorId", donor.getId(), "amount", Money.string(amount), "method", method,
                "collectionDate", collectionDate, "onlineVerificationRequired", requiresOnlineVerification, "status", "PENDING"), null, false);
        notifications.notifyPermission("DONATION_APPROVE", "DONATION", "Donation waiting for review",
            "A donation of ₹" + Money.string(amount) + " for " + donor.getName() + " is ready to review.", "/approvals");
        if (requiresOnlineVerification) {
            String details;
            try { details = mapper.writeValueAsString(Map.of("donationId", donation.getId().toString(), "reference", reference == null ? "" : reference)); }
            catch (JsonProcessingException exception) { throw new IllegalStateException("Unable to create online verification request", exception); }
            jdbc.update("""
                INSERT INTO workflow_requests(id, festival_id, category, subject, amount, details, created_by)
                VALUES (?, ?, 'ONLINE', ?, ?, ?::jsonb, ?)
                """, UUID.randomUUID(), festivalId, "Verify online donation for " + donor.getName(), amount, details, actorId);
            notifications.notifyPermission("ONLINE_VERIFY", "ONLINE", "Online payment needs verification",
                "Check the " + method.replace('_', ' ') + " reference for " + donor.getName() + ".", "/verify");
        }
        idempotency.complete(actorId, key, donation.getId());
        return toResponse(donation);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONATION_VIEW_OWN')")
    public List<DonationDtos.DonationResponse> mine(@NonNull UUID festivalId, @NonNull UUID actorId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
        return donations.findTop30ByFestivalIdAndCollectedByOrderByCreatedAtDesc(festivalId, actorId).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONATION_VIEW_ALL')")
    public List<DonationDtos.DonationResponse> all(@NonNull UUID festivalId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
        return donations.findTop100ByFestivalIdOrderByCreatedAtDesc(festivalId).stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public DonationDtos.DonationResponse get(@NonNull UUID festivalId, @NonNull UUID donationId, @NonNull UUID actorId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
        Donation donation = donations.findByIdAndFestivalId(donationId, festivalId).orElseThrow(() -> ApiException.notFound("Donation not found."));
        var permissions = users.findPermissionCodesForFestival(actorId, festivalId);
        if (!permissions.contains("DONATION_VIEW_ALL") && (!permissions.contains("DONATION_VIEW_OWN") || !donation.getCollectedBy().equals(actorId))) {
            throw ApiException.notFound("Donation not found.");
        }
        return toResponse(donation);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('DONATION_APPROVE')")
    public List<DonationDtos.ReviewResponse> pending(@NonNull UUID festivalId, @NonNull UUID actorId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
        return donations.findTop30ByFestivalIdAndStatusOrderByCreatedAtAsc(festivalId, "PENDING").stream()
            .map(donation -> new DonationDtos.ReviewResponse(donation.getId(), donation.getDonorNameSnapshot(), Money.string(donation.getAmount()),
                donation.getMethod(), displayName(donation.getCollectedBy()), donation.getCreatedAt(), donation.getOnlineReference(), donation.getStatus(),
                !donation.getCollectedBy().equals(actorId) && !donation.getCreatedBy().equals(actorId))).toList();
    }

    @Transactional
    @PreAuthorize("hasAuthority('DONATION_APPROVE')")
    public DonationDtos.DonationResponse decide(@NonNull UUID festivalId, @NonNull UUID donationId, @NonNull UUID actorId, String decision, String reason, String key) {
        if (!"APPROVE".equals(decision) && !"REJECT".equals(decision)) throw ApiException.badRequest("Decision must be APPROVE or REJECT.");
        if ("REJECT".equals(decision) && (reason == null || reason.isBlank())) throw ApiException.badRequest("Add a reason before rejecting this donation.");
        String canonical = "donation-decision:" + festivalId + ":" + donationId + ":" + decision + ":" + blankToNull(reason);
        var replay = idempotency.claim(actorId, key, canonical, "donation-decision");
        if (replay.isPresent()) return donations.findByIdAndFestivalId(Objects.requireNonNull(replay.get()), festivalId).map(this::toResponse).orElseThrow(() -> ApiException.notFound("Donation not found."));
        Donation donation = donations.findForUpdate(donationId, festivalId).orElseThrow(() -> ApiException.notFound("Donation not found."));
        if (!"PENDING".equals(donation.getStatus())) throw ApiException.conflict("This donation has already been reviewed.");
        if (donation.getCollectedBy().equals(actorId) || donation.getCreatedBy().equals(actorId)) throw ApiException.forbidden("You cannot approve or reject a donation you recorded or collected.");
        String before = donation.getStatus();
        if ("APPROVE".equals(decision) && donation.requiresOnlineVerification() && !donation.isOnlineVerified()) {
            throw ApiException.conflict("Verify the online payment reference before approving this donation.");
        }
        if ("APPROVE".equals(decision)) donation.approve(actorId, settingValue("receiptPrefix", "UT")); else donation.reject(actorId, reason.trim());
        donations.saveAndFlush(donation);
        audit.record(actorId, "DONATION_" + decision, "DONATION", donation.getId(), Map.of("status", before),
            Map.of("status", donation.getStatus(), "amount", Money.string(donation.getAmount()), "receipt", donation.getReceiptNumber() == null ? "not-issued" : donation.getReceiptNumber()), reason, false);
        String result = "APPROVE".equals(decision) ? "approved" : "rejected";
        notifications.notifyUser(donation.getCollectedBy(), "DONATION", "Donation " + result,
            "The donation for " + donation.getDonorNameSnapshot() + " was " + result + ".",
            "APPROVE".equals(decision) ? "/festivals/" + festivalId + "/receipt/" + donation.getId() : "/records");
        idempotency.complete(actorId, key, donation.getId());
        return toResponse(donation);
    }

    private DonationDtos.DonationResponse toResponse(Donation donation) {
        return DonationDtos.response(donation, displayName(donation.getCollectedBy()));
    }
    private String settingValue(String settingKey, String fallback) {
        List<String> values = jdbc.query("SELECT setting_value FROM club_settings WHERE setting_key = ?", (rs, row) -> rs.getString(1), settingKey);
        return values.isEmpty() ? fallback : values.getFirst();
    }
    private BigDecimal verificationThreshold() { return Money.positive(settingValue("verificationThreshold", "10000.00")); }
    private String displayName(@NonNull UUID id) { return users.findById(id).map(user -> user.getFullName()).orElse("Former member"); }
    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
