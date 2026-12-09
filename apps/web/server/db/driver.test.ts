import { describe, expect, it } from 'vitest';
import { poolConfig, poolDb } from './driver';
import { actorPrelude } from './client';

describe('poolConfig (D-113)', () => {
  it('chiffre la connexion vers la base en ligne, avec un petit pool', () => {
    const c = poolConfig('postgresql://postgres.abc:secret@aws-0-eu-west-3.pooler.supabase.com:6543/postgres');
    expect(c.ssl).toEqual({ rejectUnauthorized: false });
    expect(c.max).toBe(8);
  });
  it('laisse la base locale sans chiffrement', () => {
    const c = poolConfig('postgresql://postgres:postgres@127.0.0.1:54322/postgres');
    expect(c.ssl).toBeUndefined();
    expect(c.max).toBe(10);
  });
  it('ignore les espaces et retours à la ligne autour de l’adresse', () => {
    const c = poolConfig('  postgresql://u:p@aws-0-eu-west-1.pooler.supabase.com:6543/postgres\n');
    expect(c.connectionString).toBe('postgresql://u:p@aws-0-eu-west-1.pooler.supabase.com:6543/postgres');
    expect(c.ssl).toEqual({ rejectUnauthorized: false });
  });
  it('respecte un sslmode écrit dans l’adresse', () => {
    expect(poolConfig('postgresql://u:p@db.example.com:5432/postgres?sslmode=require').ssl).toBeUndefined();
  });
});

describe('allers-retours d’une transaction (vitesse)', () => {
  function fakePool() {
    const sent: string[] = [];
    const client = { query: async (sql: string) => { sent.push(sql); return { rows: [], rowCount: 0 }; }, release: () => undefined };
    const pool = { connect: async () => client, query: client.query, end: async () => undefined };
    return { sent, db: poolDb(pool as never) };
  }
  it('ouvre la transaction et pose l’identité en un seul envoi', async () => {
    const { sent, db } = fakePool();
    const prelude = actorPrelude('00000000-0000-4000-8000-000000000001', true)!;
    await db.transactionWith!(prelude, (tx) => tx.query('select 1'));
    expect(sent).toEqual([`begin; ${prelude}`, 'select 1', 'commit']);
  });
  it('annule la transaction en cas d’erreur', async () => {
    const { sent, db } = fakePool();
    await expect(db.transactionWith!('select 2', async () => { throw new Error('non'); })).rejects.toThrow('non');
    expect(sent).toEqual(['begin; select 2', 'rollback']);
  });
});

describe('actorPrelude', () => {
  it('écrit l’identité et le rôle', () => {
    expect(actorPrelude('00000000-0000-4000-8000-00000000000a', true))
      .toBe("select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true); set local role authenticated");
    expect(actorPrelude('00000000-0000-4000-8000-00000000000a', false)).toBe("select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-00000000000a', true)");
  });
  it('refuse tout ce qui n’est pas un UUID strict (la voie à paramètre reprend)', () => {
    for (const bad of ["x'; drop table users; --", '', '00000000-0000-4000-8000-00000000000a\'', ' 00000000-0000-4000-8000-00000000000a']) {
      expect(actorPrelude(bad, true)).toBeNull();
    }
  });
});
