'use strict';

// Note: WebEmbed relies on an external OpenGraph redirect/meta proxy (`https://webembed-sb.onrender.com/embed?`).
// Caveats:
// - Subject to external host availability and Render free-tier cold starts.
// - Only renders on Discord Web/Desktop without custom themes blocking link previews.
// - Max 350-character description; no footer/fields/timestamp/author icon; choose either setImage() or setThumbnail().

const { Client, WebEmbed } = require('../src/index');

const client = new Client();

client.on('ready', () => {
  console.log(`${client.user.username} is ready!`);
});

client.on('messageCreate', async message => {
  if (message.content === 'embed_hidden_url') {
    const embed = new WebEmbed()
      .setAuthor({ name: 'hello', url: 'https://google.com' })
      .setColor('RED')
      .setDescription('description uh')
      .setProvider({ name: 'provider', url: 'https://google.com' })
      .setTitle('This is Title')
      .setURL('https://google.com')
      .setImage('https://i.ytimg.com/vi/iBP8HambzpY/maxresdefault.jpg')
      .setRedirect('https://www.youtube.com/watch?v=iBP8HambzpY')
      .setVideo('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4');

    await message.channel.send({
      content: `Hello world ${WebEmbed.hiddenEmbed}${embed}`,
    });
  }

  if (message.content === 'embed') {
    const embed = new WebEmbed()
      .setAuthor({ name: 'hello', url: 'https://google.com' })
      .setColor('RED')
      .setDescription('description uh')
      .setProvider({ name: 'provider', url: 'https://google.com' })
      .setTitle('This is Title')
      .setURL('https://google.com')
      .setImage('https://i.ytimg.com/vi/iBP8HambzpY/maxresdefault.jpg')
      .setRedirect('https://www.youtube.com/watch?v=iBP8HambzpY')
      .setVideo('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4');

    await message.channel.send({
      content: `${embed}`,
    });
  }
});

client.login('token');
