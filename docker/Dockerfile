# AutoDeck local stack: every surface plus the Firebase emulator suite.
# Versions match what the deploy targets run:
#   NODE_VERSION: Cloud Functions runtime is Node 22 (functions/package.json engines.node).
#   PNPM_VERSION: package.json packageManager.
#   FIREBASE_TOOLS_VERSION: same major as CI (.github/workflows/ci.yml).
# scripts/checks/container-versions.mjs fails if these drift.
# Java 21 for the Firestore and Storage emulators comes with the base image.
FROM eclipse-temurin:21-jre-noble

ARG NODE_VERSION=22.23.5
ARG PNPM_VERSION=9.15.0
ARG FIREBASE_TOOLS_VERSION=13

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt \
    NEXT_TELEMETRY_DISABLED=1 \
    EXPO_NO_TELEMETRY=1 \
    ASTRO_TELEMETRY_DISABLED=1

# Optional extra certificates for networks with a TLS proxy (empty by default).
COPY docker/certs/ /usr/local/share/ca-certificates/extra/
RUN update-ca-certificates

RUN arch="$(dpkg --print-architecture)"; case "$arch" in amd64) arch=x64;; arm64) arch=arm64;; esac \
 && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${arch}.tar.gz" | tar -xz -C /usr/local --strip-components=1 \
 && npm install -g "pnpm@${PNPM_VERSION}" "firebase-tools@${FIREBASE_TOOLS_VERSION}" \
 && npm cache clean --force \
 && firebase setup:emulators:firestore && firebase setup:emulators:storage && firebase setup:emulators:ui

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile

EXPOSE 8081 8082 3001 4321 4000 9099 8099 5001 9199
CMD ["node", "scripts/local-stack.mjs", "up"]
