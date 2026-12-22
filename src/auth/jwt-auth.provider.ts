import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { UserProfile } from '../users/user.types.js';
import { UsersRepository } from '../users/users.repository.js';

/**
 * Authentifie `Authorization: Bearer <access token>`. L'utilisateur est relu
 * en base à chaque requête : un compte supprimé cesse de fonctionner tout de suite.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<UserProfile> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): Promise<UserProfile | null> | null {
    return sub ? this.users.findById(sub) : null;
  }
}
