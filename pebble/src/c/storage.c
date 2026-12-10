#include "storage.h"
#include "data.h"
#include "util.h"

// Persist-sleutels. Totaal blijft ruim onder de 4 KB.
#define KEY_VERSION 1
#define KEY_SETTINGS 2
#define KEY_TODAY 3
#define KEY_LAST_LIST 4
#define KEY_CACHE_LEN 5
#define KEY_WAKEUP_ID 6
#define KEY_CACHE_BASE 10
#define CACHE_CHUNKS 8
#define CACHE_CHUNK_SIZE 250

#define STORAGE_VERSION 1

typedef struct {
  int32_t day;     // (jaar * 1000) + dag van het jaar, lokale tijd
  uint16_t count;  // kaartjes op die dag
  uint16_t streak; // dagen op rij t/m die dag
} TodayData;

static Settings s_settings;
static TodayData s_today;
static char s_last_list[LIST_ID_LEN];

static void default_settings(Settings *s) {
  memset(s, 0, sizeof(*s));
  s->direction = DIRECTION_TERM_FIRST;
  s->shuffle = 1;
  s->vibrate = 1;
  s->reminder_hour = -1;
  s->reminder_minute = 0;
  s->accent = 0xFFD93D;
}

static int32_t day_key(time_t t) {
  struct tm *tm = localtime(&t);
  if (!tm) {
    return 0;
  }
  return (int32_t)(tm->tm_year + 1900) * 1000 + tm->tm_yday;
}

static int32_t today_key(void) {
  return day_key(time(NULL));
}

static int32_t yesterday_key(void) {
  return day_key(time(NULL) - 24 * 60 * 60);
}

void storage_init(void) {
  default_settings(&s_settings);
  memset(&s_today, 0, sizeof(s_today));
  s_last_list[0] = '\0';

  if (persist_exists(KEY_VERSION) && persist_read_int(KEY_VERSION) != STORAGE_VERSION) {
    // Oud formaat: alleen de cache weggooien, de rest is compatibel.
    storage_clear_list_cache();
  }
  persist_write_int(KEY_VERSION, STORAGE_VERSION);

  if (persist_exists(KEY_SETTINGS)) {
    Settings tmp;
    if (persist_read_data(KEY_SETTINGS, &tmp, sizeof(tmp)) == (int)sizeof(tmp)) {
      s_settings = tmp;
    }
  }
  if (s_settings.direction > DIRECTION_MIXED) {
    s_settings.direction = DIRECTION_TERM_FIRST;
  }
  if (persist_exists(KEY_TODAY)) {
    persist_read_data(KEY_TODAY, &s_today, sizeof(s_today));
  }
  if (persist_exists(KEY_LAST_LIST)) {
    persist_read_string(KEY_LAST_LIST, s_last_list, sizeof(s_last_list));
  }
}

Settings *storage_settings(void) {
  return &s_settings;
}

void storage_save_settings(void) {
  persist_write_data(KEY_SETTINGS, &s_settings, sizeof(s_settings));
}

int storage_today_count(void) {
  return s_today.day == today_key() ? s_today.count : 0;
}

int storage_streak(void) {
  if (s_today.day == today_key() || s_today.day == yesterday_key()) {
    return s_today.streak;
  }
  return 0;
}

void storage_count_card(int delta) {
  int32_t today = today_key();
  if (delta > 0) {
    if (s_today.day == today) {
      if (s_today.count < 60000) {
        s_today.count++;
      }
    } else {
      s_today.streak = (s_today.day == yesterday_key()) ? s_today.streak + 1 : 1;
      s_today.day = today;
      s_today.count = 1;
    }
  } else if (delta < 0) {
    if (s_today.day == today && s_today.count > 0) {
      s_today.count--;
    }
  }
  persist_write_data(KEY_TODAY, &s_today, sizeof(s_today));
}

const char *storage_last_list(void) {
  return s_last_list;
}

void storage_set_last_list(const char *list_id) {
  if (!list_id || strcmp(list_id, s_last_list) == 0) {
    return;
  }
  utf8_copy(s_last_list, sizeof(s_last_list), list_id, strlen(list_id));
  persist_write_string(KEY_LAST_LIST, s_last_list);
}

size_t storage_list_cache_max(void) {
  return CACHE_CHUNKS * CACHE_CHUNK_SIZE;
}

void storage_save_list_cache(const char *records, size_t len) {
  if (len > storage_list_cache_max()) {
    len = storage_list_cache_max();
  }
  int chunks = 0;
  size_t pos = 0;
  while (pos < len && chunks < CACHE_CHUNKS) {
    size_t n = len - pos;
    if (n > CACHE_CHUNK_SIZE) {
      n = CACHE_CHUNK_SIZE;
    }
    persist_write_data(KEY_CACHE_BASE + chunks, records + pos, n);
    pos += n;
    chunks++;
  }
  for (int i = chunks; i < CACHE_CHUNKS; i++) {
    if (persist_exists(KEY_CACHE_BASE + i)) {
      persist_delete(KEY_CACHE_BASE + i);
    }
  }
  persist_write_int(KEY_CACHE_LEN, (int32_t)pos);
}

char *storage_load_list_cache(size_t *out_len) {
  *out_len = 0;
  if (!persist_exists(KEY_CACHE_LEN)) {
    return NULL;
  }
  int32_t len = persist_read_int(KEY_CACHE_LEN);
  if (len <= 0 || len > (int32_t)storage_list_cache_max()) {
    return NULL;
  }
  char *buf = malloc((size_t)len + 1);
  if (!buf) {
    return NULL;
  }
  int32_t pos = 0;
  for (int i = 0; i < CACHE_CHUNKS && pos < len; i++) {
    int32_t want = len - pos;
    if (want > CACHE_CHUNK_SIZE) {
      want = CACHE_CHUNK_SIZE;
    }
    int got = persist_read_data(KEY_CACHE_BASE + i, buf + pos, (size_t)want);
    if (got <= 0) {
      break;
    }
    pos += got;
  }
  if (pos <= 0) {
    free(buf);
    return NULL;
  }
  buf[pos] = '\0';
  *out_len = (size_t)pos;
  return buf;
}

void storage_clear_list_cache(void) {
  for (int i = 0; i < CACHE_CHUNKS; i++) {
    if (persist_exists(KEY_CACHE_BASE + i)) {
      persist_delete(KEY_CACHE_BASE + i);
    }
  }
  if (persist_exists(KEY_CACHE_LEN)) {
    persist_delete(KEY_CACHE_LEN);
  }
}

int32_t storage_wakeup_id(void) {
  return persist_exists(KEY_WAKEUP_ID) ? persist_read_int(KEY_WAKEUP_ID) : -1;
}

void storage_set_wakeup_id(int32_t id) {
  persist_write_int(KEY_WAKEUP_ID, id);
}
