#include "ui.h"
#include "data.h"
#include "storage.h"
#include "util.h"

// ---------------------------------------------------------------------------
// MessageView: Loek-logo, titel, korte uitleg en (optioneel) een SELECT-hint.

struct MessageView {
  Layer *layer;
  GBitmap *logo;
  char title[40];
  char body[120];
  char action[24];
  int progress;
};

typedef struct {
  MessageView *view;
} MessageLayerData;

static void message_update_proc(Layer *layer, GContext *ctx) {
  MessageView *v = ((MessageLayerData *)layer_get_data(layer))->view;
  GRect b = layer_get_bounds(layer);
  const bool large = UI_LARGE;
  int pad = PBL_IF_ROUND_ELSE(b.size.w / 8, large ? 12 : 8);
  int w = b.size.w - 2 * pad;

  graphics_context_set_fill_color(ctx, THEME_BG);
  graphics_fill_rect(ctx, b, 0, GCornerNone);

  GFont title_font = fonts_get_system_font(large ? FONT_KEY_GOTHIC_28_BOLD : FONT_KEY_GOTHIC_24_BOLD);
  GFont body_font = fonts_get_system_font(large ? FONT_KEY_GOTHIC_24 : FONT_KEY_GOTHIC_18);
  GFont action_font = fonts_get_system_font(large ? FONT_KEY_GOTHIC_18_BOLD : FONT_KEY_GOTHIC_14_BOLD);

  // Hoogtes meten om alles verticaal te centreren.
  int action_h = v->action[0] ? (large ? 30 : 26) : 0;
  int progress_h = v->progress >= 0 ? 12 : 0;
  int avail_h = b.size.h - action_h - 8;
  GSize title_size = v->title[0]
      ? graphics_text_layout_get_content_size(v->title, title_font, GRect(0, 0, w, 200),
                                              GTextOverflowModeWordWrap, GTextAlignmentCenter)
      : GSize(0, 0);
  GSize body_size = v->body[0]
      ? graphics_text_layout_get_content_size(v->body, body_font, GRect(0, 0, w, 300),
                                              GTextOverflowModeWordWrap, GTextAlignmentCenter)
      : GSize(0, 0);
  GSize logo_size = v->logo ? gbitmap_get_bounds(v->logo).size : GSize(0, 0);
  int text_h = title_size.h + body_size.h + progress_h + (body_size.h ? 4 : 0);
  bool show_logo = v->logo && (text_h + logo_size.h + 8 <= avail_h);
  int total = text_h + (show_logo ? logo_size.h + 6 : 0);
  int y = (avail_h - total) / 2;
  if (y < PBL_IF_ROUND_ELSE(14, 4)) {
    y = PBL_IF_ROUND_ELSE(14, 4);
  }

  if (show_logo) {
    graphics_context_set_compositing_mode(ctx, GCompOpSet);
    graphics_draw_bitmap_in_rect(ctx, v->logo,
                                 GRect((b.size.w - logo_size.w) / 2, y, logo_size.w, logo_size.h));
    graphics_context_set_compositing_mode(ctx, GCompOpAssign);
    y += logo_size.h + 6;
  }
  graphics_context_set_text_color(ctx, THEME_TEXT);
  if (v->title[0]) {
    graphics_draw_text(ctx, v->title, title_font, GRect(pad, y - 4, w, title_size.h + 4),
                       GTextOverflowModeWordWrap, GTextAlignmentCenter, NULL);
    y += title_size.h;
  }
  if (v->body[0]) {
    y += 4;
    graphics_context_set_text_color(ctx, THEME_MUTED);
    graphics_draw_text(ctx, v->body, body_font, GRect(pad, y - 3, w, body_size.h + 4),
                       GTextOverflowModeWordWrap, GTextAlignmentCenter, NULL);
    y += body_size.h;
  }
  if (v->progress >= 0) {
    int bw = w * 2 / 3;
    ui_draw_bar(ctx, GRect((b.size.w - bw) / 2, y + 6, bw, 5), v->progress,
                PBL_IF_COLOR_ELSE(THEME_GOOD, GColorBlack), THEME_TRACK);
  }

  if (v->action[0]) {
    // Pilletje onderaan met de actie, plus een stip bij de SELECT-knop.
    GSize as = graphics_text_layout_get_content_size(v->action, action_font, GRect(0, 0, w, 40),
                                                     GTextOverflowModeTrailingEllipsis,
                                                     GTextAlignmentCenter);
    int pw = as.w + 20;
    int ph = large ? 26 : 22;
    int px = (b.size.w - pw) / 2;
    int py = b.size.h - ph - PBL_IF_ROUND_ELSE(large ? 26 : 18, 6);
    graphics_context_set_fill_color(ctx, THEME_HIGHLIGHT_BG);
    graphics_fill_rect(ctx, GRect(px, py, pw, ph), ph / 2, GCornersAll);
    graphics_context_set_text_color(ctx, THEME_HIGHLIGHT_FG);
    graphics_draw_text(ctx, v->action, action_font, GRect(px, py + (large ? 1 : 2), pw, ph),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
    // SELECT-hint rechts in het midden.
    int r = large ? 5 : 4;
    graphics_context_set_fill_color(ctx, THEME_HIGHLIGHT_BG);
    graphics_fill_circle(ctx, GPoint(b.size.w - r - 3, b.size.h / 2), r);
  }
}

MessageView *message_view_create(GRect frame) {
  MessageView *v = malloc(sizeof(MessageView));
  if (!v) {
    return NULL;
  }
  memset(v, 0, sizeof(*v));
  v->progress = -1;
  v->layer = layer_create_with_data(frame, sizeof(MessageLayerData));
  if (!v->layer) {
    free(v);
    return NULL;
  }
  ((MessageLayerData *)layer_get_data(v->layer))->view = v;
  layer_set_update_proc(v->layer, message_update_proc);
  v->logo = gbitmap_create_with_resource(RESOURCE_ID_IMAGE_LOGO);
  return v;
}

void message_view_destroy(MessageView *v) {
  if (!v) {
    return;
  }
  if (v->logo) {
    gbitmap_destroy(v->logo);
  }
  layer_destroy(v->layer);
  free(v);
}

Layer *message_view_get_layer(MessageView *v) {
  return v->layer;
}

static void copy_str(char *dst, size_t size, const char *src) {
  utf8_copy(dst, size, src ? src : "", src ? strlen(src) : 0);
}

void message_view_set(MessageView *v, const char *title, const char *body, const char *action,
                      int progress) {
  if (!v) {
    return;
  }
  copy_str(v->title, sizeof(v->title), title);
  copy_str(v->body, sizeof(v->body), body);
  copy_str(v->action, sizeof(v->action), action);
  v->progress = progress;
  layer_mark_dirty(v->layer);
}

// ---------------------------------------------------------------------------
// Herinneringskaart: "Tijd voor je woordjes!"

static Window *s_reminder_window;
static MessageView *s_reminder_view;

static void reminder_select(ClickRecognizerRef recognizer, void *context) {
  (void)recognizer;
  (void)context;
  const char *last = storage_last_list();
  int idx = data_find_list(last);
  if (idx < 0 && data_list_count() > 0) {
    idx = 0;
  }
  Window *self = s_reminder_window;
  if (idx >= 0) {
    ui_list_menu_push(data_list_id(idx));
  }
  window_stack_remove(self, idx < 0);
}

static void reminder_click_config(void *context) {
  (void)context;
  window_single_click_subscribe(BUTTON_ID_SELECT, reminder_select);
}

static void reminder_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  s_reminder_view = message_view_create(layer_get_bounds(root));
  if (!s_reminder_view) {
    return;
  }
  layer_add_child(root, message_view_get_layer(s_reminder_view));
  char body[96];
  int streak = storage_streak();
  if (streak > 1) {
    snprintf(body, sizeof(body), "Al %d dagen op rij. Hou je reeks vast!", streak);
  } else {
    snprintf(body, sizeof(body), "Even een paar kaartjes oefenen?");
  }
  message_view_set(s_reminder_view, "Tijd voor je woordjes!", body, "Oefenen", -1);
}

static void reminder_unload(Window *window) {
  message_view_destroy(s_reminder_view);
  s_reminder_view = NULL;
  window_destroy(window);
  s_reminder_window = NULL;
}

void ui_reminder_push(void) {
  if (s_reminder_window) {
    return;
  }
  s_reminder_window = window_create();
  if (!s_reminder_window) {
    return;
  }
  window_set_background_color(s_reminder_window, THEME_BG);
  window_set_click_config_provider(s_reminder_window, reminder_click_config);
  window_set_window_handlers(s_reminder_window, (WindowHandlers) {
    .load = reminder_load,
    .unload = reminder_unload,
  });
  window_stack_push(s_reminder_window, true);
}
