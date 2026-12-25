package com.utsav.clubfund.festival;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@Entity
@Table(name = "festivals")
public class Festival {
    @Id private UUID id;
    @Column(nullable = false, length = 120) private String name;
    @Column(nullable = false) private int year;
    @Column(name = "start_date") private LocalDate startDate;
    @Column(name = "end_date") private LocalDate endDate;
    @Column(nullable = false, length = 20) private String status;
    @Column(name = "created_by", nullable = false) private UUID createdBy;
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt;
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt;
    @Version @Column(nullable = false) private long version;

    protected Festival() { }
    public Festival(UUID id, String name, int year, LocalDate startDate, LocalDate endDate, UUID createdBy) {
        this.id = id; this.name = name; this.year = year; this.startDate = startDate; this.endDate = endDate;
        this.status = "ACTIVE"; this.createdBy = createdBy; this.createdAt = OffsetDateTime.now(ZoneOffset.UTC); this.updatedAt = this.createdAt;
    }
    public UUID getId() { return id; }
    public String getName() { return name; }
    public int getYear() { return year; }
    public LocalDate getStartDate() { return startDate; }
    public LocalDate getEndDate() { return endDate; }
    public String getStatus() { return status; }
    public UUID getCreatedBy() { return createdBy; }
}
