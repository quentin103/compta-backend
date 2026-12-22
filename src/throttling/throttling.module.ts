import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

/**
 * Limitation de débit globale : 120 requêtes par minute, par utilisateur
 * connecté ou, à défaut, par adresse IP. Les routes d'authentification ont
 * leur propre limite, plus stricte (`@Throttle` dans `AuthController`).
 *
 * À importer APRÈS `AuthenticationModule` : les guards globaux s'exécutent
 * dans l'ordre des imports, et celui-ci a besoin de `request.user`.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      getTracker: (req) =>
        req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`,
    }),
  ],
  providers: [
    ThrottlerGuard,
    // useExisting : permet aux tests de remplacer ThrottlerGuard.
    { provide: APP_GUARD, useExisting: ThrottlerGuard },
  ],
})
export class ThrottlingModule {}
