#include "ui.h"
#include "data.h"

// Woordenlijst: term, vertaling en een bolletje voor beheersing.

static Window *s_window;
static StatusBarLayer *s_status_bar;
static MenuLayer *s_menu;

static uint16_t get_num_rows(MenuLayer *menu, uint16_t section, void *ctx) {
  (void)menu;
  (void)section;
  (void)ctx;
  int n = data_words_count();
  return (uint16_t)(n > 0 ? n : 1);
}

static int16_t get_cell_height(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)ctx;
  return ui_menu_cell_height(menu, index, true);
}

static void draw_row(GContext *gctx, const Layer *cell, MenuIndex *index, void *ctx) {
  (void)ctx;
  if (data_words_count() == 0) {
    ui_draw_cell(gctx, cell, "Geen woorden", "Deze lijst is nog leeg", -1, -1, false);
    return;
  }
  int i = index->row;
  ui_draw_cell(gctx, cell, data_word_term(i), data_word_def(i), (int)data_word_mastery(i), -1,
               false);
}

static void select_click(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)menu;
  (void)ctx;
  if (index->row < data_words_count()) {
    ui_word_detail_push(index->row);
  }
}

void ui_words_refresh(void) {
  if (!s_window || !s_menu) {
    return;
  }
  ui_status_bar_style(s_status_bar);
  ui_menu_style(s_menu);
  menu_layer_reload_data(s_menu);
  MenuIndex sel = menu_layer_get_selected_index(s_menu);
  int rows = data_words_count() > 0 ? data_words_count() : 1;
  if (sel.row >= rows) {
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
    .draw_row = draw_row,
    .select_click = select_click,
  });
  ui_menu_style(s_menu);
  menu_layer_set_click_config_onto_window(s_menu, window);
  layer_add_child(root, menu_layer_get_layer(s_menu));
}

static void window_appear(Window *window) {
  (void)window;
  if (s_menu) {
    menu_layer_reload_data(s_menu);
  }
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

void ui_words_push(void) {
  if (s_window) {
    return;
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
