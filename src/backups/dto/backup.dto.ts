import { ApiProperty } from '@nestjs/swagger';
import type { BackupRecord } from '../backups.repository.js';

export class BackupDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({
    type: 'integer',
    description: 'Taille en octets',
    example: 482133,
  })
  size: number;

  @ApiProperty({ type: String, nullable: true, example: 'Galaxy S25' })
  deviceName: string | null;

  @ApiProperty()
  createdAt: Date;

  static from(backup: BackupRecord): BackupDto {
    const dto = new BackupDto();
    dto.id = backup.id;
    dto.size = backup.size;
    dto.deviceName = backup.deviceName;
    dto.createdAt = backup.createdAt;
    return dto;
  }
}
