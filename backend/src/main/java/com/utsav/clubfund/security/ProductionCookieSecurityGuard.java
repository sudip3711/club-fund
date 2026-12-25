package com.utsav.clubfund.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("production")
public class ProductionCookieSecurityGuard {
    public ProductionCookieSecurityGuard(@Value("${app.cookie.secure:true}") boolean secureCookie) {
        if (!secureCookie) {
            throw new IllegalStateException("Secure cookies must be enabled when the production profile is active.");
        }
    }
}
