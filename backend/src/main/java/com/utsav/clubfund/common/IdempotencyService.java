package com.utsav.clubfund.common;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Service
public class IdempotencyService {
    private final JdbcTemplate jdbc;

    public IdempotencyService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Transactional
    public Optional<UUID> claim(UUID actorId, String key, String canonicalOperation, String resourceType) {
        if (key == null || key.isBlank() || key.length() > 120) throw ApiException.badRequest("An Idempotency-Key header is required.");
        String digest = hash(canonicalOperation);
        int inserted = jdbc.update("""
            INSERT INTO idempotency_keys(actor_user_id, idempotency_key, request_hash, resource_type, expires_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (actor_user_id, idempotency_key) DO NOTHING
            """, actorId, key, digest, resourceType, OffsetDateTime.now(ZoneOffset.UTC).plusHours(24));
        if (inserted == 1) return Optional.empty();
        var existing = jdbc.query("""
            SELECT request_hash, resource_type, resource_id, expires_at
            FROM idempotency_keys WHERE actor_user_id = ? AND idempotency_key = ?
            """, rs -> rs.next() ? new Existing(rs.getString(1), rs.getString(2), rs.getObject(3, UUID.class), rs.getObject(4, OffsetDateTime.class)) : null, actorId, key);
        if (existing == null || existing.expiresAt().isBefore(OffsetDateTime.now(ZoneOffset.UTC))) {
            throw ApiException.conflict("This operation key has expired. Check recent records before creating a new entry.");
        }
        if (!existing.requestHash().equals(digest) || !existing.resourceType().equals(resourceType)) {
            throw ApiException.conflict("This Idempotency-Key was already used with different request data.");
        }
        return Optional.ofNullable(existing.resourceId());
    }

    @Transactional
    public void complete(UUID actorId, String key, UUID resourceId) {
        jdbc.update("UPDATE idempotency_keys SET resource_id = ? WHERE actor_user_id = ? AND idempotency_key = ?", resourceId, actorId, key);
    }

    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException exception) { throw new IllegalStateException(exception); }
    }

    private record Existing(String requestHash, String resourceType, UUID resourceId, OffsetDateTime expiresAt) { }
}
