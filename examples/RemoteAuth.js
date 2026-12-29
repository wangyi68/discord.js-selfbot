'use strict';

const { Client, DiscordAuthWebsocket } = require('../src/index');

const client = new Client();
const auth = new DiscordAuthWebsocket();

client.on('ready', () => {
  console.log(`${client.user.username} is ready!`);
});

auth.on('ready', () => {
  console.log('Auth URL:', auth.AuthURL);
  console.log('Expires at:', auth.expire);
  auth.generateQR();
});

auth.on('pending', user => {
  console.log(`QR scanned by ${user.username} (${user.id}), waiting for confirmation...`);
});

auth.on('finish', token => {
  console.log('Login successful! Token received:', Boolean(token));
});

auth.on('cancel', () => {
  console.log('Login cancelled by user.');
});

auth.on('error', err => {
  console.error('RemoteAuth error:', err);
});

auth.on('closed', () => {
  console.log('RemoteAuth WebSocket closed.');
});

// Pass `client` to automatically call `client.login(token)` on finish.
// Call `auth.connect()` with no arguments if you only want to retrieve the token.
auth.connect(client);

/*
 * Quick 1-line alternative:
 *
 * const { Client } = require('../src/index');
 * const client = new Client();
 *
 * client.on('ready', () => {
 *   console.log(`${client.user.username} is ready!`);
 * });
 *
 * client.QRLogin();
 */
