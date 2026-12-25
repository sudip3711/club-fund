package com.utsav.clubfund.donation;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@Entity
@Table(name = "contribution_commitments")
public class Commitment {
    @Id private UUID id;
    @Column(name = "festival_id", nullable = false) private UUID festivalId;
    @Column(name = "donor_id", nullable = false) private UUID donorId;
    @Column(name = "expected_amount", nullable = false, precision = 12, scale = 2) private BigDecimal expectedAmount;
    @Column(nullable = false, length = 20) private String status;
    @Column(name = "created_by", nullable = false) private UUID createdBy;
    @Column(name = "updated_by", nullable = false) private UUID updatedBy;
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt;
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt;
    @Version @Column(nullable = false) private long version;

    protected Commitment() { }
    public Commitment(UUID id, UUID festivalId, UUID donorId, BigDecimal expectedAmount, UUID actorId) {
        this.id = id; this.festivalId = festivalId; this.donorId = donorId; this.expectedAmount = expectedAmount;
        this.status = "ACTIVE"; this.createdBy = actorId; this.updatedBy = actorId;
        this.createdAt = OffsetDateTime.now(ZoneOffset.UTC); this.updatedAt = this.createdAt;
    }
    public UUID getId() { return id; }
    public UUID getFestivalId() { return festivalId; }
    public UUID getDonorId() { return donorId; }
    public BigDecimal getExpectedAmount() { return expectedAmount; }
    public String getStatus() { return status; }
    public void revise(BigDecimal amount, UUID actorId) { this.expectedAmount = amount; this.updatedBy = actorId; this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC); }
}
