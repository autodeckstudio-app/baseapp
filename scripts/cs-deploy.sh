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
sed -i '/workspace:\*/d' functions/package.json
(cd functions && npm install --no-audit --no-fund --silent)
firebase deploy --only firestore:rules,firestore:indexes,storage,functions --project autodeck-studio --non-interactive
git checkout -- functions/package.json
# Post-deploy invoker guardrail (read-only, fail-closed; grants nothing):
# every reviewed public callable in scripts/public-callables.manifest must
# still have roles/run.invoker on allUsers. A missing binding fails the
# feature at ingress while deploy output says success (2026-11-01, 2026-11-03).
scripts/verify-callable-invoker.sh
git tag -f deployed-functions HEAD
echo FINISHED
