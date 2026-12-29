'use strict';

/**
 * WARNING: DEPRECATED / REMOVED BY DISCORD
 *
 * Samsung officially ended its Discord Game Launcher / Gaming Hub integration on January 31, 2024.
 * Discord deprecated and removed the backing `POST /api/v9/presences` endpoint (it now returns 404 Not Found),
 * so `client.user.setSamsungActivity()` no longer works.
 *
 * Use `examples/RichPresence.js` (user token) or `examples/OAuth2RPC.js` (Discord Social SDK OAuth2) instead.
 */

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  client.user.setSamsungActivity('com.YostarJP.BlueArchive', 'START');

  setTimeout(() => {
    client.user.setSamsungActivity('com.miHoYo.bh3oversea', 'UPDATE');
  }, 30_000);

  setTimeout(() => {
    client.user.setSamsungActivity('com.miHoYo.GenshinImpact', 'STOP');
  }, 60_000);
});

client.login('token');
