import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Réglages du profil. Un champ absent n'est pas modifié ; `null` l'efface
 * (les trois sont facultatifs en base, d'où `@IsOptional()`).
 */
export class UpdateProfileDto {
  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: 'Quentin',
    maxLength: 80,
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  firstName?: string | null;

  @ApiPropertyOptional({
    type: 'integer',
    nullable: true,
    example: 50000,
    minimum: 0,
    description: "Seuil d'alerte de solde, en unité entière de la devise",
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  alertThreshold?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 64 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 64)
  defaultWalletId?: string | null;
}
