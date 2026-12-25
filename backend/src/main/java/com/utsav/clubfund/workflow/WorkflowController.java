package com.utsav.clubfund.workflow;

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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/festivals/{festivalId}/workflows")
@PreAuthorize("isAuthenticated()")
public class WorkflowController {
    private final WorkflowService service;

    public WorkflowController(WorkflowService service) { this.service = service; }

    @GetMapping
    public List<WorkflowDtos.WorkflowResponse> queue(@PathVariable @NonNull UUID festivalId,
                                                      @AuthenticationPrincipal @NonNull UUID actorId,
                                                      @RequestParam(required = false) String category) {
        return service.reviewQueue(festivalId, actorId, category);
    }

    @GetMapping("/mine")
    public List<WorkflowDtos.WorkflowResponse> mine(@PathVariable @NonNull UUID festivalId,
                                                     @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.mine(festivalId, actorId);
    }

    @GetMapping("/records")
    public List<WorkflowDtos.WorkflowResponse> records(@PathVariable @NonNull UUID festivalId,
                                                        @AuthenticationPrincipal @NonNull UUID actorId,
                                                        @RequestParam String category) {
        return service.records(festivalId, actorId, category);
    }

    @GetMapping("/payment-options")
    public List<WorkflowDtos.AgreementPaymentOption> paymentOptions(@PathVariable @NonNull UUID festivalId,
                                                                     @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.paymentOptions(festivalId, actorId);
    }

    @GetMapping("/{requestId}")
    public WorkflowDtos.WorkflowResponse get(@PathVariable @NonNull UUID festivalId,
                                              @PathVariable @NonNull UUID requestId,
                                              @AuthenticationPrincipal @NonNull UUID actorId) {
        return service.get(festivalId, requestId, actorId);
    }

    @PostMapping
    public WorkflowDtos.WorkflowResponse create(@PathVariable @NonNull UUID festivalId,
                                                 @AuthenticationPrincipal @NonNull UUID actorId,
                                                 @Valid @RequestBody WorkflowDtos.CreateRequest request,
                                                 @RequestHeader("Idempotency-Key") String key) {
        return service.create(festivalId, actorId, request, key);
    }

    @PostMapping("/{requestId}/decision")
    public WorkflowDtos.WorkflowResponse decide(@PathVariable @NonNull UUID festivalId,
                                                 @PathVariable @NonNull UUID requestId,
                                                 @AuthenticationPrincipal @NonNull UUID actorId,
                                                 @Valid @RequestBody WorkflowDtos.DecisionRequest request,
                                                 @RequestHeader("Idempotency-Key") String key) {
        return service.decide(festivalId, requestId, actorId, request, key);
    }
}
