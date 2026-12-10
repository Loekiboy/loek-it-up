#pragma once
#include <pebble.h>

// Berichttypes (zie SPEC.md).
#define MSG_LISTS 1
#define MSG_WORDS 2
#define MSG_STATUS 3
#define MSG_SETTINGS 4
#define MSG_ERROR 5
#define MSG_GET_LISTS 10
#define MSG_GET_WORDS 11
#define MSG_RESULT 12
#define MSG_SESSION_END 13
#define MSG_SET_PREFS 14

#define LOAD_TIMEOUT_MS 8000

void comm_init(void);
void comm_deinit(void);

// Vraagt de lijsten op (met time-out van 8 s als er nog niets is).
void comm_request_lists(void);
// Vraagt de woorden van een lijst op (oude woorden worden vrijgegeven).
void comm_request_words(const char *list_id);
// known: 1 = ken ik, 0 = nog niet, -1 / -2 = ongedaan maken.
void comm_send_result(const char *list_id, int index, int known);
void comm_send_session_end(const char *list_id, int count, int correct);
// Stuurt Richting/Schudden (gewijzigd op het horloge) naar de telefoon.
void comm_send_prefs(int direction, int shuffle);
