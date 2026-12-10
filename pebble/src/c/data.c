#include "data.h"
#include "storage.h"
#include "util.h"

// Grenzen per platform (aplite heeft maar ~24 KB voor alles).
#if defined(PBL_PLATFORM_APLITE)
#define MAX_LISTS 40
#define MAX_WORDS 150
#define MAX_FIELD 64
#else
#define MAX_LISTS 150
#define MAX_WORDS 500
#define MAX_FIELD 110
#endif

#define POOL_SLACK 256
#define POOL_LIMIT 65000

// ---------------------------------------------------------------------------
// Records parsen

typedef void (*RecordFn)(const char **fields, const size_t *lens, int count, void *ctx);

static int parse_records(const char *text, size_t len, int max_fields, RecordFn fn, void *ctx) {
  const char *fields[8];
  size_t lens[8];
  if (max_fields > 8) {
    max_fields = 8;
  }
  int records = 0;
  size_t pos = 0;
  while (pos < len) {
    size_t end = pos;
    while (end < len && text[end] != RECORD_SEP) {
      end++;
    }
    if (end > pos) {
      int n = 0;
      size_t start = pos;
      for (size_t k = pos; k <= end && n < max_fields; k++) {
        if (k == end || text[k] == FIELD_SEP) {
          fields[n] = text + start;
          lens[n] = k - start;
          n++;
          start = k + 1;
        }
      }
      for (int i = n; i < max_fields; i++) {
        fields[i] = "";
        lens[i] = 0;
      }
      fn(fields, lens, max_fields, ctx);
      records++;
    }
    pos = end + 1;
  }
  return records;
}

// Zorgt dat er `need` extra bytes in de pool passen. False bij geheugengebrek.
static bool pool_reserve(char **pool, size_t *len, size_t *cap, size_t need) {
  if (*len + need <= *cap) {
    return true;
  }
  size_t new_cap = *len + need + POOL_SLACK;
  if (new_cap > POOL_LIMIT) {
    new_cap = POOL_LIMIT;
  }
  if (*len + need > new_cap) {
    return false;
  }
  char *p = realloc(*pool, new_cap);
  if (!p) {
    // Tweede poging zonder speling.
    new_cap = *len + need;
    p = realloc(*pool, new_cap);
    if (!p) {
      return false;
    }
  }
  *pool = p;
  *cap = new_cap;
  return true;
}

// Voegt een UTF-8-veilig afgekapt veld toe aan de pool (met \0).
static void pool_add(char *pool, size_t *len, const char *s, size_t n) {
  size_t copied = utf8_copy(pool + *len, MAX_FIELD + 1, s, n);
  *len += copied + 1;
}

static size_t field_size(size_t n) {
  return (n > MAX_FIELD ? MAX_FIELD : n) + 1;
}

// ---------------------------------------------------------------------------
// Status

static ConnStatus s_status = CONN_LOADING;
static char s_status_text[STATUS_TEXT_LEN];

ConnStatus data_status(void) {
  return s_status;
}

void data_set_status(ConnStatus status, const char *text) {
  s_status = status;
  if (text) {
    utf8_copy(s_status_text, sizeof(s_status_text), text, strlen(text));
  } else {
    s_status_text[0] = '\0';
  }
}

const char *data_status_text(void) {
  return s_status_text;
}

// ---------------------------------------------------------------------------
// Lijsten

typedef struct {
  char id[LIST_ID_LEN];
  uint16_t off;   // titel\0ondertitel\0van\0naar\0 in de pool
  uint16_t words;
  uint8_t pct;
} ListInfo;

typedef struct {
  ListInfo *items;
  int count;
  int cap;
  int total;
  int received;
  char *pool;
  size_t pool_len;
  size_t pool_cap;
  bool active;
} ListSet;

static ListSet s_lists;
static ListSet s_building;
static ListsSource s_source = LISTS_NONE;

static void listset_free(ListSet *set) {
  free(set->items);
  free(set->pool);
  memset(set, 0, sizeof(*set));
}

static bool listset_begin(ListSet *set, int total) {
  listset_free(set);
  set->active = true;
  set->total = total < 0 ? 0 : total;
  int cap = set->total > MAX_LISTS ? MAX_LISTS : set->total;
  if (cap > 0) {
    set->items = malloc(sizeof(ListInfo) * cap);
    if (!set->items) {
      APP_LOG(APP_LOG_LEVEL_ERROR, "geen geheugen voor %d lijsten", cap);
      cap = 0;
    }
  }
  set->cap = cap;
  return true;
}

static void list_record(const char **f, const size_t *l, int n, void *ctx) {
  ListSet *set = ctx;
  set->received++;
  if (n < 7 || set->count >= set->cap) {
    return;
  }
  size_t need = field_size(l[1]) + field_size(l[2]) + field_size(l[5]) + field_size(l[6]);
  if (!pool_reserve(&set->pool, &set->pool_len, &set->pool_cap, need)) {
    return;
  }
  ListInfo *li = &set->items[set->count];
  utf8_copy(li->id, sizeof(li->id), f[0], l[0]);
  li->off = (uint16_t)set->pool_len;
  pool_add(set->pool, &set->pool_len, f[1], l[1]);
  pool_add(set->pool, &set->pool_len, f[2], l[2]);
  pool_add(set->pool, &set->pool_len, f[5], l[5]);
  pool_add(set->pool, &set->pool_len, f[6], l[6]);
  int32_t words = parse_int(f[3], l[3]);
  int32_t pct = parse_int(f[4], l[4]);
  li->words = (uint16_t)(words < 0 ? 0 : (words > 60000 ? 60000 : words));
  li->pct = (uint8_t)(pct < 0 ? 0 : (pct > 100 ? 100 : pct));
  set->count++;
}

static void save_cache(void) {
  size_t max = storage_list_cache_max();
  char *buf = malloc(max);
  if (!buf) {
    return;
  }
  size_t len = 0;
  for (int i = 0; i < s_lists.count; i++) {
    char nums[16];
    snprintf(nums, sizeof(nums), "%d%c%d", data_list_words(i), FIELD_SEP, data_list_pct(i));
    const char *parts[6] = {
      data_list_id(i), data_list_title(i), data_list_subtitle(i), nums,
      data_list_lang_from(i), data_list_lang_to(i)
    };
    size_t need = 0;
    for (int k = 0; k < 6; k++) {
      need += strlen(parts[k]) + 1;
    }
    if (len + need > max) {
      break;
    }
    for (int k = 0; k < 6; k++) {
      size_t pl = strlen(parts[k]);
      memcpy(buf + len, parts[k], pl);
      len += pl;
      buf[len++] = (k == 5) ? RECORD_SEP : FIELD_SEP;
    }
  }
  if (len > 0) {
    storage_save_list_cache(buf, len);
  } else {
    storage_clear_list_cache();
  }
  free(buf);
}

ListsSource data_lists_source(void) {
  return s_source;
}

int data_list_count(void) {
  return s_lists.count;
}

static const char *list_field(int i, int field) {
  if (i < 0 || i >= s_lists.count || !s_lists.pool) {
    return "";
  }
  const char *p = s_lists.pool + s_lists.items[i].off;
  for (int k = 0; k < field; k++) {
    p += strlen(p) + 1;
  }
  return p;
}

const char *data_list_id(int i) {
  return (i >= 0 && i < s_lists.count) ? s_lists.items[i].id : "";
}

const char *data_list_title(int i) {
  return list_field(i, 0);
}

const char *data_list_subtitle(int i) {
  return list_field(i, 1);
}

const char *data_list_lang_from(int i) {
  return list_field(i, 2);
}

const char *data_list_lang_to(int i) {
  return list_field(i, 3);
}

int data_list_words(int i) {
  return (i >= 0 && i < s_lists.count) ? s_lists.items[i].words : 0;
}

int data_list_pct(int i) {
  return (i >= 0 && i < s_lists.count) ? s_lists.items[i].pct : 0;
}

int data_find_list(const char *id) {
  if (!id || !id[0]) {
    return -1;
  }
  for (int i = 0; i < s_lists.count; i++) {
    if (strcmp(s_lists.items[i].id, id) == 0) {
      return i;
    }
  }
  return -1;
}

bool data_lists_chunk(int index, int total, const char *text, size_t len) {
  if (index == 0) {
    listset_begin(&s_building, total);
  }
  if (!s_building.active || index != s_building.received) {
    return false;
  }
  if (text && len > 0) {
    parse_records(text, len, 7, list_record, &s_building);
  }
  if (s_building.received >= s_building.total) {
    listset_free(&s_lists);
    s_lists = s_building;
    s_lists.active = false;
    memset(&s_building, 0, sizeof(s_building));
    s_source = LISTS_PHONE;
    save_cache();
    return true;
  }
  return false;
}

bool data_lists_loading(void) {
  return s_building.active;
}

int data_lists_progress_pct(void) {
  if (!s_building.active || s_building.total <= 0) {
    return 0;
  }
  return s_building.received * 100 / s_building.total;
}

void data_lists_clear(void) {
  listset_free(&s_lists);
  listset_free(&s_building);
  s_source = LISTS_NONE;
  storage_clear_list_cache();
}

void data_lists_load_cache(void) {
  size_t len = 0;
  char *buf = storage_load_list_cache(&len);
  if (!buf) {
    return;
  }
  // Aantal records tellen voor de juiste grootte.
  int records = 0;
  for (size_t i = 0; i < len; i++) {
    if (buf[i] == RECORD_SEP) {
      records++;
    }
  }
  ListSet set;
  memset(&set, 0, sizeof(set));
  listset_begin(&set, records);
  parse_records(buf, len, 7, list_record, &set);
  free(buf);
  if (set.count > 0) {
    listset_free(&s_lists);
    s_lists = set;
    s_lists.active = false;
    s_source = LISTS_CACHE;
  } else {
    listset_free(&set);
  }
}

// ---------------------------------------------------------------------------
// Woorden

typedef struct {
  uint16_t off;  // term\0definitie\0 in de pool
  uint16_t correct;
  uint16_t wrong;
} Word;

static char s_words_list[LIST_ID_LEN];
static WordsState s_wstate = WORDS_IDLE;
static Word *s_words;
static int s_wcount;
static int s_wcap;
static int s_wtotal;
static int s_wreceived;
static char *s_wpool;
static size_t s_wpool_len;
static size_t s_wpool_cap;
static bool s_wpartial;
static char s_werror[STATUS_TEXT_LEN];

static void words_free(void) {
  free(s_words);
  free(s_wpool);
  s_words = NULL;
  s_wpool = NULL;
  s_wcount = s_wcap = s_wtotal = s_wreceived = 0;
  s_wpool_len = s_wpool_cap = 0;
  s_wpartial = false;
}

void data_words_clear(void) {
  words_free();
  s_words_list[0] = '\0';
  s_wstate = WORDS_IDLE;
  s_werror[0] = '\0';
}

WordsState data_words_state(void) {
  return s_wstate;
}

const char *data_words_list_id(void) {
  return s_words_list;
}

void data_words_expect(const char *list_id) {
  words_free();
  utf8_copy(s_words_list, sizeof(s_words_list), list_id, strlen(list_id));
  s_wstate = WORDS_LOADING;
  s_werror[0] = '\0';
}

static void word_record(const char **f, const size_t *l, int n, void *ctx) {
  (void)ctx;
  s_wreceived++;
  if (n < 4 || s_wcount >= s_wcap) {
    s_wpartial = true;
    return;
  }
  size_t need = field_size(l[0]) + field_size(l[1]);
  if (!pool_reserve(&s_wpool, &s_wpool_len, &s_wpool_cap, need)) {
    s_wpartial = true;
    return;
  }
  Word *w = &s_words[s_wcount];
  w->off = (uint16_t)s_wpool_len;
  pool_add(s_wpool, &s_wpool_len, f[0], l[0]);
  pool_add(s_wpool, &s_wpool_len, f[1], l[1]);
  int32_t c = parse_int(f[2], l[2]);
  int32_t wr = parse_int(f[3], l[3]);
  w->correct = (uint16_t)(c < 0 ? 0 : (c > 60000 ? 60000 : c));
  w->wrong = (uint16_t)(wr < 0 ? 0 : (wr > 60000 ? 60000 : wr));
  s_wcount++;
}

bool data_words_chunk(const char *list_id, int index, int total, const char *text, size_t len) {
  if (!list_id || strcmp(list_id, s_words_list) != 0 || s_wstate == WORDS_IDLE) {
    return false;
  }
  if (index == 0) {
    words_free();
    s_wtotal = total < 0 ? 0 : total;
    int cap = s_wtotal > MAX_WORDS ? MAX_WORDS : s_wtotal;
    if (cap > 0) {
      s_words = malloc(sizeof(Word) * cap);
      while (!s_words && cap > 10) {
        cap /= 2;
        s_words = malloc(sizeof(Word) * cap);
      }
      if (!s_words) {
        cap = 0;
      }
    }
    s_wcap = cap;
    if (cap < s_wtotal) {
      s_wpartial = true;
    }
    s_wstate = WORDS_LOADING;
  } else if (index != s_wreceived) {
    // Dubbel of ontbrekend stuk: negeren.
    return true;
  }
  if (text && len > 0) {
    parse_records(text, len, 4, word_record, NULL);
  }
  if (s_wreceived >= s_wtotal) {
    s_wstate = WORDS_READY;
  }
  return true;
}

void data_words_timeout(void) {
  if (s_wstate != WORDS_LOADING) {
    return;
  }
  if (s_wcount > 0) {
    s_wpartial = true;
    s_wstate = WORDS_READY;
  } else {
    data_words_set_error("Geen antwoord van je telefoon.");
  }
}

void data_words_set_error(const char *text) {
  s_wstate = WORDS_ERROR;
  utf8_copy(s_werror, sizeof(s_werror), text ? text : "", text ? strlen(text) : 0);
}

const char *data_words_error(void) {
  return s_werror;
}

int data_words_count(void) {
  return s_wcount;
}

int data_words_total(void) {
  return s_wtotal;
}

bool data_words_partial(void) {
  return s_wpartial;
}

int data_words_progress_pct(void) {
  if (s_wtotal <= 0) {
    return 0;
  }
  return s_wreceived * 100 / s_wtotal;
}

const char *data_word_term(int i) {
  if (i < 0 || i >= s_wcount) {
    return "";
  }
  return s_wpool + s_words[i].off;
}

const char *data_word_def(int i) {
  const char *t = data_word_term(i);
  if (i < 0 || i >= s_wcount) {
    return "";
  }
  return t + strlen(t) + 1;
}

int data_word_correct(int i) {
  return (i >= 0 && i < s_wcount) ? s_words[i].correct : 0;
}

int data_word_wrong(int i) {
  return (i >= 0 && i < s_wcount) ? s_words[i].wrong : 0;
}

Mastery data_word_mastery(int i) {
  int c = data_word_correct(i);
  int w = data_word_wrong(i);
  if (c + w == 0) {
    return MASTERY_NEW;
  }
  // beheerst: correct >= 5 en correct / (correct + wrong) >= 0,8
  if (c >= 5 && c * 10 >= (c + w) * 8) {
    return MASTERY_MASTERED;
  }
  return MASTERY_LEARNING;
}

bool data_word_is_hard(int i) {
  return data_word_mastery(i) != MASTERY_MASTERED && data_word_wrong(i) >= 1;
}

int data_words_hard_count(void) {
  int n = 0;
  for (int i = 0; i < s_wcount; i++) {
    if (data_word_is_hard(i)) {
      n++;
    }
  }
  return n;
}

int data_words_mastered_count(void) {
  int n = 0;
  for (int i = 0; i < s_wcount; i++) {
    if (data_word_mastery(i) == MASTERY_MASTERED) {
      n++;
    }
  }
  return n;
}

void data_word_apply(int i, int known) {
  if (i < 0 || i >= s_wcount) {
    return;
  }
  Word *w = &s_words[i];
  switch (known) {
    case 1:
      if (w->correct < 60000) w->correct++;
      break;
    case 0:
      if (w->wrong < 60000) w->wrong++;
      break;
    case -1:
      if (w->correct > 0) w->correct--;
      break;
    case -2:
      if (w->wrong > 0) w->wrong--;
      break;
    default:
      break;
  }
  // Voortgang van de lijst in het startmenu meteen bijwerken.
  if (!s_wpartial && s_wcount > 0) {
    int li = data_find_list(s_words_list);
    if (li >= 0) {
      int mastered = data_words_mastered_count();
      s_lists.items[li].pct = (uint8_t)((mastered * 200 + s_wcount) / (s_wcount * 2));
    }
  }
}

// ---------------------------------------------------------------------------

void data_init(void) {
  memset(&s_lists, 0, sizeof(s_lists));
  memset(&s_building, 0, sizeof(s_building));
  data_words_clear();
  data_lists_load_cache();
}

void data_deinit(void) {
  listset_free(&s_lists);
  listset_free(&s_building);
  words_free();
}
