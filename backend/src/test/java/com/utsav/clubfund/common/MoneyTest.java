package com.utsav.clubfund.common;

import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class MoneyTest {
    @Test
    void acceptsPositiveAmountsWithAtMostTwoFractionalDigits() {
        assertEquals(new BigDecimal("10.20"), Money.positive("10.2"));
    }

    @Test
    void rejectsZeroNegativeMalformedAndOutOfRangeAmounts() {
        for (String value : List.of("0", "-1", "1.001", "1e3", "10000000000")) {
            assertThrows(RuntimeException.class, () -> Money.positive(value), value);
        }
    }
}
