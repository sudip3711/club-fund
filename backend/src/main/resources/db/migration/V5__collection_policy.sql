ALTER TABLE donations ADD COLUMN collection_date DATE;
UPDATE donations SET collection_date = (created_at AT TIME ZONE 'Asia/Kolkata')::date;
ALTER TABLE donations ALTER COLUMN collection_date SET DEFAULT ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date);
ALTER TABLE donations ALTER COLUMN collection_date SET NOT NULL;
CREATE INDEX donations_festival_collection_date_idx ON donations(festival_id, collection_date DESC);

ALTER TABLE donations ADD COLUMN online_verification_required BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE donations SET online_verification_required = TRUE WHERE method <> 'CASH';
