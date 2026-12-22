import request from 'supertest';
import { setupSwagger } from './../src/swagger.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Swagger (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp({ configure: setupSwagger });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('/docs-json expose le document OpenAPI, sans authentification', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/docs-json')
      .expect(200);

    expect(res.body.openapi).toMatch(/^3\./);
    expect(res.body.info.title).toBe('Compta API');
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining([
        '/auth/register',
        '/auth/login',
        '/auth/refresh',
        '/users/me',
      ]),
    );
  });

  it('/docs sert Swagger UI', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/docs')
      .expect(200);

    expect(res.text).toContain('swagger-ui');
  });
});
