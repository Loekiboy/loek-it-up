#include "reminder.h"
#include "storage.h"
#include "ui.h"
#include "util.h"

#define WAKEUP_COOKIE 1
#define DAY_SECONDS (24 * 60 * 60)

static time_t next_time(int hour, int minute) {
  time_t now = time(NULL);
  struct tm *t = localtime(&now);
  int since_midnight = t ? (t->tm_hour * 3600 + t->tm_min * 60 + t->tm_sec) : 0;
  time_t target = now - since_midnight + hour * 3600 + minute * 60;
  if (target <= now + 30) {
    target += DAY_SECONDS;
  }
  return target;
}

void reminder_update(void) {
  wakeup_cancel_all();
  storage_set_wakeup_id(-1);
  Settings *s = storage_settings();
  if (s->reminder_hour < 0) {
    return;
  }
  time_t when = next_time(s->reminder_hour, s->reminder_minute);
  for (int attempt = 0; attempt < 5; attempt++) {
    WakeupId id = wakeup_schedule(when, WAKEUP_COOKIE, true);
    if (id >= 0) {
      storage_set_wakeup_id(id);
      return;
    }
    if (id != E_RANGE) {
      APP_LOG(APP_LOG_LEVEL_WARNING, "herinnering plannen mislukt (%d)", (int)id);
      return;
    }
    // Een andere app heeft dit tijdstip al: een minuut later proberen.
    when += 60;
  }
}

static void show_reminder(void) {
  vibes_double_pulse();
  ui_reminder_push();
}

static void wakeup_handler(WakeupId wakeup_id, int32_t cookie) {
  (void)wakeup_id;
  (void)cookie;
  show_reminder();
  reminder_update();
}

void reminder_init(void) {
  wakeup_service_subscribe(wakeup_handler);
  if (launch_reason() == APP_LAUNCH_WAKEUP) {
    show_reminder();
  }
  reminder_update();
}
