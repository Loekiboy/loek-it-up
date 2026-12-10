#pragma once
#include <pebble.h>
#include "theme.h"

// Groot scherm (emery 200x228, gabbro 260x260): grotere letters en marges.
#if defined(PBL_PLATFORM_EMERY) || defined(PBL_PLATFORM_GABBRO)
#define UI_LARGE true
#else
#define UI_LARGE false
#endif

// ---- Schermen ----
void ui_lists_push(void);
void ui_lists_refresh(void);

void ui_list_menu_push(const char *list_id);
void ui_list_menu_refresh(void);

void ui_cards_push(void);
void ui_results_push(void);

void ui_words_push(void);
void ui_words_refresh(void);

void ui_word_detail_push(int word_index);

void ui_reminder_push(void);

// Werkt alle open schermen bij (na nieuwe data of instellingen).
void ui_refresh_all(void);

// ---- Gedeelde onderdelen (ui_common.c) ----
GRect ui_bounds(Layer *layer);
StatusBarLayer *ui_status_bar_add(Layer *root);
void ui_status_bar_style(StatusBarLayer *bar);
void ui_menu_style(MenuLayer *menu);
int16_t ui_menu_cell_height(MenuLayer *menu, MenuIndex *index, bool two_lines);

// Tekent een menu-rij: titel, optionele ondertitel (NULL), beheersings-bolletje (-1 = geen),
// voortgangsbalkje (pct, -1 = geen) en een markering links.
void ui_draw_cell(GContext *ctx, const Layer *cell, const char *title, const char *subtitle,
                  int dot, int bar_pct, bool marked);
void ui_draw_header(GContext *ctx, const Layer *cell, const char *left, const char *right);

void ui_draw_mastery_dot(GContext *ctx, GPoint center, int radius, int mastery, GColor fg);
void ui_draw_check(GContext *ctx, GPoint c, int size, GColor color);
void ui_draw_cross(GContext *ctx, GPoint c, int size, GColor color);
void ui_draw_flip(GContext *ctx, GPoint c, int size, GColor color);
void ui_draw_hint(GContext *ctx, GPoint c, int radius, int kind);
void ui_draw_bar(GContext *ctx, GRect rect, int pct, GColor fill, GColor track);

#define HINT_CHECK 0
#define HINT_CROSS 1
#define HINT_FLIP 2

// ---- Berichtweergave (ui_message.c): logo, titel, tekst en een knop-hint ----
typedef struct MessageView MessageView;
MessageView *message_view_create(GRect frame);
void message_view_destroy(MessageView *view);
Layer *message_view_get_layer(MessageView *view);
// action: tekst naast de SELECT-hint, of NULL. progress: 0..100 of -1.
void message_view_set(MessageView *view, const char *title, const char *body, const char *action,
                      int progress);
