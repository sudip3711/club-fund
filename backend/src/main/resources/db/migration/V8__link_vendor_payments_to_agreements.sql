ALTER TABLE workflow_requests
    ADD COLUMN agreement_id UUID REFERENCES workflow_requests(id);

ALTER TABLE workflow_requests
    ADD CONSTRAINT workflow_payment_agreement_only
    CHECK (agreement_id IS NULL OR category = 'PAYMENT');

CREATE INDEX workflow_payments_by_agreement_idx
    ON workflow_requests(festival_id, agreement_id, status)
    WHERE category = 'PAYMENT' AND agreement_id IS NOT NULL;
