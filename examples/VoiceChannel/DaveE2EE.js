'use strict';

// Inspect DAVE (Discord Audio & Video End-to-End Encryption) status on a voice connection.

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An encryption package:
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- Optional dependency for DAVE E2EE:
  + @snazzah/davey
  Without `@snazzah/davey`, VoiceConnection gracefully degrades and reports protocol version 0.
- ffmpeg (install and add to your system environment)
*/

const { Client, DaveSession } = require('../../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  console.log('DAVE available:', DaveSession.isAvailable());
  console.log('Max DAVE protocol version:', DaveSession.getMaxProtocolVersion());

  const channel = client.channels.cache.get('voice_channel_id');
  const connection = await client.voice.joinChannel(channel, {
    selfMute: true,
    selfDeaf: true,
    selfVideo: false,
  });

  console.log('Negotiated DAVE protocol version:', connection.daveProtocolVersion);
  console.log('Voice privacy code:', connection.voicePrivacyCode);

  if (connection.daveSession) {
    connection.daveSession.on('transitioned', transitionId => {
      console.log(`DAVE transitioned (id=${transitionId}), version=${connection.daveProtocolVersion}`);
      console.log('Updated voice privacy code:', connection.voicePrivacyCode);
    });
  }

  setTimeout(() => {
    connection.disconnect();
  }, 15_000);
});

client.login('token');
