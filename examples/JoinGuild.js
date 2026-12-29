'use strict';

// Joining guilds via invite links is frequently gated by Discord CAPTCHA (hCaptcha or Cloudflare Turnstile).
// Configure `captchaSolver` if your account encounters captcha challenges — see `examples/CaptchaAndMFA.js`.

const { Client } = require('../src/index');

const client = new Client({
  captchaRetryLimit: 3,
  captchaSolver: async (captcha, userAgent) => {
    console.log('Captcha challenge received:', {
      service: captcha.captcha_service, // 'hcaptcha' | 'turnstile'
      sitekey: captcha.captcha_sitekey,
      userAgent,
    });
    throw new Error('Provide your captcha solver implementation (see examples/CaptchaAndMFA.js).');
  },
});

client.on('ready', async () => {
  console.log('Ready!', client.user.tag);

  // Accepts an invite code or full https://discord.gg/... URL.
  // Note: `bypassVerify` submits the first rule-screening field (`form_fields[0]`).
  await client.acceptInvite('https://discord.gg/mdmc', {
    bypassOnboarding: true,
    bypassVerify: true,
  });
});

client.login('token');
