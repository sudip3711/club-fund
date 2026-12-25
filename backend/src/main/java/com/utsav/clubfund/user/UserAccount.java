package com.utsav.clubfund.user;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@Entity
@Table(name = "users")
public class UserAccount {
    @Id private UUID id;
    @Column(name = "full_name", nullable = false, length = 120) private String fullName;
    @Column(name = "phone_e164", nullable = false, unique = true, length = 20) private String phoneE164;
    @Column(name = "password_hash", nullable = false, length = 100) private String passwordHash;
    @Column(length = 300) private String address;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 24) private MemberStatus status;
    @Enumerated(EnumType.STRING) @Column(name = "blocked_from_status", length = 24) private MemberStatus blockedFromStatus;
    @Column(name = "must_change_password", nullable = false) private boolean mustChangePassword;
    @Column(name = "temp_password_expires_at") private OffsetDateTime tempPasswordExpiresAt;
    @Column(name = "token_version", nullable = false) private int tokenVersion;
    @Column(name = "failed_login_count", nullable = false) private int failedLoginCount;
    @Column(name = "locked_until") private OffsetDateTime lockedUntil;
    @Column(name = "password_changed_at", nullable = false) private OffsetDateTime passwordChangedAt;
    @Column(name = "last_login_at") private OffsetDateTime lastLoginAt;
    @Column(name = "created_at", nullable = false) private OffsetDateTime createdAt;
    @Column(name = "updated_at", nullable = false) private OffsetDateTime updatedAt;
    @Version @Column(nullable = false) private long version;

    protected UserAccount() { }

    public UserAccount(UUID id, String fullName, String phoneE164, String passwordHash, String address, MemberStatus status, boolean mustChangePassword) {
        this.id = id; this.fullName = fullName; this.phoneE164 = phoneE164; this.passwordHash = passwordHash;
        this.address = address; this.status = status; this.mustChangePassword = mustChangePassword;
        this.passwordChangedAt = OffsetDateTime.now(ZoneOffset.UTC);
        this.createdAt = this.passwordChangedAt; this.updatedAt = this.passwordChangedAt;
        this.tempPasswordExpiresAt = mustChangePassword ? this.createdAt.plusHours(24) : null;
    }

    public void setStatus(MemberStatus status) { this.status = status; this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC); this.tokenVersion++; }
    public void block() {
        if (this.status == MemberStatus.BLOCKED) return;
        this.blockedFromStatus = this.status;
        this.status = MemberStatus.BLOCKED;
        this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
        this.tokenVersion++;
    }
    public void unblock() {
        if (this.status != MemberStatus.BLOCKED) return;
        this.status = this.blockedFromStatus == null ? MemberStatus.ACTIVE : this.blockedFromStatus;
        this.blockedFromStatus = null;
        this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
        this.tokenVersion++;
    }
    public void updateProfile(String fullName, String address) {
        this.fullName = fullName;
        this.address = address;
        this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
    }
    public void setTempPasswordExpiresAt(OffsetDateTime value) { this.tempPasswordExpiresAt = value; }
    public void setTemporaryPassword(String passwordHash, OffsetDateTime expiresAt) {
        this.passwordHash = passwordHash; this.passwordChangedAt = OffsetDateTime.now(ZoneOffset.UTC);
        this.mustChangePassword = true; this.tempPasswordExpiresAt = expiresAt;
        this.updatedAt = this.passwordChangedAt; this.tokenVersion++;
    }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; this.passwordChangedAt = OffsetDateTime.now(ZoneOffset.UTC); this.mustChangePassword = false; this.tempPasswordExpiresAt = null; this.tokenVersion++; }
    public void setMustChangePassword(boolean value) { this.mustChangePassword = value; }
    public void setLastLoginAt(OffsetDateTime value) { this.lastLoginAt = value; this.updatedAt = value; }
    public void setLockedUntil(OffsetDateTime value) { this.lockedUntil = value; this.failedLoginCount = value == null ? 0 : this.failedLoginCount; }
    public void incrementFailedLoginCount() { this.failedLoginCount++; }
    public void clearFailedLogins() { this.failedLoginCount = 0; this.lockedUntil = null; }
    public UUID getId() { return id; }
    public String getFullName() { return fullName; }
    public String getPhoneE164() { return phoneE164; }
    public String getPasswordHash() { return passwordHash; }
    public String getAddress() { return address; }
    public MemberStatus getStatus() { return status; }
    public boolean isMustChangePassword() { return mustChangePassword; }
    public OffsetDateTime getTempPasswordExpiresAt() { return tempPasswordExpiresAt; }
    public int getTokenVersion() { return tokenVersion; }
    public int getFailedLoginCount() { return failedLoginCount; }
    public OffsetDateTime getLockedUntil() { return lockedUntil; }
    public OffsetDateTime getLastLoginAt() { return lastLoginAt; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public long getVersion() { return version; }
}
