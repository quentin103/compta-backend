import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Synchronisation (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());
  let accounts = 0;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  const signUp = async (): Promise<string> => {
    const res = await http()
      .post('/auth/register')
      .send({
        email: `sync-${++accounts}@example.com`,
        password: 'mot-de-passe-solide',
      })
      .expect(201);
    return res.body.accessToken;
  };

  const push = (token: string, changes: Record<string, unknown>) =>
    http().post('/sync/push').auth(token, { type: 'bearer' }).send({ changes });

  const pull = (token: string, query: Record<string, string | number> = {}) =>
    http().get('/sync/pull').auth(token, { type: 'bearer' }).query(query);

  /** Millisecondes depuis epoch, comme dans le SQLite de l'app. */
  const at = (minutesAgo: number) => Date.now() - minutesAgo * 60_000;
  const sync = (minutesAgo = 10) => ({
    updatedAt: at(minutesAgo),
    deletedAt: null,
  });

  const wallet = (overrides: Record<string, unknown> = {}) => ({
    id: randomUUID(),
    name: 'Wave',
    kind: 'mobile',
    opening: 25000,
    ...sync(),
    ...overrides,
  });

  const op = (overrides: Record<string, unknown> = {}) => ({
    id: randomUUID(),
    space: 'perso',
    income: 0,
    amount: 1500,
    category: 'Transport',
    label: 'Taxi',
    date: at(10),
    source: 'manuel',
    wallet: null,
    ...sync(),
    ...overrides,
  });

  it('exige un access token (401)', async () => {
    await http().post('/sync/push').send({ changes: {} }).expect(401);
    await http().get('/sync/pull').expect(401);
  });

  it('fait l’aller-retour d’une ligne de chaque table SQLite, à l’identique', async () => {
    const token = await signUp();
    const w = wallet({ opening: -5000 });
    const w2 = wallet({ name: 'Espèces', kind: 'cash' });
    const feeOp = op({
      source: 'transfert',
      label: 'Frais',
      amount: 100,
      wallet: w.id,
    });
    const loan = {
      id: randomUUID(),
      given: 1,
      person: 'Loïc',
      amount: 50000,
      date: at(60),
      due: null,
      note: null,
      wallet: w.id,
      ...sync(),
    };
    const goal = {
      id: randomUUID(),
      name: 'Voyage',
      target: 0,
      deadline: at(-100000),
      ...sync(),
    };
    const changes = {
      wallets: [w, w2],
      categories: [{ space: 'perso', name: 'Transport', ...sync() }],
      ops: [
        feeOp,
        op({
          space: 'pro',
          income: 1,
          amount: 3_000_000_000,
          category: null,
          label: null,
          source: null,
        }),
      ],
      budgets: [
        { space: 'perso', category: 'Transport', cap: 30000, ...sync() },
      ],
      transfers: [
        {
          id: randomUUID(),
          src: w.id,
          dst: w2.id,
          amount: 10000,
          date: at(5),
          feeOp: feeOp.id,
          ...sync(),
        },
      ],
      invoices: [
        {
          id: randomUUID(),
          number: 'F-2026-012',
          client: 'Mobisoft',
          title: 'Développement',
          amount: 225000,
          issued: at(1000),
          due: at(-1000),
          paidOn: null,
          ...sync(),
        },
      ],
      loans: [loan],
      loan_payments: [
        {
          id: randomUUID(),
          loan: loan.id,
          amount: 20000,
          date: at(30),
          wallet: null,
          ...sync(),
        },
      ],
      goals: [goal],
      goal_moves: [
        {
          id: randomUUID(),
          goal: goal.id,
          amount: -2500,
          date: at(20),
          wallet: w.id,
          ...sync(),
        },
      ],
      inbox: [
        {
          id: randomUUID(),
          source: 'Wave',
          title: 'Paiement reçu',
          text: 'Vous avez reçu 5 000 F de KOFFI.',
          time: at(3),
          ...sync(),
        },
      ],
      meta: [
        { k: 'theme', v: 'sombre', ...sync() },
        { k: 'seuil', v: null, ...sync() },
      ],
    };

    const pushed = await push(token, changes).expect(200);
    expect(pushed.body).toEqual({ applied: 15, stale: 0, rejected: [] });

    const pulled = await pull(token).expect(200);
    expect(pulled.body).toEqual({ changes, cursor: '15', hasMore: false });
  });

  it('met à jour un réglage de meta par sa clé k', async () => {
    const token = await signUp();
    await push(token, {
      meta: [{ k: 'theme', v: 'clair', ...sync(10) }],
    }).expect(200);

    const updated = { k: 'theme', v: 'sombre', ...sync(1) };
    const res = await push(token, { meta: [updated] }).expect(200);

    expect(res.body).toEqual({ applied: 1, stale: 0, rejected: [] });
    expect((await pull(token).expect(200)).body.changes.meta).toEqual([
      updated,
    ]);
  });

  it('désigne une ligne refusée par sa table et sa clé exactes (categories, meta)', async () => {
    const token = await signUp();

    const res = await push(token, {
      categories: [{ space: 'perso', name: 'Transport', updatedAt: 'hier' }],
      meta: [{ k: 'recapHour', v: 20, ...sync() }],
    }).expect(200);

    expect(res.body.rejected).toEqual([
      {
        table: 'categories',
        index: 0,
        id: 'perso:Transport',
        errors: expect.arrayContaining(['updatedAt must be an integer number']),
      },
      {
        table: 'meta',
        index: 0,
        id: 'recapHour',
        errors: expect.arrayContaining(['v must be a string']),
      },
    ]);
  });

  it('accepte les lignes existantes à updatedAt = 0 (premier envoi complet)', async () => {
    const token = await signUp();
    const old = wallet({ updatedAt: 0 });

    const res = await push(token, {
      wallets: [old],
      meta: [{ k: 'recapOff', v: '1', updatedAt: 0, deletedAt: null }],
    });

    expect(res.body).toEqual({ applied: 2, stale: 0, rejected: [] });
    expect((await pull(token).expect(200)).body.changes.wallets).toEqual([old]);
  });

  it('accepte des identifiants qui ne sont pas des UUID', async () => {
    const token = await signUp();
    const w = wallet({ id: 'w_1798000000000_3' });

    await push(token, { wallets: [w] }).expect(200);

    expect((await pull(token).expect(200)).body.changes.wallets).toEqual([w]);
  });

  it('ne renvoie que ce qui a changé depuis le curseur', async () => {
    const token = await signUp();
    await push(token, { wallets: [wallet()] }).expect(200);
    const first = await pull(token).expect(200);

    const nothing = await pull(token, { since: first.body.cursor }).expect(200);
    expect(nothing.body.cursor).toBe(first.body.cursor);
    expect(nothing.body.changes.wallets).toEqual([]);

    const o = op();
    await push(token, { ops: [o] }).expect(200);
    const next = await pull(token, { since: first.body.cursor }).expect(200);
    expect(next.body.changes.wallets).toEqual([]);
    expect(next.body.changes.ops).toEqual([o]);
  });

  it('en cas de conflit, la modification la plus récente gagne', async () => {
    const token = await signUp();
    const w = wallet({ name: 'Version 1', updatedAt: at(10) });
    await push(token, { wallets: [w] }).expect(200);
    const { body: before } = await pull(token).expect(200);

    // Un autre appareil envoie une version plus ancienne : ignorée.
    const older = await push(token, {
      wallets: [{ ...w, name: 'Trop vieille', updatedAt: at(20) }],
    }).expect(200);
    expect(older.body).toEqual({ applied: 0, stale: 1, rejected: [] });
    // Le même envoi rejoué : sans effet.
    const replay = await push(token, { wallets: [w] }).expect(200);
    expect(replay.body).toEqual({ applied: 0, stale: 1, rejected: [] });
    expect(
      (await pull(token, { since: before.cursor })).body.changes.wallets,
    ).toEqual([]);

    const newer = await push(token, {
      wallets: [{ ...w, name: 'Version 2', updatedAt: at(5) }],
    }).expect(200);
    expect(newer.body).toEqual({ applied: 1, stale: 0, rejected: [] });
    const { body: after } = await pull(token, { since: before.cursor }).expect(
      200,
    );
    expect(after.changes.wallets).toHaveLength(1);
    expect(after.changes.wallets[0].name).toBe('Version 2');
  });

  it('propage les suppressions (deletedAt), y compris pour une clé composée recréée ensuite', async () => {
    const token = await signUp();
    const budget = {
      space: 'pro',
      category: 'Logiciels',
      cap: 20000,
      ...sync(10),
    };
    await push(token, { budgets: [budget] }).expect(200);
    const { body: before } = await pull(token).expect(200);

    const deleted = { ...budget, updatedAt: at(5), deletedAt: at(5) };
    await push(token, { budgets: [deleted] }).expect(200);
    const { body: afterDelete } = await pull(token, {
      since: before.cursor,
    }).expect(200);
    expect(afterDelete.changes.budgets).toEqual([deleted]);

    const recreated = {
      ...budget,
      cap: 45000,
      updatedAt: at(1),
      deletedAt: null,
    };
    await push(token, { budgets: [recreated] }).expect(200);
    const { body: afterRecreate } = await pull(token, {
      since: afterDelete.cursor,
    }).expect(200);
    expect(afterRecreate.changes.budgets).toEqual([recreated]);
  });

  it('cloisonne par utilisateur, même avec des identifiants identiques', async () => {
    const owner = await signUp();
    const other = await signUp();
    const mine = wallet({ id: 'w1', name: 'À moi' });
    const theirs = wallet({ id: 'w1', name: 'À l’autre', updatedAt: at(0) });
    const category = { space: 'perso', name: 'Transport', ...sync() };

    await push(owner, { wallets: [mine], categories: [category] }).expect(200);
    expect((await pull(other).expect(200)).body).toMatchObject({
      cursor: '0',
      hasMore: false,
    });

    const pushed = await push(other, {
      wallets: [theirs],
      categories: [category],
    }).expect(200);
    expect(pushed.body).toEqual({ applied: 2, stale: 0, rejected: [] });

    expect((await pull(owner).expect(200)).body.changes.wallets).toEqual([
      mine,
    ]);
    expect((await pull(other).expect(200)).body.changes.wallets).toEqual([
      theirs,
    ]);
  });

  it('refuse les lignes invalides une par une, sans bloquer les autres', async () => {
    const token = await signUp();
    const w = wallet();
    const good = op();
    const decimal = op({ amount: 10.5 });
    const unknownField = op({ userId: randomUUID() });
    const badSpace = op({ space: 'personnel' });
    const sameWallet = {
      id: randomUUID(),
      src: w.id,
      dst: w.id,
      amount: 1,
      date: at(1),
      feeOp: null,
      ...sync(),
    };
    const noTimestamp = { space: 'perso', category: 'Transport', cap: 1 };

    const res = await push(token, {
      wallets: [w, 'pas un objet'],
      ops: [good, decimal, unknownField, badSpace, good],
      budgets: [noTimestamp],
      transfers: [sameWallet],
    }).expect(200);

    expect(res.body.applied).toBe(2);
    expect(res.body.rejected).toEqual([
      {
        table: 'wallets',
        index: 1,
        id: null,
        errors: ['la ligne doit être un objet'],
      },
      {
        table: 'ops',
        index: 1,
        id: decimal.id,
        errors: [expect.stringContaining('amount')],
      },
      {
        table: 'ops',
        index: 2,
        id: unknownField.id,
        errors: [expect.stringContaining('userId')],
      },
      {
        table: 'ops',
        index: 3,
        id: badSpace.id,
        errors: [expect.stringContaining('space')],
      },
      {
        table: 'ops',
        index: 4,
        id: good.id,
        errors: ['ligne présente plusieurs fois dans le lot'],
      },
      {
        table: 'budgets',
        index: 0,
        id: 'perso:Transport',
        errors: expect.arrayContaining([expect.stringContaining('updatedAt')]),
      },
      {
        table: 'transfers',
        index: 0,
        id: sameWallet.id,
        errors: ['dst doit être un autre portefeuille que src'],
      },
    ]);
    const { body } = await pull(token).expect(200);
    expect(body.changes.ops).toEqual([good]);
  });

  it('refuse un corps mal formé (400)', async () => {
    const token = await signUp();

    await push(token, { operations: [] }).expect(400);
    await push(token, { wallets: 'oups' }).expect(400);
    await http()
      .post('/sync/push')
      .auth(token, { type: 'bearer' })
      .send({})
      .expect(400);
    await push(token, {
      wallets: Array.from({ length: 501 }, () => wallet()),
    }).expect(400);
    await pull(token, { since: 'abc' }).expect(400);
    await pull(token, { limit: 0 }).expect(400);
  });

  it('ramène à maintenant un updatedAt dans le futur (horloge du téléphone en avance)', async () => {
    const token = await signUp();
    const w = wallet({ updatedAt: Date.now() + 365 * 24 * 3600 * 1000 });

    await push(token, { wallets: [w] }).expect(200);

    const { body } = await pull(token).expect(200);
    expect(body.changes.wallets[0].updatedAt).toBeLessThanOrEqual(Date.now());
    // Une vraie modification ultérieure n'est donc pas bloquée.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const later = await push(token, {
      wallets: [{ ...w, name: 'Corrigé', updatedAt: Date.now() }],
    });
    expect(later.body.applied).toBe(1);
  });

  it('accepte un lot de 500 lignes et le rend page par page, sans perte ni doublon', async () => {
    const token = await signUp();
    const w = wallet();
    const ops = Array.from({ length: 499 }, (_, i) =>
      op({ amount: i, wallet: w.id }),
    );
    const pushed = await push(token, { wallets: [w], ops }).expect(200);
    expect(pushed.body.applied).toBe(500);

    const seen: string[] = [];
    let cursor = '0';
    let hasMore = true;
    let pages = 0;
    while (hasMore) {
      const { body } = await pull(token, { since: cursor, limit: 120 }).expect(
        200,
      );
      seen.push(
        ...[...body.changes.wallets, ...body.changes.ops].map(
          (row: { id: string }) => row.id,
        ),
      );
      ({ cursor, hasMore } = body);
      pages++;
    }

    expect(pages).toBe(5);
    expect(cursor).toBe('500');
    expect(seen).toHaveLength(500);
    expect(new Set(seen)).toEqual(new Set([w.id, ...ops.map((o) => o.id)]));
  });

  it('deux appareils qui envoient en même temps : rien n’est perdu', async () => {
    const token = await signUp();
    const phone = Array.from({ length: 40 }, () =>
      wallet({ name: 'Téléphone' }),
    );
    const tablet = Array.from({ length: 40 }, () =>
      wallet({ name: 'Tablette' }),
    );

    const results = await Promise.all([
      push(token, { wallets: phone }),
      push(token, { wallets: tablet }),
    ]);
    expect(results.map((res) => res.body.applied)).toEqual([40, 40]);

    const { body } = await pull(token).expect(200);
    expect(body.cursor).toBe('80');
    expect(body.changes.wallets).toHaveLength(80);
  });
});
