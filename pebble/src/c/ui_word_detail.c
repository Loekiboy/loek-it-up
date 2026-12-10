#include "ui.h"
#include "data.h"

// Detailscherm van één woord (scrollbaar).

#if !defined(PBL_PLATFORM_APLITE)

static Window *s_window;
static ScrollLayer *s_scroll;
static Layer *s_content;
static Layer *s_ind_up;
static Layer *s_ind_down;
static int s_word;

static char s_stats[40];
static const char *s_mastery_label;
static char s_from[20];
static char s_to[20];

// Indeling (in content-coördinaten)
static int s_pad;
static int s_y_mastery;
static int s_y_from;
static int s_y_term;
static int s_h_term;
static int s_y_to;
static int s_y_def;
static int s_h_def;
static int s_y_stats;
static int s_total_h;

static GFont font_term(bool large) {
  (void)large;
  return fonts_get_system_font(FONT_KEY_GOTHIC_28_BOLD);
}

static GFont font_def(bool large) {
  return fonts_get_system_font(large ? FONT_KEY_GOTHIC_28 : FONT_KEY_GOTHIC_24);
}

static GFont font_small(bool large) {
  return fonts_get_system_font(large ? FONT_KEY_GOTHIC_18 : FONT_KEY_GOTHIC_14);
}

static GFont font_label(bool large) {
  return fonts_get_system_font(large ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);
}

static GTextAlignment align(void) {
  return PBL_IF_ROUND_ELSE(GTextAlignmentCenter, GTextAlignmentLeft);
}

static void layout(GRect b) {
  const bool large = UI_LARGE;
  s_pad = PBL_IF_ROUND_ELSE(b.size.w / 8, large ? 10 : 8);
  int w = b.size.w - 2 * s_pad;
  int small_h = large ? 22 : 18;
  int y = PBL_IF_ROUND_ELSE(large ? 30 : 22, 4);
  s_y_mastery = y;
  y += large ? 30 : 24;
  s_y_from = y;
  y += small_h;
  s_y_term = y;
  s_h_term = graphics_text_layout_get_content_size(data_word_term(s_word), font_term(large),
                                                   GRect(0, 0, w, 2000), GTextOverflowModeWordWrap,
                                                   align()).h + 6;
  y += s_h_term;
  y += 4;
  s_y_to = y;
  y += small_h;
  s_y_def = y;
  s_h_def = graphics_text_layout_get_content_size(data_word_def(s_word), font_def(large),
                                                  GRect(0, 0, w, 2000), GTextOverflowModeWordWrap,
                                                  align()).h + 6;
  y += s_h_def + 6;
  s_y_stats = y;
  y += large ? 28 : 24;
  s_total_h = y + PBL_IF_ROUND_ELSE(large ? 40 : 30, 8);
}

static void content_update(Layer *layer, GContext *ctx) {
  GRect b = layer_get_bounds(layer);
  const bool large = UI_LARGE;
  int w = b.size.w - 2 * s_pad;
  GTextAlignment al = align();

  // Beheersing: bolletje + label
  int r = large ? 6 : 5;
  GFont lf = font_label(large);
  int lw = graphics_text_layout_get_content_size(s_mastery_label, lf, GRect(0, 0, w, 30),
                                                 GTextOverflowModeTrailingEllipsis,
                                                 GTextAlignmentLeft).w;
#if defined(PBL_ROUND)
  int x0 = (b.size.w - (r * 2 + 6 + lw)) / 2;
#else
  int x0 = s_pad;
#endif
  ui_draw_mastery_dot(ctx, GPoint(x0 + r, s_y_mastery + (large ? 13 : 11)), r,
                      (int)data_word_mastery(s_word), THEME_TEXT);
  graphics_context_set_text_color(ctx, THEME_TEXT);
  graphics_draw_text(ctx, s_mastery_label, lf, GRect(x0 + r * 2 + 6, s_y_mastery, lw + 4, 30),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);

  graphics_context_set_text_color(ctx, THEME_MUTED);
  graphics_draw_text(ctx, s_from, font_small(large), GRect(s_pad, s_y_from, w, 22),
                     GTextOverflowModeTrailingEllipsis, al, NULL);
  graphics_context_set_text_color(ctx, THEME_TEXT);
  graphics_draw_text(ctx, data_word_term(s_word), font_term(large),
                     GRect(s_pad, s_y_term - 4, w, s_h_term), GTextOverflowModeWordWrap, al, NULL);

  graphics_context_set_text_color(ctx, THEME_MUTED);
  graphics_draw_text(ctx, s_to, font_small(large), GRect(s_pad, s_y_to, w, 22),
                     GTextOverflowModeTrailingEllipsis, al, NULL);
  graphics_context_set_text_color(ctx, THEME_TEXT);
  graphics_draw_text(ctx, data_word_def(s_word), font_def(large),
                     GRect(s_pad, s_y_def - 4, w, s_h_def), GTextOverflowModeWordWrap, al, NULL);

  graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(theme_accent(), GColorBlack));
  int lx = PBL_IF_ROUND_ELSE(b.size.w / 2 - 20, s_pad);
  graphics_fill_rect(ctx, GRect(lx, s_y_stats - 3, 40, 2), 0, GCornerNone);
  graphics_context_set_text_color(ctx, THEME_TEXT);
  graphics_draw_text(ctx, s_stats, fonts_get_system_font(large ? FONT_KEY_GOTHIC_24 : FONT_KEY_GOTHIC_18),
                     GRect(s_pad, s_y_stats, w, 26), GTextOverflowModeTrailingEllipsis, al, NULL);
}

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  GRect b = layer_get_bounds(root);

  switch (data_word_mastery(s_word)) {
    case MASTERY_MASTERED:
      s_mastery_label = "Beheerst";
      break;
    case MASTERY_LEARNING:
      s_mastery_label = "Bezig";
      break;
    default:
      s_mastery_label = "Nieuw";
      break;
  }
  snprintf(s_stats, sizeof(s_stats), "%dx goed · %dx fout", data_word_correct(s_word),
           data_word_wrong(s_word));
  layout(b);

  s_scroll = scroll_layer_create(b);
  scroll_layer_set_click_config_onto_window(s_scroll, window);
  scroll_layer_set_shadow_hidden(s_scroll, true);
  int h = s_total_h > b.size.h ? s_total_h : b.size.h;
  s_content = layer_create(GRect(0, 0, b.size.w, h));
  layer_set_update_proc(s_content, content_update);
  scroll_layer_add_child(s_scroll, s_content);
  scroll_layer_set_content_size(s_scroll, GSize(b.size.w, h));
#if defined(PBL_ROUND)
  scroll_layer_set_paging(s_scroll, true);
#endif
  layer_add_child(root, scroll_layer_get_layer(s_scroll));

  // Pijltjes boven/onder als er meer tekst is.
  int ih = PBL_IF_ROUND_ELSE(20, 14);
  s_ind_up = layer_create(GRect(0, 0, b.size.w, ih));
  s_ind_down = layer_create(GRect(0, b.size.h - ih, b.size.w, ih));
  layer_add_child(root, s_ind_up);
  layer_add_child(root, s_ind_down);
  ContentIndicator *ind = scroll_layer_get_content_indicator(s_scroll);
  ContentIndicatorConfig up = {
    .layer = s_ind_up,
    .times_out = false,
    .alignment = GAlignCenter,
    .colors = {
      .foreground = THEME_TEXT,
      .background = THEME_BG,
    },
  };
  ContentIndicatorConfig down = up;
  down.layer = s_ind_down;
  content_indicator_configure_direction(ind, ContentIndicatorDirectionUp, &up);
  content_indicator_configure_direction(ind, ContentIndicatorDirectionDown, &down);
}

static void window_unload(Window *window) {
  layer_destroy(s_ind_up);
  layer_destroy(s_ind_down);
  layer_destroy(s_content);
  scroll_layer_destroy(s_scroll);
  s_ind_up = s_ind_down = s_content = NULL;
  s_scroll = NULL;
  window_destroy(window);
  s_window = NULL;
}

void ui_word_detail_push(int word_index) {
  if (s_window || word_index < 0 || word_index >= data_words_count()) {
    return;
  }
  s_word = word_index;
  int li = data_find_list(data_words_list_id());
  const char *from = li >= 0 ? data_list_lang_from(li) : "";
  const char *to = li >= 0 ? data_list_lang_to(li) : "";
  snprintf(s_from, sizeof(s_from), "%s", from[0] ? from : "Woord");
  snprintf(s_to, sizeof(s_to), "%s", to[0] ? to : "Vertaling");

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

#else  // PBL_PLATFORM_APLITE

// Aplite: weinig geheugen, dus een eenvoudige kaart via MessageView.

static Window *s_window;
static MessageView *s_view;
static int s_word;

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  s_view = message_view_create(layer_get_bounds(root));
  if (!s_view) {
    return;
  }
  layer_add_child(root, message_view_get_layer(s_view));
  char body[120];
  snprintf(body, sizeof(body), "%s\n%dx goed · %dx fout", data_word_def(s_word),
           data_word_correct(s_word), data_word_wrong(s_word));
  message_view_set(s_view, data_word_term(s_word), body, NULL, -1);
}

static void window_unload(Window *window) {
  message_view_destroy(s_view);
  s_view = NULL;
  window_destroy(window);
  s_window = NULL;
}

void ui_word_detail_push(int word_index) {
  if (s_window || word_index < 0 || word_index >= data_words_count()) {
    return;
  }
  s_word = word_index;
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

#endif
