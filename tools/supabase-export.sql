-- =====================================================
-- Export van alle Loek it Up-data uit Supabase in één JSON.
-- Plak dit in Supabase Dashboard → SQL Editor → Run.
-- Klik daarna op de cel in de kolom "export" → kopieer de waarde
-- en sla op als api/supabase-export.json (NIET committen, staat in .gitignore).
--
-- Wachtwoorden worden als bcrypt-hash meegenomen, zodat iedereen
-- met hetzelfde wachtwoord kan blijven inloggen.
-- =====================================================

SELECT json_build_object(
    'users', (
        SELECT coalesce(json_agg(json_build_object(
            'id', u.id,
            'email', u.email,
            'encrypted_password', u.encrypted_password,
            'created_at', u.created_at
        )), '[]'::json)
        FROM auth.users u
        WHERE u.email IS NOT NULL AND u.encrypted_password IS NOT NULL AND u.encrypted_password <> ''
    ),
    'word_lists', (SELECT coalesce(json_agg(w), '[]'::json) FROM public.word_lists w),
    'shares',     (SELECT coalesce(json_agg(s), '[]'::json) FROM public.shares s WHERE s.expires_at > now()),
    'feedback',   (SELECT coalesce(json_agg(f), '[]'::json) FROM public.feedback f)
) AS export;
