#!/bin/sh
# Info token untuk dicek (tanpa membuka token): panjang, 2 karakter awal/akhir, karakter rawan.
# Ditulis ke /tmp/fp-token-info.json dan dilayani di /api/fp-review-check.
t="${FP_REVIEW_TOKEN-}"
len=$(printf %s "$t" | wc -c | tr -d ' ')
a=$(printf %s "$t" | cut -c1-2)
z=$(printf %s "$t" | tail -c 2)
yn() { if printf %s "$t" | grep -q "$1"; then echo true; else echo false; fi; }
sp=$(yn ' '); dq=$(yn '"'); sq=$(yn "'"); dl=$(yn '\$'); nl=$(printf %s "$t" | tr -d '\r\n' | wc -c | tr -d ' ')
[ "$nl" != "$len" ] && crlf=true || crlf=false
case "$a$z" in *'"'*|*\\*) a='??'; z='??';; esac
printf '{"token_set":%s,"length":%s,"first2":"%s","last2":"%s","has_space":%s,"has_double_quote":%s,"has_single_quote":%s,"has_dollar":%s,"has_newline":%s}\n' \
  "$([ -n "$t" ] && echo true || echo false)" "$len" "$a" "$z" "$sp" "$dq" "$sq" "$dl" "$crlf" > /tmp/fp-token-info.json
echo "fp-token-info: $(cat /tmp/fp-token-info.json)"
