import {
  ApiProperty,
  ApiPropertyOptional,
  getSchemaPath,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsObject,
  IsOptional,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { SYNC_TABLES, type SyncTableName } from '../sync.tables.js';

/** Nombre maximal de lignes par appel, toutes tables confondues. */
export const MAX_PUSH_ROWS = 500;
export const DEFAULT_PULL_LIMIT = 500;
export const MAX_PULL_LIMIT = 1000;

/** Schéma OpenAPI de `changes` : un tableau de lignes par table. */
export const changesSchema = () => ({
  type: 'object' as const,
  additionalProperties: false,
  properties: Object.fromEntries(
    SYNC_TABLES.map((table) => [
      table.name,
      { type: 'array' as const, items: { $ref: getSchemaPath(table.dto) } },
    ]),
  ),
});

export type SyncChanges = Record<SyncTableName, Record<string, unknown>[]>;

export class PushDto {
  // Le contenu est validé ligne par ligne dans SyncService : une ligne
  // invalide est refusée seule, sans bloquer le reste du lot.
  @ApiProperty(changesSchema())
  @IsObject()
  changes: Record<string, unknown>;
}

export class RejectedRowDto {
  @ApiProperty({
    example: 'ops',
    description: 'Le nom de la table, tel qu’il a été envoyé',
  })
  table: string;

  @ApiProperty({
    type: 'integer',
    example: 3,
    description:
      'Position de la ligne dans le tableau envoyé pour cette table (à partir de 0)',
  })
  index: number;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Identifiant de la ligne (« space:category » pour budgets, « space:name » pour categories), quand elle en avait un',
  })
  id: string | null;

  @ApiProperty({
    type: [String],
    example: ['amount must be an integer number'],
  })
  errors: string[];
}

export class PushResultDto {
  @ApiProperty({
    type: 'integer',
    description: 'Lignes créées ou mises à jour',
  })
  applied: number;

  @ApiProperty({
    type: 'integer',
    description:
      'Lignes ignorées : le serveur en a déjà une version aussi récente ou plus récente',
  })
  stale: number;

  @ApiProperty({
    type: [RejectedRowDto],
    description:
      'Lignes refusées : à corriger dans l’app, les renvoyer telles quelles échouera encore',
  })
  rejected: RejectedRowDto[];
}

export class PullQueryDto {
  @ApiPropertyOptional({
    example: '0',
    description:
      'Le `cursor` de la réponse précédente. Absent ou 0 : tout depuis le début',
  })
  @IsOptional()
  @Matches(/^\d{1,18}$/, {
    message: 'since doit être un curseur renvoyé par /sync/pull',
  })
  since?: string;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: MAX_PULL_LIMIT,
    default: DEFAULT_PULL_LIMIT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PULL_LIMIT)
  limit?: number;
}

export class PullResultDto {
  @ApiProperty(changesSchema())
  changes: SyncChanges;

  @ApiProperty({
    example: '42',
    description: 'À renvoyer dans `since` au prochain appel',
  })
  cursor: string;

  @ApiProperty({
    description: 'true : rappeler tout de suite avec le nouveau curseur',
  })
  hasMore: boolean;
}
