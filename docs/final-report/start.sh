#!/usr/bin/env bash
# Prints your personalised Claude Code prompt. Run from the repo root:
#     bash docs/final-report/start.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

email="$(git config user.email || true)"
case "$email" in
  bbalidem*)                      slug=bleron;      name="Bleron Balidemaj" ;;
  afshaala*)                      slug=abdulrahman; name="Abdulrahman Shaalan" ;;
  sahaj.soni*)                    slug=sahaj;       name="Sahaj Soni" ;;
  dtstaple*)                      slug=davis;       name="Davis Stapleton" ;;
  *) echo "Could not match git email '$email' to a team member."
     echo "Pass your slug instead:  bash docs/final-report/start.sh bleron"
     slug="${1:-}"; name="" ;;
esac
[ -n "${1:-}" ] && slug="$1"

if [ ! -f "docs/final-report/${slug}-brief.md" ]; then
  echo "No brief for '${slug}'. Expected one of: bleron abdulrahman sahaj"; exit 1
fi

cat <<PROMPT

================ COPY EVERYTHING BELOW INTO CLAUDE CODE ================

I am ${name:-$slug} (git email: $email).

Read these two files first, in this order:
  docs/final-report/${slug}-brief.md        my sprint data and the rubric
  docs/final-report/${slug}-authorship.md   the code git blame says is mine

Then follow docs/final-report/PROMPT.md to draft my individual section of the
CIS 454 final report, writing it to docs/final-report/${slug}-section.md.

Two rules that override anything else:
  1. Only use code the authorship file says is substantially mine.
  2. Do NOT invent or estimate my hours. Leave a clearly marked blank if a
     number is missing and tell me which ones to fill in.

================ COPY EVERYTHING ABOVE INTO CLAUDE CODE ================

PROMPT
