package com.utsav.clubfund.user;

import com.utsav.clubfund.common.AuditService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Component
public class BootstrapRunner implements CommandLineRunner {
    private static final String SUPER_ADMIN_ROLE = "00000000-0000-0000-0000-000000000004";
    private final UserAccountRepository users;
    private final JdbcTemplate jdbc;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final String phone;
    private final String name;
    private final String password;

    public BootstrapRunner(UserAccountRepository users, JdbcTemplate jdbc, PasswordEncoder encoder, AuditService audit,
                          @Value("${app.bootstrap.phone}") String phone,
                          @Value("${app.bootstrap.name}") String name,
                          @Value("${app.bootstrap.password}") String password) {
        this.users = users; this.jdbc = jdbc; this.encoder = encoder; this.audit = audit; this.phone = phone; this.name = name; this.password = password;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (users.count() > 0) return;
        if (phone == null || phone.isBlank() || name == null || name.isBlank() || password == null || password.isBlank()) {
            throw new IllegalStateException("Set APP_BOOTSTRAP_PHONE, APP_BOOTSTRAP_NAME and APP_BOOTSTRAP_PASSWORD before the first start.");
        }
        String normalized = PhoneNumbers.normalize(phone);
        if (password.length() < 8 || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalStateException("The one-time bootstrap password must be 8 to 64 characters and at most 72 UTF-8 bytes.");
        }
        UserAccount admin = users.saveAndFlush(new UserAccount(UUID.randomUUID(), name.trim(), normalized, encoder.encode(password), null, MemberStatus.ACTIVE, true));
        jdbc.update("INSERT INTO user_roles(id, user_id, role_id, assigned_by) VALUES (?, ?, ?, ?)", UUID.randomUUID(), admin.getId(), UUID.fromString(SUPER_ADMIN_ROLE), admin.getId());
        audit.record(null, "BOOTSTRAP_SUPER_ADMIN_CREATED", "USER", admin.getId(), null, java.util.Map.of("phone", PhoneNumbers.mask(normalized), "mustChangePassword", true), "First-run bootstrap", true);
    }
}
