import { BadRequestException, Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  DEFAULT_PULL_LIMIT,
  MAX_PUSH_ROWS,
  type PullResultDto,
  type PushResultDto,
  type RejectedRowDto,
  type SyncChanges,
} from './dto/sync.dto.js';
import {
  SYNC_TABLE_NAMES,
  SYNC_TABLES,
  type SyncTable,
} from './sync.tables.js';

/** Une ligne validée, avec l'identifiant que le serveur lui donne. */
interface ValidRow {
  id: string;
  updatedAt: Date;
  row: Record<string, unknown>;
}

@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reçoit les lignes créées, modifiées ou supprimées sur le téléphone.
   * Par ligne : refusée si invalide, ignorée si le serveur a une version au
   * moins aussi récente (`updatedAt`), appliquée sinon.
   */
  async push(
    userId: string,
    changes: Record<string, unknown>,
  ): Promise<PushResultDto> {
    const batches = this.readBatches(changes);
    const rejected: RejectedRowDto[] = [];
    const now = new Date();

    const valid = new Map<SyncTable, ValidRow[]>();
    for (const [table, rows] of batches) {
      valid.set(table, await this.validateRows(table, rows, now, rejected));
    }
    const count = [...valid.values()].reduce(
      (sum, rows) => sum + rows.length,
      0,
    );
    if (count === 0) {
      return { applied: 0, stale: 0, rejected };
    }

    let applied = 0;
    let stale = 0;
    await this.prisma.$transaction(
      async (db) => {
        // Réserve `count` révisions. Le verrou sur cette ligne, tenu jusqu'au
        // commit, sérialise les envois d'un même utilisateur : ses révisions
        // sont donc validées dans l'ordre, et /sync/pull n'en saute aucune.
        const state = await db.syncState.upsert({
          where: { userId },
          create: { userId, rev: count },
          update: { rev: { increment: count } },
        });
        let rev = state.rev - BigInt(count);

        for (const [table, rows] of valid) {
          if (rows.length === 0) {
            continue;
          }
          const delegate = table.delegate(db);
          const existing = new Map(
            (
              await delegate.findMany({
                where: { userId, id: { in: rows.map((row) => row.id) } },
                select: { id: true, updatedAt: true },
              })
            ).map((row) => [row.id as string, row.updatedAt as Date]),
          );

          const created: Record<string, unknown>[] = [];
          for (const { id, updatedAt, row } of rows) {
            const current = existing.get(id);
            if (!current) {
              created.push({
                ...this.toColumns(table, row),
                userId,
                id,
                updatedAt,
                rev: ++rev,
              });
            } else if (updatedAt.getTime() <= current.getTime()) {
              stale++;
            } else {
              await delegate.update({
                where: { userId_id: { userId, id } },
                data: { ...this.toColumns(table, row), updatedAt, rev: ++rev },
                select: { id: true },
              });
              applied++;
            }
          }
          if (created.length > 0) {
            await delegate.createMany({ data: created });
            applied += created.length;
          }
        }
      },
      { timeout: 30_000 },
    );

    return { applied, stale, rejected };
  }

  /**
   * Renvoie ce qui a changé pour cet utilisateur depuis le curseur, lignes
   * supprimées comprises (`deletedAt`), dans l'ordre des révisions.
   */
  async pull(
    userId: string,
    since: string | undefined,
    limit = DEFAULT_PULL_LIMIT,
  ): Promise<PullResultDto> {
    const cursor = BigInt(since ?? '0');

    const perTable = await Promise.all(
      SYNC_TABLES.map(async (table) => {
        const rows = await table.delegate(this.prisma).findMany({
          where: { userId, rev: { gt: cursor } },
          orderBy: { rev: 'asc' },
          take: limit + 1,
        });
        return rows.map((row) => ({ table, row }));
      }),
    );
    const all = perTable
      .flat()
      .sort((a, b) => (a.row.rev < b.row.rev ? -1 : 1));
    const page = all.slice(0, limit);

    const changes = Object.fromEntries(
      SYNC_TABLE_NAMES.map((name) => [name, []]),
    ) as unknown as SyncChanges;
    for (const { table, row } of page) {
      changes[table.name].push(this.toRow(table, row));
    }
    return {
      changes,
      cursor: String(page.length > 0 ? page[page.length - 1].row.rev : cursor),
      hasMore: all.length > limit,
    };
  }

  /** La forme du corps : des tables connues, des tableaux, pas plus de `MAX_PUSH_ROWS` lignes. */
  private readBatches(
    changes: Record<string, unknown>,
  ): [SyncTable, unknown[]][] {
    const unknown = Object.keys(changes).filter(
      (name) => !SYNC_TABLES.some((table) => table.name === name),
    );
    if (unknown.length > 0) {
      throw new BadRequestException(`Tables inconnues : ${unknown.join(', ')}`);
    }
    const batches: [SyncTable, unknown[]][] = [];
    let total = 0;
    for (const table of SYNC_TABLES) {
      const rows = changes[table.name];
      if (rows === undefined) {
        continue;
      }
      if (!Array.isArray(rows)) {
        throw new BadRequestException(
          `changes.${table.name} doit être un tableau`,
        );
      }
      total += rows.length;
      batches.push([table, rows]);
    }
    if (total > MAX_PUSH_ROWS) {
      throw new BadRequestException(
        `Au plus ${MAX_PUSH_ROWS} lignes par appel (reçu : ${total})`,
      );
    }
    return batches;
  }

  private async validateRows(
    table: SyncTable,
    rows: unknown[],
    now: Date,
    rejected: RejectedRowDto[],
  ): Promise<ValidRow[]> {
    const valid: ValidRow[] = [];
    const seen = new Set<string>();
    for (const [index, raw] of rows.entries()) {
      if (!isRecord(raw)) {
        rejected.push({
          table: table.name,
          index,
          id: null,
          errors: ['la ligne doit être un objet'],
        });
        continue;
      }
      const dto = plainToInstance(table.dto, raw);
      // Un champ inconnu est refusé plutôt qu'ignoré : l'app croirait sinon l'avoir sauvegardé.
      const errors = messages(
        await validate(dto, { whitelist: true, forbidNonWhitelisted: true }),
      );
      const row = dto as unknown as Record<string, unknown>;
      const id = (table.key ?? ['id']).map((column) => row[column]).join(':');
      const broken = errors.length === 0 ? table.check?.(dto) : undefined;
      if (broken) {
        errors.push(broken);
      }
      if (errors.length === 0 && seen.has(id)) {
        errors.push('ligne présente plusieurs fois dans le lot');
      }
      if (errors.length > 0) {
        const rawId = (table.key ?? ['id']).map((column) => raw[column]);
        rejected.push({
          table: table.name,
          index,
          id: rawId.every((part) => typeof part === 'string')
            ? rawId.join(':')
            : null,
          errors,
        });
        continue;
      }
      seen.add(id);
      // Une horloge de téléphone en avance ne doit pas gagner tous les conflits à venir.
      valid.push({
        id,
        updatedAt: new Date(Math.min(dto.updatedAt, now.getTime())),
        row,
      });
    }
    return valid;
  }

  /** Ligne du téléphone → colonnes en base (hors `id` et `updatedAt`). */
  private toColumns(
    table: SyncTable,
    row: Record<string, unknown>,
  ): Record<string, unknown> {
    const data: Record<string, unknown> = {
      deletedAt:
        typeof row.deletedAt === 'number' ? new Date(row.deletedAt) : null,
    };
    for (const [column, type] of Object.entries(table.columns)) {
      const value = row[column] ?? null;
      if (value === null || type === 'text') {
        data[column] = value;
      } else if (type === 'int') {
        data[column] = BigInt(value as number);
      } else if (type === 'bool') {
        data[column] = value === 1;
      } else {
        data[column] = new Date(value as number);
      }
    }
    return data;
  }

  /** Ligne en base → ligne pour le téléphone, sans `userId` ni `rev`, aux types de SQLite. */
  private toRow(
    table: SyncTable,
    record: Record<string, any>,
  ): Record<string, unknown> {
    const row: Record<string, unknown> = table.key ? {} : { id: record.id };
    for (const column of Object.keys(table.columns)) {
      const value: unknown = record[column];
      if (value instanceof Date) {
        row[column] = value.getTime();
      } else if (typeof value === 'bigint') {
        row[column] = Number(value);
      } else if (typeof value === 'boolean') {
        row[column] = value ? 1 : 0;
      } else {
        row[column] = value;
      }
    }
    row.updatedAt = (record.updatedAt as Date).getTime();
    row.deletedAt = record.deletedAt
      ? (record.deletedAt as Date).getTime()
      : null;
    return row;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function messages(errors: ValidationError[]): string[] {
  return errors.flatMap((error) => Object.values(error.constraints ?? {}));
}
