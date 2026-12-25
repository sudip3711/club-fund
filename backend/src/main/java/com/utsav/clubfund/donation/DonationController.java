package com.utsav.clubfund.donation;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/festivals/{festivalId}")
public class DonationController {
    private final DonationService service;
    public DonationController(DonationService service) { this.service = service; }

    @PostMapping("/donations")
    @PreAuthorize("hasAuthority('DONATION_CREATE')")
    public DonationDtos.DonationResponse create(@PathVariable @NonNull UUID festivalId, @AuthenticationPrincipal @NonNull UUID actorId,
                                                @Valid @RequestBody DonationDtos.CreateRequest request,
                                                @RequestHeader("Idempotency-Key") String key) {
        return service.create(festivalId, actorId, request, key);
    }

    @GetMapping("/donations/mine")
    @PreAuthorize("hasAuthority('DONATION_VIEW_OWN')")
    public List<DonationDtos.DonationResponse> mine(@PathVariable @NonNull UUID festivalId, @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.mine(festivalId, actorId);
    }

    @GetMapping("/donations/all")
    @PreAuthorize("hasAuthority('DONATION_VIEW_ALL')")
    public List<DonationDtos.DonationResponse> all(@PathVariable @NonNull UUID festivalId) {
        return service.all(festivalId);
    }

    @GetMapping("/donations/{donationId}")
    public DonationDtos.DonationResponse get(@PathVariable @NonNull UUID festivalId, @PathVariable @NonNull UUID donationId,
                                             @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.get(festivalId, donationId, actorId);
    }

    @GetMapping("/reviews/donations")
    @PreAuthorize("hasAuthority('DONATION_APPROVE')")
    public List<DonationDtos.ReviewResponse> pending(@PathVariable @NonNull UUID festivalId, @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.pending(festivalId, actorId);
    }

    @PostMapping("/donations/{donationId}/decision")
    @PreAuthorize("hasAuthority('DONATION_APPROVE')")
    public DonationDtos.DonationResponse decide(@PathVariable @NonNull UUID festivalId, @PathVariable @NonNull UUID donationId,
                                                @AuthenticationPrincipal @NonNull UUID actorId, @Valid @RequestBody DonationDtos.DecisionRequest request,
                                                @RequestHeader("Idempotency-Key") String key) {
        return service.decide(festivalId, donationId, actorId, request.decision(), request.reason(), key);
    }
}
