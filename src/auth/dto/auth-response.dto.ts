import { ApiProperty } from '@nestjs/swagger';
import { UserDto } from '../../users/dto/user.dto.js';

export class TokensDto {
  @ApiProperty({ description: 'JWT à envoyer dans `Authorization: Bearer …`' })
  accessToken: string;

  @ApiProperty({
    type: 'integer',
    example: 900,
    description: "Secondes avant expiration de l'access token",
  })
  expiresIn: number;

  @ApiProperty({
    description: 'Jeton opaque à usage unique, à échanger sur /auth/refresh',
  })
  refreshToken: string;
}

export class AuthResponseDto extends TokensDto {
  @ApiProperty({ type: UserDto })
  user: UserDto;
}
