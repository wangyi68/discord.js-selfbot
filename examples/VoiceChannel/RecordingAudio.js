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
*/


const { Client } = require('../../src/index');
const client = new Client();

const fs = require('fs');
const Speaker = require('speaker');

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const speaker = new Speaker({
    channels: 2, // 2 channels
    bitDepth: 16, // 16-bit samples
    sampleRate: 48000, // 48000 Hz sample rate
  });

  const channel = client.channels.cache.get('voice_id');
  const connection = await client.voice.joinChannel(channel, {
    selfMute: true,
    selfDeaf: true,
    selfVideo: false,
  });

  const audio = connection.receiver.createStream('user_id', {
    mode: 'pcm',
    end: 'manual',
    paddingSilence: true,
  });

  audio.pipe(fs.createWriteStream('test.pcm'));

  // After 15s
  setTimeout(() => {
    console.log('Stop recording');
    audio.destroy();
    // Play this record...
    fs.createReadStream('test.pcm').pipe(speaker);
  }, 15_000);
});


client.login('token');
