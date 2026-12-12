# Alien Hillride

Drive a rover through six alien terrains, from the rolling Moss Basin to the low-gravity Low Orbit route. The UFO follows your run, calls out risky terrain and reviews your inputs and landing after a crash.

## Play locally

With Node.js 20.1 or later, run:

```sh
npm start
```

Open [http://localhost:4173](http://localhost:4173). The game has no runtime dependencies or remote services. To publish, serve `index.html`, `src/` and `assets/` together from a static web host.

## Controls

| Action | Keyboard | Touch | Standard controller |
| --- | --- | --- | --- |
| Throttle / pitch nose up in the air | Right arrow, D or Space | Right pedal | Right trigger |
| Brake, reverse from a stop / pitch nose down in the air | Left arrow or A | Left pedal | Left trigger |
| Pause | Esc or P | Pause button | Start |
| Retry | R | Retry button | A from results |

Release both pedals to coast. After a crash, use the UFO debrief to review up to four seconds of speed, pitch, tyre contact and pedal input. The cause marker jumps to the moment the spotter used for its diagnosis. Each replay and interpretation is generated on-device. Browser storage keeps your pilot, terrain and route records.

## Development

Run `npm test` for simulation and progress checks and `npm run lint` for JavaScript syntax and whitespace checks. The original game sprites live in `assets/sprites/`. The launch display face is Barlow Condensed under the SIL Open Font License.

See [AGENTS.md](AGENTS.md), the [roadmap](docs/PLAN.md), [decisions](docs/DECISIONS.md) and [handoff](docs/HANDOFF.md).
