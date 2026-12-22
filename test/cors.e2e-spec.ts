import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('CORS (e2e)', () => {
  let testApp: TestApp;
  const allowed = 'http://192.168.1.20:5173';

  beforeAll(async () => {
    process.env.CORS_ORIGINS = `${allowed},http://localhost:5173`;
    testApp = await createTestApp();
  });

  afterAll(async () => {
    delete process.env.CORS_ORIGINS;
    await testApp.close();
  });

  const preflight = (origin: string) =>
    request(testApp.app.getHttpServer())
      .options('/auth/login')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

  it('autorise une origine listée dans CORS_ORIGINS', async () => {
    const res = await preflight(allowed).expect(204);

    expect(res.headers['access-control-allow-origin']).toBe(allowed);
    expect(res.headers['access-control-allow-headers']).toContain(
      'authorization',
    );
  });

  it('n’autorise pas les autres origines', async () => {
    const res = await preflight('http://192.168.1.99:5173');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
