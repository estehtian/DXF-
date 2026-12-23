import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const client = fs.readFileSync(new URL('../public/assets/runway-avatar.js', import.meta.url), 'utf8');
const studio = fs.readFileSync(new URL('../src/studio.html', import.meta.url), 'utf8');

test('Runway API secret stays on the server', () => {
  assert.match(server, /RUNWAYML_API_SECRET/);
  assert.doesNotMatch(client, /RUNWAYML_API_SECRET/);
  assert.match(server, /Cache-Control', 'no-store'/);
});

test('Runway sessions are restricted and rate limited', () => {
  assert.match(server, /RUNWAY_AVATAR_PRESETS/);
  assert.match(server, /rateLimit\('runway-avatar-connect', 3, 5 \* 60_000\)/);
  assert.match(server, /X-Runway-Version/);
});

test('Avatar panel loads as an optional client module', () => {
  assert.match(studio, /runway-avatar-panel/);
  assert.match(studio, /import\('\/assets\/runway-avatar\.js'\)/);
  assert.match(client, /@runwayml\/avatars@0\.17\.0/);
});
