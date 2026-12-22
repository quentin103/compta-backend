/** Variables d'environnement validées au démarrage (voir `validateEnv`). */
export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  /** Interface d'écoute. `0.0.0.0` : joignable depuis les autres machines du réseau. */
  HOST: string;
  /**
   * Origines autorisées à appeler l'API depuis un navigateur (CORS) :
   * `*` pour toutes (refusé en production), ou une liste. Vide : aucune.
   */
  CORS_ORIGINS: '*' | string[];
  DATABASE_URL: string;
  /** Secret HS256 des access tokens : au moins 32 octets. */
  JWT_SECRET: string;
  /** Durée de vie d'un access token, ex. `15m`. */
  JWT_ACCESS_TTL: string;
  /** Durée de vie d'un refresh token, ex. `30d`. */
  JWT_REFRESH_TTL: string;
  /** Où vont les fichiers (sauvegardes, plus tard reçus et exports). */
  STORAGE_DRIVER: 'local' | 's3';
  /** Dossier du stockage local (`STORAGE_DRIVER=local`). */
  STORAGE_LOCAL_ROOT: string;
  /** Requis avec `STORAGE_DRIVER=s3` (AWS S3, Cloudflare R2, MinIO…). */
  S3_BUCKET?: string;
  S3_REGION?: string;
  S3_ENDPOINT?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  /** `true` pour MinIO et les stockages qui n'acceptent pas bucket.domaine. */
  S3_FORCE_PATH_STYLE: boolean;
}

const DURATION = /^\d+(ms|s|m|h|d)$/;
const NODE_ENVS = ['development', 'test', 'production'] as const;

/**
 * Valide `process.env` au démarrage : une variable manquante ou invalide
 * arrête l'application tout de suite, pas à la première requête.
 */
export function validateEnv(raw: Record<string, unknown>): Env {
  const errors: string[] = [];
  const text = (name: string) => {
    const value = raw[name];
    return typeof value === 'string' && value.trim() !== ''
      ? value.trim()
      : undefined;
  };

  const nodeEnv = text('NODE_ENV') ?? 'development';
  if (!NODE_ENVS.includes(nodeEnv as Env['NODE_ENV'])) {
    errors.push(`NODE_ENV doit valoir ${NODE_ENVS.join(', ')}`);
  }

  const port = Number(text('PORT') ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    errors.push('PORT doit être un numéro de port valide');
  }

  const corsRaw = text('CORS_ORIGINS') ?? '';
  const corsOrigins =
    corsRaw === '*'
      ? ('*' as const)
      : corsRaw
          .split(',')
          .map((origin) => origin.trim().replace(/\/$/, ''))
          .filter((origin) => origin !== '');
  if (corsOrigins === '*') {
    if (nodeEnv === 'production') {
      errors.push(
        'CORS_ORIGINS=* est refusé en production : lister les origines autorisées',
      );
    }
  } else {
    for (const origin of corsOrigins) {
      if (!/^https?:\/\/[^/\s]+$/.test(origin)) {
        errors.push(
          `CORS_ORIGINS : « ${origin} » n'est pas une origine (ex. http://192.168.1.20:5173)`,
        );
      }
    }
  }

  const databaseUrl = text('DATABASE_URL');
  if (!databaseUrl) {
    errors.push('DATABASE_URL est requis');
  } else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL doit être une URL postgresql://');
  }

  const jwtSecret = text('JWT_SECRET');
  if (!jwtSecret) {
    errors.push(
      'JWT_SECRET est requis (générer avec : openssl rand -base64 32)',
    );
  } else if (Buffer.byteLength(jwtSecret) < 32) {
    errors.push(
      'JWT_SECRET doit faire au moins 32 octets (openssl rand -base64 32)',
    );
  }

  const accessTtl = text('JWT_ACCESS_TTL') ?? '15m';
  const refreshTtl = text('JWT_REFRESH_TTL') ?? '30d';
  for (const [name, value] of [
    ['JWT_ACCESS_TTL', accessTtl],
    ['JWT_REFRESH_TTL', refreshTtl],
  ]) {
    if (!DURATION.test(value)) {
      errors.push(`${name} doit être une durée comme 15m, 12h ou 30d`);
    }
  }

  const storageDriver = text('STORAGE_DRIVER') ?? 'local';
  if (storageDriver !== 'local' && storageDriver !== 's3') {
    errors.push('STORAGE_DRIVER doit valoir local ou s3');
  }
  if (storageDriver === 's3') {
    for (const name of [
      'S3_BUCKET',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
    ]) {
      if (!text(name)) {
        errors.push(`${name} est requis avec STORAGE_DRIVER=s3`);
      }
    }
  }
  const s3Endpoint = text('S3_ENDPOINT');
  if (s3Endpoint && !URL.canParse(s3Endpoint)) {
    errors.push('S3_ENDPOINT doit être une URL');
  }
  const forcePathStyle = text('S3_FORCE_PATH_STYLE') ?? 'false';
  if (forcePathStyle !== 'true' && forcePathStyle !== 'false') {
    errors.push('S3_FORCE_PATH_STYLE doit valoir true ou false');
  }

  if (errors.length > 0) {
    throw new Error(`Configuration invalide :\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv as Env['NODE_ENV'],
    PORT: port,
    HOST: text('HOST') ?? '0.0.0.0',
    CORS_ORIGINS: corsOrigins,
    DATABASE_URL: databaseUrl!,
    JWT_SECRET: jwtSecret!,
    JWT_ACCESS_TTL: accessTtl,
    JWT_REFRESH_TTL: refreshTtl,
    STORAGE_DRIVER: storageDriver as Env['STORAGE_DRIVER'],
    STORAGE_LOCAL_ROOT: text('STORAGE_LOCAL_ROOT') ?? 'storage',
    S3_BUCKET: text('S3_BUCKET'),
    S3_REGION: text('S3_REGION'),
    S3_ENDPOINT: s3Endpoint,
    S3_ACCESS_KEY_ID: text('S3_ACCESS_KEY_ID'),
    S3_SECRET_ACCESS_KEY: text('S3_SECRET_ACCESS_KEY'),
    S3_FORCE_PATH_STYLE: forcePathStyle === 'true',
  };
}
