import { Injectable, Logger } from '@nestjs/common';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REFRESH_FAMILY_TTL_DAYS } from './auth.constants.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Stockage PostgreSQL des refresh tokens de `@nestjs/authentication`
 * (rotation à usage unique, révocation par famille). Sans lui, les jetons
 * vivraient en mémoire : perdus à chaque redémarrage, et refusés en production.
 */
@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  private readonly logger = new Logger(PrismaRefreshTokenStore.name);
  private nextSweepAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!row) {
      return undefined;
    }
    return {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
      // Les champs facultatifs reviennent absents, jamais `null`.
      ...(row.usedAt ? { usedAt: row.usedAt } : {}),
      ...(row.claims !== null
        ? { claims: row.claims as Record<string, unknown> }
        : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    await this.prisma.refreshToken.create({
      data: {
        id: record.id,
        familyId: record.familyId,
        userId: record.userId,
        createdAt: record.createdAt,
        expiresAt: record.expiresAt,
        familyExpiresAt: record.familyExpiresAt,
        usedAt: record.usedAt,
        claims: record.claims as Prisma.InputJsonObject | undefined,
      },
    });
    await this.sweep(record.createdAt);
  }

  /** Un seul UPDATE conditionnel : de plusieurs appels simultanés, un seul obtient `true`. */
  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, usedAt: null },
      data: { usedAt: at },
    });
    return count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.revokedRefreshTokenFamily.createMany({
      data: [{ familyId, revokedAt: new Date() }],
      skipDuplicates: true,
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const row = await this.prisma.revokedRefreshTokenFamily.findUnique({
      where: { familyId },
    });
    return row !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const families = await this.prisma.refreshToken.findMany({
      where: { userId },
      distinct: ['familyId'],
      select: { familyId: true },
    });
    if (families.length === 0) {
      return;
    }
    const revokedAt = new Date();
    await this.prisma.revokedRefreshTokenFamily.createMany({
      data: families.map(({ familyId }) => ({ familyId, revokedAt })),
      skipDuplicates: true,
    });
  }

  /**
   * Au plus une fois par heure : supprime les jetons dont la famille a expiré,
   * et les révocations assez anciennes pour qu'aucun jeton de leur famille ne
   * puisse encore être valide. Un échec n'empêche pas la connexion.
   */
  private async sweep(now: Date): Promise<void> {
    if (now.getTime() < this.nextSweepAt) {
      return;
    }
    this.nextSweepAt = now.getTime() + SWEEP_INTERVAL_MS;
    try {
      await this.prisma.refreshToken.deleteMany({
        where: { familyExpiresAt: { lt: now } },
      });
      await this.prisma.revokedRefreshTokenFamily.deleteMany({
        where: {
          revokedAt: {
            lt: new Date(
              now.getTime() - (REFRESH_FAMILY_TTL_DAYS + 1) * DAY_MS,
            ),
          },
        },
      });
    } catch (error) {
      this.logger.warn(
        'Nettoyage des refresh tokens expirés impossible',
        error,
      );
    }
  }
}
