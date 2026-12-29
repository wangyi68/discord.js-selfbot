'use strict';

const { Client } = require('../src/index');

const client = new Client();

client.on('ready', async () => {
  console.log(`${client.user.username} is ready!`);

  // --- Sessions (SessionManager) ---
  const sessions = await client.sessions.fetch();
  console.log(`Active sessions: ${sessions.size}`);
  console.log('Current session:', client.sessions.currentSession);

  // Caution: logs out a single session or all cached sessions (chunked in batches of 64).
  // const otherSession = sessions.find(s => s.id !== client.sessions.currentSession?.id);
  // if (otherSession) await otherSession.logout();
  // await client.sessions.logoutAllDevices();

  // --- Billing (BillingManager) ---
  const paymentSources = await client.billing.fetchPaymentSources();
  console.log('Payment sources:', paymentSources.size);

  const boosts = await client.billing.fetchGuildBoosts();
  console.log('Guild boosts:', boosts.size);

  const subscriptions = await client.billing.fetchCurrentSubscription();
  console.log('Current subscriptions:', subscriptions.size);

  // Caution: cancels the specified subscription on the account!
  // Pass expectedInvoicePrice / expectedRenewalPrice in the smallest currency unit (e.g. cents) if non-zero.
  // await client.billing.cancelSubscription('subscription_id', { currency: 'usd' });

  // --- Gift / Nitro redeem ---
  // Caution: attempts to redeem a real gift code on the account.
  // Accepts a full URL (discord.gift/<code>, discord.com/gifts/<code>) or a raw 16–25 char alphanumeric code.
  // await client.redeemNitro('https://discord.gift/<code>', 'channel_id');
  // await client.redeemNitro('<code>', 'channel_id');
});

client.login('token');
