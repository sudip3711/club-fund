package com.utsav.clubfund.security;

import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class JwtServiceTest {
    private static final String SECRET = "local-test-signing-secret-with-at-least-32-bytes";

    @Test
    void issuesAndValidatesSignedTokensForExpectedIssuerAndAudience() {
        JwtService service = new JwtService(SECRET, "club-fund-api", "club-fund-web", Duration.ofMinutes(30));
        UUID userId = UUID.randomUUID();

        JwtService.IssuedToken issued = service.issue(userId, 4);

        var claims = service.parse(issued.value()).getPayload();
        assertEquals(userId.toString(), claims.getSubject());
        assertEquals(4, claims.get("ver", Integer.class));
    }

    @Test
    void rejectsTamperedTokensAndTokensForAnotherAudience() {
        JwtService service = new JwtService(SECRET, "club-fund-api", "club-fund-web", Duration.ofMinutes(30));
        JwtService otherAudience = new JwtService(SECRET, "club-fund-api", "another-client", Duration.ofMinutes(30));
        String token = service.issue(UUID.randomUUID(), 0).value();

        assertThrows(JwtException.class, () -> service.parse(token + "x"));
        assertThrows(IllegalArgumentException.class, () -> service.parse(otherAudience.issue(UUID.randomUUID(), 0).value()));
    }
}
