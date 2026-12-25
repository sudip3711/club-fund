package com.utsav.clubfund.notification;

import org.jspecify.annotations.NonNull;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
@PreAuthorize("isAuthenticated()")
public class NotificationController {
    private final NotificationService service;

    public NotificationController(NotificationService service) { this.service = service; }

    @GetMapping
    public NotificationDtos.Inbox inbox(@AuthenticationPrincipal @NonNull UUID userId) { return service.inbox(userId); }

    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount(@AuthenticationPrincipal @NonNull UUID userId) {
        return Map.of("unreadCount", service.unreadCount(userId));
    }

    @PatchMapping("/{notificationId}/read")
    public void markRead(@AuthenticationPrincipal @NonNull UUID userId, @PathVariable @NonNull UUID notificationId) {
        service.markRead(userId, notificationId);
    }

    @PostMapping("/read-all")
    public void markAllRead(@AuthenticationPrincipal @NonNull UUID userId) { service.markAllRead(userId); }
}
