import type { INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryDisk, STORAGE_MODULE_OPTIONS } from '@nestjs/storage';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { App } from 'supertest/types.js';
import { configureApp } from '../../src/app.setup.js';
import { createTestDatabase } from './test-database.js';

export interface TestApp {
  app: INestApplication<App>;
  /** Le disque « files », en mémoire : rien n'est écrit sur la machine. */
  files: InMemoryDisk;
  close(): Promise<void>;
}

/**
 * L'application complète sur un schéma PostgreSQL temporaire. La limitation
 * de débit est désactivée sauf demande contraire, et le hachage des mots de
 * passe est allégé (le coût par défaut prend ~0,3 s et 128 Mio par hash).
 */
export async function createTestApp({
  throttling = false,
  configure,
}: {
  throttling?: boolean;
  /** Ce que main.ts fait avant listen() et que le test veut aussi (Swagger…). */
  configure?: (app: INestApplication) => void;
} = {}): Promise<TestApp> {
  const database = await createTestDatabase();
  // Avant l'import d'AppModule : ConfigModule lit process.env à l'import.
  process.env.DATABASE_URL = database.url;
  process.env.JWT_SECRET = 'secret-de-test-uniquement-0123456789abcdef';
  const { AppModule } = await import('../../src/app.module.js');

  const files = new InMemoryDisk();
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(STORAGE_MODULE_OPTIONS)
    .useValue({ disks: { files } })
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }));
  if (!throttling) {
    builder
      .overrideProvider(ThrottlerGuard)
      .useValue({ canActivate: () => true });
  }

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<
    NestExpressApplication & INestApplication<App>
  >();
  configureApp(app);
  configure?.(app);
  await app.init();

  return {
    app,
    files,
    async close() {
      await app.close();
      await database.drop();
    },
  };
}
