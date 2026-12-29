'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // --- Sessions (SessionManager) ---
  const sessions = await client.sessions.fetch();
  console.log(`Active sessions: ${sessions.size}`);
  console.log('Current session:', client.sessions.currentSession);

  // Caution: logs out all other/remote sessions!
  // await client.sessions.logoutAllDevices();

  // --- Billing (BillingManager) ---
  const paymentSources = await client.billing.fetchPaymentSources();
  console.log('Payment sources:', paymentSources.size);

  const boosts = await client.billing.fetchGuildBoosts();
  console.log('Guild boosts:', boosts.size);

  const subscriptions = await client.billing.fetchCurrentSubscription();
  console.log('Current subscriptions:', subscriptions.size);

  // Caution: cancels the specified subscription on the account!
  // await client.billing.cancelSubscription('subscription_id', { currency: 'usd' });

  // --- Gift / Nitro redeem ---
  // Caution: attempts to redeem a real gift code on the account.
  // await client.redeemNitro('https://discord.gift/<code>', 'channel_id');
});

client.login('token');
