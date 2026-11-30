CREATE TABLE beta_ranked_settings (
    config_id INTEGER PRIMARY KEY CHECK (config_id = 1),
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    difficulty TEXT NOT NULL DEFAULT 'NORMAL' CHECK (difficulty IN ('EASY', 'NORMAL', 'HARD')),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO beta_ranked_settings (config_id) VALUES (1);
