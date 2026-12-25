package com.utsav.clubfund.security;

import com.utsav.clubfund.user.MemberStatus;
import com.utsav.clubfund.user.UserAccount;
import com.utsav.clubfund.user.UserAccountRepository;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.jspecify.annotations.Nullable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class JwtCookieFilter extends OncePerRequestFilter {
    private static final Pattern FESTIVAL_PATH = Pattern.compile("^/api/v1/festivals/([0-9a-fA-F-]{36})(?:/|$)");
    private final JwtService jwtService;
    private final UserAccountRepository users;
    private final JdbcTemplate jdbc;
    private final String cookieName;

    public JwtCookieFilter(JwtService jwtService, UserAccountRepository users, JdbcTemplate jdbc,
                           @Value("${app.cookie.name}") String cookieName) {
        this.jwtService = jwtService; this.users = users; this.jdbc = jdbc; this.cookieName = cookieName;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String token = cookieValue(request);
        if (token != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            try {
                Claims claims = jwtService.parse(token).getPayload();
                UUID userId = Objects.requireNonNull(UUID.fromString(claims.getSubject()));
                UUID jti = UUID.fromString(claims.getId());
                Number version = claims.get("ver", Number.class);
                UserAccount user = users.findById(userId).orElse(null);
                Integer denied = jdbc.queryForObject("SELECT COUNT(*) FROM jwt_denylist WHERE jti = ? AND expires_at > now()", Integer.class, jti);
                if (user != null && user.getStatus() == MemberStatus.ACTIVE && version != null
                        && user.getTokenVersion() == version.intValue() && (denied == null || denied == 0)) {
                    if (user.isMustChangePassword() && !passwordRoute(request.getRequestURI())) {
                        response.setStatus(403);
                        response.setContentType("application/problem+json");
                        response.getWriter().write("{\"title\":\"Password change required\",\"status\":403,\"detail\":\"Change your password before continuing.\"}");
                        return;
                    }
                    UUID festivalId = festivalId(request);
                    var permissionCodes = festivalId == null ? users.findPermissionCodes(userId)
                        : users.findPermissionCodesForFestival(userId, festivalId);
                    List<SimpleGrantedAuthority> authorities = permissionCodes.stream()
                        .map(SimpleGrantedAuthority::new).toList();
                    var authentication = new UsernamePasswordAuthenticationToken(userId, null, authorities);
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(request, response);
    }

    private @Nullable String cookieValue(@NonNull HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) if (cookieName.equals(cookie.getName())) return cookie.getValue();
        return null;
    }

    private boolean passwordRoute(String path) {
        return path.equals("/api/v1/auth/me") || path.equals("/api/v1/auth/password") || path.equals("/api/v1/auth/logout");
    }

    private UUID festivalId(HttpServletRequest request) {
        Matcher path = FESTIVAL_PATH.matcher(request.getRequestURI());
        String value = path.find() ? path.group(1) : request.getParameter("festivalId");
        if (value == null || value.isBlank()) return null;
        try { return UUID.fromString(value); }
        catch (IllegalArgumentException ignored) { return null; }
    }
}
