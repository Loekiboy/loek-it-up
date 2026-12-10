#include "ui.h"
#include "data.h"
#include "comm.h"
#include "session.h"
#include "storage.h"
#include "util.h"

// Lijstmenu: kaartjes, moeilijke woorden, woordenlijst, richting en schudden.

typedef enum {
  ROW_LOADING,
  ROW_ERROR,
  ROW_EMPTY,
  ROW_CARDS,
  ROW_HARD,
  ROW_WORDS,
  ROW_DIRECTION,
  ROW_SHUFFLE,
} RowKind;

#define MAX_ROWS 6

static Window *s_window;
static StatusBarLayer *s_status_bar;
static MenuLayer *s_menu;
static char s_list_id[LIST_ID_LEN];
static char s_title[48];
static RowKind s_rows[MAX_ROWS];
static int s_row_count;

static bool words_are_ours(void) {
  return strcmp(data_words_list_id(), s_list_id) == 0;
}

static void build_rows(void) {
  s_row_count = 0;
  WordsState st = words_are_ours() ? data_words_state() : WORDS_LOADING;
  if (st == WORDS_ERROR) {
    s_rows[s_row_count++] = ROW_ERROR;
  } else if (st != WORDS_READY) {
    s_rows[s_row_count++] = ROW_LOADING;
  } else if (data_words_count() == 0) {
    s_rows[s_row_count++] = ROW_EMPTY;
  } else {
    s_rows[s_row_count++] = ROW_CARDS;
    if (data_words_hard_count() > 0) {
      s_rows[s_row_count++] = ROW_HARD;
    }
    s_rows[s_row_count++] = ROW_WORDS;
  }
  s_rows[s_row_count++] = ROW_DIRECTION;
  s_rows[s_row_count++] = ROW_SHUFFLE;
}

static void update_title(void) {
  int li = data_find_list(s_list_id);
  if (li >= 0) {
    const char *t = data_list_title(li);
    utf8_copy(s_title, sizeof(s_title), t, strlen(t));
  }
}

static const char *direction_label(void) {
  switch (storage_settings()->direction) {
    case DIRECTION_DEF_FIRST:
      return "Eerst de vertaling";
    case DIRECTION_MIXED:
      return "Door elkaar";
    default:
      return "Eerst het woord";
  }
}

// ---- Menu-callbacks ----

static uint16_t get_num_rows(MenuLayer *menu, uint16_t section, void *ctx) {
  (void)menu;
  (void)section;
  (void)ctx;
  return (uint16_t)s_row_count;
}

static int16_t get_cell_height(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)ctx;
  return ui_menu_cell_height(menu, index, true);
}

static int16_t get_header_height(MenuLayer *menu, uint16_t section, void *ctx) {
  (void)menu;
  (void)section;
  (void)ctx;
  return UI_LARGE ? 30 : 24;
}

static void draw_header(GContext *gctx, const Layer *cell, uint16_t section, void *ctx) {
  (void)section;
  (void)ctx;
  ui_draw_header(gctx, cell, s_title, NULL);
}

static void draw_row(GContext *gctx, const Layer *cell, MenuIndex *index, void *ctx) {
  (void)ctx;
  if (index->row >= s_row_count) {
    return;
  }
  char sub[48];
  sub[0] = '\0';
  switch (s_rows[index->row]) {
    case ROW_LOADING: {
      int total = words_are_ours() ? data_words_total() : 0;
      if (total > 0) {
        snprintf(sub, sizeof(sub), "%d van %d", data_words_count(), total);
      } else {
        snprintf(sub, sizeof(sub), "Even geduld");
      }
      ui_draw_cell(gctx, cell, "Woorden laden…", sub, -1,
                   words_are_ours() ? data_words_progress_pct() : 0, false);
      break;
    }
    case ROW_ERROR:
      ui_draw_cell(gctx, cell, "Laden mislukt", data_words_error()[0] ? data_words_error()
                   : "Druk om opnieuw te proberen", -1, -1, false);
      break;
    case ROW_EMPTY:
      ui_draw_cell(gctx, cell, "Lijst is leeg", "Voeg woorden toe", -1, -1, false);
      break;
    case ROW_CARDS: {
      int n = data_words_count();
      snprintf(sub, sizeof(sub), "%d %s%s", n, n == 1 ? "kaartje" : "kaartjes",
               data_words_partial() ? " (deels)" : "");
      ui_draw_cell(gctx, cell, "Woordkaartjes", sub, -1, -1, false);
      break;
    }
    case ROW_HARD: {
      int n = data_words_hard_count();
      snprintf(sub, sizeof(sub), "%d %s", n, n == 1 ? "woord" : "woorden");
      ui_draw_cell(gctx, cell, "Moeilijke woorden", sub, -1, -1, false);
      break;
    }
    case ROW_WORDS:
      snprintf(sub, sizeof(sub), "%d van %d beheerst", data_words_mastered_count(),
               data_words_count());
      ui_draw_cell(gctx, cell, "Woordenlijst", sub, -1, -1, false);
      break;
    case ROW_DIRECTION:
      ui_draw_cell(gctx, cell, "Richting", direction_label(), -1, -1, false);
      break;
    case ROW_SHUFFLE:
      ui_draw_cell(gctx, cell, "Schudden", storage_settings()->shuffle ? "Aan" : "Uit", -1, -1,
                   false);
      break;
  }
}

static void start_session(SessionMode mode) {
  if (session_start(mode)) {
    ui_cards_push();
  } else {
    vibes_short_pulse();
  }
}

static void select_click(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)ctx;
  if (index->row >= s_row_count) {
    return;
  }
  Settings *st = storage_settings();
  switch (s_rows[index->row]) {
    case ROW_ERROR:
      comm_request_words(s_list_id);
      ui_list_menu_refresh();
      break;
    case ROW_CARDS:
      start_session(SESSION_ALL);
      break;
    case ROW_HARD:
      start_session(SESSION_HARD);
      break;
    case ROW_WORDS:
      ui_words_push();
      break;
    case ROW_DIRECTION:
      st->direction = (uint8_t)((st->direction + 1) % 3);
      storage_save_settings();
      comm_send_prefs(st->direction, st->shuffle);
      menu_layer_reload_data(menu);
      break;
    case ROW_SHUFFLE:
      st->shuffle = st->shuffle ? 0 : 1;
      storage_save_settings();
      comm_send_prefs(st->direction, st->shuffle);
      menu_layer_reload_data(menu);
      break;
    default:
      break;
  }
}

// ---- Venster ----

void ui_list_menu_refresh(void) {
  if (!s_window || !s_menu) {
    return;
  }
  RowKind old_first = s_row_count > 0 ? s_rows[0] : ROW_LOADING;
  update_title();
  build_rows();
  ui_status_bar_style(s_status_bar);
  ui_menu_style(s_menu);
  menu_layer_reload_data(s_menu);
  MenuIndex sel = menu_layer_get_selected_index(s_menu);
  if (sel.row >= s_row_count || (old_first != s_rows[0] && sel.row == 0)) {
    menu_layer_set_selected_index(s_menu, MenuIndex(0, 0), MenuRowAlignCenter, false);
  }
}

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  s_status_bar = ui_status_bar_add(root);
  s_menu = menu_layer_create(
      GRect(0, STATUS_BAR_LAYER_HEIGHT, b.size.w, b.size.h - STATUS_BAR_LAYER_HEIGHT));
  menu_layer_set_callbacks(s_menu, NULL, (MenuLayerCallbacks) {
    .get_num_rows = get_num_rows,
    .get_cell_height = get_cell_height,
    .get_header_height = get_header_height,
    .draw_header = draw_header,
    .draw_row = draw_row,
    .select_click = select_click,
  });
  ui_menu_style(s_menu);
  menu_layer_set_click_config_onto_window(s_menu, window);
  layer_add_child(root, menu_layer_get_layer(s_menu));
  update_title();
  build_rows();
}

static void window_appear(Window *window) {
  (void)window;
  // Terug van kaartjes: aantallen (moeilijk/beheerst) kunnen veranderd zijn.
  ui_list_menu_refresh();
}

static void window_unload(Window *window) {
  menu_layer_destroy(s_menu);
  s_menu = NULL;
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
  window_destroy(window);
  s_window = NULL;
}

void ui_list_menu_push(const char *list_id) {
  if (!list_id || !list_id[0]) {
    return;
  }
  if (s_window) {
    // Al open (bijv. via de herinnering): sluiten en opnieuw openen.
    window_stack_remove(s_window, false);
  }
  utf8_copy(s_list_id, sizeof(s_list_id), list_id, strlen(list_id));
  s_title[0] = '\0';
  update_title();
  s_row_count = 0;

  bool loaded = words_are_ours() && data_words_state() == WORDS_READY && !data_words_partial();
  if (!loaded) {
    comm_request_words(s_list_id);
  }

  s_window = window_create();
  if (!s_window) {
    return;
  }
  window_set_background_color(s_window, THEME_BG);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .appear = window_appear,
    .unload = window_unload,
  });
  window_stack_push(s_window, true);
}
