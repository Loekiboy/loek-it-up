#pragma once
#include <pebble.h>

typedef enum {
  SESSION_ALL = 0,  // alle woorden
  SESSION_HARD,     // niet beheerst en minstens 1x fout
  SESSION_WRONG,    // de fouten van de vorige ronde
  SESSION_REPEAT,   // dezelfde woorden als de vorige ronde
} SessionMode;

#define RESULT_NONE 0
#define RESULT_KNOWN 1
#define RESULT_WRONG 2

// Bouwt een nieuwe ronde uit de geladen woorden. False als er geen kaartjes zijn.
bool session_start(SessionMode mode);
void session_free(void);

bool session_active(void);
int session_size(void);
int session_pos(void);
bool session_finished(void);
int session_word(int pos);
// True als de voorkant van dit kaartje de vertaling is.
bool session_reversed(int pos);
int session_result(int pos);
int session_correct(void);
int session_wrong(void);

// Beantwoordt het huidige kaartje en gaat door naar het volgende.
void session_answer(bool known);
// Zet het vorige kaartje terug. False als er niets terug te zetten is.
bool session_undo(void);
// Stuurt SESSION_END (één keer per ronde, alleen als er iets geoefend is).
void session_report_end(void);
