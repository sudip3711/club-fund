package com.utsav.clubfund.donor;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/donors")
public class DonorController {
    private final DonorService service;
    public DonorController(DonorService service) { this.service = service; }

    @GetMapping
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public DonorDtos.DonorPageResponse list(@RequestParam @NonNull UUID festivalId,
                                             @RequestParam(defaultValue = "0") int page,
                                             @RequestParam(defaultValue = "10") int size) {
        return service.list(festivalId, page, size);
    }

    @GetMapping("/search")
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public List<DonorDtos.DonorResponse> search(@RequestParam @NonNull UUID festivalId,
                                                @AuthenticationPrincipal @NonNull UUID actorId,
                                                @RequestParam(defaultValue = "") String q) {
        return service.search(festivalId, actorId, q);
    }

    @GetMapping("/unlinked")
    @PreAuthorize("hasAuthority('DONOR_CREATE')")
    public List<DonorDtos.DonorResponse> searchUnlinked(@RequestParam @NonNull UUID festivalId,
                                                        @AuthenticationPrincipal @NonNull UUID actorId,
                                                        @RequestParam(defaultValue = "") String q) {
        return service.searchUnlinked(festivalId, actorId, q);
    }

    @PostMapping("/{donorId}/festivals")
    @PreAuthorize("hasAuthority('DONOR_CREATE')")
    public DonorDtos.DonorResponse linkToFestival(@PathVariable @NonNull UUID donorId,
                                                  @RequestParam @NonNull UUID festivalId,
                                                  @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.linkToFestival(festivalId, donorId, actorId);
    }

    @GetMapping("/{donorId}")
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public DonorDtos.DonorResponse get(@PathVariable @NonNull UUID donorId, @RequestParam @NonNull UUID festivalId) {
        return service.get(festivalId, donorId);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('DONOR_CREATE')")
    public DonorDtos.DonorResponse create(@RequestParam @NonNull UUID festivalId,
                                          @AuthenticationPrincipal @NonNull UUID actorId, @Valid @RequestBody DonorDtos.CreateRequest request,
                                          @RequestHeader("Idempotency-Key") String key) {
        return service.create(festivalId, actorId, request, key);
    }

    @PostMapping("/merge")
    @PreAuthorize("hasAuthority('DONOR_MERGE')")
    public DonorDtos.DonorResponse merge(@RequestParam @NonNull UUID festivalId,
                                         @AuthenticationPrincipal @NonNull UUID actorId,
                                         @Valid @RequestBody DonorDtos.MergeRequest request,
                                         @RequestHeader("Idempotency-Key") String key) {
        return service.merge(festivalId, actorId, request, key);
    }

    @PatchMapping("/{donorId}")
    @PreAuthorize("hasAuthority('DONOR_EDIT_DETAILS')")
    public DonorDtos.DonorResponse updateContact(@RequestParam @NonNull UUID festivalId,
                                                 @AuthenticationPrincipal @NonNull UUID actorId, @PathVariable @NonNull UUID donorId,
                                                 @Valid @RequestBody DonorDtos.ContactUpdateRequest request) {
        return service.updateContact(festivalId, actorId, donorId, request);
    }

    @PatchMapping("/{donorId}/name")
    @PreAuthorize("hasAuthority('DONOR_RENAME')")
    public DonorDtos.DonorResponse rename(@RequestParam @NonNull UUID festivalId,
                                          @AuthenticationPrincipal @NonNull UUID actorId, @PathVariable @NonNull UUID donorId,
                                          @Valid @RequestBody DonorDtos.RenameRequest request,
                                          @RequestHeader("Idempotency-Key") String key) {
        return service.rename(festivalId, actorId, donorId, request, key);
    }

    @GetMapping("/{donorId}/history")
    @PreAuthorize("hasAuthority('DONOR_VIEW_FULL')")
    public List<DonorDtos.HistoryEntry> history(@PathVariable @NonNull UUID donorId, @RequestParam @NonNull UUID festivalId) {
        return service.history(festivalId, donorId);
    }

    @GetMapping("/{donorId}/summary")
    @PreAuthorize("hasAuthority('DONOR_VIEW_FULL')")
    public DonorDtos.DonorSummary summary(@PathVariable @NonNull UUID donorId, @RequestParam @NonNull UUID festivalId) {
        return service.summary(festivalId, donorId);
    }
}
