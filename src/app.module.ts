import { Module, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { StorageModule } from '@nestjs/storage';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { REFRESH_FAMILY_TTL_DAYS } from './auth/auth.constants.js';
import { AuthModule } from './auth/auth.module.js';
import { BackupsModule } from './backups/backups.module.js';
import { validateEnv, type Env } from './config/env.js';
import { createFilesDisk } from './storage/files-disk.js';
import { SyncModule } from './sync/sync.module.js';
import { ThrottlingModule } from './throttling/throttling.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Guard global : toute route exige un access token, sauf @Public().
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          ttl: config.get('JWT_ACCESS_TTL', { infer: true }),
        },
        refreshToken: {
          ttl: config.get('JWT_REFRESH_TTL', { infer: true }),
          absoluteTtl: `${REFRESH_FAMILY_TTL_DAYS}d`,
        },
      }),
    }),
    // Un seul disque, « files » : local en développement, S3 en production.
    StorageModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        disks: { files: createFilesDisk(config) },
      }),
    }),
    UsersModule,
    AuthModule,
    BackupsModule,
    SyncModule,
    // Après AuthenticationModule : voir ThrottlingModule.
    ThrottlingModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_PIPE,
      // whitelist + forbidNonWhitelisted : un champ inconnu (ou mal orthographié) est un 400.
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule {}
