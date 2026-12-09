#!/usr/bin/env sh
set -eu

SCAN_PATH="${INPUT_PATH:-.}"
FORMAT="${INPUT_FORMAT:-terminal}"
FAIL_ON="${INPUT_FAIL_ON:-high}"
IGNORE_RULES="${INPUT_IGNORE:-}"
OUTPUT_FILE="${INPUT_OUTPUT:-}"

set -- scan "$SCAN_PATH" --format "$FORMAT" --fail-on "$FAIL_ON" --no-color

if [ -n "$IGNORE_RULES" ]; then
  set -- "$@" --ignore "$IGNORE_RULES"
fi

if [ -n "$OUTPUT_FILE" ]; then
  set -- "$@" --output "$OUTPUT_FILE"
fi

exec wfguard "$@"
