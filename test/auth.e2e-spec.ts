import request from 'supertest';
import { RefreshReplayCache } from './../src/auth/refresh-replay.cache.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Auth et profil (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  const account = {
    email: 'quentin@example.com',
    password: 'mot-de-passe-solide',
  };

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  const register = (email: string) =>
    http().post('/auth/register').send({ email, password: account.password });

  describe('POST /auth/register', () => {
    it('crée le compte et renvoie les jetons, sans le hash du mot de passe', async () => {
      const res = await http()
        .post('/auth/register')
        .send({
          ...account,
          email: '  Quentin@Example.com ',
          firstName: 'Quentin',
        })
        .expect(201);

      expect(res.body).toEqual({
        accessToken: expect.any(String),
        expiresIn: 900,
        refreshToken: expect.any(String),
        user: {
          id: expect.any(String),
          email: account.email,
          firstName: 'Quentin',
          alertThreshold: null,
          defaultWalletId: null,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      });
    });

    it('refuse un e-mail déjà inscrit (409)', async () => {
      await http().post('/auth/register').send(account).expect(409);
    });

    it('valide le corps (400)', async () => {
      await http()
        .post('/auth/register')
        .send({ email: 'pas-un-email', password: account.password })
        .expect(400);
      await http()
        .post('/auth/register')
        .send({ email: 'a@example.com', password: 'court' })
        .expect(400);
      await http()
        .post('/auth/register')
        .send({
          email: 'a@example.com',
          password: account.password,
          role: 'admin',
        })
        .expect(400);
    });
  });

  describe('POST /auth/login', () => {
    it('connecte avec les bons identifiants (200)', async () => {
      const res = await http().post('/auth/login').send(account).expect(200);

      expect(res.body.user.email).toBe(account.email);
      await http()
        .get('/users/me')
        .auth(res.body.accessToken, { type: 'bearer' })
        .expect(200);
    });

    it('répond pareil pour un mauvais mot de passe et un e-mail inconnu (401)', async () => {
      const wrongPassword = await http()
        .post('/auth/login')
        .send({ email: account.email, password: 'mauvais-mot-de-passe' })
        .expect(401);
      const unknownEmail = await http()
        .post('/auth/login')
        .send({ email: 'inconnu@example.com', password: account.password })
        .expect(401);

      expect(unknownEmail.body).toEqual(wrongPassword.body);
    });
  });

  describe('POST /auth/refresh', () => {
    /** Comme si la minute de tolérance était passée. */
    const afterReplayWindow = () => testApp.app.get(RefreshReplayCache).clear();

    it("fait tourner le refresh token : passé la tolérance, chacun ne sert qu'une fois", async () => {
      const { body: first } = await register('rotation@example.com').expect(
        201,
      );

      const { body: second } = await http()
        .post('/auth/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(200);
      expect(second.refreshToken).not.toBe(first.refreshToken);
      await http()
        .get('/users/me')
        .auth(second.accessToken, { type: 'bearer' })
        .expect(200);

      // Réutilisation du jeton déjà consommé : refusée, et toute la famille est révoquée.
      afterReplayWindow();
      await http()
        .post('/auth/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(401);
      await http()
        .post('/auth/refresh')
        .send({ refreshToken: second.refreshToken })
        .expect(401);
    });

    it('redonne la même paire si le même jeton revient dans la minute (réponse perdue en route)', async () => {
      const { body: first } = await register(
        'reponse-perdue@example.com',
      ).expect(201);
      const refresh = () =>
        http().post('/auth/refresh').send({ refreshToken: first.refreshToken });

      const { body: second } = await refresh().expect(200);
      const { body: retry } = await refresh().expect(200);

      expect(retry).toEqual(second);
      // La connexion n'est pas révoquée : le nouveau jeton fonctionne.
      await http()
        .post('/auth/refresh')
        .send({ refreshToken: second.refreshToken })
        .expect(200);
    });

    it('deux renouvellements simultanés du même jeton réussissent tous les deux', async () => {
      const { body: first } = await register('simultane@example.com').expect(
        201,
      );
      const refresh = () =>
        http().post('/auth/refresh').send({ refreshToken: first.refreshToken });

      const [a, b] = await Promise.all([refresh(), refresh()]);

      expect([a.status, b.status]).toEqual([200, 200]);
      expect(a.body).toEqual(b.body);
    });

    it('refuse un jeton inconnu (401)', async () => {
      await http()
        .post('/auth/refresh')
        .send({ refreshToken: 'inconnu' })
        .expect(401);
    });
  });

  describe('déconnexion', () => {
    it('POST /auth/logout révoque le refresh token de cet appareil seulement', async () => {
      const { body: phone } = await register('logout@example.com').expect(201);
      const { body: tablet } = await http()
        .post('/auth/login')
        .send({ email: 'logout@example.com', password: account.password })
        .expect(200);

      await http()
        .post('/auth/logout')
        .send({ refreshToken: phone.refreshToken })
        .expect(204);

      await http()
        .post('/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(401);
      await http()
        .post('/auth/refresh')
        .send({ refreshToken: tablet.refreshToken })
        .expect(200);
    });

    it('POST /auth/logout-all révoque tous les appareils', async () => {
      const { body: phone } = await register('logout-all@example.com').expect(
        201,
      );
      const { body: tablet } = await http()
        .post('/auth/login')
        .send({ email: 'logout-all@example.com', password: account.password })
        .expect(200);

      await http().post('/auth/logout-all').expect(401);
      await http()
        .post('/auth/logout-all')
        .auth(phone.accessToken, { type: 'bearer' })
        .expect(204);

      await http()
        .post('/auth/refresh')
        .send({ refreshToken: phone.refreshToken })
        .expect(401);
      await http()
        .post('/auth/refresh')
        .send({ refreshToken: tablet.refreshToken })
        .expect(401);
    });
  });

  describe('/users/me', () => {
    it('exige un access token valide (401)', async () => {
      await http().get('/users/me').expect(401);
      await http()
        .get('/users/me')
        .auth('pas-un-jwt', { type: 'bearer' })
        .expect(401);
    });

    it('PATCH modifie les réglages, et null les efface', async () => {
      const { body } = await register('reglages@example.com').expect(201);
      const me = () =>
        http().patch('/users/me').auth(body.accessToken, { type: 'bearer' });

      const updated = await me()
        .send({
          firstName: ' Quentin ',
          alertThreshold: 50000,
          defaultWalletId: 'wallet-1',
        })
        .expect(200);
      expect(updated.body).toMatchObject({
        id: body.user.id,
        firstName: 'Quentin',
        alertThreshold: 50000,
        defaultWalletId: 'wallet-1',
      });

      const cleared = await me().send({ alertThreshold: null }).expect(200);
      expect(cleared.body).toMatchObject({
        firstName: 'Quentin',
        alertThreshold: null,
        defaultWalletId: 'wallet-1',
      });
    });

    it('PATCH refuse un montant décimal ou un champ inconnu (400)', async () => {
      const { body } = await register('validation@example.com').expect(201);
      const me = () =>
        http().patch('/users/me').auth(body.accessToken, { type: 'bearer' });

      await me().send({ alertThreshold: 10.5 }).expect(400);
      await me().send({ alertThreshold: -1 }).expect(400);
      await me().send({ email: 'autre@example.com' }).expect(400);
    });
  });
});
