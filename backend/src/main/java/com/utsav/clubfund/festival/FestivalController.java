package com.utsav.clubfund.festival;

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
@RequestMapping("/api/v1/festivals")
public class FestivalController {
    private final FestivalService service;
    public FestivalController(FestivalService service) { this.service = service; }

    @GetMapping
    public List<FestivalDtos.FestivalResponse> list(@AuthenticationPrincipal @NonNull UUID actorId) { return service.list(actorId); }

    @PostMapping
    @PreAuthorize("hasAuthority('FESTIVAL_MANAGE')")
    public FestivalDtos.FestivalResponse create(@AuthenticationPrincipal @NonNull UUID actorId,
                                                @Valid @RequestBody FestivalDtos.CreateFestivalRequest request,
                                                @RequestHeader("Idempotency-Key") String key) {
        return service.create(actorId, request, key);
    }

    @GetMapping("/{festivalId}/dashboard")
    public FestivalDtos.DashboardResponse dashboard(@AuthenticationPrincipal @NonNull UUID actorId, @PathVariable @NonNull UUID festivalId) {
        return service.dashboard(festivalId, actorId);
    }

    @GetMapping("/{festivalId}/donors/{donorId}/commitment")
    public FestivalDtos.CommitmentSummary commitment(@AuthenticationPrincipal @NonNull UUID actorId,
                                                     @PathVariable @NonNull UUID festivalId,
                                                     @PathVariable @NonNull UUID donorId) {
        return service.commitment(actorId, festivalId, donorId);
    }
}
