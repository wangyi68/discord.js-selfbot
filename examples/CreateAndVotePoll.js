'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  const channel = client.channels.cache.get('channel_id');
  if (!channel) return;

  const message = await channel.send({
    poll: {
      question: {
        text: 'What is your favorite color?',
      },
      answers: [
        { text: 'Red', emoji: '🍎' },
        { text: 'Green', emoji: '🥗' },
        { text: 'Blue', emoji: '💙' },
        { text: 'Yellow', emoji: '🟡' },
      ],
      duration: 8, // Duration in hours
      allowMultiselect: true,
    },
  });

  console.log(message.poll);

  // Vote for multiple answer IDs (1-indexed)
  await message.vote(1, 3);

  // Fetch voters for answer #1:
  // const voters = await message.poll.answers.get(1).fetchVoters();

  // Remove all votes:
  // await message.vote();

  // End the poll early (must be the poll author):
  // await message.poll.end();
});

client.on('messagePollVoteAdd', (answer, userId) => {
  console.log(`User ${userId} voted for answer ${answer.id}`);
});

client.on('messagePollVoteRemove', (answer, userId) => {
  console.log(`User ${userId} removed their vote for answer ${answer.id}`);
});

client.on('messageUpdate', (_oldMessage, newMessage) => {
  if (!newMessage.poll) return;

  console.log('Poll was updated', newMessage.poll);
});

client.login('token');
