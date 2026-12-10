#pragma once
#include <pebble.h>

// Aplite heeft weinig ruimte: logregels daar weglaten.
#if defined(PBL_PLATFORM_APLITE)
#undef APP_LOG
#define APP_LOG(...)
#endif

// Kopieer maximaal src_len bytes UTF-8 naar dst (grootte dst_size, altijd afgesloten met \0).
// Knipt nooit midden in een multibyte-teken. Geeft het aantal gekopieerde bytes terug.
size_t utf8_copy(char *dst, size_t dst_size, const char *src, size_t src_len);

// Geheel getal uit (niet afgesloten) tekst, met optioneel minteken. Ongeldig = 0.
int32_t parse_int(const char *s, size_t len);

// Integer-wortel (voor ronde schermen).
int32_t isqrt32(int32_t v);

// Waarde van een AppMessage-tuple als getal (int, uint of tekst).
int32_t tuple_get_int(const Tuple *t);

// Tekst van een AppMessage-tuple in dst (getallen worden tekst). Leeg als t NULL is.
void tuple_get_string(const Tuple *t, char *dst, size_t dst_size);
