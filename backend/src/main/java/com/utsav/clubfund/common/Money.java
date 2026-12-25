package com.utsav.clubfund.common;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.regex.Pattern;

public final class Money {
    private static final Pattern DECIMAL = Pattern.compile("^\\d{1,10}(?:\\.\\d{1,2})?$");
    private Money() { }

    public static BigDecimal positive(String value) {
        if (value == null || !DECIMAL.matcher(value.trim()).matches()) {
            throw ApiException.badRequest("Amount must be a positive decimal string with up to two decimal places.");
        }
        BigDecimal amount = new BigDecimal(value.trim()).setScale(2, RoundingMode.HALF_UP);
        if (amount.signum() <= 0) throw ApiException.badRequest("Amount must be greater than zero.");
        return amount;
    }

    public static String string(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP).toPlainString();
    }
}
