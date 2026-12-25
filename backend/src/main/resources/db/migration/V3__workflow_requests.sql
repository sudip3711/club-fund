CREATE TABLE workflow_requests (
    id UUID PRIMARY KEY,
    festival_id UUID NOT NULL REFERENCES festivals(id),
    category VARCHAR(24) NOT NULL CHECK (category IN (
        'EXPENSE', 'HANDOVER', 'PAYMENT', 'AGREEMENT', 'ONLINE', 'FUNDS', 'BUDGET', 'CLOSING', 'REVERSAL', 'ROLES', 'BATCH', 'IN_KIND'
    )),
    subject VARCHAR(180) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    created_by UUID NOT NULL REFERENCES users(id),
    reviewed_by UUID REFERENCES users(id),
    rejection_reason VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_at TIMESTAMPTZ
);

CREATE INDEX workflow_requests_queue_idx ON workflow_requests(festival_id, category, status, created_at);
CREATE INDEX workflow_requests_owner_idx ON workflow_requests(festival_id, created_by, created_at DESC);

CREATE TABLE vendors (
    id UUID PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(32),
    locality VARCHAR(160),
    notes VARCHAR(500),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_by UUID NOT NULL REFERENCES users(id),
    updated_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX vendors_name_search_idx ON vendors(lower(name)) WHERE status = 'ACTIVE';

ALTER TABLE donations ADD COLUMN online_verified_by UUID REFERENCES users(id);
ALTER TABLE donations ADD COLUMN online_verified_at TIMESTAMPTZ;

-- The role guide allows Committee to review vendor payments and propose reversals.
INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000002', id FROM permissions
WHERE code IN ('EXPENSE_PAYMENT_VERIFY', 'REVERSAL_REQUEST')
ON CONFLICT DO NOTHING;

-- Members can prepare an expense request; only Cashier and Super Admin can approve it.
INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000001', id FROM permissions
WHERE code = 'EXPENSE_REQUEST'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions(role_id, permission_id)
SELECT '00000000-0000-0000-0000-000000000001', id FROM permissions
WHERE code = 'DONOR_VIEW_FULL'
ON CONFLICT DO NOTHING;

INSERT INTO role_permissions(role_id, permission_id)
SELECT ur.role_id, p.id FROM (VALUES
    ('00000000-0000-0000-0000-000000000001'::uuid),
    ('00000000-0000-0000-0000-000000000003'::uuid)
) ur(role_id) CROSS JOIN permissions p
WHERE p.code = 'COMMITMENT_MANAGE'
ON CONFLICT DO NOTHING;

-- Separating a handover request from review prevents Members from approving other collectors' cash.
INSERT INTO permissions(id, code, description) VALUES
  ('10000000-0000-0000-0000-000000000045', 'HANDOVER_REQUEST', 'Submit a cash handover for review')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions(role_id, permission_id)
SELECT role_id, '10000000-0000-0000-0000-000000000045' FROM role_permissions
WHERE permission_id = '10000000-0000-0000-0000-000000000024'
ON CONFLICT DO NOTHING;
