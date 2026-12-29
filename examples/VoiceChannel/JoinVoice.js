'use strict';

// Join a voice channel and do nothing

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An AEAD encryption package (for aead_xchacha20_poly1305_rtpsize; AES-256-GCM uses built-in Node crypto when available):
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- @snazzah/davey (required since March 1, 2026 for DAVE E2EE on non-stage channels to avoid close code 4017)
- ffmpeg (install and add to your system environment)
*/

const { Client, DaveSession } = require('../../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  console.log('DAVE available:', DaveSession.isAvailable());
  const channel = client.channels.cache.get('voice_channel');
  const connection = await client.voice.joinChannel(channel, {
    selfMute: true,
    selfDeaf: true,
    selfVideo: false,
  });
  console.log('DAVE protocol version:', connection.daveProtocolVersion);
  console.log('Voice privacy code:', connection.voicePrivacyCode);
  // Leave voice
  setTimeout(() => {
    connection.disconnect();
  }, 5_000);
});

client.login('token');
