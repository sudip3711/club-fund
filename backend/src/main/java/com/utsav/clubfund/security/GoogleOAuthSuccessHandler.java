package com.utsav.clubfund.security;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.user.GoogleOAuthService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.Duration;
import java.util.UUID;

@Component
public class GoogleOAuthSuccessHandler implements AuthenticationSuccessHandler {
    private static final Logger logger = LoggerFactory.getLogger(GoogleOAuthSuccessHandler.class);

    private final GoogleOAuthService googleOAuth;
    private final JwtService jwtService;
    private final String cookieName;
    private final boolean cookieSecure;
    private final String frontendUrl;

    public GoogleOAuthSuccessHandler(GoogleOAuthService googleOAuth, JwtService jwtService,
                                     @Value("${app.cookie.name}") String cookieName,
                                     @Value("${app.cookie.secure:true}") boolean cookieSecure,
                                     @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.googleOAuth = googleOAuth;
        this.jwtService = jwtService;
        this.cookieName = cookieName;
        this.cookieSecure = cookieSecure;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication)
            throws IOException, ServletException {
        String linkingUserId = sessionAttribute(request);
        boolean registering = googleOAuth.isRegistrationIntent(request);
        try {
            if (!(authentication.getPrincipal() instanceof OidcUser user)) {
                clearIntents(request);
                redirect(response, linkingUserId != null ? "/profile?google=failed" : registering ? "/register?google=failed" : "/login?google=failed");
                return;
            }
            String subject = user.getSubject();
            String email = user.getEmail();
            if (subject == null || subject.isBlank() || email == null || email.isBlank()
                    || !Boolean.TRUE.equals(user.getEmailVerified())) {
                clearIntents(request);
                redirect(response, linkingUserId != null ? "/profile?google=unverified" : registering ? "/register?google=unverified" : "/login?google=unverified");
                return;
            }
            if (linkingUserId != null) {
                googleOAuth.link(UUID.fromString(linkingUserId), subject, email, cookieValue(request));
                clearLinkIntent(request);
                redirect(response, "/profile?google=linked");
                return;
            }
            if (registering) {
                Object nameAttribute = user.getAttributes().get("name");
                String name = nameAttribute instanceof String value ? value : "";
                googleOAuth.prepareRegistration(subject, email, name, request);
                redirect(response, "/register?google=verified");
                return;
            }
            var token = googleOAuth.login(subject, email, request.getRemoteAddr());
            response.addHeader(HttpHeaders.SET_COOKIE, authCookie(token.value(), jwtService.ttl()).toString());
            redirect(response, "/");
        } catch (ApiException | IllegalArgumentException exception) {
            clearIntents(request);
            logger.info("Google authentication was not completed: {}", exception.getMessage());
            boolean accountNotLinked = exception instanceof ApiException apiException
                && "This Google account is not linked to a club account.".equals(apiException.getMessage());
            boolean accountAlreadyExists = exception instanceof ApiException apiException
                && "This Google account already has a club account. Sign in instead.".equals(apiException.getMessage());
            String destination = linkingUserId != null ? "/profile?google=failed"
                : registering ? accountAlreadyExists ? "/login?google=already-linked" : "/register?google=failed"
                : accountNotLinked ? "/login?google=not-linked" : "/login?google=failed";
            redirect(response, destination);
        }
    }

    private @Nullable String sessionAttribute(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        Object value = session == null ? null : session.getAttribute(GoogleOAuthService.LINKING_USER_SESSION_KEY);
        return value instanceof String userId ? userId : null;
    }

    private void clearLinkIntent(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session != null) session.removeAttribute(GoogleOAuthService.LINKING_USER_SESSION_KEY);
    }

    private void clearIntents(HttpServletRequest request) {
        clearLinkIntent(request);
        googleOAuth.clearPendingRegistration(request);
    }

    private @Nullable String cookieValue(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) return null;
        for (Cookie cookie : cookies) if (cookieName.equals(cookie.getName())) return cookie.getValue();
        return null;
    }

    private ResponseCookie authCookie(String value, Duration ttl) {
        return ResponseCookie.from(cookieName, value).httpOnly(true).secure(cookieSecure).sameSite("Lax").path("/").maxAge(ttl).build();
    }

    private void redirect(HttpServletResponse response, String path) throws IOException {
        response.sendRedirect(frontendUrl + path);
    }
}
