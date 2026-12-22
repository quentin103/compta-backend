import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  userProfileSelect,
  type UserCredentials,
  type UserProfile,
} from './user.types.js';

export interface UserSettings {
  firstName?: string | null;
  alertThreshold?: number | null;
  defaultWalletId?: string | null;
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Crée le compte, ou renvoie `null` si l'e-mail est déjà pris (un seul INSERT, pas de lecture préalable). */
  async create(data: {
    email: string;
    passwordHash: string;
    firstName?: string;
  }): Promise<UserProfile | null> {
    try {
      return await this.prisma.user.create({ data, select: userProfileSelect });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        return null;
      }
      throw error;
    }
  }

  findById(id: string): Promise<UserProfile | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: userProfileSelect,
    });
  }

  /** Réservé à la vérification du mot de passe : le hash ne sort pas d'ici autrement. */
  async findCredentials(email: string): Promise<UserCredentials | null> {
    const row = await this.prisma.user.findUnique({
      where: { email },
      select: { ...userProfileSelect, passwordHash: true },
    });
    if (!row) {
      return null;
    }
    const { passwordHash, ...user } = row;
    return { user, passwordHash };
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash },
      select: { id: true },
    });
  }

  updateSettings(id: string, settings: UserSettings): Promise<UserProfile> {
    return this.prisma.user.update({
      where: { id },
      data: settings,
      select: userProfileSelect,
    });
  }
}
