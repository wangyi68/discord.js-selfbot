'use strict';

const { Client, LabelComponent } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = await client.channels.fetch('text_channel_id');
  if (!channel?.messages) return;

  const message = await channel.messages.fetch('message_id');

  // 1. Click a button by its customId (works for ActionRow and nested Components V2 layouts)
  const buttonResponse = await message.clickButton('button_custom_id');
  console.log('Button response:', buttonResponse);

  // 2. Select option(s) from a select menu by customId (including customIds with digits like 'role_1') or row index 0-4
  // Supports STRING_SELECT, USER_SELECT, ROLE_SELECT, MENTIONABLE_SELECT, CHANNEL_SELECT.
  const selectResponse = await message.selectMenu('select_custom_id', ['option_value']);
  console.log('Select menu response:', selectResponse);
});

// 3. Handle and submit a Modal when triggered by a slash command, button, or select menu
client.on('interactionModalCreate', async modal => {
  console.log('Modal received:', modal.title, 'Custom ID:', modal.customId);

  for (const topLevel of modal.components) {
    // Legacy Modal V1: Modal > MessageActionRow > TextInputComponent
    if (topLevel.components?.[0]?.setValue) {
      topLevel.components[0].setValue('Hello from selfbot!');
    } else if (topLevel instanceof LabelComponent && typeof topLevel.component?.setValue === 'function') {
      // Modern Modal V2: Modal > LabelComponent > InputComponent
      topLevel.component.setValue('Hello from selfbot!');
    }
  }

  // Submit the modal
  await modal.reply();
  console.log('Modal submitted.');
});

client.login('token');
