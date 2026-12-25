package com.utsav.clubfund.vendor;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/vendors")
@PreAuthorize("isAuthenticated()")
public class VendorController {
    private final VendorService service;

    public VendorController(VendorService service) { this.service = service; }

    @GetMapping
    public List<VendorDtos.VendorResponse> list(@RequestParam(defaultValue = "") String q,
                                                @RequestParam @NonNull UUID festivalId,
                                                @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.list(festivalId, actorId, q);
    }

    @GetMapping("/unlinked")
    @PreAuthorize("hasAuthority('VENDOR_MANAGE')")
    public List<VendorDtos.VendorResponse> searchUnlinked(@RequestParam @NonNull UUID festivalId,
                                                          @RequestParam(defaultValue = "") String q) {
        return service.searchUnlinked(festivalId, q);
    }

    @PostMapping
    public VendorDtos.VendorResponse create(@AuthenticationPrincipal @NonNull UUID actorId,
                                            @RequestParam @NonNull UUID festivalId,
                                            @Valid @RequestBody VendorDtos.CreateRequest request,
                                            @RequestHeader("Idempotency-Key") String key) {
        return service.create(festivalId, actorId, request, key);
    }

    @PostMapping("/{vendorId}/festivals")
    @PreAuthorize("hasAuthority('VENDOR_MANAGE')")
    public VendorDtos.VendorResponse linkToFestival(@PathVariable @NonNull UUID vendorId,
                                                     @RequestParam @NonNull UUID festivalId,
                                                     @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.linkToFestival(festivalId, vendorId, actorId);
    }
}
