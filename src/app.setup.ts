import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Env } from './config/env.js';

/**
 * Les réglages de l'application HTTP, partagés par main.ts et les tests
 * (les tests n'exécutent pas main.ts).
 */
export function configureApp(app: NestExpressApplication): void {
  // 100 ko par défaut : trop peu pour un lot de 500 lignes sur /sync/push
  // (500 lignes d'inbox avec leur texte peuvent dépasser 2 Mo).
  app.useBodyParser('json', { limit: '5mb' });

  // CORS ne concerne que les navigateurs (un front web sur une autre origine) :
  // l'app mobile, curl et Swagger servi par l'API n'en ont pas besoin.
  const origins = app
    .get(ConfigService<Env, true>)
    .get('CORS_ORIGINS', { infer: true });
  if (origins === '*' || origins.length > 0) {
    app.enableCors({
      // L'API s'authentifie par en-tête Authorization, sans cookie : pas de `credentials`.
      origin: origins === '*' ? true : origins,
      exposedHeaders: ['Retry-After', 'Content-Disposition'],
    });
  }
}
