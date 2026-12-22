import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UserDto } from './dto/user.dto.js';
import type { UserProfile } from './user.types.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'Access token absent, invalide ou expiré',
})
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: "Profil et réglages de l'utilisateur connecté" })
  @ApiOkResponse({ type: UserDto })
  me(@CurrentUser() user: UserProfile): UserDto {
    return UserDto.from(user);
  }

  @Patch('me')
  @ApiOperation({
    summary:
      "Modifier ses réglages (prénom, seuil d'alerte, portefeuille par défaut)",
  })
  @ApiOkResponse({ type: UserDto })
  async updateMe(
    @CurrentUser('id') userId: string,
    @Body() body: UpdateProfileDto,
  ): Promise<UserDto> {
    // L'identifiant vient du jeton, jamais d'un paramètre envoyé par le client.
    return UserDto.from(await this.users.updateSettings(userId, body));
  }
}
