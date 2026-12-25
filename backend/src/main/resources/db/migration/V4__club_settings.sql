CREATE TABLE club_settings (
    setting_key VARCHAR(60) PRIMARY KEY,
    setting_value VARCHAR(500) NOT NULL,
    updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO club_settings(setting_key, setting_value) VALUES
    ('clubName', 'Utsav'),
    ('verificationThreshold', '10000.00'),
    ('backdatingDays', '7'),
    ('receiptPrefix', 'UT');
