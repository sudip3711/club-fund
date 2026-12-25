package com.utsav.clubfund.user;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.security.JwtService;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class GoogleOAuthService {
    public static final String LINKING_USER_SESSION_KEY = GoogleOAuthService.class.getName() + ".linkingUserId";
    public static final String REGISTRATION_INTENT_SESSION_KEY = GoogleOAuthService.class.getName() + ".registrationIntent";
    private static final String REGISTRATION_SUBJECT_SESSION_KEY = GoogleOAuthService.class.getName() + ".registrationSubject";
    private static final String REGISTRATION_EMAIL_SESSION_KEY = GoogleOAuthService.class.getName() + ".registrationEmail";
    private static final String REGISTRATION_NAME_SESSION_KEY = GoogleOAuthService.class.getName() + ".registrationName";

    private final UserAccountRepository users;
    private final JdbcTemplate jdbc;
    private final JwtService jwtService;
    private final AuditService audit;
    private final boolean enabled;

    public GoogleOAuthService(UserAccountRepository users, JdbcTemplate jdbc, JwtService jwtService, AuditService audit,
                              @Value("${app.oauth.google.enabled:false}") boolean enabled) {
        this.users = users;
        this.jdbc = jdbc;
        this.jwtService = jwtService;
        this.audit = audit;
        this.enabled = enabled;
    }

    @Transactional(readOnly = true)
    public GoogleStatus status(@Nullable UUID userId) {
        if (!enabled) return new GoogleStatus(false, null);
        String linkedEmail = userId == null ? null : jdbc.query("""
            SELECT email FROM oauth_identities WHERE user_id = ? AND provider = 'GOOGLE'
            """, (rs, row) -> rs.getString("email"), userId).stream().findFirst().orElse(null);
        return new GoogleStatus(true, linkedEmail);
    }

    public void beginLink(UUID userId, HttpServletRequest request) {
        requireEnabled();
        UserAccount user = activeUser(userId);
        if (user.isMustChangePassword()) {
            throw ApiException.forbidden("Change your password before linking Google.");
        }
        HttpSession session = request.getSession(true);
        request.changeSessionId();
        clearRegistration(session);
        session.setMaxInactiveInterval(300);
        session.setAttribute(LINKING_USER_SESSION_KEY, userId.toString());
    }

    public void beginRegistration(HttpServletRequest request) {
        requireEnabled();
        HttpSession session = request.getSession(true);
        request.changeSessionId();
        session.setMaxInactiveInterval(300);
        session.removeAttribute(LINKING_USER_SESSION_KEY);
        clearRegistration(session);
        session.setAttribute(REGISTRATION_INTENT_SESSION_KEY, Boolean.TRUE);
    }

    public boolean isRegistrationIntent(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session != null && Boolean.TRUE.equals(session.getAttribute(REGISTRATION_INTENT_SESSION_KEY));
    }

    public void prepareRegistration(String subject, String email, String name, HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || !Boolean.TRUE.equals(session.getAttribute(REGISTRATION_INTENT_SESSION_KEY))) {
            throw ApiException.badRequest("Start Google registration from the membership request page.");
        }
        Integer linked = jdbc.queryForObject("""
            SELECT COUNT(*) FROM oauth_identities WHERE provider = 'GOOGLE' AND provider_subject = ?
            """, Integer.class, subject);
        if (linked != null && linked > 0) {
            throw ApiException.conflict("This Google account already has a club account. Sign in instead.");
        }
        session.removeAttribute(REGISTRATION_INTENT_SESSION_KEY);
        session.setAttribute(REGISTRATION_SUBJECT_SESSION_KEY, subject);
        session.setAttribute(REGISTRATION_EMAIL_SESSION_KEY, email);
        session.setAttribute(REGISTRATION_NAME_SESSION_KEY, name);
        session.setMaxInactiveInterval(600);
    }

    @Transactional(readOnly = true)
    public GoogleRegistrationStatus registrationStatus(HttpServletRequest request) {
        if (!enabled) return new GoogleRegistrationStatus(false, false, null, null);
        PendingGoogleRegistration pending = pendingRegistration(request);
        return new GoogleRegistrationStatus(true, pending != null,
            pending == null ? null : pending.email(), pending == null ? null : pending.fullName());
    }

    public PendingGoogleRegistration pendingRegistration(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null) return null;
        Object subject = session.getAttribute(REGISTRATION_SUBJECT_SESSION_KEY);
        Object email = session.getAttribute(REGISTRATION_EMAIL_SESSION_KEY);
        Object name = session.getAttribute(REGISTRATION_NAME_SESSION_KEY);
        if (subject instanceof String googleSubject && email instanceof String googleEmail && name instanceof String googleName
                && !googleSubject.isBlank() && !googleEmail.isBlank()) {
            return new PendingGoogleRegistration(googleSubject, googleEmail, googleName);
        }
        return null;
    }

    public void clearPendingRegistration(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) clearRegistration(session);
    }

    @Transactional
    public void link(UUID userId, String subject, String email, String jwtCookie) {
        requireEnabled();
        validateLinkSession(userId, jwtCookie);
        List<String> existingForUser = jdbc.query("""
            SELECT provider_subject FROM oauth_identities WHERE user_id = ? AND provider = 'GOOGLE'
            """, (rs, row) -> rs.getString("provider_subject"), userId);
        if (!existingForUser.isEmpty()) {
            if (!existingForUser.getFirst().equals(subject)) {
                throw ApiException.conflict("A Google account is already linked to this club account.");
            }
            jdbc.update("""
                UPDATE oauth_identities SET email = ? WHERE user_id = ? AND provider = 'GOOGLE'
                """, email, userId);
            audit.record(userId, "GOOGLE_ACCOUNT_LINKED", "USER", userId, null, Map.of("provider", "GOOGLE"), null, false);
            return;
        }

        int inserted = jdbc.update("""
            INSERT INTO oauth_identities(id, user_id, provider, provider_subject, email)
            VALUES (?, ?, 'GOOGLE', ?, ?)
            ON CONFLICT DO NOTHING
            """, UUID.randomUUID(), userId, subject, email);
        if (inserted == 0) {
            throw ApiException.conflict("This Google account is already linked to another club account.");
        }
        audit.record(userId, "GOOGLE_ACCOUNT_LINKED", "USER", userId, null, Map.of("provider", "GOOGLE"), null, false);
    }

    @Transactional
    public JwtService.IssuedToken login(String subject, String email, String ipAddress) {
        requireEnabled();
        List<UUID> identities = jdbc.query("""
            SELECT user_id FROM oauth_identities WHERE provider = 'GOOGLE' AND provider_subject = ?
            """, (rs, row) -> rs.getObject("user_id", UUID.class), subject);
        if (identities.isEmpty()) {
            throw ApiException.unauthorized("This Google account is not linked to a club account.");
        }
        UserAccount user = activeUser(identities.getFirst());
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(now)) {
            throw ApiException.unauthorized("Your account is temporarily locked. Try again later.");
        }
        if (user.isMustChangePassword()) {
            throw ApiException.forbidden("Sign in with your mobile number and change your password before using Google sign-in.");
        }
        jdbc.update("""
            UPDATE oauth_identities SET email = ? WHERE user_id = ? AND provider = 'GOOGLE'
            """, email, user.getId());
        user.clearFailedLogins();
        user.setLastLoginAt(now);
        users.save(user);
        JwtService.IssuedToken token = jwtService.issue(user.getId(), user.getTokenVersion());
        audit.record(user.getId(), "GOOGLE_LOGIN_SUCCESS", "USER", user.getId(), null,
            Map.of("provider", "GOOGLE", "ip", safeIp(ipAddress)), null, false);
        return token;
    }

    private UserAccount validateLinkSession(UUID userId, String jwtCookie) {
        if (jwtCookie == null || jwtCookie.isBlank()) {
            throw ApiException.unauthorized("Sign in again before linking Google.");
        }
        Claims claims;
        try {
            claims = jwtService.parse(jwtCookie).getPayload();
        } catch (JwtException | IllegalArgumentException exception) {
            throw ApiException.unauthorized("Sign in again before linking Google.");
        }
        UUID tokenUserId;
        UUID tokenId;
        try {
            tokenUserId = UUID.fromString(claims.getSubject());
            tokenId = UUID.fromString(claims.getId());
        } catch (IllegalArgumentException exception) {
            throw ApiException.unauthorized("Sign in again before linking Google.");
        }
        Number tokenVersion = claims.get("ver", Number.class);
        Integer denied = jdbc.queryForObject("""
            SELECT COUNT(*) FROM jwt_denylist WHERE jti = ? AND expires_at > now()
            """, Integer.class, tokenId);
        UserAccount user = activeUser(userId);
        if (!userId.equals(tokenUserId) || tokenVersion == null || user.getTokenVersion() != tokenVersion.intValue()
                || (denied != null && denied > 0)) {
            throw ApiException.unauthorized("Sign in again before linking Google.");
        }
        return user;
    }

    private UserAccount activeUser(UUID userId) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Sign in to continue."));
        if (user.getStatus() == MemberStatus.PENDING_APPROVAL) {
            throw ApiException.forbidden("Your membership request is awaiting approval.");
        }
        if (user.getStatus() != MemberStatus.ACTIVE) {
            throw ApiException.forbidden("Your account is not active. Contact the Committee.");
        }
        return user;
    }

    private void requireEnabled() {
        if (!enabled) throw ApiException.badRequest("Google sign-in is not configured.");
    }

    private void clearRegistration(HttpSession session) {
        session.removeAttribute(REGISTRATION_INTENT_SESSION_KEY);
        session.removeAttribute(REGISTRATION_SUBJECT_SESSION_KEY);
        session.removeAttribute(REGISTRATION_EMAIL_SESSION_KEY);
        session.removeAttribute(REGISTRATION_NAME_SESSION_KEY);
    }

    private String safeIp(String ip) { return ip == null ? "unknown" : ip.substring(0, Math.min(ip.length(), 64)); }

    public record GoogleStatus(boolean enabled, @Nullable String linkedEmail) { }
    public record GoogleRegistrationStatus(boolean enabled, boolean verified, @Nullable String email, @Nullable String fullName) { }
    public record PendingGoogleRegistration(String subject, String email, String fullName) { }
}
