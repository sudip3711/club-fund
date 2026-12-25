package com.utsav.clubfund.admin;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.Money;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class SettingsService {
    private static final Pattern PREFIX = Pattern.compile("^[A-Za-z0-9-]{1,12}$");
    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public SettingsService(JdbcTemplate jdbc, AuditService audit) { this.jdbc = jdbc; this.audit = audit; }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('SYSTEM_CONFIG')")
    public SettingsDtos.SettingsResponse get() { return response(readAll()); }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public SettingsDtos.CollectionPolicy collectionPolicy() {
        Map<String, String> values = readAll();
        return new SettingsDtos.CollectionPolicy(values.getOrDefault("clubName", "Utsav"), values.getOrDefault("verificationThreshold", "10000.00"),
            Integer.parseInt(values.getOrDefault("backdatingDays", "7")));
    }

    @Transactional
    @PreAuthorize("hasAuthority('SYSTEM_CONFIG')")
    public SettingsDtos.SettingsResponse update(@NonNull UUID actorId, SettingsDtos.UpdateRequest request) {
        String name = request.clubName().trim();
        String threshold = Money.string(Money.positive(request.verificationThreshold()));
        int backdating = request.backdatingDays();
        String prefix = request.receiptPrefix().trim();
        if (name.isBlank()) throw ApiException.badRequest("Enter a club name.");
        if (!java.util.Set.of(0, 3, 7).contains(backdating)) throw ApiException.badRequest("Choose no backdating, 3 days, or 7 days.");
        if (!PREFIX.matcher(prefix).matches()) throw ApiException.badRequest("The receipt prefix may contain letters, numbers, or hyphens.");
        Map<String, String> before = readAll();
        Map<String, String> values = Map.of("clubName", name, "verificationThreshold", threshold,
            "backdatingDays", Integer.toString(backdating), "receiptPrefix", prefix);
        values.forEach((key, value) -> jdbc.update("""
            INSERT INTO club_settings(setting_key, setting_value, updated_by, updated_at) VALUES (?, ?, ?, now())
            ON CONFLICT(setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by, updated_at = now()
            """, key, value, actorId));
        audit.record(actorId, "CLUB_SETTINGS_UPDATED", "SETTINGS", null, before, values, null, true);
        return response(values);
    }

    private Map<String, String> readAll() {
        Map<String, String> values = new HashMap<>();
        jdbc.query("SELECT setting_key, setting_value FROM club_settings", (java.sql.ResultSet rs) -> {
            while (rs.next()) values.put(rs.getString(1), rs.getString(2));
        });
        return values;
    }

    private SettingsDtos.SettingsResponse response(Map<String, String> values) {
        try {
            return new SettingsDtos.SettingsResponse(values.getOrDefault("clubName", "Utsav"),
                values.getOrDefault("verificationThreshold", "10000.00"),
                Integer.parseInt(values.getOrDefault("backdatingDays", "7")), values.getOrDefault("receiptPrefix", "UT"));
        } catch (NumberFormatException exception) { throw new IllegalStateException("Club settings contain an invalid backdating value", exception); }
    }
}
