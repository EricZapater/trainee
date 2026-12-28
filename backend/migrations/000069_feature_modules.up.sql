INSERT INTO system_settings (key, value)
VALUES (
    'feature_modules',
    '{"academia":{"enabled":true,"allowed_roles":["atleta","entrenador","admin"]}}'::jsonb
)
ON CONFLICT (key) DO NOTHING;
