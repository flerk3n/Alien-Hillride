import { cookieName, publicProfile, RankingError, rankings } from './rankings.js';

const maxBody = 1024 * 1024;
const unavailable = 'Online rankings are unavailable. You can still play a practice run.';

function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

function readCookie(request) {
  const prefix = cookieName + '=';
  return request.headers.get('cookie')?.split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(prefix))?.slice(prefix.length);
}

function cookie(request, value) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    (value ? 31536000 : 0) + secure;
}

async function readBody(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    throw new RankingError(415, 'Send leaderboard requests as JSON.');
  }
  if (Number(request.headers.get('content-length')) > maxBody) {
    throw new RankingError(413, 'The run is too large to submit.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RankingError(400, 'Missing request data.');
  let length = 0;
  const chunks = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > maxBody) {
      await reader.cancel();
      throw new RankingError(413, 'The run is too large to submit.');
    }
    chunks.push(value);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks, length).toString('utf8'));
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Invalid JSON uses the same response as an invalid shape. */ }
  throw new RankingError(400, 'Invalid request data.');
}

export function createLeaderboardHandler(store) {
  const api = store && rankings(store);
  return async function leaderboard(request) {
    if (!api) return json({ error: unavailable }, 503);
    const url = new URL(request.url);
    const session = readCookie(request);
    try {
      if (request.method === 'GET') {
        const player = await api.authenticate(session);
        const route = url.searchParams.get('route');
        if (!route) return json({ profile: publicProfile(player) });
        const requested = Number(url.searchParams.get('page'));
        const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
        return json(await api.view(route, page, player));
      }
      if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405, { Allow: 'GET, POST' });

      const origin = request.headers.get('origin');
      if (request.headers.get('sec-fetch-site') === 'cross-site' || (origin && origin !== url.origin)) {
        throw new RankingError(403, 'Open the game directly to use online rankings.');
      }
      const data = await readBody(request);
      if (data.action === 'sign-out') return json({}, 200, { 'Set-Cookie': cookie(request, '') });
      if (data.action === 'finish') return json(await api.finish(data, session));
      if (data.action === 'join' || data.action === 'recover') {
        const { session: token, ...details } = data.action === 'join'
          ? await api.join(data.username) : await api.recover(data.username, data.code);
        return json(details, data.action === 'join' ? 201 : 200, { 'Set-Cookie': cookie(request, token) });
      }
      throw new RankingError(400, 'Unknown leaderboard action.');
    } catch (error) {
      if (error instanceof RankingError) return json({ error: error.message }, error.status);
      console.error('Leaderboard storage error', error.name);
      return json({ error: unavailable }, 503);
    }
  };
}
