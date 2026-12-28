-- 000066: Performance and foreign-key indexes for ERP, forms, academy and training camps

CREATE INDEX IF NOT EXISTS idx_club_training_camps_article_created
    ON club_training_camps(article_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_form_questions_form_id ON form_questions(form_id);
CREATE INDEX IF NOT EXISTS idx_form_responses_form_id ON form_responses(form_id);
CREATE INDEX IF NOT EXISTS idx_form_answers_response_id ON form_answers(response_id);
CREATE INDEX IF NOT EXISTS idx_form_answers_question_id ON form_answers(question_id);

CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_estats
    ON fin_factures_venda(estat_document, estat_cobrament);
CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_entrenador ON fin_factures_venda(entrenador_id);
CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_article ON fin_factures_venda(article_id);
CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_subscripcio ON fin_factures_venda(subscripcio_id);
CREATE INDEX IF NOT EXISTS idx_fin_factures_venda_fita ON fin_factures_venda(fita_camp_id);

CREATE INDEX IF NOT EXISTS idx_fin_compres_proveidor ON fin_compres(proveidor_id);
CREATE INDEX IF NOT EXISTS idx_fin_compres_entrenador ON fin_compres(entrenador_id);
CREATE INDEX IF NOT EXISTS idx_fin_compres_estat ON fin_compres(estat_pagament);
CREATE INDEX IF NOT EXISTS idx_fin_compres_liquidacio ON fin_compres(liquidacio_id);

CREATE INDEX IF NOT EXISTS idx_fin_despeses_entrenador ON fin_despeses(entrenador_id);
CREATE INDEX IF NOT EXISTS idx_fin_despeses_estat ON fin_despeses(estat_pagament);

CREATE INDEX IF NOT EXISTS idx_fin_plans_camp_fites_pla ON fin_plans_camp_fites(pla_camp_id);
CREATE INDEX IF NOT EXISTS idx_fin_plans_camp_fites_factura ON fin_plans_camp_fites(factura_id);
CREATE INDEX IF NOT EXISTS idx_fin_plans_camp_fites_data ON fin_plans_camp_fites(data_prevista);

CREATE INDEX IF NOT EXISTS idx_fin_subscripcions_client ON fin_subscripcions(client_id);
CREATE INDEX IF NOT EXISTS idx_fin_subscripcions_activa_propera
    ON fin_subscripcions(activa, propera_data_facturacio);

CREATE INDEX IF NOT EXISTS idx_academia_visites_usuari ON academia_visites_llico(usuari_id);
CREATE INDEX IF NOT EXISTS idx_academia_progres_usuari ON academia_progres_videos(usuari_id);

CREATE INDEX IF NOT EXISTS idx_user_status_history_accio_created
    ON user_status_history(accio, created_at DESC);
