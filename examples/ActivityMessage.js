'use strict';

const { Client } = require('../src/index');
const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);
  const channel = client.channels.cache.get('id');
  if (!channel) return;
  // Note: `partyId` must match an active Spotify/game session in your current presence.
  await channel.send({
    activity: {
      type: 3, // MessageActivityType.Listen
      partyId: `spotify:${client.user.id}`,
    },
  });
});

client.login('token');
