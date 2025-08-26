DROP TABLE IF EXISTS user;

CREATE TABLE IF NOT EXISTS user (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sso_provider TEXT NOT NULL,           -- e.g., 'google', 'microsoft', 'okta'
    sso_subject_id TEXT NOT NULL,         -- The unique ID from the SSO provider
    email TEXT NOT NULL,                  -- User's email from SSO provider
    display_name TEXT,                    -- Full name or display name
    avatar_url TEXT,                      -- Profile picture URL
    
    -- Composite unique constraint to prevent duplicate accounts
    UNIQUE(sso_provider, sso_subject_id)
);