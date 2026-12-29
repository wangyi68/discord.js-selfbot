'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = await client.channels.fetch('text_channel_id');
  if (!channel?.messages) return;

  const message = await channel.messages.fetch('message_id');

  // 1. Click a button by its customId
  // Note: Only clicking by customId is currently supported.
  const buttonResponse = await message.clickButton('button_custom_id');
  console.log('Button response:', buttonResponse);

  // 2. Select option(s) from a select menu by customId (or row index 0-4)
  // Supports STRING_SELECT, USER_SELECT, ROLE_SELECT, MENTIONABLE_SELECT, CHANNEL_SELECT.
  const selectResponse = await message.selectMenu('select_custom_id', ['option_value']);
  console.log('Select menu response:', selectResponse);
});

// 3. Handle and submit a Modal when triggered by a slash command, button, or select menu
client.on('interactionModalCreate', async modal => {
  console.log('Modal received:', modal.title, 'Custom ID:', modal.customId);

  // Fill text input components inside the modal
  if (modal.components[0]?.components[0]) {
    modal.components[0].components[0].setValue('Hello from selfbot!');
  }

  // Submit the modal
  await modal.reply();
  console.log('Modal submitted.');
});

client.login('token');
