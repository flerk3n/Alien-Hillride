# Handoff — 2026-12-14

## Done

- Added case-insensitive username claims, browser sessions and recovery codes.
- Added a paginated fastest-finish board for each terrain, personal bests, and a ranked finish status on the results screen.
- Ranked finishes are calculated by replaying the player's controls in a Vercel Function. Accounts and scores use private Vercel Blob. Practice still works without the online service.
- Connected the private leaderboard store to the existing Alien Hillride Vercel project. Production, preview and development have separate data namespaces.

## Verification

- All ten unit tests, lint, and the static build passed.
- Verified the preview Function can read its private Blob leaderboard. Desktop and mobile browser checks against the real Vercel store covered signup, a ranked finish, cross-device recovery, and practice.

Preview: [Alien Hillride on Vercel](https://alien-hillride-qwzc9qd8c-harsh-rajs-projects-562f8602.vercel.app).

## Next

- Promote the leaderboard to production after preview review.
- Continue physical-device playtests and Firefox verification.
