package com.utsav.clubfund.donation;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.jspecify.annotations.NonNull;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.UUID;

@Entity
@Table(name = "donations")
public class Donation {
    @Id private UUID id;
    @Column(name = "festival_id", nullable = false) private UUID festivalId;
    @Column(name = "donor_id", nullable = false) private UUID donorId;
    @Column(name = "donor_name_snapshot", nullable = false, length = 150) private String donorNameSnapshot;
    @Column(name = "commitment_id") private UUID commitmentId;
    @Column(nullable = false, precision = 12, scale = 2) private BigDecimal amount;
    @Column(nullable = false, length = 24) private String method;
    @Column(nullable = false, length = 20) private String status;
    @Column(name = "online_reference", length = 160) private String onlineReference;
    @Column(name = "online_reference_normalized", length = 160) private String onlineReferenceNormalized;
    @Column(length = 500) private String note;
    @Column(name = "entry_number", nullable = false, unique = true, length = 40) private String entryNumber;
    @Column(name = "receipt_number", unique = true, length = 40) private String receiptNumber;
    @Column(name = "collected_by", nullable = false) private UUID collectedBy;
    @Column(name = "created_by", nullable = false) private UUID createdBy;
    @Column(name = "approved_by") private UUID approvedBy;
    @Column(name = "approved_at") private OffsetDateTime approvedAt;
    @Column(name = "online_verified_by") private UUID onlineVerifiedBy;
    @Column(name = "online_verified_at") private OffsetDateTime onlineVerifiedAt;
    @Column(name = "rejection_reason", length = 500) private String rejectionReason;
    @Column(name = "reverses_id") private UUID reversesId;
    @Column(name = "reversed_at") private OffsetDateTime reversedAt;
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt;
    @Column(name = "collection_date", nullable = false) private LocalDate collectionDate;
    @Column(name = "online_verification_required", nullable = false) private boolean onlineVerificationRequired;
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt;
    @Version @Column(nullable = false) private long version;

    protected Donation() { }
    public Donation(UUID id, UUID festivalId, UUID donorId, String donorNameSnapshot, UUID commitmentId, BigDecimal amount,
                    String method, String onlineReference, String note, LocalDate collectionDate,
                    boolean onlineVerificationRequired, @NonNull UUID actorId) {
        this.id = id; this.festivalId = festivalId; this.donorId = donorId; this.donorNameSnapshot = donorNameSnapshot;
        this.commitmentId = commitmentId; this.amount = amount; this.method = method; this.onlineReference = onlineReference;
        this.onlineReferenceNormalized = onlineReference == null ? null : onlineReference.replaceAll("\\s+", "").toLowerCase();
        this.note = note; this.collectionDate = Objects.requireNonNull(collectionDate); this.onlineVerificationRequired = onlineVerificationRequired;
        this.status = "PENDING"; this.entryNumber = "ACK-" + id.toString().substring(0, 8).toUpperCase();
        this.collectedBy = actorId; this.createdBy = actorId; this.createdAt = OffsetDateTime.now(ZoneOffset.UTC); this.updatedAt = this.createdAt;
    }
    public void approve(UUID actorId, String receiptPrefix) {
        this.status = "APPROVED"; this.approvedBy = actorId; this.approvedAt = OffsetDateTime.now(ZoneOffset.UTC);
        this.receiptNumber = receiptPrefix + "-" + this.approvedAt.getYear() + "-" + this.id.toString().substring(0, 8).toUpperCase(); this.updatedAt = this.approvedAt;
    }
    public void reject(UUID actorId, String reason) { this.status = "REJECTED"; this.approvedBy = actorId; this.rejectionReason = reason; this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC); }
    public UUID getId() { return id; }
    public UUID getFestivalId() { return festivalId; }
    public UUID getDonorId() { return donorId; }
    public String getDonorNameSnapshot() { return donorNameSnapshot; }
    public BigDecimal getAmount() { return amount; }
    public String getMethod() { return method; }
    public String getStatus() { return status; }
    public String getOnlineReference() { return onlineReference; }
    public String getEntryNumber() { return entryNumber; }
    public String getReceiptNumber() { return receiptNumber; }
    public @NonNull UUID getCollectedBy() { return Objects.requireNonNull(collectedBy); }
    public UUID getCreatedBy() { return createdBy; }
    public UUID getApprovedBy() { return approvedBy; }
    public boolean isOnlineVerified() { return onlineVerifiedAt != null; }
    public boolean requiresOnlineVerification() { return onlineVerificationRequired; }
    public LocalDate getCollectionDate() { return collectionDate; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public String getRejectionReason() { return rejectionReason; }
    public long getVersion() { return version; }
}
