'use strict';

const { Client, MessageAttachment } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = client.channels.cache.get('channel_id');
  if (!channel) return;

  // Important: Use a `MessageAttachment` instance so `duration_secs` and `waveform` are preserved.
  // Passing a plain `{ attachment, name, duration_secs }` FileOptions object drops `duration_secs`
  // because `MessagePayload.resolveFile` reads `fileLike.duration` (mapped by `MessageAttachment`).
  const attachment = new MessageAttachment(
    './test.ogg', // Path to an Ogg/Opus audio file
    'voice-message.ogg', // Filename must end in .ogg
    {
      waveform: 'AAAAAAAAAAAA', // Base64-encoded sampled waveform byte array
      duration_secs: 5, // Duration in seconds
    },
  );

  await channel.send({
    files: [attachment],
    flags: 'IS_VOICE_MESSAGE',
  });
});

client.login('token');
