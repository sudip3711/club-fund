CREATE TABLE donor_festivals (
    festival_id UUID NOT NULL REFERENCES festivals(id),
    donor_id UUID NOT NULL REFERENCES donors(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (festival_id, donor_id)
);
CREATE INDEX donor_festivals_donor_idx ON donor_festivals(donor_id);

CREATE TABLE vendor_festivals (
    festival_id UUID NOT NULL REFERENCES festivals(id),
    vendor_id UUID NOT NULL REFERENCES vendors(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (festival_id, vendor_id)
);
CREATE INDEX vendor_festivals_vendor_idx ON vendor_festivals(vendor_id);

WITH donor_activity AS (
    SELECT donor_id, festival_id FROM donations
    UNION
    SELECT donor_id, festival_id FROM contribution_commitments
)
INSERT INTO donor_festivals(festival_id, donor_id)
SELECT DISTINCT activity.festival_id, history.id
FROM donor_activity activity
JOIN donors history ON history.id = activity.donor_id
UNION
SELECT DISTINCT activity.festival_id, COALESCE(history.merged_into_id, history.id)
FROM donor_activity activity
JOIN donors history ON history.id = activity.donor_id
JOIN donors current_donor ON current_donor.id = COALESCE(history.merged_into_id, history.id)
WHERE current_donor.status = 'ACTIVE'
ON CONFLICT DO NOTHING;

INSERT INTO vendor_festivals(festival_id, vendor_id)
SELECT DISTINCT workflow.festival_id, vendor.id
FROM vendors vendor
JOIN workflow_requests workflow
  ON lower(trim(vendor.name)) = lower(trim(COALESCE(
      NULLIF(workflow.details->>'vendor', ''),
      CASE WHEN workflow.category IN ('AGREEMENT', 'PAYMENT') THEN NULLIF(workflow.subject, '') END
  )))
WHERE vendor.status = 'ACTIVE'
  AND (SELECT COUNT(*) FROM vendors candidate
       WHERE candidate.status = 'ACTIVE' AND lower(trim(candidate.name)) = lower(trim(vendor.name))) = 1
  AND (workflow.details ? 'vendor' OR workflow.category IN ('AGREEMENT', 'PAYMENT'))
ON CONFLICT DO NOTHING;

ALTER TABLE donations
    ADD CONSTRAINT donations_donor_festival_scope_fk
    FOREIGN KEY (festival_id, donor_id) REFERENCES donor_festivals(festival_id, donor_id);

ALTER TABLE contribution_commitments
    ADD CONSTRAINT commitments_donor_festival_scope_fk
    FOREIGN KEY (festival_id, donor_id) REFERENCES donor_festivals(festival_id, donor_id);
