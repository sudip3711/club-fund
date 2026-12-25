package com.utsav.clubfund.common;

import java.time.OffsetDateTime;
import java.util.UUID;

public final class AuditDtos {
    private AuditDtos() { }
    public record AuditEntry(UUID id, String actorName, String action, String entityType, UUID entityId,
                             String beforeValues, String afterValues, String reason, boolean viaAdminPanel,
                             OffsetDateTime occurredAt) { }
}
