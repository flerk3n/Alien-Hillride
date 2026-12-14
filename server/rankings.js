import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { RULESET, playbackInput, tapeLength } from '../src/game/ranked.js';
import { routes } from '../src/game/routes.js';
import { STEP, VehicleRun } from '../src/game/vehicle.js';

export const cookieName = 'hillride_driver';
export const pageSize = 15;
const namePattern = /^[A-Za-z0-9_]{3,20}$/;
const keyPattern = /^[A-Za-z0-9_-]{32}$/;
const profilePath = id => 'leaderboard/players/' + id + '.json';
const boardPath = route => 'leaderboard/' + RULESET + '/' + route.id + '.json';
const digest = code => createHash('sha256').update(code).digest('hex');

export class RankingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function getRoute(id) {
  const route = routes.find(candidate => candidate.id === id);
  if (!route) throw new RankingError(404, 'That terrain is unavailable.');
  return route;
}

function validUsername(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!namePattern.test(name)) {
    throw new RankingError(400, 'Use 3–20 letters, numbers, or underscores for your username.');
  }
  return name;
}

function correctCode(profile, code) {
  return profile && keyPattern.test(code) && timingSafeEqual(
    Buffer.from(profile.codeHash, 'hex'), Buffer.from(digest(code), 'hex'),
  );
}

function publicProfile(profile) {
  return profile ? { username: profile.username } : null;
}

export function replayFinish(route, tape) {
  const ticks = tapeLength(tape);
  if (!ticks) return null;
  const run = new VehicleRun(route);
  let elapsed = 0;
  for (let i = 0; i < tape.length; i += 3) {
    const input = playbackInput(tape[i + 1], tape[i + 2]);
    for (let step = 0; step < tape[i]; step++) {
      run.step(input);
      elapsed++;
      if (run.crash) return null;
      if (run.finished) return elapsed === ticks ? Math.round(ticks * STEP * 1000) : null;
    }
  }
  return null;
}

function boardPage(entries, page, player) {
  const ordered = entries.slice().sort((a, b) =>
    a.timeMs - b.timeMs || a.finishedAt.localeCompare(b.finishedAt) || a.id.localeCompare(b.id));
  const ranked = ordered.map(({ id, ...entry }, index) => ({
    ...entry, rank: index + 1, own: player?.id === id,
  }));
  const pages = Math.max(1, Math.ceil(ranked.length / pageSize));
  const actual = Math.min(pages, page);
  return {
    entries: ranked.slice((actual - 1) * pageSize, actual * pageSize),
    personal: ranked.find(row => row.own) || null,
    total: ranked.length, page: actual, pages,
  };
}

export function rankings(store) {
  async function authenticate(session) {
    const [id, code, extra] = (session || '').split('.');
    if (extra !== undefined || !id || !code || !namePattern.test(id) || id !== id.toLowerCase() || !keyPattern.test(code)) return null;
    const saved = (await store.read(profilePath(id)))?.value;
    return correctCode(saved, code) ? saved : null;
  }

  return {
    authenticate,
    async join(value) {
      const username = validUsername(value);
      const id = username.toLowerCase();
      const code = randomBytes(24).toString('base64url');
      const profile = { id, username, codeHash: digest(code) };
      if (!(await store.write(profilePath(id), profile, null))) {
        throw new RankingError(409, 'That username is taken. Choose another name or sign in with its recovery code.');
      }
      return { profile: publicProfile(profile), code, session: id + '.' + code };
    },
    async recover(value, code) {
      const id = validUsername(value).toLowerCase();
      const key = typeof code === 'string' ? code.trim() : '';
      const player = await authenticate(id + '.' + key);
      if (!player) throw new RankingError(401, 'The username and recovery code do not match.');
      return { profile: publicProfile(player), session: id + '.' + key };
    },
    async view(id, page, player) {
      const route = getRoute(id);
      const entries = (await store.read(boardPath(route)))?.value || [];
      return boardPage(entries, page, player);
    },
    async finish({ route: id, username, ruleset, tape }, session) {
      const player = await authenticate(session);
      if (!player || username !== player.username) throw new RankingError(401, 'Sign in as the driver who started this ranked run.');
      const route = getRoute(id);
      if (ruleset !== RULESET) throw new RankingError(409, 'Refresh the game before attempting another ranked run.');
      const timeMs = replayFinish(route, tape);
      if (timeMs === null) throw new RankingError(422, 'The server could not verify this finish.');
      const pathname = boardPath(route);
      const score = { id: player.id, username: player.username, timeMs, finishedAt: new Date().toISOString() };
      for (let attempt = 0; attempt < 6; attempt++) {
        const current = await store.read(pathname);
        const entries = current?.value || [];
        const existing = entries.find(entry => entry.id === player.id);
        if (existing && existing.timeMs <= timeMs) {
          return { timeMs, improved: false, personal: boardPage(entries, 1, player).personal };
        }
        const updated = entries.filter(entry => entry.id !== player.id);
        updated.push(score);
        if (await store.write(pathname, updated, current?.etag || null)) {
          return { timeMs, improved: true, personal: boardPage(updated, 1, player).personal };
        }
      }
      throw new RankingError(503, 'The leaderboard is busy. Retry saving this run.');
    },
  };
}

export { publicProfile };
