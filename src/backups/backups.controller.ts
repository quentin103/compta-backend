import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  StreamableFile,
  UnauthorizedException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  serveFile,
  StorageDisk,
  uploadToDisk,
  type StoredUpload,
} from '@nestjs/storage';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  BACKUPS_KEPT,
  backupKey,
  MAX_BACKUP_BYTES,
} from './backups.constants.js';
import { BackupsService } from './backups.service.js';
import { BackupDto } from './dto/backup.dto.js';

@ApiTags('backups')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Access token absent, invalide ou expiré',
})
@Controller('backups')
export class BackupsController {
  constructor(
    private readonly backups: BackupsService,
    private readonly files: StorageDisk,
  ) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      // Écrit en flux sur le disque, sous une clé dérivée du jeton : rien en mémoire,
      // et jamais le nom de fichier envoyé par le client.
      storage: uploadToDisk({
        key: (_file, req: Request & { user?: { id?: string } }) => {
          if (!req.user?.id) {
            throw new UnauthorizedException();
          }
          return backupKey(req.user.id, randomUUID());
        },
      }),
      limits: { fileSize: MAX_BACKUP_BYTES, files: 1 },
    }),
  )
  @ApiOperation({
    summary: 'Envoyer une sauvegarde',
    description:
      `Le fichier doit être chiffré par l'app avant l'envoi : le serveur le stocke tel quel et ne sait pas le lire. ` +
      `50 Mio au plus. Seules les ${BACKUPS_KEPT} sauvegardes les plus récentes sont conservées.`,
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Le fichier de sauvegarde chiffré',
        },
        deviceName: { type: 'string', maxLength: 80, example: 'Galaxy S25' },
      },
    },
  })
  @ApiCreatedResponse({ type: BackupDto })
  @ApiBadRequestResponse({
    description: 'Champ `file` absent, ou fichier vide',
  })
  @ApiPayloadTooLargeResponse({ description: 'Fichier de plus de 50 Mio' })
  async upload(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: StoredUpload | undefined,
    @Body('deviceName') deviceName: unknown,
  ): Promise<BackupDto> {
    if (!file) {
      throw new BadRequestException('Le champ multipart « file » est requis');
    }
    return BackupDto.from(await this.backups.create(userId, file, deviceName));
  }

  @Get()
  @ApiOperation({
    summary: "Lister ses sauvegardes, les plus récentes d'abord",
  })
  @ApiOkResponse({ type: [BackupDto] })
  async list(@CurrentUser('id') userId: string): Promise<BackupDto[]> {
    return (await this.backups.list(userId)).map((backup) =>
      BackupDto.from(backup),
    );
  }

  @Get(':id/download')
  @ApiOperation({ summary: 'Télécharger une sauvegarde (toujours chiffrée)' })
  @ApiProduces('application/octet-stream')
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiNotFoundResponse({ description: 'Sauvegarde introuvable' })
  async download(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const backup = await this.backups.findOne(userId, id);
    const date = backup.createdAt.toISOString().slice(0, 10);
    return serveFile(this.files, backup.storageKey, {
      req,
      res,
      filename: `compta-${date}.backup`,
    });
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Supprimer une sauvegarde' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Sauvegarde introuvable' })
  async delete(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.backups.delete(userId, id);
  }
}
