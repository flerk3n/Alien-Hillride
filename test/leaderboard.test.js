import assert from 'node:assert/strict';
import test from 'node:test';
import { createLeaderboardHandler } from '../server/leaderboard.js';
import { pageSize, replayFinish } from '../server/rankings.js';
import { MAX_TICKS, RULESET, recordInput } from '../src/game/ranked.js';
import { routes } from '../src/game/routes.js';
import { STEP, VehicleRun } from '../src/game/vehicle.js';

function memoryStore() {
  const records = new Map();
  let revision = 0;
  return {
    records,
    async read(path) { return structuredClone(records.get(path) ?? null); },
    async write(path, value, etag) {
      if ((records.get(path)?.etag ?? null) !== etag) return false;
      records.set(path, { value: structuredClone(value), etag: String(++revision) });
      return true;
    },
  };
}

const apiUrl = 'https://hillride.example/api/leaderboard';

async function call(handler, { query = '', body, cookie = '', headers = {} } = {}) {
  const response = await handler(new Request(apiUrl + query, {
    method: body ? 'POST' : 'GET',
    headers: { ...(body && { 'Content-Type': 'application/json' }), cookie, ...headers },
    body: body && JSON.stringify(body),
  }));
  return { status: response.status, data: await response.json(), response };
}

async function join(handler, username) {
  const result = await call(handler, { body: { action: 'join', username } });
  return { ...result, cookie: result.response.headers.get('set-cookie')?.split(';')[0] };
}

const route = routes.find(entry => entry.id === 'rust');
const tape = [];
const run = new VehicleRun(route);
for (let tick = 0; tick < MAX_TICKS && !run.finished && !run.crash; tick++) {
  recordInput(tape, 255, 0);
  run.step({ gas: 1, brake: 0 });
}
const timeMs = Math.round(tape[0] * STEP * 1000);

const finish = (username, inputs = tape) => ({ action: 'finish', route: route.id, ruleset: RULESET, username, tape: inputs });

test('case-insensitive username claims are atomic and recovery works on another device', async () => {
  const store = memoryStore();
  const handler = createLeaderboardHandler(store);
  const claims = await Promise.all([join(handler, 'MoonPilot'), join(handler, 'moonpilot')]);
  assert.deepEqual(claims.map(entry => entry.status).sort(), [201, 409]);
  const winner = claims.find(entry => entry.status === 201);
  assert.ok(winner.response.headers.get('set-cookie').includes('HttpOnly; SameSite=Strict'));
  assert.ok(winner.response.headers.get('set-cookie').includes('Secure'));
  const account = (await call(handler, { cookie: winner.cookie })).data.profile;
  assert.equal(account.username.toLowerCase(), 'moonpilot');
  const [stored] = store.records.values();
  assert.notEqual(stored.value.codeHash, winner.data.code);
  assert.ok(!JSON.stringify(stored).includes(winner.data.code));
  const bad = await call(handler, { body: { action: 'recover', username: 'MoonPilot', code: 'wrong' } });
  assert.equal(bad.status, 401);
  const recovered = await call(handler, { body: { action: 'recover', username: 'MOONPILOT', code: winner.data.code } });
  assert.equal(recovered.status, 200);
  assert.deepEqual(recovered.data.profile, account);
  const logout = await call(handler, { cookie: winner.cookie, body: { action: 'sign-out' } });
  assert.match(logout.response.headers.get('set-cookie'), /Max-Age=0/);
});

test('the server replays the tape and rejects crashes, partial runs and excessive input', () => {
  assert.ok(run.finished);
  assert.equal(replayFinish(route, tape), timeMs);
  assert.equal(replayFinish(route, [tape[0] - 1, 255, 0]), null);
  assert.equal(replayFinish(route, [tape[0] + 1, 255, 0]), null);
  assert.equal(replayFinish(route, [MAX_TICKS + 1, 0, 0]), null);
  assert.equal(replayFinish(route, [1800, 999, 0]), null);
  assert.equal(replayFinish(routes[0], [1800, 255, 0]), null);
});

test('concurrent finishes are retained, per-level ranks sort by time, and retries keep the best', async () => {
  const handler = createLeaderboardHandler(memoryStore());
  const [nova, pip] = await Promise.all([join(handler, 'Nova11'), join(handler, 'Pip22')]);
  const slower = [120, 0, 0, ...tape];
  const submitted = await Promise.all([
    call(handler, { cookie: nova.cookie, body: { ...finish('Nova11', slower), timeMs: 1 } }),
    call(handler, { cookie: pip.cookie, body: finish('Pip22') }),
  ]);
  assert.deepEqual(submitted.map(entry => entry.status), [200, 200]);
  assert.equal(submitted[0].data.timeMs, timeMs + 1000);
  const repeated = await call(handler, { cookie: pip.cookie, body: finish('Pip22', slower) });
  assert.equal(repeated.data.improved, false);
  assert.equal(repeated.data.personal.timeMs, timeMs);
  const ranks = (await call(handler, { query: '?route=' + route.id, cookie: nova.cookie })).data;
  assert.deepEqual(ranks.entries.map(entry => [entry.username, entry.rank, entry.own]), [
    ['Pip22', 1, false], ['Nova11', 2, true],
  ]);
  assert.equal(ranks.personal.timeMs, timeMs + 1000);
  assert.equal((await call(handler, { query: '?route=moss' })).data.total, 0);
  assert.equal((await call(handler, { query: '?route=bad-path' })).status, 404);
  assert.equal((await call(handler, { body: finish('Pip22') })).status, 401);
  assert.equal((await call(handler, { cookie: pip.cookie, body: finish('Nova11') })).status, 401);
});

test('leaderboard pagination preserves rank, and offline or cross-site writes fail clearly', async () => {
  const store = memoryStore();
  const handler = createLeaderboardHandler(store);
  const entries = Array.from({ length: pageSize + 2 }, (_, i) => ({
    id: 'driver' + i, username: 'Driver' + i, timeMs: 20000 + i,
    finishedAt: '2026-12-14T01:00:00.000Z',
  }));
  await store.write('leaderboard/' + RULESET + '/rust.json', entries, null);
  const last = (await call(handler, { query: '?route=rust&page=10' })).data;
  assert.deepEqual([last.page, last.pages, last.total, last.entries[0].rank], [2, 2, pageSize + 2, pageSize + 1]);
  const blocked = await call(handler, { headers: { origin: 'https://another.example' }, body: { action: 'join', username: 'newdriver' } });
  assert.equal(blocked.status, 403);
  const offline = await call(createLeaderboardHandler(null));
  assert.equal(offline.status, 503);
  assert.match(offline.data.error, /practice/);
});
