# Alien Hillride

Drive a rover through six alien terrains, from the rolling Moss Basin to the low-gravity Low Orbit route. The UFO follows your run, calls out risky terrain and reviews your inputs and landing after a crash.

## Play locally

With Node.js 20.1 or later, run:

```sh
npm ci
npm start
```

Open [http://localhost:4173](http://localhost:4173) to play practice runs. For ranked local play, link the Vercel project and run `vercel env run -- npm start` with a private Vercel Blob store connected to the development environment.

## Ranked runs

Claim a unique username before a ranked run. Usernames are case-insensitive. Save the recovery code shown after claiming your username to sign in on another browser or device.

Each terrain ranks drivers by their fastest verified finish. The leaderboard shows rank, finish time, the date it was set, and your own best. Only ranked finishes of up to 10 minutes enter the board. Paused time is excluded. Practice runs work without an account or a connection to the ranking service.

The Vercel Function replays the submitted controls to calculate the finish time. All online profiles and scores are stored in private Vercel Blob. Preview, production, and development use separate namespaces. The game stores the selected terrain and pilot on the device. Existing local times stay off the shared board.

## Controls

| Action | Keyboard | Touch | Standard controller |
| --- | --- | --- | --- |
| Throttle / pitch nose up in the air | Right arrow, D or Space | Right pedal | Right trigger |
| Brake, reverse from a stop / pitch nose down in the air | Left arrow or A | Left pedal | Left trigger |
| Pause | Esc or P | Pause button | Start |
| Retry | R | Retry button | A from results |

Release both pedals to coast. After a crash, use the UFO debrief to review up to four seconds of speed, pitch, tyre contact and pedal input. The cause marker jumps to the moment the spotter used for its diagnosis. Each replay and interpretation is generated on-device.

## Deployment

Deploy the project to Vercel using the included configuration. Connect a [private Blob store](https://vercel.com/docs/vercel-blob/private-storage) to every Vercel environment that needs rankings. The game can also be built with `npm run build` and served from `dist/` for practice-only play.

## Development

Run `npm test` for simulation, account and leaderboard checks and `npm run lint` for JavaScript syntax and whitespace checks. The original game sprites live in `assets/sprites/`. The launch display face is Barlow Condensed under the SIL Open Font License.

See [AGENTS.md](AGENTS.md), the [roadmap](docs/PLAN.md), [decisions](docs/DECISIONS.md) and [handoff](docs/HANDOFF.md).
