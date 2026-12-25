package com.utsav.clubfund.security;

import com.utsav.clubfund.user.GoogleOAuthService;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

@Component
public class GoogleOAuthFailureHandler implements AuthenticationFailureHandler {
    private static final Logger logger = LoggerFactory.getLogger(GoogleOAuthFailureHandler.class);

    private final GoogleOAuthService googleOAuth;
    private final String frontendUrl;

    public GoogleOAuthFailureHandler(GoogleOAuthService googleOAuth,
                                     @Value("${app.frontend-url:http://localhost:3000}") String frontendUrl) {
        this.googleOAuth = googleOAuth;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
    }

    @Override
    public void onAuthenticationFailure(HttpServletRequest request, HttpServletResponse response, AuthenticationException exception)
            throws IOException, ServletException {
        HttpSession session = request.getSession(false);
        boolean linking = session != null && session.getAttribute(GoogleOAuthService.LINKING_USER_SESSION_KEY) instanceof String;
        boolean registering = googleOAuth.isRegistrationIntent(request);
        if (linking && session != null) session.removeAttribute(GoogleOAuthService.LINKING_USER_SESSION_KEY);
        googleOAuth.clearPendingRegistration(request);
        String errorCode = exception instanceof OAuth2AuthenticationException oauthException
            ? oauthException.getError().getErrorCode()
            : exception.getClass().getSimpleName();
        logger.warn("Google OAuth callback failed with error code: {}", errorCode);
        response.sendRedirect(frontendUrl + (linking ? "/profile?google=failed" : registering ? "/register?google=failed" : "/login?google=failed"));
    }
}
