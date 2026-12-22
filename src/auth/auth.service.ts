import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  PasswordHasher,
  TokenService,
  type TokenPair,
} from '@nestjs/authentication';
import type { UserProfile } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';
import { RefreshReplayCache } from './refresh-replay.cache.js';

export interface AuthResult extends TokenPair {
  user: UserProfile;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly replay: RefreshReplayCache,
  ) {}

  async register(input: {
    email: string;
    password: string;
    firstName?: string;
  }): Promise<AuthResult> {
    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = await this.users.create({
      email: input.email,
      passwordHash,
      firstName: input.firstName,
    });
    if (!user) {
      throw new ConflictException('Un compte existe déjà avec cet e-mail');
    }
    return {
      user,
      ...(await this.tokens.issue(user.id, { method: 'password' })),
    };
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const found = await this.users.findCredentials(email);
    // Compte inconnu : verify() vérifie quand même un hash factice, pour que le
    // temps de réponse ne révèle pas quels e-mails sont inscrits.
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash,
    );
    if (!valid || !found) {
      throw new UnauthorizedException('E-mail ou mot de passe incorrect');
    }
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(
        found.user.id,
        await this.passwordHasher.hash(password),
      );
    }
    return {
      user: found.user,
      ...(await this.tokens.issue(found.user.id, { method: 'password' })),
    };
  }

  /**
   * Échange un refresh token contre une nouvelle paire. Inconnu, expiré ou
   * déjà utilisé : 401. Renvoyé dans la minute (réponse perdue en route), le
   * même jeton redonne la même paire : voir `RefreshReplayCache`.
   */
  refresh(refreshToken: string): Promise<TokenPair> {
    return this.replay.run(refreshToken, () =>
      this.tokens.refresh(refreshToken),
    );
  }

  /** Déconnecte l'appareil qui détient ce refresh token. Même réponse pour un jeton inconnu. */
  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken);
  }

  /** Déconnecte tous les appareils. Les access tokens déjà émis vivent jusqu'à leur expiration. */
  async logoutEverywhere(userId: string): Promise<void> {
    await this.tokens.revokeAll(userId);
  }
}
