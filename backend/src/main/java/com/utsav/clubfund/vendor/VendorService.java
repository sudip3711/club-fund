package com.utsav.clubfund.vendor;

import com.utsav.clubfund.common.ApiException;
import com.utsav.clubfund.common.AuditService;
import com.utsav.clubfund.common.IdempotencyService;
import com.utsav.clubfund.festival.FestivalRepository;
import com.utsav.clubfund.user.UserAccountRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

@Service
public class VendorService {
    private static final Set<String> VIEW_PERMISSIONS = Set.of("VENDOR_MANAGE", "EXPENSE_PAYMENT_RECORD", "EXPENSE_PAYMENT_VERIFY");
    private final JdbcTemplate jdbc;
    private final UserAccountRepository users;
    private final FestivalRepository festivals;
    private final IdempotencyService idempotency;
    private final AuditService audit;

    public VendorService(JdbcTemplate jdbc, UserAccountRepository users, FestivalRepository festivals, IdempotencyService idempotency, AuditService audit) {
        this.jdbc = jdbc; this.users = users; this.festivals = festivals; this.idempotency = idempotency; this.audit = audit;
    }

    @Transactional(readOnly = true)
    @PreAuthorize("isAuthenticated()")
    public List<VendorDtos.VendorResponse> list(@NonNull UUID festivalId, @NonNull UUID actorId, String query) {
        requireFestival(festivalId);
        if (users.findPermissionCodesForFestival(actorId, festivalId).stream().noneMatch(VIEW_PERMISSIONS::contains)) {
            throw ApiException.forbidden("You do not have permission to view vendors.");
        }
        String search = query == null ? "" : query.trim();
        if (search.length() > 120) throw ApiException.badRequest("Vendor search is too long.");
        String like = "%" + search.replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("""
            SELECT v.id, v.name, v.phone, v.locality, v.notes, v.status, v.created_at
            FROM vendors v JOIN vendor_festivals vf ON vf.vendor_id = v.id
            WHERE vf.festival_id = ? AND v.status = 'ACTIVE'
              AND (? = '' OR v.name ILIKE ? ESCAPE '\\' OR COALESCE(v.locality, '') ILIKE ? ESCAPE '\\')
            ORDER BY v.name LIMIT 300
            """, (rs, rowNum) -> response(rs), festivalId, search, like, like);
    }

    @Transactional(readOnly = true)
    @PreAuthorize("hasAuthority('VENDOR_MANAGE')")
    public List<VendorDtos.VendorResponse> searchUnlinked(@NonNull UUID festivalId, String query) {
        requireFestival(festivalId);
        String search = query == null ? "" : query.trim();
        if (search.length() < 2) return List.of();
        if (search.length() > 120) throw ApiException.badRequest("Vendor search is too long.");
        String like = "%" + search.replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.query("""
            SELECT v.id, v.name, v.phone, v.locality, v.notes, v.status, v.created_at
            FROM vendors v
            WHERE v.status = 'ACTIVE'
              AND NOT EXISTS (
                  SELECT 1 FROM vendor_festivals vf
                  WHERE vf.vendor_id = v.id AND vf.festival_id = ?
              )
              AND (v.name ILIKE ? ESCAPE '\\' OR COALESCE(v.locality, '') ILIKE ? ESCAPE '\\')
            ORDER BY v.name LIMIT 10
            """, (rs, rowNum) -> response(rs), festivalId, like, like);
    }

    @Transactional
    @PreAuthorize("hasAuthority('VENDOR_MANAGE')")
    public VendorDtos.VendorResponse create(@NonNull UUID festivalId, @NonNull UUID actorId, VendorDtos.CreateRequest request, String key) {
        requireFestival(festivalId);
        String name = request.name().trim().replaceAll("\\s+", " ");
        if (name.isBlank()) throw ApiException.badRequest("Enter the vendor name.");
        String phone = blankToNull(request.phone());
        String locality = blankToNull(request.locality());
        String notes = blankToNull(request.notes());
        String canonical = "vendor:" + festivalId + ":" + name.toLowerCase() + ":" + phone + ":" + locality + ":" + notes;
        var replay = idempotency.claim(actorId, key, canonical, "vendor");
        if (replay.isPresent()) {
            UUID vendorId = Objects.requireNonNull(replay.get());
            linkVendorToFestival(festivalId, vendorId);
            return load(vendorId);
        }
        if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS(SELECT 1 FROM vendors WHERE status = 'ACTIVE' AND lower(name) = lower(?))", Boolean.class, name))) {
            throw ApiException.conflict("A vendor with that name already exists. Link the shared vendor profile to this festival instead.");
        }
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO vendors(id, name, phone, locality, notes, created_by, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?)", id, name, phone, locality, notes, actorId, actorId);
        linkVendorToFestival(festivalId, id);
        audit.record(actorId, "VENDOR_CREATED", "VENDOR", id, null,
            Map.of("festivalId", festivalId, "name", name, "locality", locality == null ? "" : locality), null, false);
        idempotency.complete(actorId, key, id);
        return load(id);
    }

    @Transactional
    @PreAuthorize("hasAuthority('VENDOR_MANAGE')")
    public VendorDtos.VendorResponse linkToFestival(@NonNull UUID festivalId, @NonNull UUID vendorId, @NonNull UUID actorId) {
        requireFestival(festivalId);
        VendorDtos.VendorResponse vendor = load(vendorId);
        if (vendor == null || !"ACTIVE".equals(vendor.status())) throw ApiException.notFound("Vendor not found.");
        int linked = linkVendorToFestival(festivalId, vendorId);
        if (linked > 0) {
            audit.record(actorId, "VENDOR_LINKED_TO_FESTIVAL", "VENDOR", vendorId, null,
                Map.of("festivalId", festivalId), null, false);
        }
        return vendor;
    }

    private int linkVendorToFestival(UUID festivalId, UUID vendorId) {
        return jdbc.update("""
            INSERT INTO vendor_festivals(festival_id, vendor_id)
            VALUES (?, ?)
            ON CONFLICT DO NOTHING
            """, festivalId, vendorId);
    }

    private void requireFestival(UUID festivalId) {
        if (!festivals.existsById(festivalId)) throw ApiException.notFound("Festival not found.");
    }

    private VendorDtos.VendorResponse load(UUID id) {
        return jdbc.query("SELECT id, name, phone, locality, notes, status, created_at FROM vendors WHERE id = ?",
            rs -> rs.next() ? response(rs) : null, id);
    }

    private VendorDtos.VendorResponse response(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new VendorDtos.VendorResponse(rs.getObject("id", UUID.class), rs.getString("name"), rs.getString("phone"),
            rs.getString("locality"), rs.getString("notes"), rs.getString("status"), rs.getObject("created_at", OffsetDateTime.class));
    }

    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
