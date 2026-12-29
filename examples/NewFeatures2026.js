'use strict';

// Showcase of 2025–2026 Discord API features in @wangyi209/discord.js-selfbot.

const fs = require('fs');
const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // 1. User#fetchProfile() -> UserProfile (GET /users/:id/profile)
  const user = await client.users.fetch('user_id');
  const profile = await user.fetchProfile({
    guild: 'guild_id', // optional GuildResolvable for guild member profile data
    withMutualGuilds: true,
    withMutualFriends: true,
    withMutualFriendsCount: true,
  });
  console.log('Profile bio:', profile.userProfile?.bio);
  console.log('Nitro type:', profile.premiumType);
  console.log('Mutual friends:', profile.mutualFriendsCount);

  // 2. GuildMemberManager#search() structured POST /guilds/:id/members-search
  const guild = client.guilds.cache.get('guild_id');
  if (guild) {
    const members = await guild.members.search({
      query: 'alice',
      limit: 10,
      andQuery: {
        role_ids: { and_query: ['role_id'] },
      },
      sort: 1, // Numeric sort order for POST /guilds/:id/members-search
    });
    console.log(`Found ${members.size} matching member(s)`);
  }

  // 3. VoiceChannel#setStatus()
  const voiceChannel = client.channels.cache.get('voice_channel_id');
  if (voiceChannel?.isVoice()) {
    await voiceChannel.setStatus('Studying / chill music');
    console.log('Updated voice channel status:', voiceChannel.status);
  }

  // 4. GuildInviteManager#create({ flags, targetUsersFile }) & Invite target-users methods
  if (guild) {
    const csvBuffer = fs.readFileSync('./target_users.csv'); // CSV with user IDs
    const invite = await guild.invites.create('channel_id', {
      maxAge: 3600,
      flags: ['IS_GUEST_INVITE'],
      targetUsersFile: csvBuffer,
    });
    console.log('Created invite:', invite.url);

    await invite.bulkAddTargetUsers(['user_id_1', 'user_id_2']);
    await invite.bulkRemoveTargetUsers(['user_id_2']);
    const targetUsers = await invite.fetchTargetUsers();
    const jobStatus = await invite.fetchTargetUsersJobStatus();
    console.log('Target users:', targetUsers, 'Job status:', jobStatus);
  }

  // 5. DMChannel#stopRinging() / GroupDMChannel#stopRinging()
  const dmChannel = client.channels.cache.get('dm_channel_id');
  if (dmChannel?.type === 'DM' || dmChannel?.type === 'GROUP_DM') {
    await dmChannel.stopRinging();
    console.log('Stopped ringing in call.');
  }

  // 6. MessageManager#fetchPinned() (uses GET /channels/:id/messages/pins, up to 50 items)
  const textChannel = client.channels.cache.get('text_channel_id');
  if (textChannel?.messages) {
    const pinned = await textChannel.messages.fetchPinned();
    console.log(`Fetched ${pinned.size} pinned message(s)`);
  }

  // 7. BillingManager#cancelSubscription()
  // Caution: cancels the specified subscription on the account. Pass matching expectedInvoicePrice /
  // expectedRenewalPrice (in smallest currency unit) when Discord requires non-zero price confirmation.
  // await client.billing.cancelSubscription('subscription_id', { currency: 'usd' });
});

client.login('token');
