ALTER TABLE form_questions
    DROP COLUMN IF EXISTS permet_altres;

ALTER TABLE user_status_history
    DROP COLUMN IF EXISTS observacions,
    DROP COLUMN IF EXISTS motiu;

ALTER TABLE usuaris
    DROP COLUMN IF EXISTS onboarding_notificat_perfil_at,
    DROP COLUMN IF EXISTS onboarding_notificat_activat_at,
    DROP COLUMN IF EXISTS es_estadistiques,
    DROP COLUMN IF EXISTS must_change_password;
