package com.utsav.clubfund.donation;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/festivals/{festivalId}/commitments")
public class CommitmentController {
    private final CommitmentService service;
    public CommitmentController(CommitmentService service) { this.service = service; }

    @GetMapping
    @PreAuthorize("hasAuthority('DONOR_SEARCH')")
    public java.util.List<CommitmentDtos.CommitmentListItem> list(@PathVariable @NonNull UUID festivalId) {
        return service.list(festivalId);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('COMMITMENT_MANAGE')")
    public CommitmentDtos.CommitmentResponse create(@PathVariable @NonNull UUID festivalId, @AuthenticationPrincipal @NonNull UUID actorId,
                                                    @Valid @RequestBody CommitmentDtos.CreateRequest request,
                                                    @RequestHeader("Idempotency-Key") String key) {
        return service.create(festivalId, actorId, request, key);
    }

    @PatchMapping("/{commitmentId}")
    @PreAuthorize("hasAuthority('COMMITMENT_MANAGE')")
    public CommitmentDtos.CommitmentResponse revise(@PathVariable @NonNull UUID festivalId, @PathVariable @NonNull UUID commitmentId,
                                                    @AuthenticationPrincipal @NonNull UUID actorId,
                                                    @Valid @RequestBody CommitmentDtos.RevisionRequest request,
                                                    @RequestHeader("Idempotency-Key") String key) {
        return service.revise(festivalId, commitmentId, actorId, request.expectedAmount(), request.reason(), key);
    }
}
