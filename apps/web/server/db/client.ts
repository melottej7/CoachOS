import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { postgresDb, type Db, type Tx } from './driver';
import { migrate, repoRoot } from './migrate';
import { pgliteAuthUsers, seed } from './seed';

export type { Db, Tx };

/**
 * Deux moteurs (DECISIONS D-002, D-014) :
 * - DATABASE_URL défini : PostgreSQL de Supabase local, migrations appliquées par le CLI Supabase ;
 * - sinon : PGlite en fichier (.data/pglite) ou en mémoire pour les tests, migrations appliquées ici.
 */
export async function openDatabase(dataDir?: string): Promise<Db> {
  if (dataDir) fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  const lite = dataDir ? new PGlite(dataDir) : new PGlite();
  await lite.waitReady;
  await migrate(lite);
  const db = lite as unknown as Db;
  // Même voie que PostgreSQL (prélude joué à l’ouverture) : les tests vérifient ainsi l’instruction réellement envoyée.
  const liteTransaction = lite.transaction.bind(lite);
  db.transactionWith = (prelude, fn) => liteTransaction(async (tx) => {
    await tx.exec(prelude);
    return fn(tx as unknown as Tx);
  });
  const users = await db.query<{ n: number }>('select count(*)::int as n from public.users');
  if ((users.rows[0]?.n ?? 0) === 0) await seed(db, { ensureAuthUsers: pgliteAuthUsers(db) });
  return db;
}

export function defaultDataDir(): string {
  return process.env.COACHOS_PGLITE_DIR ?? path.join(repoRoot(), '.data', 'pglite');
}

export const usingPostgres = () => Boolean(process.env.DATABASE_URL);

const globalForDb = globalThis as unknown as { __coachosDb?: Promise<Db> };

/** Une seule instance par processus, y compris lors du rechargement à chaud de Next. */
export function getDb(): Promise<Db> {
  globalForDb.__coachosDb ??= (
    usingPostgres() ? Promise.resolve(postgresDb(process.env.DATABASE_URL!)) : openDatabase(defaultDataDir())
  ).catch((error: unknown) => {
    globalForDb.__coachosDb = undefined;
    throw error;
  });
  return globalForDb.__coachosDb;
}

/** Pour les tests : injecter une base. */
export function setDb(db: Db): void {
  globalForDb.__coachosDb = Promise.resolve(db);
}

async function setActor(tx: Tx, userId: string) {
  // Même réglage que Supabase : auth.uid() lit request.jwt.claim.sub.
  await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId]);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Vitesse : identité (et rôle) posés avec l’ouverture de la transaction, en un seul aller-retour au lieu de trois.
 * L’identifiant est écrit en clair dans l’instruction : seulement s’il a la forme stricte d’un UUID (aucun guillemet possible) ;
 * sinon, null, et l’appelant garde la voie à paramètre.
 */
export function actorPrelude(userId: string, authenticated: boolean): string | null {
  if (!UUID.test(userId)) return null;
  const sub = `select set_config('request.jwt.claim.sub', '${userId}', true)`;
  return authenticated ? `${sub}; set local role authenticated` : sub;
}

async function asActor<T>(userId: string, authenticated: boolean, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  const prelude = actorPrelude(userId, authenticated);
  if (prelude && db.transactionWith) return db.transactionWith(prelude, fn);
  return db.transaction(async (tx) => {
    await setActor(tx, userId);
    if (authenticated) await tx.exec('set local role authenticated');
    return fn(tx);
  });
}

/**
 * Lecture sous le rôle `authenticated` : les politiques RLS de la migration s’appliquent.
 * C’est la seule voie de lecture des données d’athlète par les pages.
 */
export async function readAs<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return asActor(userId, true, fn);
}

/**
 * Commande serveur (équivalent service_role) : chaque commande vérifie elle-même les droits
 * avec les fonctions private.* dans la même transaction, avant d’écrire.
 */
export async function commandAs<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return asActor(userId, false, fn);
}

/** Transaction sans identité (vérifications préalables à la création d’un compte). Aucune lecture RLS. */
export async function systemTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(fn);
}
