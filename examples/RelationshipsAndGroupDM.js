'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // --- Relationships (RelationshipManager) ---
  // Note: sendFriendRequest, addFriend, addBlocked, and deleteRelationship are currently
  // disabled in src/managers/RelationshipManager.js ("Risky action, not finished yet.").
  // Reading relationships/caches and setNickname() are available.
  await client.relationships.fetch();
  console.log('Friends:', client.relationships.friendCache.size);
  console.log('Blocked:', client.relationships.blockedCache.size);
  console.log('Incoming requests:', client.relationships.incomingCache.size);
  console.log('Outgoing requests:', client.relationships.outgoingCache.size);

  // Uncomment to set a friend's nickname:
  // await client.relationships.setNickname('friend_user_id', 'Bestie');

  // --- Group DM (requires 2 to 9 friends) ---
  // const groupDM = await client.channels.createGroupDM(['friend_id_1', 'friend_id_2']);
  // await groupDM.setName('Squad');
  // console.log('Created Group DM:', groupDM.id);

  // --- DM Message Requests & Call controls ---
  // const dm = await client.channels.fetch('dm_channel_id');
  // if (dm?.type === 'DM') {
  //   await dm.acceptMessageRequest();
  //   await dm.ring();
  //   await dm.stopRinging();
  // }
});

client.login('token');
