#include "ui.h"
#include "session.h"
#include "storage.h"

// Eindscherm: score, ring (kleur) of balk (z/w), Loek-zin en vervolgacties.

typedef enum {
  RES_ROW_WRONG,
  RES_ROW_AGAIN,
  RES_ROW_DONE,
} ResultRow;

static Window *s_window;
static MenuLayer *s_menu;
#if defined(PBL_ROUND)
static Layer *s_header;
#endif
static ResultRow s_rows[3];
static int s_row_count;

static int score_pct(void) {
  int size = session_size();
  return size > 0 ? (session_correct() * 100 + size / 2) / size : 0;
}

static const char *loek_line(int pct) {
  if (pct >= 100) {
    return "Alles goed, top!";
  }
  if (pct >= 80) {
    return "Super gedaan!";
  }
  if (pct >= 50) {
    return "Goed bezig!";
  }
  return "Blijven oefenen!";
}

static void build_rows(void) {
  s_row_count = 0;
  if (session_wrong() > 0) {
    s_rows[s_row_count++] = RES_ROW_WRONG;
  }
  s_rows[s_row_count++] = RES_ROW_AGAIN;
  s_rows[s_row_count++] = RES_ROW_DONE;
}

// ---- Kop met score ----

static int16_t header_height(const Layer *layer) {
  const bool large = UI_LARGE;
  (void)layer;
#if defined(PBL_ROUND)
  return large ? 128 : 94;
#elif defined(PBL_COLOR)
  return large ? 112 : 92;
#else
  return large ? 96 : 78;
#endif
}

static void draw_score_header(GContext *ctx, const Layer *cell) {
  GRect b = layer_get_bounds(cell);
  const bool large = UI_LARGE;
  int pct = score_pct();
  char score[16];
  snprintf(score, sizeof(score), "%d/%d", session_correct(), session_size());
  const char *line = loek_line(pct);
  GFont big = fonts_get_system_font(FONT_KEY_GOTHIC_28_BOLD);
  GFont mid = fonts_get_system_font(large ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);

  graphics_context_set_fill_color(ctx, THEME_BG);
  graphics_fill_rect(ctx, b, 0, GCornerNone);
  graphics_context_set_text_color(ctx, THEME_TEXT);

#if defined(PBL_COLOR)
  graphics_context_set_antialiased(ctx, true);
  int d;
  GRect ring;
#if defined(PBL_ROUND)
  d = large ? 84 : 60;
  ring = GRect((b.size.w - d) / 2, large ? 12 : 8, d, d);
#else
  d = large ? 76 : 60;
  ring = GRect(large ? 12 : 8, 8, d, d);
#endif
  int thick = large ? 10 : 8;
  graphics_context_set_fill_color(ctx, GColorLightGray);
  graphics_fill_radial(ctx, ring, GOvalScaleModeFitCircle, thick, 0, TRIG_MAX_ANGLE);
  if (pct > 0) {
    graphics_context_set_fill_color(ctx, pct >= 50 ? THEME_GOOD : GColorOrange);
    graphics_fill_radial(ctx, ring, GOvalScaleModeFitCircle, thick, 0,
                         DEG_TO_TRIGANGLE(360 * pct / 100));
  }
  char pct_text[8];
  snprintf(pct_text, sizeof(pct_text), "%d%%", pct);
#if defined(PBL_ROUND)
  // Score in de ring, procent en zin eronder.
  graphics_draw_text(ctx, score, mid,
                     GRect(ring.origin.x, ring.origin.y + d / 2 - (large ? 17 : 13), d, 30),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
  int y = ring.origin.y + d - 1;
  graphics_draw_text(ctx, line, mid, GRect(16, y, b.size.w - 32, 30),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
  (void)pct_text;
  (void)big;
#else
  graphics_draw_text(ctx, pct_text, fonts_get_system_font(large ? FONT_KEY_GOTHIC_18_BOLD
                                                                 : FONT_KEY_GOTHIC_14_BOLD),
                     GRect(ring.origin.x, ring.origin.y + d / 2 - (large ? 12 : 10), d, 22),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
  int rx = ring.origin.x + d + 8;
  int rw = b.size.w - rx - 4;
  graphics_draw_text(ctx, score, big, GRect(rx, ring.origin.y + 2, rw, 34),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
  graphics_context_set_text_color(ctx, THEME_MUTED);
  graphics_draw_text(ctx, "goed", fonts_get_system_font(large ? FONT_KEY_GOTHIC_24 : FONT_KEY_GOTHIC_18),
                     GRect(rx, ring.origin.y + 32, rw, 26), GTextOverflowModeTrailingEllipsis,
                     GTextAlignmentLeft, NULL);
  graphics_context_set_text_color(ctx, THEME_TEXT);
  graphics_draw_text(ctx, line, mid, GRect(4, ring.origin.y + d + 1, b.size.w - 8, 28),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
#endif
#else
  // Zwart-wit: score, balk en zin.
  int pad = large ? 16 : 12;
  graphics_draw_text(ctx, score, big, GRect(0, 0, b.size.w, 34), GTextOverflowModeTrailingEllipsis,
                     GTextAlignmentCenter, NULL);
  ui_draw_bar(ctx, GRect(pad, 36, b.size.w - 2 * pad, large ? 10 : 8), pct, GColorBlack,
              GColorWhite);
  char text[40];
  snprintf(text, sizeof(text), "%d%% · %s", pct, line);
  graphics_draw_text(ctx, text, mid, GRect(4, large ? 50 : 46, b.size.w - 8, 28),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
#endif
  graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(theme_accent(), GColorBlack));
  graphics_fill_rect(ctx, GRect(0, b.size.h - 2, b.size.w, 2), 0, GCornerNone);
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
  return ui_menu_cell_height(menu, index, false);
}

static int16_t get_header_height(MenuLayer *menu, uint16_t section, void *ctx) {
  (void)section;
  (void)ctx;
#if defined(PBL_ROUND)
  // Rond: de score staat in een vaste laag boven het menu.
  (void)menu;
  return 0;
#else
  return header_height(menu_layer_get_layer(menu));
#endif
}

static void draw_header(GContext *gctx, const Layer *cell, uint16_t section, void *ctx) {
  (void)section;
  (void)ctx;
  draw_score_header(gctx, cell);
}

#if defined(PBL_ROUND)
static void header_update(Layer *layer, GContext *ctx) {
  draw_score_header(ctx, layer);
}
#endif

static void draw_row(GContext *gctx, const Layer *cell, MenuIndex *index, void *ctx) {
  (void)ctx;
  if (index->row >= s_row_count) {
    return;
  }
  char title[32];
  switch (s_rows[index->row]) {
    case RES_ROW_WRONG:
      // Rond is de rij smal: korter label.
      snprintf(title, sizeof(title), PBL_IF_ROUND_ELSE("Fouten (%d)", "Fouten oefenen (%d)"),
               session_wrong());
      break;
    case RES_ROW_AGAIN:
      snprintf(title, sizeof(title), "Opnieuw");
      break;
    default:
      snprintf(title, sizeof(title), "Klaar");
      break;
  }
  ui_draw_cell(gctx, cell, title, NULL, -1, -1, false);
}

static void remove_window_cb(void *ctx) {
  Window *w = ctx;
  if (w && w == s_window) {
    window_stack_remove(w, false);
  }
}

static void restart(SessionMode mode) {
  if (!session_start(mode)) {
    vibes_short_pulse();
    return;
  }
  Window *self = s_window;
  ui_cards_push();
  // Niet binnen de menu-callback het eigen menu vernietigen: even uitstellen.
  app_timer_register(10, remove_window_cb, self);
}

static void select_click(MenuLayer *menu, MenuIndex *index, void *ctx) {
  (void)menu;
  (void)ctx;
  if (index->row >= s_row_count) {
    return;
  }
  switch (s_rows[index->row]) {
    case RES_ROW_WRONG:
      restart(SESSION_WRONG);
      break;
    case RES_ROW_AGAIN:
      restart(SESSION_REPEAT);
      break;
    default:
      window_stack_pop(true);
      break;
  }
}

// ---- Venster ----

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  build_rows();
  GRect b = layer_get_bounds(root);
#if defined(PBL_ROUND)
  int hh = header_height(root);
  s_header = layer_create(GRect(0, 0, b.size.w, hh));
  layer_set_update_proc(s_header, header_update);
  layer_add_child(root, s_header);
  s_menu = menu_layer_create(GRect(0, hh, b.size.w, b.size.h - hh));
#else
  s_menu = menu_layer_create(b);
#endif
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
  if (storage_settings()->vibrate) {
    vibes_double_pulse();
  }
}

static void window_unload(Window *window) {
  menu_layer_destroy(s_menu);
  s_menu = NULL;
#if defined(PBL_ROUND)
  layer_destroy(s_header);
  s_header = NULL;
#endif
  window_destroy(window);
  s_window = NULL;
}

void ui_results_push(void) {
  if (s_window) {
    window_stack_remove(s_window, false);
  }
  s_window = window_create();
  if (!s_window) {
    return;
  }
  window_set_background_color(s_window, THEME_BG);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .unload = window_unload,
  });
  window_stack_push(s_window, true);
}
