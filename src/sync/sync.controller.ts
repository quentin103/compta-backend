import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  MAX_PUSH_ROWS,
  PullQueryDto,
  PullResultDto,
  PushDto,
  PushResultDto,
} from './dto/sync.dto.js';
import { SyncService } from './sync.service.js';
import { SYNC_TABLES } from './sync.tables.js';

@ApiTags('sync')
@ApiBearerAuth()
@ApiExtraModels(...SYNC_TABLES.map((table) => table.dto))
@ApiUnauthorizedResponse({
  description: 'Access token absent, invalide ou expiré',
})
// L'app synchronise après chaque modification et à chaque retour au premier plan,
// et un premier envoi complet enchaîne les lots : limite plus large qu'ailleurs.
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller('sync')
export class SyncController {
  constructor(private readonly sync: SyncService) {}

  @Post('push')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Envoyer les lignes créées, modifiées ou supprimées sur le téléphone',
    description:
      `Au plus ${MAX_PUSH_ROWS} lignes par appel, toutes tables confondues. Chaque ligne est traitée séparément : ` +
      'en cas de conflit, la modification la plus récente (`updatedAt`) gagne. Une suppression est une ligne dont `deletedAt` est renseigné. ' +
      'Renvoyer deux fois le même lot est sans effet.',
  })
  @ApiOkResponse({ type: PushResultDto })
  @ApiBadRequestResponse({
    description: 'Table inconnue, `changes` mal formé ou trop de lignes',
  })
  push(
    @CurrentUser('id') userId: string,
    @Body() body: PushDto,
  ): Promise<PushResultDto> {
    return this.sync.push(userId, body.changes);
  }

  @Get('pull')
  @ApiOperation({
    summary: 'Récupérer ce qui a changé côté serveur depuis le dernier curseur',
    description:
      'Renvoie aussi les lignes que cet appareil vient d’envoyer : les réappliquer est sans effet. ' +
      'Tant que `hasMore` est vrai, rappeler avec le nouveau `cursor`.',
  })
  @ApiOkResponse({ type: PullResultDto })
  pull(
    @CurrentUser('id') userId: string,
    @Query() query: PullQueryDto,
  ): Promise<PullResultDto> {
    return this.sync.pull(userId, query.since, query.limit);
  }
}
