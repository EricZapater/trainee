DROP TABLE IF EXISTS club_carpool_entries;

ALTER TABLE club_sortida_inscripcions
    DROP COLUMN IF EXISTS estat_solicitud;

ALTER TABLE team_competition_participants
    DROP COLUMN IF EXISTS modalitat_id;

DROP TABLE IF EXISTS team_competition_modalitats;
