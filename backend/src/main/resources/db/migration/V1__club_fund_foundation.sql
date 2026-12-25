CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE users (
    id UUID PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    phone_e164 VARCHAR(20) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    address VARCHAR(300),
    status VARCHAR(24) NOT NULL CHECK (status IN ('PENDING_APPROVAL', 'ACTIVE', 'REJECTED', 'INACTIVE', 'REMOVED')),
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    temp_password_expires_at TIMESTAMPTZ,
    token_version INTEGER NOT NULL DEFAULT 0,
    failed_login_count INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    password_changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version BIGINT NOT NULL DEFAULT 0
);

CREATE TABLE roles (
    id UUID PRIMARY KEY,
    code VARCHAR(40) NOT NULL UNIQUE,
    display_name VARCHAR(80) NOT NULL,
    protected BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE permissions (
    id UUID PRIMARY KEY,
    code VARCHAR(60) NOT NULL UNIQUE,
    description VARCHAR(240) NOT NULL
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id),
    permission_id UUID NOT NULL REFERENCES permissions(id),
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    role_id UUID NOT NULL REFERENCES roles(id),
    assigned_by UUID REFERENCES users(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ,
    UNIQUE (user_id, role_id, revoked_at)
);
CREATE INDEX user_roles_active_user_idx ON user_roles(user_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX user_roles_one_active_idx ON user_roles(user_id, role_id) WHERE revoked_at IS NULL;

CREATE TABLE user_permission_grants (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    permission_id UUID NOT NULL REFERENCES permissions(id),
    granted_by UUID REFERENCES users(id),
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ
);

CREATE TABLE jwt_denylist (
    jti UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    expires_at TIMESTAMPTZ NOT NULL,
    denied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX jwt_denylist_expiry_idx ON jwt_denylist(expires_at);

CREATE TABLE login_attempts (
    id BIGSERIAL PRIMARY KEY,
    phone_e164 VARCHAR(20) NOT NULL,
    ip_address VARCHAR(64),
    success BOOLEAN NOT NULL,
    attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_phone_time_idx ON login_attempts(phone_e164, attempted_at DESC);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY,
    actor_user_id UUID REFERENCES users(id),
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    before_values JSONB,
    after_values JSONB,
    reason VARCHAR(500),
    via_admin_panel BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX audit_logs_entity_idx ON audit_logs(entity_type, entity_id, occurred_at DESC);
CREATE INDEX audit_logs_actor_idx ON audit_logs(actor_user_id, occurred_at DESC);

CREATE FUNCTION reject_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs are append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION reject_audit_mutation();

CREATE TABLE idempotency_keys (
    id BIGSERIAL PRIMARY KEY,
    actor_user_id UUID NOT NULL REFERENCES users(id),
    idempotency_key VARCHAR(120) NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    resource_type VARCHAR(60) NOT NULL,
    resource_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    UNIQUE(actor_user_id, idempotency_key)
);

CREATE TABLE festivals (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    year INTEGER NOT NULL,
    start_date DATE,
    end_date DATE,
    status VARCHAR(20) NOT NULL CHECK (status IN ('PLANNING', 'ACTIVE', 'CLOSED', 'ARCHIVED')),
    created_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE(name, year)
);
CREATE INDEX festivals_status_year_idx ON festivals(status, year DESC);

CREATE TABLE donors (
    id UUID PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    name_normalized VARCHAR(150) NOT NULL,
    phone VARCHAR(32),
    locality VARCHAR(120),
    notes VARCHAR(500),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE', 'MERGED')),
    merged_into_id UUID REFERENCES donors(id),
    created_by UUID NOT NULL REFERENCES users(id),
    updated_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version BIGINT NOT NULL DEFAULT 0
);
CREATE INDEX donors_name_trgm_idx ON donors USING GIN(name_normalized gin_trgm_ops);
CREATE INDEX donors_phone_idx ON donors(phone);

CREATE TABLE contribution_commitments (
    id UUID PRIMARY KEY,
    festival_id UUID NOT NULL REFERENCES festivals(id),
    donor_id UUID NOT NULL REFERENCES donors(id),
    expected_amount NUMERIC(12,2) NOT NULL CHECK (expected_amount > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CANCELLED')),
    created_by UUID NOT NULL REFERENCES users(id),
    updated_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version BIGINT NOT NULL DEFAULT 0,
    UNIQUE(id, festival_id),
    UNIQUE(id, donor_id)
);
CREATE UNIQUE INDEX one_active_commitment_per_donor_festival ON contribution_commitments(festival_id, donor_id) WHERE status = 'ACTIVE';

CREATE TABLE donations (
    id UUID PRIMARY KEY,
    festival_id UUID NOT NULL REFERENCES festivals(id),
    donor_id UUID NOT NULL REFERENCES donors(id),
    donor_name_snapshot VARCHAR(150) NOT NULL,
    commitment_id UUID,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    method VARCHAR(24) NOT NULL CHECK (method IN ('CASH', 'UPI', 'BANK_TRANSFER')),
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'REVERSED')),
    online_reference VARCHAR(160),
    online_reference_normalized VARCHAR(160),
    note VARCHAR(500),
    entry_number VARCHAR(40) NOT NULL UNIQUE,
    receipt_number VARCHAR(40) UNIQUE,
    collected_by UUID NOT NULL REFERENCES users(id),
    created_by UUID NOT NULL REFERENCES users(id),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMPTZ,
    rejection_reason VARCHAR(500),
    reverses_id UUID REFERENCES donations(id),
    reversed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version BIGINT NOT NULL DEFAULT 0,
    FOREIGN KEY (commitment_id, festival_id) REFERENCES contribution_commitments(id, festival_id),
    FOREIGN KEY (commitment_id, donor_id) REFERENCES contribution_commitments(id, donor_id)
);
CREATE INDEX donations_festival_status_created_idx ON donations(festival_id, status, created_at DESC);
CREATE INDEX donations_collector_created_idx ON donations(collected_by, created_at DESC);
CREATE INDEX donations_donor_idx ON donations(donor_id, festival_id);
CREATE UNIQUE INDEX donations_online_reference_unique ON donations(online_reference_normalized) WHERE online_reference_normalized IS NOT NULL;

CREATE TABLE collection_submissions (
    id UUID PRIMARY KEY,
    festival_id UUID NOT NULL REFERENCES festivals(id),
    submitted_by UUID NOT NULL REFERENCES users(id),
    status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE collection_submission_items (
    submission_id UUID NOT NULL REFERENCES collection_submissions(id),
    donation_id UUID NOT NULL UNIQUE REFERENCES donations(id),
    PRIMARY KEY (submission_id, donation_id)
);

CREATE TABLE cash_handovers (
    id UUID PRIMARY KEY,
    festival_id UUID NOT NULL REFERENCES festivals(id),
    collector_id UUID NOT NULL REFERENCES users(id),
    cashier_id UUID NOT NULL REFERENCES users(id),
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    status VARCHAR(24) NOT NULL DEFAULT 'RECORDED',
    note VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE cash_handover_items (
    handover_id UUID NOT NULL REFERENCES cash_handovers(id),
    donation_id UUID NOT NULL UNIQUE REFERENCES donations(id),
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    PRIMARY KEY (handover_id, donation_id)
);

INSERT INTO roles(id, code, display_name, protected) VALUES
  ('00000000-0000-0000-0000-000000000001', 'MEMBER', 'Member', TRUE),
  ('00000000-0000-0000-0000-000000000002', 'COMMITTEE', 'Committee', TRUE),
  ('00000000-0000-0000-0000-000000000003', 'CASHIER', 'Cashier', TRUE),
  ('00000000-0000-0000-0000-000000000004', 'SUPER_ADMIN', 'Super Admin', TRUE);

INSERT INTO permissions(id, code, description) VALUES
  ('10000000-0000-0000-0000-000000000001', 'ADMIN_PANEL_ACCESS', 'Open the Super Admin panel'),
  ('10000000-0000-0000-0000-000000000002', 'USER_CREATE', 'Create a user directly'),
  ('10000000-0000-0000-0000-000000000003', 'TOKEN_REVOKE', 'Revoke user sessions'),
  ('10000000-0000-0000-0000-000000000004', 'ROLE_PERMISSION_EDIT', 'Edit role permission mappings'),
  ('10000000-0000-0000-0000-000000000005', 'SYSTEM_CONFIG', 'Manage system settings'),
  ('10000000-0000-0000-0000-000000000006', 'AUDIT_EXPORT', 'Export audit history'),
  ('10000000-0000-0000-0000-000000000007', 'BACKUP_VIEW', 'View backup status'),
  ('10000000-0000-0000-0000-000000000008', 'MEMBERSHIP_REVIEW', 'Review membership requests'),
  ('10000000-0000-0000-0000-000000000009', 'MEMBER_MANAGE', 'Manage member status'),
  ('10000000-0000-0000-0000-000000000010', 'ROLE_ASSIGN', 'Assign roles'),
  ('10000000-0000-0000-0000-000000000011', 'PASSWORD_RESET', 'Reset another member password'),
  ('10000000-0000-0000-0000-000000000012', 'ACCOUNT_UNLOCK', 'Unlock member accounts'),
  ('10000000-0000-0000-0000-000000000013', 'FESTIVAL_MANAGE', 'Create and manage festivals'),
  ('10000000-0000-0000-0000-000000000014', 'DONOR_SEARCH', 'Search the donor directory'),
  ('10000000-0000-0000-0000-000000000015', 'DONOR_CREATE', 'Create donors'),
  ('10000000-0000-0000-0000-000000000016', 'DONOR_EDIT_DETAILS', 'Update donor contact details'),
  ('10000000-0000-0000-0000-000000000017', 'DONOR_RENAME', 'Rename donors'),
  ('10000000-0000-0000-0000-000000000018', 'DONOR_MERGE', 'Merge duplicate donors'),
  ('10000000-0000-0000-0000-000000000019', 'DONOR_VIEW_FULL', 'View full donor profile and history'),
  ('10000000-0000-0000-0000-000000000020', 'COMMITMENT_MANAGE', 'Manage donor commitments'),
  ('10000000-0000-0000-0000-000000000021', 'DONATION_CREATE', 'Record donations'),
  ('10000000-0000-0000-0000-000000000022', 'DONATION_VIEW_OWN', 'View own donations'),
  ('10000000-0000-0000-0000-000000000023', 'DONATION_VIEW_ALL', 'View all donations'),
  ('10000000-0000-0000-0000-000000000024', 'SUBMISSION_CREATE', 'Create collection submissions'),
  ('10000000-0000-0000-0000-000000000025', 'DONATION_APPROVE', 'Approve other users donations'),
  ('10000000-0000-0000-0000-000000000026', 'HANDOVER_RECORD', 'Record physical cash handovers'),
  ('10000000-0000-0000-0000-000000000027', 'ONLINE_VERIFY', 'Verify online payment references'),
  ('10000000-0000-0000-0000-000000000028', 'EXPENSE_CATEGORY_MANAGE', 'Manage expense categories'),
  ('10000000-0000-0000-0000-000000000029', 'VENDOR_MANAGE', 'Manage vendors and agreements'),
  ('10000000-0000-0000-0000-000000000030', 'EXPENSE_REQUEST', 'Create expense requests'),
  ('10000000-0000-0000-0000-000000000031', 'EXPENSE_APPROVE', 'Approve expense requests'),
  ('10000000-0000-0000-0000-000000000032', 'EXPENSE_PAYMENT_RECORD', 'Record expense payments'),
  ('10000000-0000-0000-0000-000000000033', 'EXPENSE_PAYMENT_VERIFY', 'Verify expense payments'),
  ('10000000-0000-0000-0000-000000000034', 'REVERSAL_REQUEST', 'Request financial reversals'),
  ('10000000-0000-0000-0000-000000000035', 'REVERSAL_APPROVE', 'Approve another users reversal'),
  ('10000000-0000-0000-0000-000000000036', 'REPORT_VIEW', 'View reports'),
  ('10000000-0000-0000-0000-000000000037', 'AUDIT_VIEW', 'View audit history'),
  ('10000000-0000-0000-0000-000000000038', 'FUND_PROPOSE', 'Propose fund movements and refunds'),
  ('10000000-0000-0000-0000-000000000039', 'FUND_CONFIRM', 'Confirm independent fund decisions'),
  ('10000000-0000-0000-0000-000000000040', 'BUDGET_MANAGE', 'Manage fund budgets'),
  ('10000000-0000-0000-0000-000000000041', 'ACCOUNT_MANAGE', 'Manage club financial accounts'),
  ('10000000-0000-0000-0000-000000000042', 'REGISTER_CLOSE', 'Close and reconcile a cash register'),
  ('10000000-0000-0000-0000-000000000043', 'CLOSE_CONFIRM', 'Confirm a festival close or reopen'),
  ('10000000-0000-0000-0000-000000000044', 'IN_KIND_RECORD', 'Record in-kind gifts');

INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000001', id FROM permissions
WHERE code IN ('DONOR_SEARCH','DONOR_CREATE','DONOR_EDIT_DETAILS','DONATION_CREATE','DONATION_VIEW_OWN','SUBMISSION_CREATE','REPORT_VIEW','IN_KIND_RECORD');
INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000002', id FROM permissions
WHERE code IN ('MEMBERSHIP_REVIEW','MEMBER_MANAGE','ROLE_ASSIGN','PASSWORD_RESET','ACCOUNT_UNLOCK','FESTIVAL_MANAGE','DONOR_SEARCH','DONOR_CREATE','DONOR_EDIT_DETAILS','DONOR_RENAME','DONOR_MERGE','DONOR_VIEW_FULL','COMMITMENT_MANAGE','DONATION_CREATE','DONATION_VIEW_OWN','DONATION_VIEW_ALL','SUBMISSION_CREATE','EXPENSE_CATEGORY_MANAGE','VENDOR_MANAGE','EXPENSE_REQUEST','REVERSAL_APPROVE','REPORT_VIEW','AUDIT_VIEW','FUND_PROPOSE','BUDGET_MANAGE','ACCOUNT_MANAGE','IN_KIND_RECORD');
INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000003', id FROM permissions
WHERE code IN ('DONOR_SEARCH','DONOR_CREATE','DONOR_EDIT_DETAILS','DONOR_VIEW_FULL','DONATION_CREATE','DONATION_VIEW_OWN','DONATION_VIEW_ALL','SUBMISSION_CREATE','DONATION_APPROVE','HANDOVER_RECORD','ONLINE_VERIFY','EXPENSE_REQUEST','EXPENSE_APPROVE','EXPENSE_PAYMENT_RECORD','EXPENSE_PAYMENT_VERIFY','REVERSAL_REQUEST','REPORT_VIEW','AUDIT_VIEW','FUND_PROPOSE','FUND_CONFIRM','REGISTER_CLOSE','CLOSE_CONFIRM','IN_KIND_RECORD');
INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000004', id FROM permissions;
