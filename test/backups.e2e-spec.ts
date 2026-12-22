import request from 'supertest';
import {
  BACKUPS_KEPT,
  MAX_BACKUP_BYTES,
} from './../src/backups/backups.constants.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Sauvegardes (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  const signUp = async (email: string): Promise<string> => {
    const res = await http()
      .post('/auth/register')
      .send({ email, password: 'mot-de-passe-solide' })
      .expect(201);
    return res.body.accessToken;
  };

  const upload = (
    token: string,
    content: Buffer | string,
    deviceName?: string,
  ) => {
    const req = http()
      .post('/backups')
      .auth(token, { type: 'bearer' })
      .attach('file', Buffer.from(content), 'compta.backup');
    return deviceName === undefined ? req : req.field('deviceName', deviceName);
  };

  const download = (token: string, id: string) =>
    http()
      .get(`/backups/${id}/download`)
      .auth(token, { type: 'bearer' })
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });

  it('exige un access token (401), sans rien stocker', async () => {
    await http()
      .post('/backups')
      .attach('file', Buffer.from('x'), 'compta.backup')
      .expect(401);
    await http().get('/backups').expect(401);

    expect(testApp.files.keys()).toEqual([]);
  });

  it('envoie, liste et retélécharge une sauvegarde à l’identique', async () => {
    const token = await signUp('envoi@example.com');
    const content = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);

    const created = await upload(token, content, '  Galaxy S25 ').expect(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      size: content.length,
      deviceName: 'Galaxy S25',
      createdAt: expect.any(String),
    });

    const list = await http()
      .get('/backups')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(list.body).toEqual([created.body]);

    const file = await download(token, created.body.id).expect(200);
    expect(file.headers['content-type']).toBe('application/octet-stream');
    expect(file.headers['content-disposition']).toContain('attachment');
    expect(Buffer.compare(file.body, content)).toBe(0);
  });

  it('cloisonne par utilisateur : la sauvegarde d’un autre est introuvable (404)', async () => {
    const owner = await signUp('proprietaire@example.com');
    const other = await signUp('autre@example.com');
    const { body: backup } = await upload(owner, 'secret').expect(201);

    await download(other, backup.id).expect(404);
    await http()
      .delete(`/backups/${backup.id}`)
      .auth(other, { type: 'bearer' })
      .expect(404);
    const list = await http()
      .get('/backups')
      .auth(other, { type: 'bearer' })
      .expect(200);
    expect(list.body).toEqual([]);

    await download(owner, backup.id).expect(200);
  });

  it('supprime la ligne et le fichier (204), puis 404', async () => {
    const token = await signUp('suppression@example.com');
    const { body: backup } = await upload(token, 'à supprimer').expect(201);
    const before = testApp.files.keys().length;

    await http()
      .delete(`/backups/${backup.id}`)
      .auth(token, { type: 'bearer' })
      .expect(204);

    expect(testApp.files.keys().length).toBe(before - 1);
    await download(token, backup.id).expect(404);
    await http()
      .delete(`/backups/${backup.id}`)
      .auth(token, { type: 'bearer' })
      .expect(404);
  });

  it('refuse un envoi sans fichier, un fichier vide et un identifiant mal formé (400)', async () => {
    const token = await signUp('validation-backup@example.com');
    const before = testApp.files.keys().length;

    await http()
      .post('/backups')
      .auth(token, { type: 'bearer' })
      .field('deviceName', 'S25')
      .expect(400);
    await upload(token, '').expect(400);
    await download(token, 'pas-un-uuid').expect(400);

    expect(testApp.files.keys().length).toBe(before);
  });

  it('refuse un fichier de plus de 50 Mio (413), sans rien stocker', async () => {
    const token = await signUp('trop-gros@example.com');
    const before = testApp.files.keys().length;

    await upload(token, Buffer.alloc(MAX_BACKUP_BYTES + 1)).expect(413);

    expect(testApp.files.keys().length).toBe(before);
    const list = await http()
      .get('/backups')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(list.body).toEqual([]);
  });

  it(`ne garde que les ${BACKUPS_KEPT} plus récentes, lignes et fichiers`, async () => {
    const token = await signUp('retention@example.com');
    const before = testApp.files.keys().length;
    const ids: string[] = [];
    for (let i = 0; i < BACKUPS_KEPT + 2; i++) {
      const res = await upload(token, `sauvegarde ${i}`).expect(201);
      ids.push(res.body.id);
    }

    const list = await http()
      .get('/backups')
      .auth(token, { type: 'bearer' })
      .expect(200);

    expect(list.body.map((backup: { id: string }) => backup.id)).toEqual(
      ids.slice(2).reverse(),
    );
    expect(testApp.files.keys().length).toBe(before + BACKUPS_KEPT);
    await download(token, ids[0]).expect(404);
  });
});
