import { AuthenticationStorage } from '@nestjs/authentication';
import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { createTestApp, type TestApp } from './support/test-app.js';

/**
 * Le contrat officiel de @nestjs/authentication, exécuté sur le vrai store
 * PostgreSQL, cas de concurrence compris (deux usages simultanés d'un même jeton).
 */
describe('PrismaRefreshTokenStore (contrat)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  const cases = authenticationStoreContract(
    () => ({
      refreshTokens: testApp.app.get(AuthenticationStorage).refreshTokens,
    }),
    { contracts: ['refreshTokens'], concurrent: true },
  );

  it('couvre des cas du contrat', () => {
    expect(cases.length).toBeGreaterThan(0);
  });

  it.each(cases)('$name', async (testCase) => {
    await testCase.run();
  });
});
