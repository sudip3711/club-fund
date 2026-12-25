package com.utsav.clubfund.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {
    private final SecretKey key;
    private final String issuer;
    private final String audience;
    private final Duration ttl;

    public JwtService(@Value("${app.jwt.secret}") String secret,
                      @Value("${app.jwt.issuer}") String issuer,
                      @Value("${app.jwt.audience}") String audience,
                      @Value("${app.jwt.ttl}") Duration ttl) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) throw new IllegalStateException("JWT_SECRET must contain at least 32 bytes.");
        this.key = Keys.hmacShaKeyFor(bytes);
        this.issuer = issuer; this.audience = audience; this.ttl = ttl;
    }

    public IssuedToken issue(UUID userId, int tokenVersion) {
        Instant now = Instant.now();
        UUID tokenId = UUID.randomUUID();
        String value = Jwts.builder()
            .subject(userId.toString())
            .id(tokenId.toString())
            .issuer(issuer)
            .audience().add(audience).and()
            .issuedAt(Date.from(now))
            .expiration(Date.from(now.plus(ttl)))
            .claim("ver", tokenVersion)
            .signWith(key, Jwts.SIG.HS256)
            .compact();
        return new IssuedToken(value, tokenId, now.plus(ttl));
    }

    public Jws<Claims> parse(String value) {
        Jws<Claims> claims = Jwts.parser().verifyWith(key).requireIssuer(issuer).build().parseSignedClaims(value);
        if (claims.getPayload().getAudience() == null || !claims.getPayload().getAudience().contains(audience)) {
            throw new IllegalArgumentException("Invalid token audience");
        }
        return claims;
    }

    public Duration ttl() { return ttl; }
    public record IssuedToken(String value, UUID tokenId, Instant expiresAt) { }
}
