import { pilots, routes } from '../game/routes.js';

const key = 'alienHillride.v2';
const emptyRecord = { best: 0, time: null };

function read(storage, name) {
  try { return storage?.getItem(name); } catch { return null; }
}
function parse(value) {
  try { return JSON.parse(value); } catch { return null; }
}
function validDistance(value, route) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.min(route.distance, number) : 0;
}

export function progressStore(storage, search = '') {
  const old = parse(read(storage, 'levelBestScores'));
  const data = parse(read(storage, key));
  const legacyRoute = Number(read(storage, 'hillClimbCurrentLevel'));
  const continueLegacy = new URLSearchParams(search).get('continue') === 'true';
  const preferred = routes.findIndex(route => route.id === data?.route);
  const pilot = pilots.findIndex(candidate => candidate.id === data?.pilot);
  const state = {
    route: preferred >= 0 ? preferred : (continueLegacy && routes[legacyRoute] && legacyRoute < 5 ? legacyRoute : 0),
    pilot: Math.max(0, pilot),
    records: Object.fromEntries(routes.map((route, index) => {
      const saved = data?.records?.[route.id];
      // The old per-level keys stored canvas units at 100 units per metre.
      const legacyMeters = Number(read(storage, 'bestScore_level_' + index)) / 100;
      const oldBest = index < 5 ? Math.max(validDistance(old?.[index], route), validDistance(legacyMeters, route)) : 0;
      return [route.id, {
        best: Math.max(oldBest, validDistance(saved?.best, route)),
        time: Number.isFinite(saved?.time) && saved.time > 0 ? saved.time : null,
      }];
    })),
  };

  function save() {
    try {
      const latest = parse(read(storage, key));
      for (const route of routes) {
        const saved = latest?.records?.[route.id];
        const record = state.records[route.id];
        record.best = Math.max(record.best, validDistance(saved?.best, route));
        if (Number.isFinite(saved?.time) && saved.time > 0) record.time = Math.min(record.time ?? Infinity, saved.time);
      }
      storage?.setItem(key, JSON.stringify({ route: routes[state.route].id, pilot: pilots[state.pilot].id, records: state.records }));
    } catch {
      // Play remains available when persistence is blocked or the quota is full.
    }
  }

  return {
    state, save,
    get: route => state.records[route.id] || emptyRecord,
    record(route, distance, time) {
      const record = state.records[route.id];
      record.best = Math.max(record.best, validDistance(distance, route));
      if (time > 0 && distance >= route.distance) record.time = Math.min(record.time ?? Infinity, time);
      save();
      return record;
    },
  };
}
