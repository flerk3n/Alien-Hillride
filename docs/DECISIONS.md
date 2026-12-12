# Decisions

- Keep the game static with native Canvas 2D and JavaScript modules so deployment needs no accounts, server API, CDN or install step for players.
- Use a fixed 120 Hz vehicle simulation and seeded tracks so behavior is independent of render rate and retries are comparable.
- Use two suspension contacts against sampled terrain, with axle-specific grip and a distinct airborne torque model.
- Diagnose crashes locally from contact events and recent telemetry. The UFO quotes observed evidence and marks ambiguous diagnoses with lower confidence.
- Preserve the existing PNGs byte-for-byte. Pilot variants are drawn around the original head sprite, and terrain is generated at runtime.
- Store settings and route records on-device. Map the five original records by their stage indices, converting the old canvas distances to metres and retaining the original route lengths.
