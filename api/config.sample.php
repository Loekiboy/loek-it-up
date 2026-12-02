<?php
// =====================================================
// Loek it Up — server-configuratie
// Kopieer dit bestand naar config.php en vul je gegevens in.
// config.php staat in .gitignore en wordt NOOIT publiek.
// =====================================================

return [
    // MySQL-database (aanmaken in het Webreus-controlepaneel → MySQL-databases)
    'db_host' => 'localhost',
    'db_name' => 'JOUW_DATABASE',
    'db_user' => 'JOUW_DB_GEBRUIKER',
    'db_pass' => 'JOUW_DB_WACHTWOORD',

    // Geheime sleutel voor install.php en import-supabase.php.
    // Kies een lange willekeurige tekst. Leeg = die scripts staan uit.
    'admin_key' => '',

    // Feedback-mails gaan naar dit adres (leeg = alleen opslaan in de database)
    'feedback_to' => '',
    // Afzender van feedback-mails; gebruik een adres op je eigen domein
    'mail_from' => 'noreply@oerlemans.tv',

    // Hoe lang iemand ingelogd blijft (dagen)
    'session_days' => 60,
];
