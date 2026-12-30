#!/usr/bin/env bash
# Post-deploy guardrail (READ-ONLY, FAIL CLOSED, grants nothing).
# Verifies that every callable the apps can reach (scripts/callable-names.mjs:
# each exported onCall in the code, plus the reviewed names in
# scripts/public-callables.manifest) currently has roles/run.invoker on allUsers. A missing binding makes that feature fail for
# every user at ingress (HTTP 403 before any code runs) while deploy output
# still says "success". Every callable checks sign-in and role inside. Triggers,
# schedules and private onRequest services are not listed, and IAM is never modified.
# It reads policies first: never probe by calling every function, which wakes them
# all at once and makes live answer "Rate exceeded" (29 Dec 2026).
# A service can also be open without that binding. attachVisitPhoto and getMonthBills
# were reported closed for a day while the apps reached them (30 Dec 2026). So only a
# service without the binding is asked one question a browser asks first (OPTIONS):
# 204 means open, 403 means closed. It runs none of our code and changes nothing.
#
# Incident 2026-11-01: 5 newly created callables (createMyProtection,
# updateMyProtection, removeMyVehicleImage, removeMyListingPhoto,
# replaceMyListingPhoto) were first-deployed without the binding and were
# unreachable from creation until discovered in QA.
#
# Run after ANY functions deploy (firebase deploy, gcloud, console, CI):
#   scripts/verify-callable-invoker.sh                 # uses gcloud auth
#   ACCESS_TOKEN=$(...) scripts/verify-callable-invoker.sh
# Exit 0 = every callable verified public. Exit 1 = a binding is missing
# OR a policy could not be read (fail closed). Remediation is a human decision:
#   gcloud run services add-iam-policy-binding SERVICE \
#     --region asia-south1 --member allUsers --role roles/run.invoker \
#     --project autodeck-studio
set -u
PROJECT="${PROJECT:-autodeck-studio}"
REGION="${REGION:-asia-south1}"
NAMES="$(node "$(dirname "$0")/callable-names.mjs" </dev/null)"
TOKEN="${ACCESS_TOKEN:-$(gcloud auth print-access-token 2>/dev/null)}"
[ -n "$TOKEN" ] || { echo "FAIL: no access token (gcloud auth or ACCESS_TOKEN)"; exit 1; }
[ -n "$NAMES" ] || { echo "FAIL: the list of callables could not be read"; exit 1; }

API="https://run.googleapis.com/v2/projects/$PROJECT/locations/$REGION/services"
# The answer of the service itself to a browser's first question, or 000 when its address could not be read.
answers() {
  local uri
  uri=$(curl -s --max-time 20 -H "Authorization: Bearer $TOKEN" "$API/$1" | python3 -c "
import json,sys
try: print(json.load(sys.stdin).get('uri',''))
except Exception: pass")
  case "$uri" in https://*) ;; *) echo 000; return ;; esac
  curl -s -o /dev/null -w '%{http_code}' --max-time 60 -X OPTIONS -H 'Origin: https://app.autodeck.in' -H 'Access-Control-Request-Method: POST' "$uri"
}

BAD=0; TOTAL=0
while IFS= read -r NAME; do
  TOTAL=$((TOTAL+1))
  POL=$(curl -s --max-time 20 -H "Authorization: Bearer $TOKEN" \
    "$API/$NAME:getIamPolicy")
  if ! printf '%s' "$POL" | python3 -c "
import json,sys
try: p=json.load(sys.stdin)
except Exception: sys.exit(1)
ok=any(b.get('role')=='roles/run.invoker' and 'allUsers' in b.get('members',[]) for b in p.get('bindings',[]))
sys.exit(0 if ok else 1)"; then
    CODE=$(answers "$NAME")
    if [ "$CODE" = 204 ]; then
      echo "OK:   $NAME - open, though its policy does not show allUsers"
    else
      echo "FAIL: $NAME - roles/run.invoker allUsers binding missing or policy unreadable, and it answers $CODE"
      BAD=$((BAD+1))
    fi
  else
    [ -z "${VERBOSE:-}" ] || echo "OK:   $NAME"
  fi
  sleep 0.5   # stay well under IAM read throttle; do not retry-loop
done <<< "$NAMES"
echo "checked $TOTAL callables: $BAD failing"
[ "$BAD" -eq 0 ]
