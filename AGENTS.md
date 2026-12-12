# Alien Hillride

- Stack: static HTML, CSS, native JavaScript modules and Canvas 2D. Node 20.1+ is for local development.
- Run: `npm start`, then open `http://localhost:4173`.
- Test: `npm test`. Lint: `npm run lint`.
- Keep the simulation deterministic and independent of the DOM. Use metres, seconds, radians and a positive-down Y axis. Use explicit module imports, two-space indentation and descriptive names.
- Keep original PNGs byte-for-byte intact. Use local resources so the game can run on a static host without a third-party service.

## Layout

- `index.html` and `src/ui/` — launch screen, HUD, controls and debrief
- `src/game/` — route data, simulation, UFO and Canvas rendering
- `assets/sprites/` — original artwork
- `test/` and `scripts/` — regression checks and dev tooling

See [the roadmap](docs/PLAN.md), [decision log](docs/DECISIONS.md) and [current handoff](docs/HANDOFF.md).
