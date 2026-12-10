#include "ui.h"
#include "data.h"
#include "session.h"
#include "storage.h"
#include "util.h"

// Woordkaartjes: flip-animatie, wegschuiven, knop-hints en ongedaan maken.

typedef enum {
  ANIM_NONE = 0,
  ANIM_FLIP,
  ANIM_SLIDE,
} AnimKind;

#define FLIP_MS 280
#define SLIDE_MS 380
#define UNDO_MS 220
#define SLIDE_OUT_PART 55   // procent van de schuif-animatie voor het wegschuiven
#define SLIDE_IN_OFFSET 24  // pixels waarmee het nieuwe kaartje "landt"

static Window *s_window;
static Layer *s_canvas;
static Animation *s_anim;
static AnimKind s_anim_kind;
static AnimationProgress s_progress;
static bool s_unloading;
static AppTimer *s_finish_timer;

static bool s_back;           // achterkant zichtbaar
static bool s_flip_to_back;   // doel van de flip
static int s_slide_dir;       // -1 omhoog (ken ik), 1 omlaag (nog niet)
static bool s_slide_out;      // schuif-animatie begint met wegschuiven
static bool s_slide_known;

// Indeling
static GRect s_last_bounds;
static GRect s_card;
static GPoint s_hint_up;
static GPoint s_hint_sel;
static GPoint s_hint_down;
static int s_hint_r;
static GRect s_top_text;
static GRect s_top_bar;

// Huidig kaartje
static char s_from[20];
static char s_to[20];
static const char *s_front_text = "";
static const char *s_back_text = "";
static const char *s_front_label = "";
static GFont s_front_font;
static GFont s_back_font;
static bool s_fonts_dirty = true;

// ---------------------------------------------------------------------------
// Indeling

static void compute_layout(GRect b) {
  s_hint_r = UI_LARGE ? 12 : 10;
  int w = b.size.w;
  int h = b.size.h;
#if defined(PBL_ROUND)
  int cx = w / 2;
  int cy = h / 2;
  int r = w / 2;
  int dy = h * 28 / 100;
  int edge = cx + isqrt32(r * r - dy * dy);
  s_hint_up = GPoint(edge - s_hint_r - 4, cy - dy);
  s_hint_down = GPoint(edge - s_hint_r - 4, cy + dy);
  s_hint_sel = GPoint(w - s_hint_r - 6, cy);
  int half_h = r * 48 / 100;
  int top = cy - half_h + 4;
  int bottom = cy + half_h + 4;
  int chord = isqrt32(r * r - (half_h + 4) * (half_h + 4));
  int left = cx - chord + 6;
  int right_a = s_hint_up.x - s_hint_r - 5;
  int right_b = s_hint_sel.x - s_hint_r - 5;
  int right = right_a < right_b ? right_a : right_b;
  s_card = GRect(left, top, right - left, bottom - top);
  int text_h = UI_LARGE ? 24 : 20;
  int bar_w = UI_LARGE ? 80 : 60;
  s_top_bar = GRect(cx - bar_w / 2, top - 11, bar_w, 5);
  s_top_text = GRect(0, top - 13 - text_h, w, text_h);
#else
  int top_h = UI_LARGE ? 28 : 22;
  int hx = w - s_hint_r - 3;
  int cy = h / 2;
  s_hint_sel = GPoint(hx, cy);
  s_hint_up = GPoint(hx, cy - h / 4);
  s_hint_down = GPoint(hx, cy + h / 4);
  int left = UI_LARGE ? 8 : 6;
  int right = hx - s_hint_r - 5;
  s_card = GRect(left, top_h + 2, right - left, h - top_h - 2 - (UI_LARGE ? 10 : 8));
  int text_w = UI_LARGE ? 56 : 44;
  s_top_text = GRect(left, UI_LARGE ? -1 : -2, text_w, top_h);
  s_top_bar = GRect(left + text_w, top_h / 2 - 2, right - left - text_w, 5);
#endif
}

static GRect card_inner(GRect card) {
  int pad = UI_LARGE ? 8 : 6;
  return GRect(card.origin.x + pad, card.origin.y + pad, card.size.w - 2 * pad,
               card.size.h - 2 * pad);
}

static int label_height(void) {
  return UI_LARGE ? 22 : 16;
}

static GFont label_font(void) {
  return fonts_get_system_font(UI_LARGE ? FONT_KEY_GOTHIC_18 : FONT_KEY_GOTHIC_14);
}

static GFont small_word_font(void) {
  return fonts_get_system_font(UI_LARGE ? FONT_KEY_GOTHIC_24_BOLD : FONT_KEY_GOTHIC_18_BOLD);
}

static int small_word_height(void) {
  return UI_LARGE ? 28 : 22;
}

static GRect front_text_rect(GRect card) {
  GRect in = card_inner(card);
  int lh = label_height();
  return GRect(in.origin.x, in.origin.y + lh, in.size.w, in.size.h - lh);
}

static GRect back_text_rect(GRect card) {
  GRect in = card_inner(card);
  int top = small_word_height() + 6;
  return GRect(in.origin.x, in.origin.y + top, in.size.w, in.size.h - top);
}

// Kies het grootste lettertype waarmee de tekst past.
static GFont fit_font(const char *text, GRect box) {
  static const char *const keys[] = {
    FONT_KEY_GOTHIC_28_BOLD, FONT_KEY_GOTHIC_24_BOLD, FONT_KEY_GOTHIC_18_BOLD
  };
  GFont font = NULL;
  for (unsigned i = 0; i < ARRAY_LENGTH(keys); i++) {
    font = fonts_get_system_font(keys[i]);
    GSize s = graphics_text_layout_get_content_size(text, font, GRect(0, 0, box.size.w, 2000),
                                                    GTextOverflowModeWordWrap,
                                                    GTextAlignmentCenter);
    if (s.h <= box.size.h && s.w <= box.size.w) {
      return font;
    }
  }
  return font;
}

static void prepare_card(void) {
  int pos = session_pos();
  if (session_finished()) {
    s_front_text = s_back_text = s_front_label = "";
    return;
  }
  int word = session_word(pos);
  bool rev = session_reversed(pos);
  const char *term = data_word_term(word);
  const char *def = data_word_def(word);
  s_front_text = rev ? def : term;
  s_back_text = rev ? term : def;
  s_front_label = rev ? s_to : s_from;
  s_fonts_dirty = true;
}

static void ensure_fonts(void) {
  if (!s_fonts_dirty) {
    return;
  }
  s_front_font = fit_font(s_front_text, front_text_rect(s_card));
  s_back_font = fit_font(s_back_text, back_text_rect(s_card));
  s_fonts_dirty = false;
}

// ---------------------------------------------------------------------------
// Tekenen

static int min_int(int a, int b) {
  return a < b ? a : b;
}

static void fill_card_shape(GContext *ctx, GRect r, GColor fill, GColor border, int border_w) {
  if (r.size.w <= 0 || r.size.h <= 0) {
    return;
  }
  int radius = min_int(UI_LARGE ? 12 : 10, min_int(r.size.w, r.size.h) / 2);
#if defined(PBL_COLOR)
  // Zachte "sticker"-schaduw.
  graphics_context_set_fill_color(ctx, GColorBlack);
  graphics_fill_rect(ctx, GRect(r.origin.x, r.origin.y + 3, r.size.w, r.size.h), radius,
                     GCornersAll);
#endif
  if (border_w > 0 && r.size.w > 2 * border_w && r.size.h > 2 * border_w) {
    graphics_context_set_fill_color(ctx, border);
    graphics_fill_rect(ctx, r, radius, GCornersAll);
    GRect in = GRect(r.origin.x + border_w, r.origin.y + border_w, r.size.w - 2 * border_w,
                     r.size.h - 2 * border_w);
    int ir = radius - border_w;
    if (ir < 0) {
      ir = 0;
    }
    graphics_context_set_fill_color(ctx, fill);
    graphics_fill_rect(ctx, in, ir, ir > 0 ? GCornersAll : GCornerNone);
  } else {
    graphics_context_set_fill_color(ctx, fill);
    graphics_fill_rect(ctx, r, radius, GCornersAll);
  }
}

static void draw_text_centered(GContext *ctx, const char *text, GFont font, GRect box,
                               GColor color) {
  GSize s = graphics_text_layout_get_content_size(text, font, GRect(0, 0, box.size.w, box.size.h),
                                                  GTextOverflowModeTrailingEllipsis,
                                                  GTextAlignmentCenter);
  int y = box.origin.y + (box.size.h - s.h) / 2 - 4;
  if (y < box.origin.y - 4) {
    y = box.origin.y - 4;
  }
  graphics_context_set_text_color(ctx, color);
  graphics_draw_text(ctx, text, font, GRect(box.origin.x, y, box.size.w, box.size.h + 4),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
}

static void draw_front(GContext *ctx, GRect card, bool with_text) {
  fill_card_shape(ctx, card, GColorWhite, GColorBlack, PBL_IF_COLOR_ELSE(2, 3));
  if (!with_text) {
    return;
  }
  GRect in = card_inner(card);
  graphics_context_set_text_color(ctx, THEME_MUTED);
  graphics_draw_text(ctx, s_front_label, label_font(), GRect(in.origin.x, in.origin.y - 3,
                     in.size.w, label_height()), GTextOverflowModeTrailingEllipsis,
                     GTextAlignmentCenter, NULL);
  draw_text_centered(ctx, s_front_text, s_front_font, front_text_rect(card), GColorBlack);
}

static void draw_back(GContext *ctx, GRect card, bool with_text) {
  fill_card_shape(ctx, card, GColorBlack, GColorBlack, 0);
  if (!with_text) {
    return;
  }
  GRect in = card_inner(card);
  int sh = small_word_height();
  graphics_context_set_text_color(ctx, PBL_IF_COLOR_ELSE(theme_accent(), GColorWhite));
  graphics_draw_text(ctx, s_front_text, small_word_font(),
                     GRect(in.origin.x, in.origin.y - 4, in.size.w, sh),
                     GTextOverflowModeTrailingEllipsis, GTextAlignmentCenter, NULL);
  graphics_context_set_stroke_color(ctx, PBL_IF_COLOR_ELSE(GColorDarkGray, GColorWhite));
  graphics_context_set_stroke_width(ctx, 1);
  int ly = in.origin.y + sh + 1;
  graphics_draw_line(ctx, GPoint(in.origin.x + in.size.w / 4, ly),
                     GPoint(in.origin.x + in.size.w * 3 / 4, ly));
  draw_text_centered(ctx, s_back_text, s_back_font, back_text_rect(card), GColorWhite);
}

static void draw_result_card(GContext *ctx, GRect card, bool known) {
  fill_card_shape(ctx, card, known ? THEME_GOOD : THEME_BAD, GColorBlack, 0);
  GPoint c = GPoint(card.origin.x + card.size.w / 2, card.origin.y + card.size.h / 2);
  int s = min_int(card.size.w, card.size.h) / 5;
  if (known) {
    ui_draw_check(ctx, c, s, GColorWhite);
  } else {
    ui_draw_cross(ctx, c, s, GColorWhite);
  }
  graphics_context_set_stroke_width(ctx, 1);
}

static GRect offset_rect(GRect r, int dy) {
  return GRect(r.origin.x, r.origin.y + dy, r.size.w, r.size.h);
}

static void draw_top(GContext *ctx) {
  int size = session_size();
  int pos = session_pos();
  int shown = pos + 1 > size ? size : pos + 1;
  char buf[16];
  snprintf(buf, sizeof(buf), "%d/%d", shown, size);
  graphics_context_set_text_color(ctx, GColorBlack);
  GFont font = fonts_get_system_font(UI_LARGE ? FONT_KEY_GOTHIC_18_BOLD : FONT_KEY_GOTHIC_14_BOLD);
  graphics_draw_text(ctx, buf, font, s_top_text, GTextOverflowModeTrailingEllipsis,
                     PBL_IF_ROUND_ELSE(GTextAlignmentCenter, GTextAlignmentLeft), NULL);
  int pct = size > 0 ? pos * 100 / size : 0;
  ui_draw_bar(ctx, s_top_bar, pct, GColorBlack, GColorWhite);
}

static void draw_hints(GContext *ctx) {
  if (s_back) {
    ui_draw_hint(ctx, s_hint_up, s_hint_r, HINT_CHECK);
    ui_draw_hint(ctx, s_hint_down, s_hint_r, HINT_CROSS);
    ui_draw_hint(ctx, s_hint_sel, s_hint_r * 7 / 10, HINT_FLIP);
  } else {
    ui_draw_hint(ctx, s_hint_sel, s_hint_r, HINT_FLIP);
  }
}

static void canvas_update(Layer *layer, GContext *ctx) {
  GRect b = layer_get_unobstructed_bounds(layer);
  if (!grect_equal(&b, &s_last_bounds)) {
    s_last_bounds = b;
    compute_layout(b);
    s_fonts_dirty = true;
  }
  ensure_fonts();
#if defined(PBL_COLOR)
  graphics_context_set_antialiased(ctx, true);
#endif
  graphics_context_set_fill_color(ctx, THEME_CARD_SCREEN_BG);
  graphics_fill_rect(ctx, layer_get_bounds(layer), 0, GCornerNone);

  draw_top(ctx);

  const int32_t max = ANIMATION_NORMALIZED_MAX;
  switch (s_anim_kind) {
    case ANIM_FLIP: {
      int32_t half = max / 2;
      int32_t scale;
      bool back;
      if (s_progress < half) {
        scale = (half - s_progress) * 1000 / half;
        back = !s_flip_to_back;
      } else {
        scale = (s_progress - half) * 1000 / half;
        back = s_flip_to_back;
      }
      int w = s_card.size.w * scale / 1000;
      if (w < 2) {
        w = 2;
      }
      GRect r = GRect(s_card.origin.x + (s_card.size.w - w) / 2, s_card.origin.y, w, s_card.size.h);
      if (back) {
        draw_back(ctx, r, false);
      } else {
        draw_front(ctx, r, false);
      }
      break;
    }
    case ANIM_SLIDE: {
      bool finished = session_finished();
      int32_t out_end = s_slide_out ? (finished ? max : max * SLIDE_OUT_PART / 100) : 0;
      if (s_progress < out_end) {
        int32_t t = s_progress * 1000 / out_end;
        int travel = layer_get_bounds(layer).size.h;
        int dy = (int)(s_slide_dir * (t * t / 1000) * travel / 1000);
        draw_result_card(ctx, offset_rect(s_card, dy), s_slide_known);
      } else if (!finished) {
        int32_t span = max - out_end;
        int32_t t = span > 0 ? (s_progress - out_end) * 1000 / span : 1000;
        int32_t rem = 1000 - t;
        int dy = (int)(-s_slide_dir * SLIDE_IN_OFFSET * (rem * rem / 1000) / 1000);
        draw_front(ctx, offset_rect(s_card, dy), true);
      }
      break;
    }
    default:
      if (!session_finished()) {
        if (s_back) {
          draw_back(ctx, s_card, true);
        } else {
          draw_front(ctx, s_card, true);
        }
      }
      break;
  }

  if (!session_finished()) {
    draw_hints(ctx);
  }
}

// ---------------------------------------------------------------------------
// Animaties

static void go_results_cb(void *ctx) {
  (void)ctx;
  s_finish_timer = NULL;
  if (!s_window) {
    return;
  }
  session_report_end();
  Window *self = s_window;
  ui_results_push();
  window_stack_remove(self, false);
}

static void anim_finalize(void) {
  switch (s_anim_kind) {
    case ANIM_FLIP:
      s_back = s_flip_to_back;
      break;
    case ANIM_SLIDE:
      s_back = false;
      break;
    default:
      break;
  }
  s_anim_kind = ANIM_NONE;
  s_progress = 0;
  if (s_canvas) {
    layer_mark_dirty(s_canvas);
  }
  if (session_finished() && !s_finish_timer && !s_unloading) {
    s_finish_timer = app_timer_register(60, go_results_cb, NULL);
  }
}

static void anim_update(Animation *anim, const AnimationProgress progress) {
  (void)anim;
  s_progress = progress;
  if (s_canvas) {
    layer_mark_dirty(s_canvas);
  }
}

static void anim_stopped(Animation *anim, bool finished, void *ctx) {
  (void)finished;
  (void)ctx;
  if (anim == s_anim) {
    s_anim = NULL;
    if (!s_unloading) {
      anim_finalize();
    }
  }
}

static const AnimationImplementation s_anim_impl = {
  .update = anim_update,
};

// Rondt een lopende animatie direct af.
static void anim_finish(void) {
  if (s_anim) {
    Animation *a = s_anim;
    s_anim = NULL;
    animation_unschedule(a);
  }
  if (s_anim_kind != ANIM_NONE) {
    anim_finalize();
  }
}

static void anim_start(AnimKind kind, uint32_t duration, AnimationCurve curve) {
  s_anim_kind = kind;
  s_progress = 0;
  Animation *a = animation_create();
  if (!a) {
    anim_finalize();
    return;
  }
  animation_set_duration(a, duration);
  animation_set_curve(a, curve);
  animation_set_implementation(a, &s_anim_impl);
  animation_set_handlers(a, (AnimationHandlers) {
    .stopped = anim_stopped,
  }, NULL);
  s_anim = a;
  if (!animation_schedule(a)) {
    s_anim = NULL;
    animation_destroy(a);
    anim_finalize();
  }
  layer_mark_dirty(s_canvas);
}

// ---------------------------------------------------------------------------
// Acties

static void flip(void) {
  anim_finish();
  if (session_finished()) {
    return;
  }
  s_flip_to_back = !s_back;
  anim_start(ANIM_FLIP, FLIP_MS, AnimationCurveEaseInOut);
}

static void answer(bool known) {
  anim_finish();
  if (session_finished()) {
    return;
  }
  session_answer(known);
  if (!known && storage_settings()->vibrate) {
    vibes_short_pulse();
  }
  s_slide_dir = known ? -1 : 1;
  s_slide_known = known;
  s_slide_out = true;
  s_back = false;
  prepare_card();
  anim_start(ANIM_SLIDE, SLIDE_MS, AnimationCurveLinear);
}

static void undo(void) {
  anim_finish();
  int pos = session_pos();
  if (pos <= 0) {
    return;
  }
  int prev = session_result(pos - 1);
  if (!session_undo()) {
    return;
  }
  s_back = false;
  prepare_card();
  // Terug van de kant waar het kaartje heen ging.
  s_slide_dir = (prev == RESULT_KNOWN) ? 1 : -1;
  s_slide_out = false;
  anim_start(ANIM_SLIDE, UNDO_MS, AnimationCurveLinear);
}

static void up_click(ClickRecognizerRef rec, void *ctx) {
  (void)rec;
  (void)ctx;
  anim_finish();
  if (!s_back) {
    flip();
  } else {
    answer(true);
  }
}

static void down_click(ClickRecognizerRef rec, void *ctx) {
  (void)rec;
  (void)ctx;
  anim_finish();
  if (!s_back) {
    flip();
  } else {
    answer(false);
  }
}

static void select_click(ClickRecognizerRef rec, void *ctx) {
  (void)rec;
  (void)ctx;
  flip();
}

static void select_long(ClickRecognizerRef rec, void *ctx) {
  (void)rec;
  (void)ctx;
  undo();
}

static void click_config(void *ctx) {
  (void)ctx;
  window_single_click_subscribe(BUTTON_ID_UP, up_click);
  window_single_click_subscribe(BUTTON_ID_DOWN, down_click);
  window_single_click_subscribe(BUTTON_ID_SELECT, select_click);
  window_long_click_subscribe(BUTTON_ID_SELECT, 500, select_long, NULL);
}

// ---------------------------------------------------------------------------
// Venster

static void window_load(Window *window) {
  Layer *root = window_get_root_layer(window);
  s_canvas = layer_create(layer_get_bounds(root));
  layer_set_update_proc(s_canvas, canvas_update);
  layer_add_child(root, s_canvas);
  s_last_bounds = GRect(0, 0, 0, 0);
}

static void window_unload(Window *window) {
  s_unloading = true;
  if (s_finish_timer) {
    app_timer_cancel(s_finish_timer);
    s_finish_timer = NULL;
  }
  if (s_anim) {
    Animation *a = s_anim;
    s_anim = NULL;
    animation_unschedule(a);
  }
  s_anim_kind = ANIM_NONE;
  // Halverwege terug: toch melden wat er geoefend is.
  session_report_end();
  layer_destroy(s_canvas);
  s_canvas = NULL;
  window_destroy(window);
  s_window = NULL;
}

void ui_cards_push(void) {
  if (s_window) {
    window_stack_remove(s_window, false);
  }
  s_unloading = false;
  s_back = false;
  s_anim_kind = ANIM_NONE;
  s_anim = NULL;
  s_progress = 0;

  int li = data_find_list(data_words_list_id());
  const char *from = li >= 0 ? data_list_lang_from(li) : "";
  const char *to = li >= 0 ? data_list_lang_to(li) : "";
  if (!from[0]) {
    from = "Woord";
  }
  if (!to[0]) {
    to = "Vertaling";
  }
  utf8_copy(s_from, sizeof(s_from), from, strlen(from));
  utf8_copy(s_to, sizeof(s_to), to, strlen(to));
  prepare_card();

  s_window = window_create();
  if (!s_window) {
    return;
  }
  window_set_background_color(s_window, THEME_CARD_SCREEN_BG);
  window_set_click_config_provider(s_window, click_config);
  window_set_window_handlers(s_window, (WindowHandlers) {
    .load = window_load,
    .unload = window_unload,
  });
  window_stack_push(s_window, true);
}
