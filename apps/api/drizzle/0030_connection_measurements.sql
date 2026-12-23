-- A connection had one switch for two things: sleep and steps from devices, and measurements of
-- the body. They are two switches now, and each connection keeps what it could read.
UPDATE assistant_connections SET allow = allow || jsonb_build_object('measurements', COALESCE(allow->'body', 'false'::jsonb));
