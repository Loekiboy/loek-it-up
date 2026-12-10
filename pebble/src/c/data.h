#pragma once
#include <pebble.h>

#define LIST_ID_LEN 40
#define STATUS_TEXT_LEN 64

#define FIELD_SEP '\x1f'
#define RECORD_SEP '\x1e'

// Status van de verbinding (codes 0..3 komen van de telefoon).
typedef enum {
  CONN_OK = 0,
  CONN_LOGGED_OUT = 1,
  CONN_OFFLINE = 2,
  CONN_LOADING = 3,
  CONN_NO_PHONE = 10,
} ConnStatus;

// Waar de huidige lijsten vandaan komen.
typedef enum {
  LISTS_NONE = 0,
  LISTS_CACHE,
  LISTS_PHONE,
} ListsSource;

typedef enum {
  WORDS_IDLE = 0,
  WORDS_LOADING,
  WORDS_READY,
  WORDS_ERROR,
} WordsState;

typedef enum {
  MASTERY_NEW = 0,
  MASTERY_LEARNING = 1,
  MASTERY_MASTERED = 2,
} Mastery;

void data_init(void);
void data_deinit(void);

// --- Status ---
ConnStatus data_status(void);
void data_set_status(ConnStatus status, const char *text);
const char *data_status_text(void);

// --- Lijsten ---
ListsSource data_lists_source(void);
int data_list_count(void);
const char *data_list_id(int i);
const char *data_list_title(int i);
const char *data_list_subtitle(int i);
const char *data_list_lang_from(int i);
const char *data_list_lang_to(int i);
int data_list_words(int i);
int data_list_pct(int i);
int data_find_list(const char *id);
// LISTS-bericht verwerken. Geeft true als de volledige set nu binnen is.
bool data_lists_chunk(int index, int total, const char *text, size_t len);
bool data_lists_loading(void);
int data_lists_progress_pct(void);
void data_lists_clear(void);
void data_lists_load_cache(void);

// --- Woorden (van een lijst tegelijk) ---
WordsState data_words_state(void);
const char *data_words_list_id(void);
// Begin met laden voor deze lijst (oude woorden worden vrijgegeven).
void data_words_expect(const char *list_id);
// WORDS-bericht verwerken. Geeft true als dit bericht bij de verwachte lijst hoort.
bool data_words_chunk(const char *list_id, int index, int total, const char *text, size_t len);
void data_words_timeout(void);
void data_words_set_error(const char *text);
const char *data_words_error(void);
int data_words_count(void);
int data_words_total(void);
bool data_words_partial(void);
int data_words_progress_pct(void);
void data_words_clear(void);

const char *data_word_term(int i);
const char *data_word_def(int i);
int data_word_correct(int i);
int data_word_wrong(int i);
Mastery data_word_mastery(int i);
bool data_word_is_hard(int i);
int data_words_hard_count(void);
int data_words_mastered_count(void);
// known: 1 = ken ik, 0 = nog niet, -1/-2 = ongedaan maken.
void data_word_apply(int i, int known);
