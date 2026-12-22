import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { BackupsController } from './backups.controller.js';
import { BackupsRepository } from './backups.repository.js';
import { BackupsService } from './backups.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [BackupsController],
  providers: [BackupsRepository, BackupsService],
})
export class BackupsModule {}
