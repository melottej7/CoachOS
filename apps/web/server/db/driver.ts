import pg from 'pg';

/**
 * Interface minimale commune à PGlite et à PostgreSQL (Supabase).
 * Le code métier n’utilise que query, exec et transaction.
 */
export interface Tx {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[]; affectedRows?: number }>;
  exec(sql: string): Promise<unknown>;
}

export interface Db extends Tx {
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  /**
   * Vitesse : ouvre la transaction et y joue `prelude` (instructions sans paramètre) en un seul aller-retour
   * avec la base. Facultatif : PGlite n’en a pas, l’appelant repasse alors par `transaction`.
   */
  transactionWith?<T>(prelude: string, fn: (tx: Tx) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

function wrap(client: pg.Pool | pg.PoolClient): Tx {
  return {
    async query<T>(sql: string, params?: unknown[]) {
      const r = await client.query(sql, params as unknown[] | undefined);
      return { rows: r.rows as T[], affectedRows: r.rowCount ?? 0 };
    },
    async exec(sql: string) {
      return client.query(sql);
    },
  };
}

/**
 * D-113 · Base en ligne : connexion chiffrée dès que l’hôte n’est pas local (sauf `sslmode` explicite dans l’adresse).
 * Le certificat du pooler Supabase n’est pas signé par une autorité publique : on chiffre sans le vérifier.
 * Petit pool en production : chaque fonction Vercel ouvre le sien, le pooler Supabase mutualise.
 */
export function poolConfig(raw: string): pg.PoolConfig {
  // Une adresse collée dans un réglage garde parfois un espace ou un retour à la ligne : la base deviendrait « postgres⏎ ».
  const connectionString = raw.trim();
  const host = (() => { try { return new URL(connectionString).hostname; } catch { return ''; } })();
  const local = ['localhost', '127.0.0.1', '::1', '[::1]', ''].includes(host) || host.endsWith('.local');
  const explicit = /[?&]sslmode=/.test(connectionString);
  return {
    connectionString,
    // Vitesse : un rendu lit en parallèle (cadre et page) ; à 3, ces lectures faisaient la queue. Le pooler Supabase
    // (mode transaction) accepte bien plus de clients qu’il n’ouvre de connexions vers la base.
    max: local ? 10 : 8,
    application_name: 'coachos-web',
    ...(local || explicit ? {} : { ssl: { rejectUnauthorized: false } }),
  };
}

/** PostgreSQL via pg. Une transaction = une connexion du pool, rendue propre (role et réglages locaux). */
export function postgresDb(connectionString: string): Db {
  return poolDb(new pg.Pool(poolConfig(connectionString)));
}

/** Séparé pour les tests : un pool factice suffit à compter les allers-retours. */
export function poolDb(pool: Pick<pg.Pool, 'connect' | 'query' | 'end'>): Db {
  const base = wrap(pool as pg.Pool);
  async function run<T>(begin: string, fn: (tx: Tx) => Promise<T>) {
    const client = await pool.connect();
    try {
      // Sans paramètre, plusieurs instructions partent en une seule requête (protocole simple).
      await client.query(begin);
      const result = await fn(wrap(client));
      await client.query('commit');
      return result;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  return {
    ...base,
    transaction: (fn) => run('begin', fn),
    transactionWith: (prelude, fn) => run(`begin; ${prelude}`, fn),
    async close() {
      await pool.end();
    },
  };
}
