import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const backupSelect = {
  id: true,
  storageKey: true,
  size: true,
  deviceName: true,
  createdAt: true,
} satisfies Prisma.BackupSelect;

export type BackupRecord = Prisma.BackupGetPayload<{
  select: typeof backupSelect;
}>;

/** Toutes les requêtes filtrent par `userId` : une sauvegarde d'un autre compte n'existe pas. */
@Injectable()
export class BackupsRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: {
    id: string;
    userId: string;
    storageKey: string;
    size: number;
    deviceName: string | null;
  }): Promise<BackupRecord> {
    return this.prisma.backup.create({ data, select: backupSelect });
  }

  /** Les plus récentes d'abord. */
  list(
    userId: string,
    options: { skip?: number } = {},
  ): Promise<BackupRecord[]> {
    return this.prisma.backup.findMany({
      where: { userId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: options.skip,
      select: backupSelect,
    });
  }

  findOne(userId: string, id: string): Promise<BackupRecord | null> {
    return this.prisma.backup.findFirst({
      where: { id, userId },
      select: backupSelect,
    });
  }

  async delete(userId: string, ids: string[]): Promise<void> {
    await this.prisma.backup.deleteMany({ where: { userId, id: { in: ids } } });
  }
}
