exec > /tmp/dpl4.log 2>&1
set -x
cd ~/baseapp
git checkout -- functions/package.json
# Backend deploys come from the commit being released: pass it as the first
# argument, or the latest main is used (functions first, then apps). See CLAUDE.md.
git fetch -q origin
git checkout -q --detach "${1:-origin/main}"
git log --oneline | head -1
# Guardrail: keep in sync with scripts/cors.json (enforced by
# functions/src/test/unit/cors-guardrail.test.ts). The two newer headers are
# load-bearing: inspection photo signed-URL PUTs fail browser-side without
# x-goog-meta-customerId and x-goog-if-generation-match (found 2026-10-26).
cat > /tmp/cors.json <<'J'
[{"origin":["*"],"method":["PUT","GET","HEAD"],"responseHeader":["Content-Type","x-goog-meta-ownerid","x-goog-meta-ownerId","x-goog-meta-customerId","x-goog-meta-vehicleId","x-goog-meta-employeeid","x-goog-meta-owneruid","x-goog-meta-studioid","x-goog-if-generation-match","Content-MD5","content-md5"],"maxAgeSeconds":3600}]
J
gcloud storage buckets update gs://autodeck-studio.firebasestorage.app --cors-file=/tmp/cors.json --project autodeck-studio
# Install the way CI does, before the workspace lines come out. npm 12 reads the
# workspaces above functions and refuses "workspace:*". Stop here if it fails:
# never deploy on a half install.
if ! CI=true pnpm install --frozen-lockfile </dev/null; then
  echo "STOPPED: pnpm install failed, no functions were deployed (pnpm missing? npm install -g pnpm@9.15.0)"
  exit 1
fi
sed -i '/workspace:\*/d' functions/package.json
# Stop here if it fails: the checks and the deployed-functions tag below would call the release done (30 Dec 2026).
# Never add --force here: it also deletes every function the code no longer has. Firebase asks for it once when a new
# function retries on failure. Then deploy only that one with it (--only functions:<name> --force) and run this again.
if ! firebase deploy --only firestore:rules,firestore:indexes,storage,functions --project autodeck-studio --non-interactive; then
  git checkout -- functions/package.json
  echo "STOPPED: the server deploy did not finish, nothing was tagged. Read the error above, then run this again"
  exit 1
fi
git checkout -- functions/package.json
# The car picture maker is its own small codebase (functions-pictures/README.md). If it fails, the rest is still
# live and correct: photos then stay as they were taken.
if npm --prefix functions-pictures ci </dev/null; then
  firebase deploy --config functions-pictures/firebase.json --only functions:pictures --project autodeck-studio --non-interactive || echo "CAR PICTURES NOT DEPLOYED: run this step again"
else
  echo "CAR PICTURES NOT DEPLOYED: npm ci failed in functions-pictures"
fi
# Post-deploy invoker guardrail (read-only, fail-closed; grants nothing):
# every callable the apps can reach (scripts/callable-names.mjs) must
# still have roles/run.invoker on allUsers. A missing binding fails the
# feature at ingress while deploy output says success (2026-11-01, 2026-11-03).
scripts/verify-callable-invoker.sh
git tag -f deployed-functions HEAD
echo FINISHED
