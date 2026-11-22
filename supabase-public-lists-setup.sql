-- === Supabase SQL: Sta openbaar zoeken naar woordenlijsten toe ===

-- Zorg ervoor dat Row Level Security (RLS) is ingeschakeld (waarschijnlijk al het geval)
ALTER TABLE word_lists ENABLE ROW LEVEL SECURITY;

-- Verwijder de policy als die al bestaat om conflicten te voorkomen
DROP POLICY IF EXISTS "Anyone can read public lists" ON word_lists;

-- Maak de policy aan die ALLE gebruikers (ook niet ingelogd / anoniem) toestaat
-- om woordenlijsten te lezen waarbij is_public = true.
CREATE POLICY "Anyone can read public lists" ON word_lists
    FOR SELECT
    USING (is_public = true);

-- Zorg ervoor dat anonieme gebruikers data kunnen ophalen:
-- Supabase maakt gebruik van rollen. De anonieme rol heet 'anon'.
GRANT SELECT ON word_lists TO anon;
GRANT SELECT ON word_lists TO authenticated;
