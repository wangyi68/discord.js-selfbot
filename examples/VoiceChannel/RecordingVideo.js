'use strict';

// https://v12.discordjs.guide/voice/receiving-audio.html#basic-usage

/*
Install:
- An Opus library: @discordjs/opus or opusscript
- An AEAD encryption package (for aead_xchacha20_poly1305_rtpsize; AES-256-GCM uses built-in Node crypto when available):
  + sodium (best performance)
  + libsodium-wrappers
  + @stablelib/xchacha20poly1305
- @snazzah/davey (required since March 1, 2026 for DAVE E2EE on non-stage channels to avoid close code 4017)
- ffmpeg (install and add to your system environment)

Caveats:
- Only H264 video recording is wired in PacketHandler (hardcoded UDP ports 65506/65510, so only one concurrent video recording is supported).
- PacketHandler currently skips DAVE decryption for incoming video RTP fragments (audio-only), so video recording on DAVE E2EE streams may receive encrypted frames.
*/

const { Client } = require('../../src/index');
const client = new Client();

const fs = require('fs');

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = client.channels.cache.get('voice_id');
  const connection = await client.voice.joinChannel(channel, {
    selfMute: true,
    selfDeaf: true,
    selfVideo: false,
  });

  const connectionStream = await connection.joinStreamConnection('user_id');

  const video = connectionStream.receiver.createVideoStream('user_id', fs.createWriteStream('video.mkv')); // Output file using matroska container

  video.on('ready', () => {
    console.log('FFmpeg process ready!');
    video.stream.stderr.on('data', data => {
      console.log(`FFmpeg: ${data}`);
    });
  });

  // After 15s
  setTimeout(() => {
    video.destroy();
  }, 15_000);
});

client.login('token');
