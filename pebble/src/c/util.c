#include "util.h"

size_t utf8_copy(char *dst, size_t dst_size, const char *src, size_t src_len) {
  if (!dst || dst_size == 0) {
    return 0;
  }
  if (!src) {
    dst[0] = '\0';
    return 0;
  }
  size_t n = src_len;
  if (n > dst_size - 1) {
    n = dst_size - 1;
    // Niet midden in een teken knippen: byte n mag geen vervolgbyte (10xxxxxx) zijn.
    while (n > 0 && (((uint8_t)src[n]) & 0xC0) == 0x80) {
      n--;
    }
  }
  memcpy(dst, src, n);
  dst[n] = '\0';
  return n;
}

int32_t parse_int(const char *s, size_t len) {
  int32_t v = 0;
  bool neg = false;
  size_t i = 0;
  while (i < len && s[i] == ' ') {
    i++;
  }
  if (i < len && s[i] == '-') {
    neg = true;
    i++;
  }
  for (; i < len; i++) {
    char c = s[i];
    if (c < '0' || c > '9') {
      break;
    }
    v = v * 10 + (c - '0');
  }
  return neg ? -v : v;
}

int32_t isqrt32(int32_t v) {
  if (v <= 0) {
    return 0;
  }
  int32_t x = v;
  int32_t y = (x + 1) / 2;
  while (y < x) {
    x = y;
    y = (x + v / x) / 2;
  }
  return x;
}

int32_t tuple_get_int(const Tuple *t) {
  if (!t) {
    return 0;
  }
  switch (t->type) {
    case TUPLE_INT:
      if (t->length == 1) return t->value->int8;
      if (t->length == 2) return t->value->int16;
      return t->value->int32;
    case TUPLE_UINT:
      if (t->length == 1) return t->value->uint8;
      if (t->length == 2) return t->value->uint16;
      return (int32_t)t->value->uint32;
    case TUPLE_CSTRING:
      return parse_int(t->value->cstring, strlen(t->value->cstring));
    default:
      return 0;
  }
}

void tuple_get_string(const Tuple *t, char *dst, size_t dst_size) {
  if (!dst || dst_size == 0) {
    return;
  }
  dst[0] = '\0';
  if (!t) {
    return;
  }
  if (t->type == TUPLE_CSTRING) {
    size_t len = strlen(t->value->cstring);
    if (len > t->length) {
      len = t->length;
    }
    utf8_copy(dst, dst_size, t->value->cstring, len);
  } else if (t->type == TUPLE_INT || t->type == TUPLE_UINT) {
    snprintf(dst, dst_size, "%ld", (long)tuple_get_int(t));
  }
}
