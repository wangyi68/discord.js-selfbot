'use strict';

// Join a channel and play music, like a Discord bot.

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
const ytdl = require('@distube/ytdl-core'); // better than ytdl-core
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  const channel = client.channels.cache.get('voice_id');
  const connection = await client.voice.joinChannel(channel, {
    selfMute: true,
    selfDeaf: true,
    selfVideo: false,
  });
  const dispatcher = connection.playAudio(
    ytdl('https://www.youtube.com/watch?v=3KadWjpqDXs', {
      quality: 'highestaudio',
    }),
  );
  dispatcher.on('start', () => {
    console.log('audio is now playing!');
    // pause
    console.log('paused');
    dispatcher.pause();
    // resume
    setTimeout(() => {
      console.log('resumed');
      dispatcher.resume();
    }, 5_000);

    // Set volume
    dispatcher.setVolume(0.5);
    console.log('50% volume');
  });

  dispatcher.on('finish', () => {
    console.log('audio has finished playing!');
  });
  dispatcher.on('error', console.error);
  // Leave voice
  setTimeout(() => {
    console.log('disconnected');
    connection.disconnect();
  }, 30_000);
});

client.login('token');
