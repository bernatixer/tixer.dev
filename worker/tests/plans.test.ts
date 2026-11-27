import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { exportSPKI, generateKeyPair, SignJWT } from 'jose';
import { app } from '../src/index.ts';
import { database } from './sqlite.ts';

const issuer = 'https://plans-test.clerk.accounts.dev';
const { publicKey, privateKey } = await generateKeyPair('RS256');
const publicPem = await exportSPKI(publicKey);
const token = (owner: string) => new SignJWT({})
  .setProtectedHeader({ alg: 'RS256' }).setIssuer(issuer)
  .setSubject(owner).setExpirationTime('5m').sign(privateKey);
const aliceToken = await token('alice');
const bobToken = await token('bob');
const id = '11111111-1111-4111-8111-111111111111';
const otherId = '22222222-2222-4222-8222-222222222222';
const plan = { title: 'Weekend in Lisbon', when: 'April or May 2027', note: '', people: ['Marta', 'Jo'] };

function setup(t: TestContext) {
  const DB = database();
  t.after(() => DB.sqlite.close());
  const env = { DB, CLERK_PEM_PUBLIC_KEY: publicPem, CLERK_ISSUER_URL: issuer, ZAI_API_KEY: '' };
  function request(suffix = '', method = 'GET', body?: unknown, auth = aliceToken) {
    return app.request(`/api/plans${suffix}`, {
      method,
      headers: { ...(auth && { authorization: `Bearer ${auth}` }), 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }, env as never);
  }
  return { DB, request };
}

test('plans and reusable names belong to the verified account', async t => {
  const { request } = setup(t);
  const unauthenticated = await request('', 'GET', undefined, '');
  assert.equal(unauthenticated.status, 401);
  assert.equal(unauthenticated.headers.get('cache-control'), 'no-store');
  assert.equal((await request(`/${id}`, 'PUT', plan)).status, 204);
  assert.equal((await request(`/${id}`, 'PATCH', { archived: true }, bobToken)).status, 404);
  assert.deepEqual(await (await request('', 'GET', undefined, bobToken)).json(), { plans: [], people: [] });

  assert.equal((await request(`/${id}`, 'PUT', { ...plan, title: 'Private to Bob', people: ['MARta'] }, bobToken)).status, 204);
  const own = await request();
  assert.equal(own.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await own.json(), { plans: [{ id, ...plan, archived: false }], people: ['Jo', 'Marta'] });
  assert.deepEqual(await (await request('', 'GET', undefined, bobToken)).json(), {
    plans: [{ id, ...plan, title: 'Private to Bob', people: ['MARta'], archived: false }],
    people: ['MARta'],
  });
});

test('retries keep creation order and archive changes preserve the plan details', async t => {
  const { request } = setup(t);
  await request(`/${id}`, 'PUT', plan);
  await request(`/${otherId}`, 'PUT', { title: 'Try the bakery', when: '', note: '', people: [] });
  await request(`/${id}`, 'PATCH', { archived: true });
  const edit = { ...plan, note: 'Check trains from Barcelona' };
  await request(`/${id}`, 'PUT', edit);
  const archived = await (await request()).json();
  assert.deepEqual(archived.plans.map((entry: { id: string }) => entry.id), [otherId, id]);
  assert.deepEqual(archived.plans[1], { id, ...edit, archived: true });
  assert.equal((await request(`/${id}`, 'PATCH', { archived: false })).status, 204);
  assert.equal((await request(`/${id}`, 'PATCH', { archived: false })).status, 204);
  const restored = await (await request()).json();
  assert.deepEqual(restored.plans[1], { id, ...edit, archived: false });
});

test('saved names remain reusable and preserve their first spelling', async t => {
  const { request } = setup(t);
  await request(`/${id}`, 'PUT', { ...plan, people: ['  Marta ', 'MARTA'] });
  await request(`/${id}`, 'PUT', { ...plan, people: [] });
  assert.deepEqual((await (await request()).json()).people, ['Marta']);
  await request(`/${otherId}`, 'PUT', { ...plan, title: '  Go swimming ', when: '  ', people: ['marta'] });
  const result = await (await request()).json();
  assert.deepEqual(result.people, ['Marta']);
  assert.deepEqual(result.plans[0], { id: otherId, title: 'Go swimming', when: '', note: '', people: ['Marta'], archived: false });
});

test('plans reject invalid values before saving plans or labels', async t => {
  const { request } = setup(t);
  const invalid = [
    null, { ...plan, title: ' ' }, { ...plan, title: 'x'.repeat(121) },
    { ...plan, when: 'x'.repeat(61) }, { ...plan, note: 'x'.repeat(501) },
    { ...plan, people: Array(21).fill('Marta') }, { ...plan, people: [42] },
    { ...plan, people: [' '] }, { ...plan, people: ['x'.repeat(41)] },
  ];
  for (const body of invalid) {
    const response = await request(`/${id}`, 'PUT', body);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await request('/invalid', 'PUT', plan)).status, 400);
  assert.equal((await request(`/${id}`, 'PATCH', { archived: 'false' })).status, 400);
  assert.deepEqual(await (await request()).json(), { plans: [], people: [] });
});

test('a failed plan write rolls back its new reusable names', async t => {
  const { DB, request } = setup(t);
  DB.sqlite.exec("CREATE TRIGGER reject_plan BEFORE INSERT ON plans BEGIN SELECT RAISE(ABORT, 'test failure'); END");
  const response = await request(`/${id}`, 'PUT', plan);
  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await (await request()).json(), { plans: [], people: [] });
});

test('month ranges stay with their account through edits, archive and restore', async t => {
  const { request } = setup(t);
  const period = { start: '2027-04', end: '2027-05' };
  const bobPeriod = { start: '2027-12', end: '2028-01' };
  assert.equal((await request(`/${id}`, 'PUT', { ...plan, period })).status, 204);
  assert.equal((await request(`/${id}`, 'PUT', { ...plan, period: bobPeriod }, bobToken)).status, 204);
  const edit = { ...plan, title: 'Lisbon with friends' };
  assert.equal((await request(`/${id}`, 'PUT', edit)).status, 204);
  await request(`/${id}`, 'PATCH', { archived: true });
  assert.deepEqual((await (await request()).json()).plans, [{ id, ...edit, period, archived: true }]);
  await request(`/${id}`, 'PATCH', { archived: false });
  assert.deepEqual((await (await request()).json()).plans, [{ id, ...edit, period, archived: false }]);
  assert.deepEqual((await (await request('', 'GET', undefined, bobToken)).json()).plans, [
    { id, ...plan, period: bobPeriod, archived: false },
  ]);
});

test('a legacy timing change or explicit null clears the saved month range', async t => {
  const { request } = setup(t);
  const period = { start: '2027-04', end: null };
  assert.equal((await request(`/${id}`, 'PUT', { ...plan, period })).status, 204);
  assert.deepEqual((await (await request()).json()).plans[0].period, period);

  const edit = { ...plan, when: 'Later this year' };
  assert.equal((await request(`/${id}`, 'PUT', edit)).status, 204);
  assert.deepEqual((await (await request()).json()).plans, [{ id, ...edit, archived: false }]);

  assert.equal((await request(`/${id}`, 'PUT', { ...edit, period })).status, 204);
  assert.equal((await request(`/${id}`, 'PUT', { ...edit, period: null })).status, 204);
  assert.deepEqual((await (await request()).json()).plans, [{ id, ...edit, archived: false }]);
});

test('invalid periods leave saved plans and people intact', async t => {
  const { request } = setup(t);
  const period = { start: '2027-04', end: '2027-05' };
  assert.equal((await request(`/${id}`, 'PUT', { ...plan, period })).status, 204);
  const invalid = [
    1, [], { start: '2027-04' }, { start: '2027-4', end: null }, { start: '0000-04', end: null },
    { start: '2027-00', end: null }, { start: '2027-04-21', end: null },
    { start: '2027-04', end: '2027-13' }, { start: '2027-04', end: '2027-03' },
  ];
  for (const badPeriod of invalid) {
    const response = await request(`/${id}`, 'PUT', { ...plan, title: 'Foiled edit', people: ['Ada'], period: badPeriod });
    assert.equal(response.status, 400);
  }
  assert.deepEqual(await (await request()).json(), {
    plans: [{ id, ...plan, period, archived: false }], people: ['Jo', 'Marta'],
  });
});

test('a failed period write rolls back the plan edit and its new people', async t => {
  const { DB, request } = setup(t);
  const period = { start: '2027-04', end: '2027-05' };
  assert.equal((await request(`/${id}`, 'PUT', { ...plan, period })).status, 204);
  DB.sqlite.exec("CREATE TRIGGER reject_period BEFORE UPDATE ON plan_periods BEGIN SELECT RAISE(ABORT, 'test failure'); END");
  const edit = { ...plan, title: 'Plan edit', when: 'June 2027', people: ['Ada'], period: { start: '2027-06', end: null } };
  assert.equal((await request(`/${id}`, 'PUT', edit)).status, 500);
  assert.deepEqual(await (await request()).json(), {
    plans: [{ id, ...plan, period, archived: false }], people: ['Jo', 'Marta'],
  });
});
