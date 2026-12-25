ALTER TABLE users DROP CONSTRAINT users_status_check;
ALTER TABLE users ADD CONSTRAINT users_status_check
    CHECK (status IN ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'INACTIVE', 'REMOVED', 'BLOCKED'));
ALTER TABLE users ADD COLUMN blocked_from_status VARCHAR(24);
ALTER TABLE users ADD CONSTRAINT users_blocked_from_status_check
    CHECK (blocked_from_status IS NULL OR blocked_from_status IN ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'INACTIVE', 'REMOVED'));

CREATE TABLE user_notifications (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    kind VARCHAR(40) NOT NULL,
    title VARCHAR(140) NOT NULL,
    body VARCHAR(500) NOT NULL,
    href VARCHAR(240) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at TIMESTAMPTZ
);
CREATE INDEX user_notifications_inbox_idx ON user_notifications(user_id, created_at DESC);
CREATE INDEX user_notifications_unread_idx ON user_notifications(user_id, created_at DESC) WHERE read_at IS NULL;
