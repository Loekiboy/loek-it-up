#include "ui.h"
#include "data.h"

void ui_refresh_all(void) {
  ui_lists_refresh();
  ui_list_menu_refresh();
  ui_words_refresh();
}

GRect ui_bounds(Layer *layer) {
  return layer_get_unobstructed_bounds(layer);
}

void ui_status_bar_style(StatusBarLayer *bar) {
#if defined(PBL_COLOR)
  status_bar_layer_set_colors(bar, theme_accent(), GColorBlack);
  status_bar_layer_set_separator_mode(bar, StatusBarLayerSeparatorModeNone);
#else
  status_bar_layer_set_colors(bar, GColorWhite, GColorBlack);
  status_bar_layer_set_separator_mode(bar, StatusBarLayerSeparatorModeDotted);
#endif
}

StatusBarLayer *ui_status_bar_add(Layer *root) {
  StatusBarLayer *bar = status_bar_layer_create();
  if (!bar) {
    return NULL;
  }
  ui_status_bar_style(bar);
  GRect b = layer_get_bounds(root);
  layer_set_frame(status_bar_layer_get_layer(bar), GRect(0, 0, b.size.w, STATUS_BAR_LAYER_HEIGHT));
  layer_add_child(root, status_bar_layer_get_layer(bar));
  return bar;
}

void ui_menu_style(MenuLayer *menu) {
  menu_layer_set_normal_colors(menu, THEME_BG, THEME_TEXT);
  menu_layer_set_highlight_colors(menu, THEME_HIGHLIGHT_BG, THEME_HIGHLIGHT_FG);
#if defined(PBL_ROUND)
  menu_layer_set_center_focused(menu, true);
#endif
}

int16_t ui_menu_cell_height(MenuLayer *menu, MenuIndex *index, bool two_lines) {
#if defined(PBL_ROUND)
  if (!menu_layer_is_index_selected(menu, index)) {
    return 34;
  }
  bool large = UI_LARGE;
  return two_lines ? (large ? 70 : 62) : (large ? 52 : 46);
#else
  (void)menu;
  (void)index;
  bool large = UI_LARGE;
  return two_lines ? (large ? 54 : 46) : (large ? 42 : 36);
#endif
}

void ui_draw_bar(GContext *ctx, GRect rect, int pct, GColor fill, GColor track) {
  if (pct < 0) {
    pct = 0;
  }
  if (pct > 100) {
    pct = 100;
  }
  int w = rect.size.w * pct / 100;
  int radius = rect.size.h / 2;
#if defined(PBL_COLOR)
  graphics_context_set_fill_color(ctx, track);
  graphics_fill_rect(ctx, rect, radius, GCornersAll);
  if (w > 0) {
    graphics_context_set_fill_color(ctx, fill);
    graphics_fill_rect(ctx, GRect(rect.origin.x, rect.origin.y, w, rect.size.h), radius, GCornersAll);
  }
#else
  (void)track;
  (void)radius;
  graphics_context_set_stroke_color(ctx, fill);
  graphics_draw_rect(ctx, rect);
  if (w > 0) {
    graphics_context_set_fill_color(ctx, fill);
    graphics_fill_rect(ctx, GRect(rect.origin.x, rect.origin.y, w, rect.size.h), 0, GCornerNone);
  }
#endif
}

void ui_draw_mastery_dot(GContext *ctx, GPoint c, int r, int mastery, GColor fg) {
  GRect box = GRect(c.x - r, c.y - r, r * 2 + 1, r * 2 + 1);
  switch (mastery) {
    case MASTERY_MASTERED:
      graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(THEME_GOOD, fg));
      graphics_fill_circle(ctx, c, r);
      break;
    case MASTERY_LEARNING:
      graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(THEME_LEARNING, fg));
      graphics_fill_radial(ctx, box, GOvalScaleModeFitCircle, r + 1, 0, DEG_TO_TRIGANGLE(180));
      break;
    default:
      break;
  }
  graphics_context_set_stroke_width(ctx, 1);
  graphics_context_set_stroke_color(ctx, fg);
  graphics_draw_circle(ctx, c, r);
}

void ui_draw_cell(GContext *ctx, const Layer *cell, const char *title, const char *subtitle,
                  int dot, int bar_pct, bool marked) {
  GRect b = layer_get_bounds(cell);
  bool hl = menu_cell_layer_is_highlighted(cell);
  GColor fg = hl ? THEME_HIGHLIGHT_FG : THEME_TEXT;
  const bool large = UI_LARGE;
  bool compact = b.size.h < 40;
  // Rond: de geselecteerde rij staat in het midden (breedste stuk van het scherm).
  int pad = PBL_IF_ROUND_ELSE(hl ? (large ? 16 : 10) : (large ? 26 : 18), large ? 8 : 6);
  int left = pad;
  int right = pad;
  GTextAlignment align = PBL_IF_ROUND_ELSE(GTextAlignmentCenter, GTextAlignmentLeft);

  if (marked) {
    graphics_context_set_fill_color(ctx, hl ? fg : THEME_HIGHLIGHT_BG);
    int mh = b.size.h - 14;
    if (mh < 8) {
      mh = 8;
    }
    graphics_fill_rect(ctx, GRect(PBL_IF_ROUND_ELSE(pad - 10, 0), (b.size.h - mh) / 2, 4, mh), 2,
                       GCornersAll);
  }

  GFont title_font;
  GFont sub_font = fonts_get_system_font(large ? FONT_KEY_GOTHIC_24 : FONT_KEY_GOTHIC_18);
  int title_h;
  int sub_h = large ? 26 : 22;
  if (compact) {
    title_font = fonts_get_system_font(FONT_KEY_GOTHIC_18_BOLD);
    title_h = 22;
    subtitle = NULL;
    bar_pct = -1;
  } else {
    title_font = fonts_get_system_font(large ? FONT_KEY_GOTHIC_28_BOLD : FONT_KEY_GOTHIC_24_BOLD);
    title_h = large ? 32 : 28;
  }
  bool has_sub = subtitle && subtitle[0];
  int total = title_h + (has_sub ? sub_h - 4 : 0) + (bar_pct >= 0 ? 6 : 0);
  int y = (b.size.h - total) / 2 - (compact ? 3 : 4);

  if (dot >= 0) {
    int r = large ? 6 : 5;
    ui_draw_mastery_dot(ctx, GPoint(left + r, y + title_h / 2 + 3), r, dot, fg);
    left += r * 2 + 6;
  }

  int w = b.size.w - left - right;
  graphics_context_set_text_color(ctx, fg);
  graphics_draw_text(ctx, title, title_font, GRect(left, y, w, title_h),
                     GTextOverflowModeTrailingEllipsis, align, NULL);
  y += title_h - 4;
  if (has_sub) {
    graphics_draw_text(ctx, subtitle, sub_font, GRect(left, y, w, sub_h),
                       GTextOverflowModeTrailingEllipsis, align, NULL);
    y += sub_h;
  }
  if (bar_pct >= 0) {
    int bw = PBL_IF_ROUND_ELSE(w * 2 / 3, w);
    int bx = PBL_IF_ROUND_ELSE(left + (w - bw) / 2, left);
    GColor fill = hl ? fg : THEME_GOOD;
    GColor track = PBL_IF_COLOR_ELSE(hl ? GColorWhite : THEME_TRACK, GColorWhite);
    ui_draw_bar(ctx, GRect(bx, y + 1, bw, 4), bar_pct, fill, track);
  }
}

void ui_draw_header(GContext *ctx, const Layer *cell, const char *left, const char *right) {
  GRect b = layer_get_bounds(cell);
  const bool large = UI_LARGE;
  graphics_context_set_fill_color(ctx, THEME_BG);
  graphics_fill_rect(ctx, b, 0, GCornerNone);
  graphics_context_set_text_color(ctx, THEME_TEXT);
  GFont bold = fonts_get_system_font(large ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);
  int text_h = large ? 28 : 22;
  int ty = (b.size.h - text_h) / 2 - 3;
#if defined(PBL_ROUND)
  char buf[72];
  if (right && right[0]) {
    snprintf(buf, sizeof(buf), "%s · %s", left ? left : "", right);
  } else {
    snprintf(buf, sizeof(buf), "%s", left ? left : "");
  }
  graphics_draw_text(ctx, buf, bold, GRect(20, ty, b.size.w - 40, text_h),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
#else
  int pad = large ? 8 : 6;
  int right_w = 0;
  if (right && right[0]) {
    GFont small = fonts_get_system_font(large ? FONT_KEY_GOTHIC_18 : FONT_KEY_GOTHIC_14);
    right_w = graphics_text_layout_get_content_size(right, small, GRect(0, 0, b.size.w / 2, text_h),
                                                    GTextOverflowModeTrailingEllipsis,
                                                    GTextAlignmentRight).w + 2;
    graphics_context_set_text_color(ctx, THEME_MUTED);
    graphics_draw_text(ctx, right, small,
                       GRect(b.size.w - pad - right_w, ty + (large ? 4 : 5), right_w, text_h),
                       GTextOverflowModeTrailingEllipsis, GTextAlignmentRight, NULL);
    graphics_context_set_text_color(ctx, THEME_TEXT);
  }
  graphics_draw_text(ctx, left ? left : "", bold,
                     GRect(pad, ty, b.size.w - 2 * pad - right_w - (right_w ? 4 : 0), text_h),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentLeft, NULL);
#endif
  graphics_context_set_fill_color(ctx, PBL_IF_COLOR_ELSE(theme_accent(), GColorBlack));
  graphics_fill_rect(ctx, GRect(0, b.size.h - 2, b.size.w, 2), 0, GCornerNone);
}

// ---- Getekende knop-hints ----

void ui_draw_check(GContext *ctx, GPoint c, int size, GColor color) {
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, size >= 10 ? 3 : 2);
  GPoint a = GPoint(c.x - size, c.y);
  GPoint m = GPoint(c.x - size / 3, c.y + size * 2 / 3);
  GPoint z = GPoint(c.x + size, c.y - size * 2 / 3);
  graphics_draw_line(ctx, a, m);
  graphics_draw_line(ctx, m, z);
}

void ui_draw_cross(GContext *ctx, GPoint c, int size, GColor color) {
  int d = size * 3 / 4;
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, size >= 10 ? 3 : 2);
  graphics_draw_line(ctx, GPoint(c.x - d, c.y - d), GPoint(c.x + d, c.y + d));
  graphics_draw_line(ctx, GPoint(c.x - d, c.y + d), GPoint(c.x + d, c.y - d));
}

// Twee driehoekjes ◀▶: "omdraaien".
void ui_draw_flip(GContext *ctx, GPoint c, int size, GColor color) {
  graphics_context_set_stroke_color(ctx, color);
  graphics_context_set_stroke_width(ctx, 1);
  int w = size;      // breedte van één driehoek
  int hh = size * 3 / 4; // halve hoogte aan de brede kant
  for (int i = 0; i < w; i++) {
    int h = hh * (i + 1) / w;
    // linker driehoek wijst naar links (punt op c.x - w - 1)
    int xl = c.x - w - 1 + i;
    graphics_draw_line(ctx, GPoint(xl, c.y - h), GPoint(xl, c.y + h));
    // rechter driehoek wijst naar rechts (punt op c.x + w + 1)
    int xr = c.x + w + 1 - i;
    graphics_draw_line(ctx, GPoint(xr, c.y - h), GPoint(xr, c.y + h));
  }
}

void ui_draw_hint(GContext *ctx, GPoint c, int radius, int kind) {
  GColor bg;
  switch (kind) {
    case HINT_CHECK:
      bg = THEME_GOOD;
      break;
    case HINT_CROSS:
      bg = THEME_BAD;
      break;
    default:
      bg = GColorBlack;
      break;
  }
  graphics_context_set_fill_color(ctx, bg);
  graphics_fill_circle(ctx, c, radius);
  int s = radius * 55 / 100;
  switch (kind) {
    case HINT_CHECK:
      ui_draw_check(ctx, GPoint(c.x, c.y + 1), s, GColorWhite);
      break;
    case HINT_CROSS:
      ui_draw_cross(ctx, c, s, GColorWhite);
      break;
    default:
      ui_draw_flip(ctx, c, radius * 4 / 10, GColorWhite);
      break;
  }
  graphics_context_set_stroke_width(ctx, 1);
}
