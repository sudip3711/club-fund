package com.utsav.clubfund.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ProductionCookieSecurityGuardTest {
    @Test
    void rejectsInsecureCookiesInProduction() {
        assertThrows(IllegalStateException.class, () -> new ProductionCookieSecurityGuard(false));
    }

    @Test
    void acceptsSecureCookiesInProduction() {
        assertDoesNotThrow(() -> new ProductionCookieSecurityGuard(true));
    }
}
