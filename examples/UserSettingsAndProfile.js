'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // --- Read-only profile & friend-invite checks ---
  const burstCredits = await client.user.fetchBurstCredit();
  console.log('Super Reaction burst credits:', burstCredits);

  const friendInvites = await client.user.getAllFriendInvites();
  console.log('Active friend invites:', friendInvites.size);

  // --- User Notes (UserNoteManager) ---
  const note = await client.notes.fetch('user_id');
  console.log('Existing note:', note);

  // --- Account & Profile edits (uncomment to run) ---
  // await client.user.setGlobalName('My Display Name');
  // await client.user.setAboutMe('Hello from discord.js-selfbot!');
  // await client.user.setPronouns('they/them');
  // await client.user.setAccentColor('#5865F2');
  // await client.user.setHypeSquad('HOUSE_BRILLIANCE'); // HOUSE_BRAVERY | HOUSE_BRILLIANCE | HOUSE_BALANCE | 0 (LEAVE)

  // Create a friend invite (default maxAge: 604800, maxUses: 1)
  // const invite = await client.user.createFriendInvite();
  // console.log('Created friend invite:', invite.url);
  // await client.user.revokeAllFriendInvites();

  // --- Client Settings (ClientUserSettingManager) ---
  // await client.settings.setTheme('dark'); // 'dark' | 'light'
  // await client.settings.toggleCompactMode();
  // await client.settings.setCustomStatus({
  //   text: 'Coding...',
  //   status: 'online', // 'online' | 'idle' | 'dnd' | 'invisible' | null
  //   emoji: '💻',
  //   expires: Date.now() + 3600_000, // optional timestamp in ms
  // });
  // await client.settings.addRestrictedGuild('guild_id');
  // await client.settings.removeRestrictedGuild('guild_id');

  // --- Update user note ---
  // await client.notes.updateNote('user_id', 'My updated note');
});

client.login('token');
