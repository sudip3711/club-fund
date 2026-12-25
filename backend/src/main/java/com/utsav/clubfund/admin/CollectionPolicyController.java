package com.utsav.clubfund.admin;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/settings/collection-policy")
@PreAuthorize("isAuthenticated()")
public class CollectionPolicyController {
    private final SettingsService service;

    public CollectionPolicyController(SettingsService service) { this.service = service; }

    @GetMapping
    public SettingsDtos.CollectionPolicy get() { return service.collectionPolicy(); }
}
