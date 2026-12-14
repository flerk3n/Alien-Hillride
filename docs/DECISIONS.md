# Decisions

- Use native Canvas 2D and JavaScript modules. Practice remains playable from static hosting. Ranked play uses a same-origin Vercel Function.
- Use a fixed 120 Hz vehicle simulation and seeded tracks so behavior is independent of render rate and retries are comparable.
- Use two suspension contacts against sampled terrain, with axle-specific grip and a distinct airborne torque model.
- Diagnose crashes locally from contact events and recent telemetry. The UFO quotes observed evidence and marks ambiguous diagnoses with lower confidence.
- Preserve the existing PNGs byte-for-byte. Pilot variants are drawn around the original head sprite, and terrain is generated at runtime.
- Store terrain and pilot preferences on-device. Keep shared profiles and fastest finishes in private Vercel Blob, with case-insensitive account keys and conditional writes to prevent lost updates.
- Verify ranked finishes by replaying the player's fixed-step inputs on the server. Store the server-calculated time and separate boards by ruleset and Vercel environment.
- Claim a username with no password or email. A generated recovery code can restore access in another browser and is stored as a hash in the profile.
