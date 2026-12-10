#include <pebble.h>
#include "storage.h"
#include "data.h"
#include "comm.h"
#include "session.h"
#include "reminder.h"
#include "ui.h"

static void init(void) {
  srand((unsigned int)time(NULL));
  storage_init();
  data_init();
  comm_init();
  if (data_list_count() > 0) {
    data_set_status(CONN_LOADING, NULL);
  }
  ui_lists_push();
  reminder_init();
  comm_request_lists();
}

static void deinit(void) {
  comm_deinit();
  session_free();
  data_deinit();
}

int main(void) {
  init();
  app_event_loop();
  deinit();
  return 0;
}
