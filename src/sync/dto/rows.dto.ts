import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Les lignes telles que le téléphone les envoie à /sync/push et les reçoit de
 * /sync/pull : exactement les colonnes des tables SQLite de l'app, plus
 * `updatedAt` et `deletedAt`. Comme dans SQLite, les dates sont des
 * millisecondes depuis epoch et les booléens valent 0 ou 1. Un champ
 * facultatif absent vaut `null`.
 */

export const SPACES = ['perso', 'pro'] as const;

/** 31 décembre 9999 : au-delà, ce n'est pas une date en millisecondes. */
const MAX_MS = 253_402_300_799_999;

type Field = (target: object, key: string) => void;
const all =
  (...decorators: Field[]): Field =>
  (target, key) =>
    decorators.forEach((decorator) => decorator(target, key));

const Id = () => all(IsString(), Length(1, 64));
const Text = (max: number) => all(IsString(), MaxLength(max));
const Name = (max: number) => all(IsString(), Length(1, max));
const Ms = () => all(IsInt(), Min(0), Max(MAX_MS));
const Flag = () => IsIn([0, 1]);
/** Montant positif ou nul, en francs CFA entiers. */
const Amount = () => all(IsInt(), Min(0), Max(Number.MAX_SAFE_INTEGER));
/** Montant qui peut être négatif (solde de départ, retrait d'épargne). */
const SignedAmount = () =>
  all(IsInt(), Min(-Number.MAX_SAFE_INTEGER), Max(Number.MAX_SAFE_INTEGER));

const ms = {
  type: 'integer' as const,
  format: 'int64',
  example: 1798000000000,
};
const msDoc = 'Millisecondes depuis epoch';

/** Les deux colonnes à ajouter à chaque table SQLite pour la synchronisation. */
export class SyncRowDto {
  @ApiProperty({
    ...ms,
    description: `Dernière modification (${msDoc}) : la plus récente gagne`,
  })
  @Ms()
  updatedAt: number;

  @ApiPropertyOptional({
    ...ms,
    nullable: true,
    description: 'Suppression logique : null tant que la ligne existe',
  })
  @IsOptional()
  @Ms()
  deletedAt?: number | null;
}

class IdentifiedRowDto extends SyncRowDto {
  @ApiProperty({ maxLength: 64, description: 'Généré par le téléphone' })
  @Id()
  id: string;
}

export class OpRowDto extends IdentifiedRowDto {
  @ApiProperty({ enum: SPACES })
  @IsIn(SPACES)
  space: string;

  @ApiProperty({ enum: [0, 1], description: '0 = dépense, 1 = revenu' })
  @Flag()
  income: number;

  @ApiProperty({
    type: 'integer',
    minimum: 0,
    description: 'Francs CFA, entier positif',
  })
  @Amount()
  amount: number;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 120 })
  @IsOptional()
  @Text(120)
  category?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 500 })
  @IsOptional()
  @Text(500)
  label?: string | null;

  @ApiProperty({ ...ms, description: msDoc })
  @Ms()
  date: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'manuel',
    description: 'manuel | auto | assistant | facture | transfert | démo',
  })
  @IsOptional()
  @Text(32)
  source?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'id de wallets',
  })
  @IsOptional()
  @Id()
  wallet?: string | null;
}

export class BudgetRowDto extends SyncRowDto {
  @ApiProperty({ enum: SPACES })
  @IsIn(SPACES)
  space: string;

  @ApiProperty({ maxLength: 120 })
  @Name(120)
  category: string;

  @ApiProperty({ type: 'integer', minimum: 0, description: 'Plafond mensuel' })
  @Amount()
  cap: number;
}

export class CategoryRowDto extends SyncRowDto {
  @ApiProperty({ enum: SPACES })
  @IsIn(SPACES)
  space: string;

  @ApiProperty({ maxLength: 120 })
  @Name(120)
  name: string;
}

export class InvoiceRowDto extends IdentifiedRowDto {
  @ApiPropertyOptional({ type: String, nullable: true, example: 'F-2026-012' })
  @IsOptional()
  @Text(64)
  number?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Text(200)
  client?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Text(500)
  title?: string | null;

  @ApiProperty({ type: 'integer', minimum: 0 })
  @Amount()
  amount: number;

  @ApiPropertyOptional({
    ...ms,
    nullable: true,
    description: `Date d'émission (${msDoc})`,
  })
  @IsOptional()
  @Ms()
  issued?: number | null;

  @ApiPropertyOptional({
    ...ms,
    nullable: true,
    description: `Échéance (${msDoc})`,
  })
  @IsOptional()
  @Ms()
  due?: number | null;

  @ApiPropertyOptional({
    ...ms,
    nullable: true,
    description: 'Date de paiement ; null = impayée',
  })
  @IsOptional()
  @Ms()
  paidOn?: number | null;
}

export class WalletRowDto extends IdentifiedRowDto {
  @ApiProperty({ maxLength: 120 })
  @Name(120)
  name: string;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'mobile',
    description: 'mobile | bank | cash',
  })
  @IsOptional()
  @Text(32)
  kind?: string | null;

  @ApiProperty({
    type: 'integer',
    description: 'Solde de départ, peut être négatif',
  })
  @SignedAmount()
  opening: number;
}

export class TransferRowDto extends IdentifiedRowDto {
  @ApiProperty({ description: 'id du portefeuille de départ' })
  @Id()
  src: string;

  @ApiProperty({ description: 'id du portefeuille d’arrivée' })
  @Id()
  dst: string;

  @ApiProperty({ type: 'integer', minimum: 0 })
  @Amount()
  amount: number;

  @ApiProperty({ ...ms, description: msDoc })
  @Ms()
  date: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'id de l’opération de frais dans ops',
  })
  @IsOptional()
  @Id()
  feeOp?: string | null;
}

export class LoanRowDto extends IdentifiedRowDto {
  @ApiProperty({
    enum: [0, 1],
    description: '1 = j’ai prêté, 0 = j’ai emprunté',
  })
  @Flag()
  given: number;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Text(200)
  person?: string | null;

  @ApiProperty({ type: 'integer', minimum: 0 })
  @Amount()
  amount: number;

  @ApiProperty({ ...ms, description: msDoc })
  @Ms()
  date: number;

  @ApiPropertyOptional({
    ...ms,
    nullable: true,
    description: `Échéance (${msDoc})`,
  })
  @IsOptional()
  @Ms()
  due?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 1000 })
  @IsOptional()
  @Text(1000)
  note?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'id de wallets ; null : aucun solde touché',
  })
  @IsOptional()
  @Id()
  wallet?: string | null;
}

export class LoanPaymentRowDto extends IdentifiedRowDto {
  @ApiProperty({ description: 'id de loans' })
  @Id()
  loan: string;

  @ApiProperty({ type: 'integer', minimum: 0 })
  @Amount()
  amount: number;

  @ApiProperty({ ...ms, description: msDoc })
  @Ms()
  date: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'id de wallets',
  })
  @IsOptional()
  @Id()
  wallet?: string | null;
}

export class GoalRowDto extends IdentifiedRowDto {
  @ApiProperty({ maxLength: 120 })
  @Name(120)
  name: string;

  @ApiProperty({ type: 'integer', minimum: 0, description: '0 = sans cible' })
  @Amount()
  target: number;

  @ApiPropertyOptional({ ...ms, nullable: true, description: msDoc })
  @IsOptional()
  @Ms()
  deadline?: number | null;
}

export class GoalMoveRowDto extends IdentifiedRowDto {
  @ApiProperty({ description: 'id de goals' })
  @Id()
  goal: string;

  @ApiProperty({
    type: 'integer',
    description: 'Positif = versement, négatif = retrait',
  })
  @SignedAmount()
  amount: number;

  @ApiProperty({ ...ms, description: msDoc })
  @Ms()
  date: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'id de wallets',
  })
  @IsOptional()
  @Id()
  wallet?: string | null;
}

export class InboxRowDto extends IdentifiedRowDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Application ou expéditeur de la notification',
  })
  @IsOptional()
  @Text(120)
  source?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @Text(500)
  title?: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Texte brut de la notification ou du SMS',
  })
  @IsOptional()
  @Text(4000)
  text?: string | null;

  @ApiPropertyOptional({ ...ms, nullable: true, description: msDoc })
  @IsOptional()
  @Ms()
  time?: number | null;
}

export class MetaRowDto extends SyncRowDto {
  @ApiProperty({
    maxLength: 64,
    description: 'Nom du réglage (la clé primaire dans SQLite)',
  })
  @Id()
  k: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 10000 })
  @IsOptional()
  @Text(10_000)
  v?: string | null;
}
