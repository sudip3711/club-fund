package com.utsav.clubfund.user;

import com.utsav.clubfund.common.ApiException;

public final class PhoneNumbers {
    private PhoneNumbers() { }

    public static String normalize(String input) {
        if (input == null || input.isBlank()) throw ApiException.badRequest("Enter a mobile number.");
        String raw = input.trim();
        String digits = raw.replaceAll("\\D", "");
        if (raw.startsWith("00") && digits.startsWith("00")) digits = digits.substring(2);
        if (digits.length() == 10) digits = "91" + digits;
        else if (digits.length() == 11 && digits.startsWith("0")) digits = "91" + digits.substring(1);
        if (digits.length() < 8 || digits.length() > 15) throw ApiException.badRequest("Enter a valid mobile number.");
        return "+" + digits;
    }

    public static String mask(String phone) {
        if (phone == null || phone.length() < 7) return "••••••";
        return phone.substring(0, Math.min(3, phone.length())) + " " + "•".repeat(Math.max(2, phone.length() - 6)) + phone.substring(phone.length() - 3);
    }
}
