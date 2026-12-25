package com.utsav.clubfund.user;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.notification.NotificationService;
import com.utsav.clubfund.security.JwtService;
import io.jsonwebtoken.Claims;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.jspecify.annotations.Nullable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Service
public class AuthService {
    private static final String GENERIC_LOGIN_ERROR = "Mobile number or password is incorrect, or the account is temporarily locked.";
    private static final String[] COMMON_PASSWORDS = {"password", "password123", "12345678", "qwerty123", "admin123", "letmein123", "welcome123"};
    private static final Set<String> CLUB_WIDE_ROLES = Set.of("SUPER_ADMIN", "COMMITTEE");

    private final UserAccountRepository users;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditService audit;
    private final NotificationService notifications;
    private final String dummyHash;

    public AuthService(UserAccountRepository users, JdbcTemplate jdbc, PasswordEncoder passwordEncoder,
                       JwtService jwtService, AuditService audit, NotificationService notifications) {
        this.users = users; this.jdbc = jdbc; this.passwordEncoder = passwordEncoder; this.jwtService = jwtService;
        this.audit = audit; this.notifications = notifications;
        this.dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public LoginResult login(String phoneInput, String password, String ipAddress) {
        String phone = PhoneNumbers.normalize(phoneInput);
        UserAccount user = users.findByPhoneE164(phone).orElse(null);
        int recentFailures = count("SELECT COUNT(*) FROM login_attempts WHERE phone_e164 = ? AND success = FALSE AND attempted_at > now() - interval '15 minutes'", phone);
        int ipFailures = count("SELECT COUNT(*) FROM login_attempts WHERE ip_address = ? AND success = FALSE AND attempted_at > now() - interval '15 minutes'", safeIp(ipAddress));
        if (recentFailures >= 5 || ipFailures >= 20) {
            passwordEncoder.matches(password, user == null ? dummyHash : user.getPasswordHash());
            recordAttempt(phone, ipAddress, false);
            audit.record(null, "LOGIN_LOCKED_ATTEMPT", "USER", user == null ? null : user.getId(), null,
                Map.of("phone", PhoneNumbers.mask(phone), "ip", safeIp(ipAddress)), null, false);
            throw ApiException.unauthorized(GENERIC_LOGIN_ERROR);
        }

        boolean passwordMatches = passwordEncoder.matches(password, user == null ? dummyHash : user.getPasswordHash());
        if (user == null || !passwordMatches) {
            recordAttempt(phone, ipAddress, false);
            int failures = recentFailures + 1;
            if (user != null) {
                user.incrementFailedLoginCount();
                if (failures >= 5) user.setLockedUntil(OffsetDateTime.now(ZoneOffset.UTC).plusMinutes(15));
                users.save(user);
            }
            audit.record(null, "LOGIN_FAILURE", "USER", user == null ? null : user.getId(), null,
                Map.of("phone", PhoneNumbers.mask(phone), "ip", safeIp(ipAddress), "failures15m", failures), null, false);
            if (failures == 5) audit.record(null, "LOGIN_LOCKOUT", "USER", user == null ? null : user.getId(), null,
                Map.of("phone", PhoneNumbers.mask(phone), "ip", safeIp(ipAddress), "minutes", 15), null, false);
            throw ApiException.unauthorized(GENERIC_LOGIN_ERROR);
        }

        recordAttempt(phone, ipAddress, true);
        jdbc.update("DELETE FROM login_attempts WHERE phone_e164 = ? AND success = FALSE", phone);
        user.clearFailedLogins();
        user.setLastLoginAt(OffsetDateTime.now(ZoneOffset.UTC));
        users.save(user);
        if (user.getStatus() == MemberStatus.PENDING_APPROVAL) {
            audit.record(user.getId(), "LOGIN_PENDING_MEMBERSHIP", "USER", user.getId(), null, Map.of("status", user.getStatus().name()), null, false);
            throw ApiException.forbidden("Your membership request is awaiting approval.");
        }
        if (user.getStatus() != MemberStatus.ACTIVE) {
            audit.record(user.getId(), "LOGIN_INACTIVE_ACCOUNT", "USER", user.getId(), null, Map.of("status", user.getStatus().name()), null, false);
            throw ApiException.forbidden("Your account is not active. Contact the Committee.");
        }
        if (user.isMustChangePassword() && user.getTempPasswordExpiresAt() != null && user.getTempPasswordExpiresAt().isBefore(OffsetDateTime.now(ZoneOffset.UTC))) {
            audit.record(user.getId(), "TEMPORARY_PASSWORD_EXPIRED", "USER", user.getId(), null,
                Map.of("mustChangePassword", true), null, false);
            throw ApiException.forbidden("Your temporary password has expired. Ask an administrator to issue a new one.");
        }
        JwtService.IssuedToken token = jwtService.issue(user.getId(), user.getTokenVersion());
        audit.record(user.getId(), "LOGIN_SUCCESS", "USER", user.getId(), null, Map.of("phone", PhoneNumbers.mask(phone), "ip", safeIp(ipAddress)), null, false);
        return new LoginResult(token, user.isMustChangePassword());
    }

    @Transactional
    public AuthDtos.RegistrationResponse register(AuthDtos.RegisterRequest request, String ipAddress) {
        int recentRegistrations = count("SELECT COUNT(*) FROM audit_logs WHERE action = 'MEMBERSHIP_REQUEST_CREATED' AND after_values ->> 'ip' = ? AND occurred_at > now() - interval '1 hour'", safeIp(ipAddress));
        if (recentRegistrations >= 5) throw ApiException.conflict("Too many membership requests from this connection. Try again later.");
        String phone = PhoneNumbers.normalize(request.phone());
        validatePassword(request.password(), phone);
        if (users.existsByPhoneE164(phone)) throw ApiException.conflict("Unable to register with this number. Contact the Committee.");
        String name = request.fullName().trim();
        if (name.isBlank()) throw ApiException.badRequest("Enter your full name.");
        UserAccount user = new UserAccount(UUID.randomUUID(), name, phone, passwordEncoder.encode(request.password()),
            blankToNull(request.address()), MemberStatus.PENDING_APPROVAL, false);
        try { users.saveAndFlush(user); }
        catch (org.springframework.dao.DataIntegrityViolationException exception) {
            throw ApiException.conflict("Unable to register with this number. Contact the Committee.");
        }
        audit.record(null, "MEMBERSHIP_REQUEST_CREATED", "USER", user.getId(), null,
            Map.of("name", name, "phone", PhoneNumbers.mask(phone), "status", "PENDING_APPROVAL", "ip", safeIp(ipAddress)), null, false);
        notifications.notifyPermission("MEMBERSHIP_REVIEW", "MEMBERSHIP", "Membership request received",
            name + " requested to join the club.", "/approvals");
        return new AuthDtos.RegistrationResponse(user.getId(), user.getStatus().name(), "Your membership request is awaiting approval.");
    }

    @Transactional
    public AuthDtos.RegistrationResponse registerWithGoogle(AuthDtos.GoogleRegisterRequest request, String googleSubject,
                                                              String googleEmail, String ipAddress) {
        if (googleSubject == null || googleSubject.isBlank() || googleSubject.length() > 255
                || googleEmail == null || googleEmail.isBlank() || googleEmail.length() > 320) {
            throw ApiException.badRequest("Google did not return a valid verified account.");
        }
        int recentRegistrations = count("SELECT COUNT(*) FROM audit_logs WHERE action = 'MEMBERSHIP_REQUEST_CREATED' AND after_values ->> 'ip' = ? AND occurred_at > now() - interval '1 hour'", safeIp(ipAddress));
        if (recentRegistrations >= 5) throw ApiException.conflict("Too many membership requests from this connection. Try again later.");
        String phone = PhoneNumbers.normalize(request.phone());
        if (users.existsByPhoneE164(phone)) throw ApiException.conflict("Unable to register with this number. Contact the Committee.");
        String name = request.fullName().trim();
        if (name.isBlank()) throw ApiException.badRequest("Enter your full name.");
        UserAccount user = new UserAccount(UUID.randomUUID(), name, phone, passwordEncoder.encode(UUID.randomUUID().toString()),
            blankToNull(request.address()), MemberStatus.PENDING_APPROVAL, false);
        try {
            users.saveAndFlush(user);
        } catch (org.springframework.dao.DataIntegrityViolationException exception) {
            throw ApiException.conflict("Unable to register with this number. Contact the Committee.");
        }
        int identityInserted = jdbc.update("""
            INSERT INTO oauth_identities(id, user_id, provider, provider_subject, email)
            VALUES (?, ?, 'GOOGLE', ?, ?)
            ON CONFLICT DO NOTHING
            """, UUID.randomUUID(), user.getId(), googleSubject, googleEmail);
        if (identityInserted == 0) throw ApiException.conflict("This Google account already has a club account. Sign in instead.");
        audit.record(null, "MEMBERSHIP_REQUEST_CREATED", "USER", user.getId(), null,
            Map.of("name", name, "phone", PhoneNumbers.mask(phone), "status", "PENDING_APPROVAL",
                "ip", safeIp(ipAddress), "provider", "GOOGLE"), null, false);
        notifications.notifyPermission("MEMBERSHIP_REVIEW", "MEMBERSHIP", "Membership request received",
            name + " requested to join the club.", "/approvals");
        return new AuthDtos.RegistrationResponse(user.getId(), user.getStatus().name(), "Your membership request is awaiting approval.");
    }

    @Transactional
    public void changePassword(@NonNull UUID userId, String currentPassword, String newPassword) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Sign in to continue."));
        if (!passwordEncoder.matches(currentPassword, user.getPasswordHash())) throw ApiException.badRequest("The current password is incorrect.");
        validatePassword(newPassword, user.getPhoneE164());
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        users.save(user);
        audit.record(userId, "PASSWORD_CHANGED", "USER", userId, null, Map.of("tokenVersion", user.getTokenVersion()), null, false);
    }

    @Transactional
    public void logout(@Nullable String token) {
        if (token == null || token.isBlank()) return;
        try {
            Claims claims = jwtService.parse(token).getPayload();
            UUID jti = UUID.fromString(claims.getId());
            UUID userId = UUID.fromString(claims.getSubject());
            jdbc.update("INSERT INTO jwt_denylist(jti, user_id, expires_at) VALUES (?, ?, ?) ON CONFLICT (jti) DO NOTHING",
                jti, userId, claims.getExpiration().toInstant().atOffset(ZoneOffset.UTC));
            audit.record(userId, "LOGOUT", "USER", userId, null, Map.of("jti", jti), null, false);
        } catch (Exception ignored) {
            // Always clear the browser cookie even when an expired or malformed value was sent.
        }
    }

    @Transactional(readOnly = true)
    public AuthDtos.MemberResponse me(@NonNull UUID userId, @Nullable UUID festivalId) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Sign in to continue."));
        var roles = new ArrayList<>(users.findRoleCodes(userId));
        roles.removeIf(role -> !CLUB_WIDE_ROLES.contains(role));
        var permissions = new HashSet<String>();
        if (festivalId != null) {
            roles.addAll(users.findFestivalRoleCodes(userId, festivalId));
            permissions.addAll(users.findPermissionCodesForFestival(userId, festivalId));
        } else if (!roles.isEmpty()) {
            permissions.addAll(users.findPermissionCodes(userId));
        }
        return new AuthDtos.MemberResponse(user.getId(), user.getFullName(), PhoneNumbers.mask(user.getPhoneE164()),
            user.getStatus().name(), roles, permissions, user.isMustChangePassword());
    }

    @Transactional(readOnly = true)
    public AuthDtos.ProfileResponse profile(@NonNull UUID userId) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Sign in to continue."));
        return new AuthDtos.ProfileResponse(user.getId(), user.getFullName(), user.getPhoneE164(), user.getAddress(),
            user.getStatus().name(), users.findRoleCodes(userId), user.isMustChangePassword(), user.getCreatedAt(), user.getLastLoginAt());
    }

    @Transactional
    public AuthDtos.ProfileResponse updateProfile(@NonNull UUID userId, AuthDtos.ProfileUpdateRequest request) {
        UserAccount user = users.findById(userId).orElseThrow(() -> ApiException.unauthorized("Sign in to continue."));
        String name = request.fullName().trim();
        if (name.isBlank()) throw ApiException.badRequest("Enter your full name.");
        String address = blankToNull(request.address());
        user.updateProfile(name, address);
        users.save(user);
        audit.record(userId, "PROFILE_UPDATED", "USER", userId, null,
            Map.of("name", name, "addressProvided", address != null), null, false);
        return profile(userId);
    }

    public void validatePassword(String password, String phoneE164) {
        if (password == null || password.length() < 8 || password.length() > 64) throw ApiException.badRequest("Passwords must be 8 to 64 characters long.");
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw ApiException.badRequest("This password is too long for the configured password encoder. Choose a shorter password.");
        String lower = password.toLowerCase();
        for (String common : COMMON_PASSWORDS) if (lower.equals(common)) throw ApiException.badRequest("Choose a less common password.");
        String digits = phoneE164.replaceAll("\\D", "");
        if (digits.length() >= 8 && lower.contains(digits)) throw ApiException.badRequest("The password cannot contain your mobile number.");
        String localDigits = digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
        if (localDigits.length() >= 8 && lower.contains(localDigits)) throw ApiException.badRequest("The password cannot contain your mobile number.");
    }

    private void recordAttempt(String phone, String ipAddress, boolean success) {
        jdbc.update("INSERT INTO login_attempts(phone_e164, ip_address, success) VALUES (?, ?, ?)", phone, safeIp(ipAddress), success);
    }

    private int count(@NonNull String sql, Object... args) {
        Integer result = jdbc.queryForObject(sql, Integer.class, args);
        return result == null ? 0 : result;
    }

    private String safeIp(String ip) { return ip == null ? "unknown" : ip.substring(0, Math.min(ip.length(), 64)); }
    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }

    public record LoginResult(JwtService.IssuedToken token, boolean mustChangePassword) { }
}
