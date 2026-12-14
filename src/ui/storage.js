import { pilots, routes } from '../game/routes.js';

const key = 'alienHillride.settings';
const previousKey = 'alienHillride.v2';

export function preferences(storage, search = '') {
  let data;
  let legacyRoute;
  try {
    legacyRoute = Number(storage?.getItem('hillClimbCurrentLevel'));
    data = JSON.parse(storage?.getItem(key) || storage?.getItem(previousKey) || 'null');
  } catch { /* The game works with storage disabled or an invalid saved setting. */ }
  const continueLegacy = new URLSearchParams(search).get('continue') === 'true';
  const preferred = routes.findIndex(route => route.id === data?.route);
  const pilot = pilots.findIndex(candidate => candidate.id === data?.pilot);
  const state = {
    route: preferred >= 0 ? preferred : (continueLegacy && routes[legacyRoute] && legacyRoute < 5 ? legacyRoute : 0),
    pilot: Math.max(0, pilot),
  };

  return {
    state,
    save() {
      try {
        storage?.setItem(key, JSON.stringify({ route: routes[state.route].id, pilot: pilots[state.pilot].id }));
      } catch { /* The game works with blocked or full storage. */ }
    },
  };
}
