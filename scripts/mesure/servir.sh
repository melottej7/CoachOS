#!/usr/bin/env bash
# Base fictive neuve et serveur de production de mesure, port 3300 (après construire.sh).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
rm -rf "$ROOT/.data/mesure/base"
cd "$ROOT" && npx tsx --tsconfig apps/web/tsconfig.json scripts/mesure/espace-plein.ts "$ROOT/.data/mesure/base"
cd "$ROOT/.data/mesure/src/apps/web"
export COACHOS_DEMO_AUTH=1 COACHOS_PGLITE_DIR="$ROOT/.data/mesure/base" NEXT_TELEMETRY_DISABLED=1 DATABASE_URL= NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= RESEND_API_KEY= ANTHROPIC_API_KEY=
exec npx next start --port "${PORT:-3300}"
