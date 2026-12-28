-- Migració 000059: Missatgeria interna + Sol·licituds de cotxe compartit + Notificacions Push mòbil (Web Push)

CREATE TABLE IF NOT EXISTS missatges_converses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuari_a_id UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    usuari_b_id UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    ultim_missatge_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_missatges_converses_order CHECK (usuari_a_id < usuari_b_id),
    CONSTRAINT uq_missatges_converses_pair UNIQUE (usuari_a_id, usuari_b_id)
);

CREATE INDEX IF NOT EXISTS idx_missatges_converses_a ON missatges_converses (usuari_a_id);
CREATE INDEX IF NOT EXISTS idx_missatges_converses_b ON missatges_converses (usuari_b_id);
CREATE INDEX IF NOT EXISTS idx_missatges_converses_last ON missatges_converses (ultim_missatge_at DESC);

CREATE TABLE IF NOT EXISTS missatges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversa_id UUID NOT NULL REFERENCES missatges_converses(id) ON DELETE CASCADE,
    emissor_id UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    receptor_id UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    cos TEXT NOT NULL,
    tipus TEXT NOT NULL DEFAULT 'normal' CHECK (tipus IN ('normal', 'carpool_solicitud', 'carpool_resposta')),
    ref_event_tipus TEXT NOT NULL DEFAULT '',
    ref_event_id UUID,
    ref_entry_id UUID,
    ref_estat TEXT NOT NULL DEFAULT '',
    llegit_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_missatges_conversa_time ON missatges (conversa_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_missatges_unread ON missatges (receptor_id) WHERE llegit_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_missatges_ref_entry ON missatges (ref_entry_id) WHERE ref_entry_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS push_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuari_id UUID NOT NULL REFERENCES usuaris(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth_secret TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions (usuari_id);
