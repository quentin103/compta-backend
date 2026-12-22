import { networkInterfaces } from 'node:os';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { Env } from './config/env.js';
import { setupSwagger, SWAGGER_PATH } from './swagger.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {});
  configureApp(app);
  // Ferme proprement la connexion PostgreSQL sur SIGTERM.
  app.enableShutdownHooks();
  setupSwagger(app);

  const config = app.get(ConfigService<Env, true>);
  const port = config.get('PORT', { infer: true });
  const host = config.get('HOST', { infer: true });
  await app.listen(port, host);

  const logger = new Logger('Bootstrap');
  logger.log(
    `API : http://localhost:${port} (documentation : /${SWAGGER_PATH})`,
  );
  if (host === '0.0.0.0' || host === '::') {
    for (const address of lanAddresses()) {
      logger.log(`Depuis le réseau local : http://${address}:${port}`);
    }
  }
}

/** Les adresses IPv4 de cette machine sur ses réseaux (Wi-Fi, Ethernet). */
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((addresses) => addresses ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);
}

await bootstrap();
