import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('applique les valeurs par défaut', () => {
    expect(validateEnv(valid)).toEqual({
      ...valid,
      NODE_ENV: 'development',
      PORT: 3000,
      HOST: '0.0.0.0',
      CORS_ORIGINS: [],
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '30d',
      STORAGE_DRIVER: 'local',
      STORAGE_LOCAL_ROOT: 'storage',
      S3_FORCE_PATH_STYLE: false,
    });
  });

  it('convertit PORT en nombre', () => {
    expect(validateEnv({ ...valid, PORT: '8080' }).PORT).toBe(8080);
  });

  it('refuse un secret JWT de moins de 32 octets', () => {
    expect(() => validateEnv({ ...valid, JWT_SECRET: 'trop-court' })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('liste toutes les variables manquantes', () => {
    expect(() => validateEnv({})).toThrow(
      /DATABASE_URL est requis[\s\S]*JWT_SECRET est requis/,
    );
  });

  it('exige le bucket et les clés avec STORAGE_DRIVER=s3', () => {
    expect(() => validateEnv({ ...valid, STORAGE_DRIVER: 's3' })).toThrow(
      /S3_BUCKET est requis[\s\S]*S3_ACCESS_KEY_ID est requis[\s\S]*S3_SECRET_ACCESS_KEY est requis/,
    );
  });

  it("lit CORS_ORIGINS comme une liste d'origines", () => {
    const env = validateEnv({
      ...valid,
      CORS_ORIGINS: 'http://192.168.1.20:5173/, http://localhost:3001',
    });

    expect(env.CORS_ORIGINS).toEqual([
      'http://192.168.1.20:5173',
      'http://localhost:3001',
    ]);
    expect(() =>
      validateEnv({ ...valid, CORS_ORIGINS: '192.168.1.20' }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('accepte CORS_ORIGINS=* sauf en production', () => {
    expect(validateEnv({ ...valid, CORS_ORIGINS: '*' }).CORS_ORIGINS).toBe('*');
    expect(() =>
      validateEnv({ ...valid, CORS_ORIGINS: '*', NODE_ENV: 'production' }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('refuse une durée mal formée', () => {
    expect(() => validateEnv({ ...valid, JWT_ACCESS_TTL: '900' })).toThrow(
      /JWT_ACCESS_TTL/,
    );
  });
});
