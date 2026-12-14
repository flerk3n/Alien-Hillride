# Alien Hillride

- Stack: static HTML, CSS, native JavaScript modules and Canvas 2D, with Vercel Functions and private Blob for ranked play. Node 20.1+ is for local development.
- Run: `npm ci`, then `npm start`, then open `http://localhost:4173`.
- Test: `npm test`. Lint: `npm run lint`.
- Keep the simulation deterministic and independent of the DOM. Use metres, seconds, radians and a positive-down Y axis. Use explicit module imports, two-space indentation and descriptive names.
- Keep original PNGs byte-for-byte intact. Use local resources so practice runs still work on a static host. Keep ranked profiles and scores in private Vercel Blob.

## Layout

- `index.html` and `src/ui/` — launch screen, HUD, controls and debrief
- `src/game/` — route data, simulation, UFO and Canvas rendering
- `api/` and `server/` — ranked runs, username sessions and Vercel Blob access
- `assets/sprites/` — original artwork
- `test/` and `scripts/` — regression checks and dev tooling

See [the roadmap](docs/PLAN.md), [decision log](docs/DECISIONS.md) and [current handoff](docs/HANDOFF.md).
