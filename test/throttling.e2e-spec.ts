import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Limitation de débit (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp({ throttling: true });
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('bloque la 11e tentative de connexion de la minute (429)', async () => {
    const attempt = () =>
      request(testApp.app.getHttpServer()).post('/auth/login').send({
        email: 'inconnu@example.com',
        password: 'mauvais-mot-de-passe',
      });

    for (let i = 0; i < 10; i++) {
      await attempt().expect(401);
    }
    const blocked = await attempt().expect(429);

    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('compte par utilisateur connecté, pas par adresse IP', async () => {
    const http = () => request(testApp.app.getHttpServer());
    const signUp = async (email: string): Promise<string> => {
      const res = await http()
        .post('/auth/register')
        .send({ email, password: 'mot-de-passe-solide' })
        .expect(201);
      return res.body.accessToken;
    };
    const first = await signUp('debit-1@example.com');
    const second = await signUp('debit-2@example.com');
    // POST /backups est limité à 10 par minute ; sans fichier, la réponse est 400.
    const upload = (token: string) =>
      http().post('/backups').auth(token, { type: 'bearer' });

    for (let i = 0; i < 10; i++) {
      await upload(first).expect(400);
    }
    await upload(first).expect(429);

    // Même adresse IP, autre compte : son compteur est intact.
    await upload(second).expect(400);
  });

  it('laisse passer le rythme de synchronisation de l’app', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'rythme@example.com', password: 'mot-de-passe-solide' })
      .expect(201);
    const pull = () =>
      request(testApp.app.getHttpServer())
        .get('/sync/pull')
        .auth(res.body.accessToken, { type: 'bearer' });

    // Plus que la limite générale de 120 par minute.
    const statuses = await Promise.all(
      Array.from({ length: 150 }, async () => (await pull()).status),
    );

    expect(statuses.every((status) => status === 200)).toBe(true);
  });
});
