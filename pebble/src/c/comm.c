#include "comm.h"
#include "data.h"
#include "storage.h"
#include "reminder.h"
#include "ui.h"
#include "util.h"

// ---------------------------------------------------------------------------
// Uitgaande wachtrij: berichten gaan één voor één, met nieuwe pogingen bij fouten.

#if defined(PBL_PLATFORM_APLITE)
#define QUEUE_SIZE 10
#define INBOX_MAX 1300
#else
#define QUEUE_SIZE 32
#define INBOX_MAX 2048
#endif
#define OUTBOX_SIZE 256
#define RETRY_MIN_MS 250
#define RETRY_MAX_MS 8000
#define BUSY_RETRY_MS 100

typedef struct {
  uint8_t type;
  int8_t known;
  uint16_t index;
  uint16_t count;
  uint16_t total;
  char list_id[LIST_ID_LEN];
} OutMsg;

static OutMsg s_queue[QUEUE_SIZE];
static int s_head;
static int s_len;
static bool s_in_flight;
static uint32_t s_backoff = RETRY_MIN_MS;
static AppTimer *s_retry_timer;
static AppTimer *s_lists_timer;
static AppTimer *s_words_timer;

static void send_next(void);

static void retry_cb(void *ctx) {
  (void)ctx;
  s_retry_timer = NULL;
  send_next();
}

static void schedule_retry(uint32_t ms) {
  if (s_retry_timer) {
    app_timer_reschedule(s_retry_timer, ms);
  } else {
    s_retry_timer = app_timer_register(ms, retry_cb, NULL);
  }
}

static void send_next(void) {
  if (s_in_flight || s_len == 0 || s_retry_timer) {
    return;
  }
  OutMsg *m = &s_queue[s_head];
  DictionaryIterator *iter = NULL;
  AppMessageResult res = app_message_outbox_begin(&iter);
  if (res != APP_MSG_OK || !iter) {
    schedule_retry(BUSY_RETRY_MS);
    return;
  }
  dict_write_int32(iter, MESSAGE_KEY_Type, m->type);
  switch (m->type) {
    case MSG_GET_WORDS:
      dict_write_cstring(iter, MESSAGE_KEY_ListId, m->list_id);
      break;
    case MSG_RESULT:
      dict_write_cstring(iter, MESSAGE_KEY_ListId, m->list_id);
      dict_write_int32(iter, MESSAGE_KEY_Index, m->index);
      dict_write_int32(iter, MESSAGE_KEY_Known, m->known);
      break;
    case MSG_SESSION_END:
      dict_write_cstring(iter, MESSAGE_KEY_ListId, m->list_id);
      dict_write_int32(iter, MESSAGE_KEY_Count, m->count);
      dict_write_int32(iter, MESSAGE_KEY_Total, m->total);
      break;
    case MSG_SET_PREFS:
      dict_write_int32(iter, MESSAGE_KEY_Direction, m->count);
      dict_write_int32(iter, MESSAGE_KEY_Shuffle, m->total);
      break;
    default:
      break;
  }
  res = app_message_outbox_send();
  if (res == APP_MSG_OK) {
    s_in_flight = true;
  } else {
    schedule_retry(BUSY_RETRY_MS);
  }
}

static void queue_pop(void) {
  if (s_len > 0) {
    s_head = (s_head + 1) % QUEUE_SIZE;
    s_len--;
  }
}

// Verwijdert wachtende (nog niet verzonden) berichten van dit type.
static void queue_remove_type(uint8_t type) {
  // In-place compacteren (geen grote buffer op de kleine stack).
  int n = 0;
  for (int i = 0; i < s_len; i++) {
    int src = (s_head + i) % QUEUE_SIZE;
    bool keep = (s_queue[src].type != type) || (i == 0 && s_in_flight);
    if (keep) {
      if (n != i) {
        s_queue[(s_head + n) % QUEUE_SIZE] = s_queue[src];
      }
      n++;
    }
  }
  s_len = n;
}

static void enqueue(const OutMsg *msg) {
  if (s_len >= QUEUE_SIZE) {
    APP_LOG(APP_LOG_LEVEL_WARNING, "wachtrij vol, bericht %d vervalt", msg->type);
    return;
  }
  s_queue[(s_head + s_len) % QUEUE_SIZE] = *msg;
  s_len++;
  send_next();
}

static void outbox_sent(DictionaryIterator *iter, void *context) {
  (void)iter;
  (void)context;
  s_in_flight = false;
  s_backoff = RETRY_MIN_MS;
  queue_pop();
  send_next();
}

static void outbox_failed(DictionaryIterator *iter, AppMessageResult reason, void *context) {
  (void)iter;
  (void)context;
  APP_LOG(APP_LOG_LEVEL_WARNING, "verzenden mislukt (%d), opnieuw over %lu ms", (int)reason,
          (unsigned long)s_backoff);
  s_in_flight = false;
  schedule_retry(s_backoff);
  s_backoff *= 2;
  if (s_backoff > RETRY_MAX_MS) {
    s_backoff = RETRY_MAX_MS;
  }
}

// ---------------------------------------------------------------------------
// Time-outs bij laden

static void lists_timeout_cb(void *ctx) {
  (void)ctx;
  s_lists_timer = NULL;
  if (data_list_count() == 0 && data_lists_source() != LISTS_PHONE) {
    data_set_status(CONN_NO_PHONE, NULL);
  } else if (data_status() == CONN_LOADING) {
    data_set_status(CONN_OFFLINE, NULL);
  }
  ui_refresh_all();
}

static void lists_timer_start(void) {
  if (s_lists_timer) {
    app_timer_reschedule(s_lists_timer, LOAD_TIMEOUT_MS);
  } else {
    s_lists_timer = app_timer_register(LOAD_TIMEOUT_MS, lists_timeout_cb, NULL);
  }
}

static void lists_timer_stop(void) {
  if (s_lists_timer) {
    app_timer_cancel(s_lists_timer);
    s_lists_timer = NULL;
  }
}

static void words_timeout_cb(void *ctx) {
  (void)ctx;
  s_words_timer = NULL;
  data_words_timeout();
  ui_refresh_all();
}

static void words_timer_start(void) {
  if (s_words_timer) {
    app_timer_reschedule(s_words_timer, LOAD_TIMEOUT_MS);
  } else {
    s_words_timer = app_timer_register(LOAD_TIMEOUT_MS, words_timeout_cb, NULL);
  }
}

static void words_timer_stop(void) {
  if (s_words_timer) {
    app_timer_cancel(s_words_timer);
    s_words_timer = NULL;
  }
}

// ---------------------------------------------------------------------------
// Inkomend

static const char *tuple_text(const Tuple *t, size_t *len) {
  *len = 0;
  if (!t || t->type != TUPLE_CSTRING) {
    return NULL;
  }
  const char *s = t->value->cstring;
  size_t n = 0;
  while (n < t->length && s[n] != '\0') {
    n++;
  }
  *len = n;
  return s;
}

static void handle_lists(DictionaryIterator *iter) {
  int index = tuple_get_int(dict_find(iter, MESSAGE_KEY_Index));
  int total = tuple_get_int(dict_find(iter, MESSAGE_KEY_Count));
  size_t len = 0;
  const char *text = tuple_text(dict_find(iter, MESSAGE_KEY_Text), &len);
  queue_remove_type(MSG_GET_LISTS);
  if (data_status() == CONN_NO_PHONE || data_status() == CONN_LOGGED_OUT) {
    data_set_status(CONN_LOADING, NULL);
  }
  bool complete = data_lists_chunk(index, total, text, len);
  if (complete) {
    lists_timer_stop();
  } else {
    lists_timer_start();
  }
  ui_refresh_all();
}

static void handle_words(DictionaryIterator *iter) {
  char list_id[LIST_ID_LEN];
  tuple_get_string(dict_find(iter, MESSAGE_KEY_ListId), list_id, sizeof(list_id));
  int index = tuple_get_int(dict_find(iter, MESSAGE_KEY_Index));
  int total = tuple_get_int(dict_find(iter, MESSAGE_KEY_Count));
  size_t len = 0;
  const char *text = tuple_text(dict_find(iter, MESSAGE_KEY_Text), &len);
  if (!data_words_chunk(list_id, index, total, text, len)) {
    return;
  }
  if (data_words_state() == WORDS_LOADING) {
    words_timer_start();
  } else {
    words_timer_stop();
  }
  ui_refresh_all();
}

static void handle_status(DictionaryIterator *iter) {
  int code = tuple_get_int(dict_find(iter, MESSAGE_KEY_Status));
  char text[STATUS_TEXT_LEN];
  tuple_get_string(dict_find(iter, MESSAGE_KEY_Text), text, sizeof(text));
  switch (code) {
    case CONN_OK:
    case CONN_OFFLINE:
      data_set_status((ConnStatus)code, text);
      if (!data_lists_loading()) {
        lists_timer_stop();
      }
      break;
    case CONN_LOGGED_OUT:
      data_set_status(CONN_LOGGED_OUT, text);
      data_lists_clear();
      lists_timer_stop();
      break;
    case CONN_LOADING:
      data_set_status(CONN_LOADING, text);
      if (data_list_count() == 0) {
        lists_timer_start();
      }
      break;
    default:
      break;
  }
  ui_refresh_all();
}

static void handle_settings(DictionaryIterator *iter) {
  Settings *s = storage_settings();
  Tuple *t;
  if ((t = dict_find(iter, MESSAGE_KEY_Direction))) {
    int v = tuple_get_int(t);
    s->direction = (uint8_t)((v >= 0 && v <= DIRECTION_MIXED) ? v : DIRECTION_TERM_FIRST);
  }
  if ((t = dict_find(iter, MESSAGE_KEY_Shuffle))) {
    s->shuffle = tuple_get_int(t) ? 1 : 0;
  }
  if ((t = dict_find(iter, MESSAGE_KEY_Vibrate))) {
    s->vibrate = tuple_get_int(t) ? 1 : 0;
  }
  if ((t = dict_find(iter, MESSAGE_KEY_ReminderHour))) {
    int v = tuple_get_int(t);
    s->reminder_hour = (int8_t)((v >= 0 && v <= 23) ? v : -1);
  }
  if ((t = dict_find(iter, MESSAGE_KEY_ReminderMinute))) {
    int v = tuple_get_int(t);
    s->reminder_minute = (uint8_t)((v >= 0 && v <= 59) ? v : 0);
  }
  if ((t = dict_find(iter, MESSAGE_KEY_Accent))) {
    s->accent = (uint32_t)tuple_get_int(t) & 0xFFFFFF;
  }
  storage_save_settings();
  reminder_update();
  ui_refresh_all();
}

static void handle_error(DictionaryIterator *iter) {
  char text[STATUS_TEXT_LEN];
  char list_id[LIST_ID_LEN];
  tuple_get_string(dict_find(iter, MESSAGE_KEY_Text), text, sizeof(text));
  tuple_get_string(dict_find(iter, MESSAGE_KEY_ListId), list_id, sizeof(list_id));
  if (!text[0]) {
    strncpy(text, "Er ging iets mis.", sizeof(text) - 1);
    text[sizeof(text) - 1] = '\0';
  }
  if (list_id[0] && strcmp(list_id, data_words_list_id()) == 0) {
    if (data_words_state() == WORDS_LOADING) {
      words_timer_stop();
      data_words_set_error(text);
    }
  } else if (data_list_count() == 0 && data_lists_source() != LISTS_PHONE) {
    lists_timer_stop();
    data_set_status(CONN_NO_PHONE, text);
  } else {
    data_set_status(data_status() == CONN_LOADING ? CONN_OFFLINE : data_status(), text);
  }
  ui_refresh_all();
}

static void inbox_received(DictionaryIterator *iter, void *context) {
  (void)context;
  Tuple *t_type = dict_find(iter, MESSAGE_KEY_Type);
  int type = t_type ? tuple_get_int(t_type) : 0;
  if (!t_type && dict_find(iter, MESSAGE_KEY_Direction)) {
    type = MSG_SETTINGS;
  }
  switch (type) {
    case MSG_LISTS:
      handle_lists(iter);
      break;
    case MSG_WORDS:
      handle_words(iter);
      break;
    case MSG_STATUS:
      handle_status(iter);
      break;
    case MSG_SETTINGS:
      handle_settings(iter);
      break;
    case MSG_ERROR:
      handle_error(iter);
      break;
    default:
      APP_LOG(APP_LOG_LEVEL_WARNING, "onbekend bericht %d", type);
      break;
  }
}

static void inbox_dropped(AppMessageResult reason, void *context) {
  (void)context;
  APP_LOG(APP_LOG_LEVEL_WARNING, "bericht niet ontvangen (%d)", (int)reason);
}

// ---------------------------------------------------------------------------

void comm_init(void) {
  s_head = 0;
  s_len = 0;
  s_in_flight = false;
  app_message_register_inbox_received(inbox_received);
  app_message_register_inbox_dropped(inbox_dropped);
  app_message_register_outbox_sent(outbox_sent);
  app_message_register_outbox_failed(outbox_failed);
  uint32_t inbox = app_message_inbox_size_maximum();
  if (inbox > INBOX_MAX) {
    inbox = INBOX_MAX;
  }
  uint32_t outbox = app_message_outbox_size_maximum();
  if (outbox > OUTBOX_SIZE) {
    outbox = OUTBOX_SIZE;
  }
  AppMessageResult res = app_message_open(inbox, outbox);
  if (res != APP_MSG_OK) {
    APP_LOG(APP_LOG_LEVEL_ERROR, "app_message_open mislukt (%d)", (int)res);
  }
}

void comm_deinit(void) {
  if (s_retry_timer) {
    app_timer_cancel(s_retry_timer);
    s_retry_timer = NULL;
  }
  lists_timer_stop();
  words_timer_stop();
  app_message_deregister_callbacks();
}

void comm_request_lists(void) {
  OutMsg m;
  memset(&m, 0, sizeof(m));
  m.type = MSG_GET_LISTS;
  queue_remove_type(MSG_GET_LISTS);
  enqueue(&m);
  lists_timer_start();
}

void comm_request_words(const char *list_id) {
  OutMsg m;
  memset(&m, 0, sizeof(m));
  m.type = MSG_GET_WORDS;
  utf8_copy(m.list_id, sizeof(m.list_id), list_id, strlen(list_id));
  data_words_expect(list_id);
  queue_remove_type(MSG_GET_WORDS);
  enqueue(&m);
  words_timer_start();
}

void comm_send_result(const char *list_id, int index, int known) {
  OutMsg m;
  memset(&m, 0, sizeof(m));
  m.type = MSG_RESULT;
  m.index = (uint16_t)index;
  m.known = (int8_t)known;
  utf8_copy(m.list_id, sizeof(m.list_id), list_id, strlen(list_id));
  enqueue(&m);
}

void comm_send_session_end(const char *list_id, int count, int correct) {
  OutMsg m;
  memset(&m, 0, sizeof(m));
  m.type = MSG_SESSION_END;
  m.count = (uint16_t)count;
  m.total = (uint16_t)correct;
  utf8_copy(m.list_id, sizeof(m.list_id), list_id, strlen(list_id));
  enqueue(&m);
}

void comm_send_prefs(int direction, int shuffle) {
  OutMsg m;
  memset(&m, 0, sizeof(m));
  m.type = MSG_SET_PREFS;
  m.count = (uint16_t)direction;
  m.total = (uint16_t)(shuffle ? 1 : 0);
  queue_remove_type(MSG_SET_PREFS);
  enqueue(&m);
}
