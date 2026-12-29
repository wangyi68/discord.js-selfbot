'use strict';

// Discord Social SDK OAuth2 RPC example (uses an OAuth2 Bearer token, no user account token required).
// Requires an application with the PUBLIC_OAUTH2_CLIENT flag enabled.

const { OAuth2RPCClient, RichPresence, SpotifyRPC } = require('../src/index');

const CLIENT_ID = 'your_application_id';
const REDIRECT_URI = 'http://127.0.0.1:8080/callback';

async function main() {
  // 1. Generate PKCE authorization URL (web)
  const webAuth = OAuth2RPCClient.createAuthorizationURL({
    clientId: CLIENT_ID,
    redirectUri: REDIRECT_URI,
    scopes: ['openid', 'sdk.social_layer_presence'],
    platform: 'web',
  });
  console.log('Open this URL (web):', webAuth.url);
  console.log('Keep secret codeVerifier for exchange:', webAuth.codeVerifier);

  // Also supported: Android deep-link PKCE authorization URL
  const androidAuth = OAuth2RPCClient.createAuthorizationURL({
    clientId: CLIENT_ID,
    redirectUri: `discord-${CLIENT_ID}:/authorize/callback`,
    platform: 'android',
  });
  console.log('Android deep-link URL:', androidAuth.url);

  // 2. Exchange the returned authorization code for tokens
  const authCode = process.env.DISCORD_OAUTH_CODE;
  if (!authCode) {
    console.log('Set DISCORD_OAUTH_CODE to run the full token exchange and RPC connection flow.');
    return;
  }

  let tokens = await OAuth2RPCClient.exchangeCode({
    clientId: CLIENT_ID,
    code: authCode,
    codeVerifier: webAuth.codeVerifier,
    redirectUri: REDIRECT_URI,
  });

  // 3. Example: refresh token when expired
  if (process.env.REFRESH_DEMO === '1') {
    tokens = await OAuth2RPCClient.refreshToken({
      clientId: CLIENT_ID,
      refreshToken: tokens.refresh_token,
      tokenType: tokens.token_type,
      accessToken: tokens.access_token,
    });
  }

  // 4. Create the Social SDK OAuth2 RPC client and connect
  const rpc = new OAuth2RPCClient({
    clientId: CLIENT_ID,
    tokenType: tokens.token_type,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
  });

  rpc.on('error', console.error);

  await rpc.connect();
  const user = await rpc.fetchUser();
  console.log('Connected as:', user.username);

  // 5. Resolve external images (up to 2 URLs per call)
  const externalAssets = await rpc.getExternalAssets(
    CLIENT_ID,
    'https://assets.ppy.sh/beatmaps/1550633/covers/list.jpg',
  );

  // 6. Standalone RichPresence and SpotifyRPC (no Client instance needed)
  const presence = new RichPresence()
    .setApplicationId(CLIENT_ID)
    .setType('PLAYING')
    .setName('osu!')
    .setDetails('MariannE - Yooh')
    .setState('Arcade Game')
    .setStartTimestamp(Date.now())
    .setAssetsLargeImage(externalAssets[0]?.external_asset_path)
    .setAssetsLargeText('Playing via Social SDK');

  const spotify = new SpotifyRPC()
    .setAssetsLargeImage('spotify:ab67616d00001e02768629f8bc5b39b68797d1bb')
    .setAssetsLargeText('未来茶屋 (vol.1)')
    .setState('Yunomi; Kizuna AI')
    .setDetails('ロボットハート')
    .setStartTimestamp(Date.now())
    .setEndTimestamp(Date.now() + 1_000 * (2 * 60 + 56))
    .setSongId('667eE4CFfNtJloC6Lvmgrx')
    .setAlbumId('6AAmvxoPoDbJAwbatKwMb9')
    .setArtistIds('2j00CVYTPx6q9ANbmB2keb', '2nKGmC5Mc13ct02xAY8ccS');

  rpc.setPresence({
    status: 'online',
    activities: [presence, spotify],
  });

  // 7. Clean up on exit
  setTimeout(() => {
    rpc.destroy();
    console.log('Disconnected OAuth2 RPC client.');
  }, 30_000);
}

main().catch(console.error);
