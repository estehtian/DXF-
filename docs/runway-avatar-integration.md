# Runway Avatar integration

This repository uses Express and a protected HTML/JavaScript studio rather than React. The integration therefore uses the framework-agnostic `@runwayml/avatars` client SDK, not the React component package. Existing pattern, grading, DXF, Three.js, and Gemini modules remain separate.

## Configuration

Set these variables in the server environment (never in browser code):

- `RUNWAYML_API_SECRET`: Runway API secret.
- `RUNWAY_AVATAR_PRESET`: optional preset; defaults to `fashion-designer`.

The server currently allows only documented Runway presets. It creates a realtime session server-side, waits for `READY`, consumes the one-time connection credentials, and returns only the short-lived room credentials to the browser.

## Browser connection

The browser client loads the pinned `@runwayml/avatars@0.17.0` ESM bundle from esm.sh. This avoids introducing a new package manager lockfile or changing the existing application build. The Content Security Policy explicitly allows this pinned module host. For a later production hardening pass, vendor a reviewed SDK bundle into `public/assets` and remove the external module host from CSP.

## Security controls

- The API secret is read only by the Express server.
- Session creation is rate-limited to three requests per five minutes per IP.
- Preset IDs are allowlisted server-side; the browser cannot choose arbitrary custom avatar IDs.
- API responses containing session credentials use `Cache-Control: no-store`.
- Microphone permission is enabled only for the same origin; camera remains disabled.
- WebSocket signaling is permitted for the realtime connection.
- Do not log API keys, session keys, or room tokens.

## Manual verification

1. Configure the two environment variables on the server.
2. Run `npm install`, then `npm run build`.
3. Run `npm run lint` and `npm test`.
4. Open the site over HTTPS (or localhost), start the avatar, and approve microphone access.
5. Verify mute/unmute and end-session controls.
6. Verify the site remains usable when Runway is not configured; the avatar panel should show a configuration status and other modules must continue working.

Runway realtime sessions are subject to the account's current access, limits, and billing. Check the Runway Developer Portal before enabling this on a public production site.
