#include "session.h"
#include "data.h"
#include "comm.h"
#include "storage.h"
#include "util.h"

#define FLAG_RESULT_MASK 0x03
#define FLAG_REVERSED 0x04

static uint16_t *s_deck;
static uint8_t *s_flags;
static int s_size;
static int s_pos;
static bool s_reported;
static char s_list_id[LIST_ID_LEN];

void session_free(void) {
  free(s_deck);
  free(s_flags);
  s_deck = NULL;
  s_flags = NULL;
  s_size = 0;
  s_pos = 0;
  s_reported = true;
}

static bool include_word(SessionMode mode, int word) {
  switch (mode) {
    case SESSION_HARD:
      return data_word_is_hard(word);
    case SESSION_ALL:
    default:
      return true;
  }
}

bool session_start(SessionMode mode) {
  int words = data_words_count();
  if (words <= 0) {
    return false;
  }
  // Bij een vorige ronde van een andere lijst kunnen WRONG/REPEAT niet.
  bool same_list = s_deck && strcmp(s_list_id, data_words_list_id()) == 0;
  if ((mode == SESSION_WRONG || mode == SESSION_REPEAT) && !same_list) {
    mode = SESSION_ALL;
  }

  int max = (mode == SESSION_WRONG || mode == SESSION_REPEAT) ? s_size : words;
  if (max <= 0) {
    return false;
  }
  uint16_t *deck = malloc(sizeof(uint16_t) * max);
  if (!deck) {
    return false;
  }
  int n = 0;
  if (mode == SESSION_WRONG || mode == SESSION_REPEAT) {
    for (int p = 0; p < s_size; p++) {
      bool wrong = (s_flags[p] & FLAG_RESULT_MASK) == RESULT_WRONG;
      if ((mode == SESSION_REPEAT || wrong) && s_deck[p] < words) {
        deck[n++] = s_deck[p];
      }
    }
  } else {
    for (int w = 0; w < words; w++) {
      if (include_word(mode, w)) {
        deck[n++] = (uint16_t)w;
      }
    }
  }
  if (n == 0) {
    free(deck);
    return false;
  }
  uint8_t *flags = malloc(n);
  if (!flags) {
    free(deck);
    return false;
  }

  Settings *st = storage_settings();
  if (st->shuffle) {
    // Fisher-Yates
    for (int i = n - 1; i > 0; i--) {
      int j = rand() % (i + 1);
      uint16_t tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
  }
  for (int i = 0; i < n; i++) {
    bool reversed;
    if (st->direction == DIRECTION_MIXED) {
      reversed = (rand() & 1) != 0;
    } else {
      reversed = st->direction == DIRECTION_DEF_FIRST;
    }
    flags[i] = reversed ? FLAG_REVERSED : 0;
  }

  session_free();
  s_deck = deck;
  s_flags = flags;
  s_size = n;
  s_pos = 0;
  s_reported = false;
  const char *id = data_words_list_id();
  utf8_copy(s_list_id, sizeof(s_list_id), id, strlen(id));
  storage_set_last_list(s_list_id);
  return true;
}

bool session_active(void) {
  return s_deck != NULL && s_size > 0;
}

int session_size(void) {
  return s_size;
}

int session_pos(void) {
  return s_pos;
}

bool session_finished(void) {
  return s_pos >= s_size;
}

int session_word(int pos) {
  return (pos >= 0 && pos < s_size) ? s_deck[pos] : -1;
}

bool session_reversed(int pos) {
  return (pos >= 0 && pos < s_size) ? (s_flags[pos] & FLAG_REVERSED) != 0 : false;
}

int session_result(int pos) {
  return (pos >= 0 && pos < s_size) ? (s_flags[pos] & FLAG_RESULT_MASK) : RESULT_NONE;
}

static int count_result(int result) {
  int n = 0;
  for (int i = 0; i < s_size; i++) {
    if ((s_flags[i] & FLAG_RESULT_MASK) == result) {
      n++;
    }
  }
  return n;
}

int session_correct(void) {
  return count_result(RESULT_KNOWN);
}

int session_wrong(void) {
  return count_result(RESULT_WRONG);
}

void session_answer(bool known) {
  if (s_pos >= s_size) {
    return;
  }
  int word = s_deck[s_pos];
  s_flags[s_pos] = (uint8_t)((s_flags[s_pos] & FLAG_REVERSED) | (known ? RESULT_KNOWN : RESULT_WRONG));
  data_word_apply(word, known ? 1 : 0);
  comm_send_result(s_list_id, word, known ? 1 : 0);
  storage_count_card(1);
  s_pos++;
}

bool session_undo(void) {
  if (s_pos <= 0 || s_size == 0) {
    return false;
  }
  s_pos--;
  int result = s_flags[s_pos] & FLAG_RESULT_MASK;
  int word = s_deck[s_pos];
  if (result != RESULT_NONE) {
    int undo = (result == RESULT_KNOWN) ? -1 : -2;
    data_word_apply(word, undo);
    comm_send_result(s_list_id, word, undo);
    storage_count_card(-1);
  }
  s_flags[s_pos] &= FLAG_REVERSED;
  return true;
}

void session_report_end(void) {
  if (s_reported || !s_deck) {
    return;
  }
  s_reported = true;
  int answered = session_correct() + session_wrong();
  if (answered > 0) {
    comm_send_session_end(s_list_id, answered, session_correct());
  }
}
