CREATE TABLE donor_merge_history (
    id UUID PRIMARY KEY,
    source_donor_id UUID NOT NULL REFERENCES donors(id),
    surviving_donor_id UUID NOT NULL REFERENCES donors(id),
    actor_id UUID NOT NULL REFERENCES users(id),
    reason VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (source_donor_id)
);

CREATE INDEX donors_merged_into_idx ON donors(merged_into_id) WHERE merged_into_id IS NOT NULL;
