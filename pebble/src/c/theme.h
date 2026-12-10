#pragma once
#include <pebble.h>
#include "storage.h"

// Loek-huisstijl. Op zwart-wit: zwarte tekst op wit, geen grijstinten.

static inline GColor theme_accent(void) {
#if defined(PBL_COLOR)
  return GColorFromHEX(storage_settings()->accent);
#else
  return GColorBlack;
#endif
}

#define THEME_BG GColorWhite
#define THEME_TEXT GColorBlack
#define THEME_GOOD PBL_IF_COLOR_ELSE(GColorIslamicGreen, GColorBlack)
#define THEME_BAD PBL_IF_COLOR_ELSE(GColorRed, GColorBlack)
#define THEME_LEARNING PBL_IF_COLOR_ELSE(GColorChromeYellow, GColorBlack)
#define THEME_MUTED PBL_IF_COLOR_ELSE(GColorDarkGray, GColorBlack)
#define THEME_TRACK PBL_IF_COLOR_ELSE(GColorLightGray, GColorWhite)

// Achtergrond van het kaartjesscherm: accentkleur op kleur, wit op z/w.
#define THEME_CARD_SCREEN_BG PBL_IF_COLOR_ELSE(theme_accent(), GColorWhite)
// Geselecteerde menu-rij.
#define THEME_HIGHLIGHT_BG PBL_IF_COLOR_ELSE(theme_accent(), GColorBlack)
#define THEME_HIGHLIGHT_FG PBL_IF_COLOR_ELSE(GColorBlack, GColorWhite)
