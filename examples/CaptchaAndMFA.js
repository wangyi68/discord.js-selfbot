'use strict';

const { Client } = require('../src/index');

const client = new Client({
  // Maximum number of captcha solve retries per request
  captchaRetryLimit: 3,

  // Called automatically when Discord responds with captcha-required / incorrect-captcha.
  // Replace the stub below with your captcha solving provider (e.g. CapSolver, 2Captcha, etc.).
  // Check `captcha.captcha_service` because Discord may return 'hcaptcha' or 'turnstile'.
  captchaSolver: async (captcha, userAgent) => {
    console.log('Captcha required:', {
      service: captcha.captcha_service, // 'hcaptcha' | 'turnstile'
      sitekey: captcha.captcha_sitekey,
      rqdata: captcha.captcha_rqdata,
      rqtoken: captcha.captcha_rqtoken,
      sessionId: captcha.captcha_session_id,
      userAgent,
    });

    if (captcha.captcha_service === 'turnstile') {
      // Solve Cloudflare Turnstile using `captcha.captcha_sitekey` and return the token string
    }

    // Solve hCaptcha using `captcha.captcha_sitekey` (and `captcha.captcha_rqdata`) and return the token string
    throw new Error('Replace captchaSolver with your provider implementation.');
  },

  // Optional: TOTP secret for automatic 2FA handling when Discord asks for MFA ('totp')
  TOTPKey: 'YOUR_BASE32_TOTP_SECRET',

  // Optional: Account password for MFA methods that accept 'password'
  // password: 'YOUR_ACCOUNT_PASSWORD',

  // Optional: Custom MFA handler for other methods ('backup', 'sms', 'webauthn', 'totp', 'password')
  mfaHandler: async mfaData => {
    console.log('MFA required. Available methods:', mfaData.methods);

    // Return { mfa_type, data } or null to cancel
    // Example for backup code:
    // return { mfa_type: 'backup', data: 'XXXX-XXXX' };
    return null;
  },
});

client.on('ready', () => {
  console.log(`${client.user.username} is ready!`);
});

client.login('token');
