package com.utsav.clubfund.donor;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Locale;
import java.util.UUID;

@Entity
@Table(name = "donors")
public class Donor {
    @Id private UUID id;
    @Column(nullable = false, length = 150) private String name;
    @Column(name = "name_normalized", nullable = false, length = 150) private String nameNormalized;
    @Column(length = 32) private String phone;
    @Column(length = 120) private String locality;
    @Column(length = 500) private String notes;
    @Column(nullable = false, length = 20) private String status;
    @Column(name = "merged_into_id") private UUID mergedIntoId;
    @Column(name = "created_by", nullable = false) private UUID createdBy;
    @Column(name = "updated_by", nullable = false) private UUID updatedBy;
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt;
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt;
    @Version @Column(nullable = false) private long version;

    protected Donor() { }
    public Donor(UUID id, String name, String phone, String locality, String notes, UUID actorId) {
        this.id = id; this.name = name; this.nameNormalized = normalizeName(name); this.phone = phone;
        this.locality = locality; this.notes = notes; this.status = "ACTIVE"; this.createdBy = actorId; this.updatedBy = actorId;
        this.createdAt = OffsetDateTime.now(ZoneOffset.UTC); this.updatedAt = this.createdAt;
    }
    public UUID getId() { return id; }
    public String getName() { return name; }
    public String getPhone() { return phone; }
    public String getLocality() { return locality; }
    public String getNotes() { return notes; }
    public String getStatus() { return status; }
    public void updateContact(String phone, String locality, String notes, UUID actorId) {
        if (phone != null && !phone.isBlank()) this.phone = phone;
        if (locality != null && !locality.isBlank()) this.locality = locality;
        if (notes != null && !notes.isBlank()) this.notes = notes;
        this.updatedBy = actorId; this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
    }
    public void rename(String value, UUID actorId) {
        this.name = value;
        this.nameNormalized = normalizeName(value);
        this.updatedBy = actorId;
        this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
    }
    static String normalizeName(String value) {
        return value.toLowerCase(Locale.ROOT).trim().replaceAll("\\s+", " ").replaceAll("[\\p{Punct}]", "");
    }
}
