#!/usr/bin/env bash
# Construction de PRODUCTION sur données fictives, pour mesurer (jamais mise en ligne).
# Le dépôt n’est pas touché : une copie va dans .data/mesure/src, où l’entrée de démonstration est ouverte et où chaque
# échange avec la base attend 3 ms (Vercel Dublin ↔ Supabase Irlande), 8 lectures à la fois, comme en ligne.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/.data/mesure"; SRC="$OUT/src"
mkdir -p "$SRC/apps"
rsync -a --delete --exclude node_modules --exclude '.next*' "$ROOT/apps/web" "$SRC/apps/"
rsync -a --delete "$ROOT/packages" "$ROOT/supabase" "$ROOT/package.json" "$ROOT/tsconfig.base.json" "$SRC/" 2>/dev/null || rsync -a --delete "$ROOT/packages" "$ROOT/supabase" "$ROOT/package.json" "$SRC/"
[ -e "$SRC/node_modules" ] || cp -cR "$ROOT/node_modules" "$SRC/node_modules"
python3 - "$SRC" <<'PY'
import sys, pathlib
src = pathlib.Path(sys.argv[1])
def swap(path, a, b):
    p = src / path; s = p.read_text()
    assert a in s, f'{path} : texte attendu absent'
    p.write_text(s.replace(a, b, 1))
swap('apps/web/server/auth/session.ts', "&& process.env.NODE_ENV !== 'production'", '')
swap('apps/web/server/db/client.ts', "async function asActor<T>(", """
const RTT = Number(process.env.COACHOS_MESURE_RTT ?? 3);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const g = globalThis as unknown as { __mesure?: { free: number; queue: (() => void)[]; n: number } };
const pool = (g.__mesure ??= { free: 8, queue: [], n: 0 });
async function mesure<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (pool.free > 0) pool.free--; else await new Promise<void>((r) => pool.queue.push(r));
  const db = await getDb();
  const prelude = actorPrelude(userId, true)!;
  const turn = async () => { pool.n++; if (RTT) await wait(RTT); };
  try {
    await turn();
    const tx: Tx = {
      query: async <R,>(sql: string, params?: unknown[]) => { await turn(); return db.transactionWith!(prelude, (t) => t.query<R>(sql, params)); },
      exec: async (sql: string) => { await turn(); return db.transactionWith!(prelude, (t) => t.exec(sql)); },
    };
    const out = await fn(tx);
    if (!process.env.COACHOS_MESURE_SANS_COMMIT) await turn();
    return out;
  } finally { const next = pool.queue.shift(); if (next) next(); else pool.free++; }
}
export const mesureCompte = () => pool.n;

async function asActor<T>(""")
swap('apps/web/server/db/client.ts', "  return asActor(userId, true, fn);", "  return mesure(userId, fn);")
route = src / 'apps/web/app/api/mesure/route.ts'
route.parent.mkdir(parents=True, exist_ok=True)
route.write_text("import { NextResponse } from 'next/server';\nimport { mesureCompte } from '@/server/db/client';\nexport const dynamic = 'force-dynamic';\nexport const GET = () => NextResponse.json({ n: mesureCompte() });\n")
PY
cd "$SRC/apps/web"
NEXT_TELEMETRY_DISABLED=1 DATABASE_URL= NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_ANON_KEY= npx next build
