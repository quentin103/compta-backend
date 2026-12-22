import type { ConfigService } from '@nestjs/config';
import { LocalDisk, S3Disk, type StorageDisk } from '@nestjs/storage';
import type { Env } from '../config/env.js';

/** Le disque « files » selon `STORAGE_DRIVER` : un dossier local, ou un bucket S3. */
export function createFilesDisk(config: ConfigService<Env, true>): StorageDisk {
  if (config.get('STORAGE_DRIVER', { infer: true }) === 'local') {
    return new LocalDisk({
      root: config.get('STORAGE_LOCAL_ROOT', { infer: true }),
    });
  }
  return new S3Disk({
    bucket: config.getOrThrow('S3_BUCKET', { infer: true }),
    region: config.get('S3_REGION', { infer: true }),
    endpoint: config.get('S3_ENDPOINT', { infer: true }),
    forcePathStyle: config.get('S3_FORCE_PATH_STYLE', { infer: true }),
    credentials: {
      accessKeyId: config.getOrThrow('S3_ACCESS_KEY_ID', { infer: true }),
      secretAccessKey: config.getOrThrow('S3_SECRET_ACCESS_KEY', {
        infer: true,
      }),
    },
  });
}
