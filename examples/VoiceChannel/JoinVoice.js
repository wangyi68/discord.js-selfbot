// Join a voice channel and do nothing

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An encryption packages:
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- (Optional, for DAVE E2EE) @snazzah/davey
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
