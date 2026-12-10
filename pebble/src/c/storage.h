#pragma once
#include <pebble.h>

#define DIRECTION_TERM_FIRST 0
#define DIRECTION_DEF_FIRST 1
#define DIRECTION_MIXED 2

typedef struct {
  uint8_t direction;       // 0 woord -> vertaling, 1 vertaling -> woord, 2 door elkaar
  uint8_t shuffle;         // 0/1
  uint8_t vibrate;         // 0/1
  int8_t reminder_hour;    // -1 = uit, 0..23
  uint8_t reminder_minute; // 0..59
  uint8_t reserved[3];
  uint32_t accent;         // 0xRRGGBB
} Settings;

void storage_init(void);

Settings *storage_settings(void);
void storage_save_settings(void);

// Vandaag-teller en reeks (dagen op rij).
int storage_today_count(void);
int storage_streak(void);
void storage_count_card(int delta);

// Laatst geoefende lijst ("" als onbekend).
const char *storage_last_list(void);
void storage_set_last_list(const char *list_id);

// Cache van lijst-records (zelfde formaat als het LISTS-bericht).
void storage_save_list_cache(const char *records, size_t len);
// Leest de cache in een nieuw gealloceerde buffer (zelf free() doen). NULL als er niets is.
char *storage_load_list_cache(size_t *out_len);
void storage_clear_list_cache(void);
size_t storage_list_cache_max(void);

// Id van de geplande herinnering (-1 = geen).
int32_t storage_wakeup_id(void);
void storage_set_wakeup_id(int32_t id);
