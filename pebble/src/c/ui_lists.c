#include "ui.h"
#include "data.h"
#include "comm.h"
#include "storage.h"

// Startscherm: "Vandaag" + alle lijsten, of een lege/fout-staat.

static Window *s_window;
static StatusBarLayer *s_status_bar;
static MenuLayer *s_menu;
static MessageView *s_message;
static bool s_message_mode;

static int list_rows(void) {
  return data_list_count();
}

// Rij (vanaf 1) -> lijstindex. De laatst geoefende lijst staat bovenaan.
static int row_to_list(int row) {
  int k = row - 1;
  int last = data_find_list(storage_last_list());
  if (last < 0) {
    return k;
  }
  if (k == 0) {
    return last;
  }
  k -= 1;
  return k < last ? k : k + 1;
}

static const char *status_label(void) {
  switch (data_status()) {
    case CONN_OK:
      return "bijgewerkt";
    case CONN_OFFLINE:
      return "offline";
    case CONN_LOADING:
      return "laden…";
    case CONN_NO_PHONE:
      return "geen verbinding";
    default:
      return "";
  }
}

static void open_list(int list_index) {
  if (list_index >= 0 && list_index < data_list_count()) {
    ui_list_menu_push(data_list_id(list_index));
  }
}

// ---- Menu-callbacks ----

static uint16_t get_num_rows(MenuLayer *menu, uint16_t section, void *ctx) {
  (void)menu;
  (void)section;
  (void)ctx;
  return (uint16_t)(1 + list_rows());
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
#if defined(PBL_ROUND)
  // Rond is de kop smal: alleen de status als er iets bijzonders is.
  const char *label = status_label();
  ui_draw_header(gctx, cell, (data_status() == CONN_OK || !label[0]) ? "Loek it Up" : label, NULL);
#else
  ui_draw_header(gctx, cell, "Loek it Up", status_label());
#endif
}

static void draw_row(GContext *gctx, const Layer *cell, MenuIndex *index, void *ctx) {
  (void)ctx;
  if (index->row == 0) {
    char sub[48];
    int today = storage_today_count();
    int streak = storage_streak();
    if (today == 0 && streak == 0) {
      snprintf(sub, sizeof(sub), "Nog niet geoefend");
    } else if (today == 0) {
      snprintf(sub, sizeof(sub), "Nog niets · reeks %d", streak);
    } else {
      snprintf(sub, sizeof(sub), "%d %s · reeks %d", today, today == 1 ? "kaartje" : "kaartjes",
               streak);
    }
    ui_draw_cell(gctx, cell, "Vandaag", sub, -1, -1, false);
    return;
  }
  int li = row_to_list(index->row);
  char sub[40];
  int words = data_list_words(li);
  snprintf(sub, sizeof(sub), "%d %s · %d%%", words, words == 1 ? "woord" : "woorden",
           data_list_pct(li));
  bool marked = strcmp(data_list_id(li), storage_last_list()) == 0;
  ui_draw_cell(gctx, cell, data_list_title(li), sub, -1, data_list_pct(li), marked);
}

static void retry(void) {
  data_set_status(CONN_LOADING, NULL);
  comm_request_lists();
  ui_lists_refresh();
}

static void select_click(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)menu;
  (void)ctx;
  if (s_message_mode) {
    if (data_status() == CONN_NO_PHONE || data_status() == CONN_LOGGED_OUT ||
        data_lists_source() == LISTS_PHONE) {
      retry();
    }
    return;
  }
  if (index->row == 0) {
    int last = data_find_list(storage_last_list());
    open_list(last >= 0 ? last : 0);
    return;
  }
  open_list(row_to_list(index->row));
}

static void select_long_click(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)menu;
  (void)index;
  (void)ctx;
  // Lang SELECT = vernieuwen.
  vibes_short_pulse();
  retry();
}

// ---- Weergave ----

static void apply_mode(void) {
  if (!s_message) {
    s_message_mode = false;
    return;
  }
  bool has_lists = data_list_count() > 0 && data_status() != CONN_LOGGED_OUT;
  s_message_mode = !has_lists;
  layer_set_hidden(menu_layer_get_layer(s_menu), s_message_mode);
  layer_set_hidden(message_view_get_layer(s_message), !s_message_mode);
  if (!s_message_mode) {
    return;
  }
  if (data_status() == CONN_LOGGED_OUT) {
    message_view_set(s_message, "Log eerst in",
                     "Open de Pebble-app op je telefoon, kies Loek it Up > Instellingen en log in.",
                     NULL, -1);
  } else if (data_lists_source() == LISTS_PHONE) {
    message_view_set(s_message, "Nog geen lijsten",
                     "Voeg lijsten toe via de instellingen op je telefoon.", "Vernieuwen", -1);
  } else if (data_status() == CONN_NO_PHONE) {
    const char *text = data_status_text();
    message_view_set(s_message, "Telefoon niet bereikbaar",
                     text[0] ? text : "Staat Bluetooth aan en draait de Pebble-app?", "Opnieuw",
                     -1);
  } else {
    message_view_set(s_message, "Even laden…", "Je lijsten komen eraan.", NULL,
                     data_lists_loading() ? data_lists_progress_pct() : -1);
  }
}

void ui_lists_refresh(void) {
  if (!s_window || !s_menu) {
    return;
  }
  ui_status_bar_style(s_status_bar);
  ui_menu_style(s_menu);
  apply_mode();
  menu_layer_reload_data(s_menu);
  MenuIndex sel = menu_layer_get_selected_index(s_menu);
  int rows = 1 + list_rows();
  if (sel.row >= rows) {
    menu_layer_set_selected_index(s_menu, MenuIndex(0, rows - 1), MenuRowAlignCenter, false);
  }
}

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);
  s_status_bar = ui_status_bar_add(root);
  GRect content = GRect(0, STATUS_BAR_LAYER_HEIGHT, b.size.w, b.size.h - STATUS_BAR_LAYER_HEIGHT);

  s_menu = menu_layer_create(content);
  menu_layer_set_callbacks(s_menu, NULL, (MenuLayerCallbacks) {
    .get_num_rows = get_num_rows,
    .get_cell_height = get_cell_height,
    .get_header_height = get_header_height,
    .draw_header = draw_header,
    .draw_row = draw_row,
    .select_click = select_click,
    .select_long_click = select_long_click,
  });
  ui_menu_style(s_menu);
  menu_layer_set_click_config_onto_window(s_menu, window);
  layer_add_child(root, menu_layer_get_layer(s_menu));

  s_message = message_view_create(content);
  if (s_message) {
    layer_add_child(root, message_view_get_layer(s_message));
  }
  apply_mode();
}

static void window_unload(Window *window) {
  message_view_destroy(s_message);
  s_message = NULL;
  menu_layer_destroy(s_menu);
  s_menu = NULL;
  if (s_status_bar) {
    status_bar_layer_destroy(s_status_bar);
    s_status_bar = NULL;
  }
  window_destroy(window);
  s_window = NULL;
}

static void window_appear(Window *window) {
  (void)window;
  // Terug van het oefenen: vandaag-teller en voortgang bijwerken.
  ui_lists_refresh();
}

void ui_lists_push(void) {
  if (s_window) {
    return;
  }
  s_window = window_create();
  window_set_background_color(s_window, THEME_BG);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .appear = window_appear,
    .unload = window_unload,
  });
  window_stack_push(s_window, true);
}

