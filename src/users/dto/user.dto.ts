import { ApiProperty } from '@nestjs/swagger';
import type { UserProfile } from '../user.types.js';

export class UserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'quentin@example.com' })
  email: string;

  @ApiProperty({ type: String, nullable: true, example: 'Quentin' })
  firstName: string | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 50000,
    description: "Seuil d'alerte de solde, en unité entière de la devise",
  })
  alertThreshold: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Identifiant (généré par le téléphone) du portefeuille par défaut',
  })
  defaultWalletId: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  static from(user: UserProfile): UserDto {
    const dto = new UserDto();
    dto.id = user.id;
    dto.email = user.email;
    dto.firstName = user.firstName;
    dto.alertThreshold = user.alertThreshold;
    dto.defaultWalletId = user.defaultWalletId;
    dto.createdAt = user.createdAt;
    dto.updatedAt = user.updatedAt;
    return dto;
  }
}
