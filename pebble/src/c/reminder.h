#pragma once
#include <pebble.h>

// (Her)plant de dagelijkse herinnering volgens de instellingen.
void reminder_update(void);
// Bij start: abonneren op wakeups en reageren als de app door een wakeup is gestart.
void reminder_init(void);
