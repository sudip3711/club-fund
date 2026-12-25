package com.utsav.clubfund.user;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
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
@RequestMapping("/api/v1/membership/requests")
public class MembershipController {
    private final MembershipService service;
    public MembershipController(MembershipService service) { this.service = service; }

    @GetMapping
    @PreAuthorize("hasAuthority('MEMBERSHIP_REVIEW')")
    public List<AuthDtos.MemberResponse> pending() { return service.pending(); }

    @PostMapping("/{requestId}/decision")
    @PreAuthorize("hasAuthority('MEMBERSHIP_REVIEW')")
    public AuthDtos.MemberResponse decide(@AuthenticationPrincipal @NonNull UUID actorId, @PathVariable @NonNull UUID requestId,
                                          @Valid @RequestBody DecisionRequest request,
                                          @RequestHeader("Idempotency-Key") String key) {
        return service.decide(actorId, requestId, request.decision(), request.reason(), key);
    }

    public record DecisionRequest(@NotBlank String decision, @Size(max = 500) String reason) { }
}
