CREATE TABLE festival_user_roles (
    id UUID PRIMARY KEY,
    festival_id UUID NOT NULL REFERENCES festivals(id),
    user_id UUID NOT NULL REFERENCES users(id),
    role_id UUID NOT NULL REFERENCES roles(id),
    assigned_by UUID NOT NULL REFERENCES users(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX festival_user_roles_one_active_role_idx
    ON festival_user_roles(festival_id, user_id) WHERE revoked_at IS NULL;
CREATE INDEX festival_user_roles_user_festival_idx
    ON festival_user_roles(user_id, festival_id) WHERE revoked_at IS NULL;
