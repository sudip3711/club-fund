package com.utsav.clubfund.notification;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public final class NotificationDtos {
    private NotificationDtos() { }
    public record Item(UUID id, String kind, String title, String body, String href,
                       OffsetDateTime createdAt, OffsetDateTime readAt) { }
    public record Inbox(List<Item> items, long unreadCount) { }
}
