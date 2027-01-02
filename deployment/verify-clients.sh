#!/usr/bin/env bash
# Run after npm ci at the repository root. No keys or signing credentials required.
set -euo pipefail
export CI=1 NX_DAEMON=false NEXT_TELEMETRY_DISABLED=1 EXPO_NO_TELEMETRY=1
for project in web/tsconfig mobile/tsconfig.app vk-mini/tsconfig telegram-mini/tsconfig; do
  tsc -p "apps/$project.json" --noEmit --incremental false
done
vitest run --config packages/shared-core/vitest.config.ts packages/react-features/src/useRitual.test.ts
for client in vk-mini telegram-mini; do
  (cd "apps/$client" && next build)
  test -s "apps/$client/out/tarot/index.html"
done
destination="$(mktemp -d)"
(cd apps/mobile && expo export --platform ios --platform android --output-dir "$destination" --max-workers 2)
test -s "$destination/metadata.json"
