package com.utsav.clubfund.festival;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/festivals/{festivalId}/team")
@PreAuthorize("hasAnyAuthority('ADMIN_PANEL_ACCESS', 'ROLE_ASSIGN')")
public class FestivalTeamController {
    private final FestivalTeamService service;

    public FestivalTeamController(FestivalTeamService service) { this.service = service; }

    @GetMapping
    public List<FestivalTeamDtos.TeamMember> list(@AuthenticationPrincipal @NonNull UUID actorId,
                                                   @PathVariable @NonNull UUID festivalId) {
        return service.list(actorId, festivalId);
    }

    @GetMapping("/search")
    public List<FestivalTeamDtos.PersonOption> search(@AuthenticationPrincipal @NonNull UUID actorId,
                                                       @PathVariable @NonNull UUID festivalId,
                                                       @RequestParam(defaultValue = "") String query) {
        return service.search(actorId, festivalId, query);
    }

    @PostMapping
    public FestivalTeamDtos.TeamMember assignExisting(@AuthenticationPrincipal @NonNull UUID actorId,
                                                        @PathVariable @NonNull UUID festivalId,
                                                        @Valid @RequestBody FestivalTeamDtos.ExistingMemberRequest request) {
        return service.assignExisting(actorId, festivalId, request);
    }

    @PostMapping("/new")
    public FestivalTeamDtos.TeamMember createAndAssign(@AuthenticationPrincipal @NonNull UUID actorId,
                                                        @PathVariable @NonNull UUID festivalId,
                                                        @Valid @RequestBody FestivalTeamDtos.NewMemberRequest request) {
        return service.createAndAssign(actorId, festivalId, request);
    }

    @DeleteMapping("/{userId}")
    public void remove(@AuthenticationPrincipal @NonNull UUID actorId,
                       @PathVariable @NonNull UUID festivalId,
                       @PathVariable @NonNull UUID userId) {
        service.remove(actorId, festivalId, userId);
    }
}
