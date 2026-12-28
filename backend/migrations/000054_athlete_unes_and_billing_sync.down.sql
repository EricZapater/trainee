-- 000054_athlete_unes_and_billing_sync.down.sql

ALTER TABLE form_responses
    DROP COLUMN IF EXISTS sincronitzat_fitxa_at;

DROP TABLE IF EXISTS atleta_unitats_negoci;
