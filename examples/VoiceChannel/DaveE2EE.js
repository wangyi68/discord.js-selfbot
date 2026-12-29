'use strict';

// Inspect DAVE (Discord Audio & Video End-to-End Encryption) status on a voice connection.

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An AEAD encryption package (for aead_xchacha20_poly1305_rtpsize; AES-256-GCM uses built-in Node crypto when available):
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- Required for DAVE E2EE (enforced by Discord on non-stage voice/DM calls since March 1, 2026):
  + @snazzah/davey
  Without `@snazzah/davey`, VoiceConnection falls back to max_dave_protocol_version=0 and Discord rejects non-stage calls with close code 4017 (E2EE_REQUIRED).
- ffmpeg (install and add to your system environment)
*/

const { Client, DaveSession } = require('../../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  console.log('DAVE available:', DaveSession.isAvailable());
  console.log('Max DAVE protocol version:', DaveSession.getMaxProtocolVersion());

  const channel = client.channels.cache.get('voice_channel_id');
  if (!channel) {
    console.error('Voice channel not found');
    return;
  }
  const connection = await client.voice.joinChannel(channel, {
    selfMute: true,
    selfDeaf: true,
    selfVideo: false,
  });

  console.log('Negotiated DAVE protocol version:', connection.daveProtocolVersion);
  console.log('Voice privacy code:', connection.voicePrivacyCode);

  connection.sockets?.ws?.on('daveTransitioned', transitionId => {
    console.log(`DAVE transitioned (id=${transitionId}), version=${connection.daveProtocolVersion}`);
    console.log('Updated voice privacy code:', connection.voicePrivacyCode);
  });

  setTimeout(() => {
    connection.disconnect();
  }, 15_000);
});

client.login('token');
