import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserDto } from '../users/dto/user.dto.js';
import { AuthService, type AuthResult } from './auth.service.js';
import { AuthResponseDto, TokensDto } from './dto/auth-response.dto.js';
import {
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './dto/credentials.dto.js';

/** Limite renforcée sur les routes d'authentification : 10 requêtes par minute. */
const AUTH_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

const toResponse = ({ user, ...tokens }: AuthResult): AuthResponseDto => ({
  ...tokens,
  user: UserDto.from(user),
});

@ApiTags('auth')
@ApiTooManyRequestsResponse({
  description: 'Trop de requêtes : réessayer après `Retry-After` secondes',
})
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('register')
  @ApiOperation({ summary: 'Créer un compte et se connecter' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiConflictResponse({ description: 'Un compte existe déjà avec cet e-mail' })
  async register(@Body() body: RegisterDto): Promise<AuthResponseDto> {
    return toResponse(await this.auth.register(body));
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(200)
  @ApiOperation({ summary: 'Se connecter avec e-mail et mot de passe' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ description: 'E-mail ou mot de passe incorrect' })
  async login(@Body() body: LoginDto): Promise<AuthResponseDto> {
    return toResponse(await this.auth.login(body.email, body.password));
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Renouveler les jetons',
    description:
      "Chaque refresh token ne sert qu'une fois. Si la réponse s'est perdue, le renvoyer dans la minute redonne la même paire. " +
      'Au-delà, réutiliser un jeton déjà consommé révoque toute la connexion : il faut se reconnecter.',
  })
  @ApiOkResponse({ type: TokensDto })
  @ApiUnauthorizedResponse({
    description: 'Refresh token inconnu, expiré ou déjà utilisé',
  })
  refresh(@Body() body: RefreshTokenDto): Promise<TokensDto> {
    return this.auth.refresh(body.refreshToken);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Déconnecter cet appareil (révoque son refresh token)',
  })
  @ApiNoContentResponse()
  async logout(@Body() body: RefreshTokenDto): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Post('logout-all')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Déconnecter tous les appareils' })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({
    description: 'Access token absent, invalide ou expiré',
  })
  async logoutAll(@CurrentUser('id') userId: string): Promise<void> {
    await this.auth.logoutEverywhere(userId);
  }
}
