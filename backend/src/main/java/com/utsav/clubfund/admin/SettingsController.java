package com.utsav.clubfund.admin;

import jakarta.validation.Valid;
import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/settings")
@PreAuthorize("hasAuthority('SYSTEM_CONFIG')")
public class SettingsController {
    private final SettingsService service;
    public SettingsController(SettingsService service) { this.service = service; }

    @GetMapping
    public SettingsDtos.SettingsResponse get() { return service.get(); }

    @PutMapping
    public SettingsDtos.SettingsResponse update(@AuthenticationPrincipal @NonNull UUID actorId,
                                                @Valid @RequestBody SettingsDtos.UpdateRequest request) {
        return service.update(actorId, request);
    }
}
