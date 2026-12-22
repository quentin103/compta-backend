import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

const MIGRATIONS_DIR = join(import.meta.dirname, '../../prisma/migrations');

export interface TestDatabase {
  /** URL de connexion pointant sur le schéma temporaire. */
  url: string;
  drop(): Promise<void>;
}

/**
 * Crée un schéma PostgreSQL temporaire (un par fichier de test, pour qu'ils
 * ne se gênent pas) dans la base de `TEST_DATABASE_URL`, ou à défaut de
 * `DATABASE_URL`, et y applique les migrations Prisma. Le schéma `public`
 * et ses données ne sont jamais touchés.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const baseUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!baseUrl) {
    throw new Error(
      'Les tests e2e ont besoin de PostgreSQL : définir DATABASE_URL (ou TEST_DATABASE_URL) dans .env',
    );
  }
  const url = new URL(baseUrl);
  url.searchParams.delete('schema');
  const connectionString = url.toString();
  const schema = `test_${randomBytes(6).toString('hex')}`;

  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    const entries = await readdir(MIGRATIONS_DIR, { withFileTypes: true });
    const migrations = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
    for (const name of migrations.sort()) {
      await client.query(
        await readFile(join(MIGRATIONS_DIR, name, 'migration.sql'), 'utf8'),
      );
    }
  } finally {
    await client.end();
  }

  url.searchParams.set('schema', schema);
  return {
    url: url.toString(),
    async drop() {
      const admin = new pg.Client({ connectionString });
      await admin.connect();
      try {
        await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      } finally {
        await admin.end();
      }
    },
  };
}
