'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', () => {
  console.log(`${client.user.username} is ready!`);
});

client.on('messageCreate', async message => {
  if (message.author.id === client.user.id) return;
  if (message.content === 'ping') {
    await message.reply('pong');
  }
});

client.login('token');
