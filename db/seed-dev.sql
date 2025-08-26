-- This file should only be used in development/testing environments
DELETE FROM user;

INSERT INTO user (sso_provider, sso_subject_id, email, display_name) 
VALUES ('google', '108234567890123456789', 'test.user@example.com', 'Test User');