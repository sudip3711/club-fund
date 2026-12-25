package com.utsav.clubfund.report;

import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/festivals/{festivalId}/reports")
@PreAuthorize("hasAuthority('REPORT_VIEW')")
public class ReportController {
    private final ReportService service;

    public ReportController(ReportService service) { this.service = service; }

    @GetMapping("/{type}")
    public ReportDtos.ReportResponse get(@PathVariable @NonNull UUID festivalId, @PathVariable String type) {
        return service.get(festivalId, type);
    }
}
