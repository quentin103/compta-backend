import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { TokenPair } from '@nestjs/authentication';

/** Pendant combien de temps un refresh token déjà échangé redonne la même réponse. */
export const REFRESH_REPLAY_WINDOW_MS = 60_000;
const MAX_ENTRIES = 10_000;

interface Entry {
  result: Promise<TokenPair>;
  expiresAt: number;
}

/**
 * Tolérance aux réponses perdues sur /auth/refresh. Un refresh token ne sert
 * qu'une fois, et le réutiliser révoque toute la connexion : si la réponse se
 * perd (réseau coupé), le téléphone renvoie l'ancien jeton et se retrouverait
 * déconnecté. Pendant `REFRESH_REPLAY_WINDOW_MS`, le même jeton redonne donc
 * la même paire, sans nouvel échange. Deux demandes simultanées partagent
 * aussi le même échange.
 *
 * Au-delà de la fenêtre, la réutilisation est de nouveau traitée comme un vol.
 * Le cache vit en mémoire, par instance : après un redémarrage, ou sur une
 * autre instance, on retombe sur le comportement strict.
 */
@Injectable()
export class RefreshReplayCache {
  private readonly entries = new Map<string, Entry>();
  /** Remplaçable dans les tests. */
  now: () => number = () => Date.now();

  run(
    refreshToken: string,
    exchange: () => Promise<TokenPair>,
  ): Promise<TokenPair> {
    // Le jeton n'est pas gardé en clair comme clé.
    const key = createHash('sha256').update(refreshToken).digest('hex');
    const now = this.now();
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > now) {
      return cached.result;
    }

    this.sweep(now);
    const result = exchange();
    if (this.entries.size < MAX_ENTRIES) {
      const entry: Entry = {
        result,
        expiresAt: now + REFRESH_REPLAY_WINDOW_MS,
      };
      this.entries.set(key, entry);
      // Un échec (jeton inconnu, expiré) n'est pas rejoué.
      result.catch(() => {
        if (this.entries.get(key) === entry) {
          this.entries.delete(key);
        }
      });
    }
    return result;
  }

  clear(): void {
    this.entries.clear();
  }

  private sweep(now: number): void {
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) {
        this.entries.delete(key);
      }
    }
  }
}
