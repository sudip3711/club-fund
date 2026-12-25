package com.utsav.clubfund.user;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.security.JwtService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.jspecify.annotations.Nullable;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService authService;
    private final GoogleOAuthService googleOAuthService;
    private final @NonNull String cookieName;
    private final boolean cookieSecure;
    private final @NonNull Duration ttl;

    public AuthController(AuthService authService, GoogleOAuthService googleOAuthService, JwtService jwtService,
                          @Value("${app.cookie.name}") String cookieName,
                          @Value("${app.cookie.secure:true}") boolean cookieSecure) {
        this.authService = authService;
        this.googleOAuthService = googleOAuthService;
        this.cookieName = Objects.requireNonNull(cookieName);
        this.cookieSecure = cookieSecure;
        this.ttl = Objects.requireNonNull(jwtService.ttl());
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken csrfToken) { return Map.of("token", csrfToken.getToken()); }

    @GetMapping("/google/status")
    public GoogleOAuthService.GoogleStatus googleStatus(@AuthenticationPrincipal @Nullable UUID userId) {
        return googleOAuthService.status(userId);
    }

    @PostMapping("/google/link/start")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> startGoogleLink(@AuthenticationPrincipal @NonNull UUID userId, HttpServletRequest request) {
        googleOAuthService.beginLink(userId, request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/google/register/start")
    public ResponseEntity<Void> startGoogleRegistration(HttpServletRequest request) {
        googleOAuthService.beginRegistration(request);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/google/register/status")
    public GoogleOAuthService.GoogleRegistrationStatus googleRegistrationStatus(HttpServletRequest request) {
        return googleOAuthService.registrationStatus(request);
    }

    @PostMapping("/google/register")
    public AuthDtos.RegistrationResponse registerWithGoogle(@Valid @RequestBody AuthDtos.GoogleRegisterRequest request,
                                                            HttpServletRequest httpRequest) {
        GoogleOAuthService.PendingGoogleRegistration google = googleOAuthService.pendingRegistration(httpRequest);
        if (google == null) throw ApiException.badRequest("Verify your Google account before submitting a membership request.");
        AuthDtos.RegistrationResponse response = authService.registerWithGoogle(
            request, google.subject(), google.email(), httpRequest.getRemoteAddr());
        googleOAuthService.clearPendingRegistration(httpRequest);
        return response;
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDtos.LoginResponse> login(@Valid @RequestBody AuthDtos.LoginRequest request, HttpServletRequest httpRequest) {
        AuthService.LoginResult result = authService.login(request.phone(), request.password(), httpRequest.getRemoteAddr());
        return ResponseEntity.ok().header(HttpHeaders.SET_COOKIE, authCookie(Objects.requireNonNull(result.token().value()), ttl).toString())
            .body(new AuthDtos.LoginResponse(result.mustChangePassword()));
    }

    @PostMapping("/register")
    public AuthDtos.RegistrationResponse register(@Valid @RequestBody AuthDtos.RegisterRequest request, HttpServletRequest httpRequest) {
        return authService.register(request, httpRequest.getRemoteAddr());
    }

    @GetMapping("/me")
    public AuthDtos.MemberResponse me(@AuthenticationPrincipal @NonNull UUID userId,
                                      @RequestParam(required = false) UUID festivalId) {
        return authService.me(userId, festivalId);
    }

    @GetMapping("/profile")
    @PreAuthorize("isAuthenticated()")
    public AuthDtos.ProfileResponse profile(@AuthenticationPrincipal @NonNull UUID userId) { return authService.profile(userId); }

    @PatchMapping("/profile")
    @PreAuthorize("isAuthenticated()")
    public AuthDtos.ProfileResponse updateProfile(@AuthenticationPrincipal @NonNull UUID userId,
                                                  @Valid @RequestBody AuthDtos.ProfileUpdateRequest request) {
        return authService.updateProfile(userId, request);
    }

    @PostMapping("/password")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> changePassword(@AuthenticationPrincipal @NonNull UUID userId, @Valid @RequestBody AuthDtos.PasswordChangeRequest request) {
        authService.changePassword(userId, request.currentPassword(), request.newPassword());
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, authCookie("", Objects.requireNonNull(Duration.ZERO)).toString()).build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        String token = null;
        Cookie[] cookies = request.getCookies();
        if (cookies != null) {
            for (Cookie cookie : cookies) {
                if (cookieName.equals(cookie.getName())) {
                    token = cookie.getValue();
                    break;
                }
            }
        }
        authService.logout(token);
        return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, authCookie("", Objects.requireNonNull(Duration.ZERO)).toString()).build();
    }

    private ResponseCookie authCookie(@NonNull String value, @NonNull Duration age) {
        return ResponseCookie.from(cookieName, value).httpOnly(true).secure(cookieSecure).sameSite("Lax").path("/").maxAge(age).build();
    }
}
