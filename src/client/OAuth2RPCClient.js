'use strict';

const { Buffer } = require('node:buffer');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const EventEmitter = require('node:events');
const { setInterval, setTimeout, clearInterval, clearTimeout } = require('node:timers');
const { fetch } = require('undici');
const WebSocket = require('ws');
const GatewayCapabilities = require('../util/GatewayCapabilities');
const Intents = require('../util/Intents');

/**
 * Gateway opcodes relevant to the Social SDK OAuth2 RPC transport.
 * @type {Object}
 * @private
 */
const GatewayOp = {
  DISPATCH: 0,
  HEARTBEAT: 1,
  IDENTIFY: 2,
  PRESENCE_UPDATE: 3,
  VOICE_STATE_UPDATE: 4,
  RESUME: 6,
  RECONNECT: 7,
  REQUEST_GUILD_MEMBERS: 8,
  INVALID_SESSION: 9,
  HELLO: 10,
  HEARTBEAT_ACK: 11,
};

/**
 * Close codes after which the session cannot be resumed.
 * @type {ReadonlySet<number>}
 * @private
 */
const NON_RESUMABLE_CLOSE_CODES = new Set([
  4004, // Authentication failed
  4010, // Invalid shard
  4011, // Sharding required
  4012, // Invalid API version
  4013, // Invalid intents
  4014, // Disallowed intents
]);

/**
 * Default configuration constants for the Discord Social SDK OAuth2 RPC client.
 * @typedef {Object} OAuth2RPCDefaults
 * @property {string} API_BASE Base URL for the Social SDK REST API (`https://gaming-sdk.com/api`)
 * @property {string} GATEWAY_URL Base URL for the Social SDK Gateway (`wss://gateway.gaming-sdk.com`)
 * @property {number} GATEWAY_VERSION Gateway protocol version (`9`)
 * @property {string} USER_AGENT Default embedded User-Agent header
 * @property {Object} SUPER_PROPERTIES Default embedded super properties object
 * @property {string[]} SCOPES Default OAuth2 scopes (`['openid', 'sdk.social_layer_presence']`)
 * @property {number} HELLO_TIMEOUT_MS Default timeout waiting for HELLO opcode (20000ms)
 */

/**
 * OAuth2 token response returned by Discord's `/oauth2/token` endpoint.
 * @typedef {Object} OAuth2TokenResponse
 * @property {string} token_type Token type (typically `'Bearer'`)
 * @property {string} access_token OAuth2 access token
 * @property {number} expires_in Token lifetime in seconds
 * @property {string} refresh_token Refresh token used to obtain a new access token
 * @property {string} scope Space-separated list of granted scopes
 * @property {string} [id_token] OpenID Connect ID token when `openid` scope is requested
 */

/**
 * Options for generating a PKCE OAuth2 authorization URL.
 * @typedef {Object} OAuth2AuthorizationURLOptions
 * @property {Snowflake} clientId Discord application ID (must have `PUBLIC_OAUTH2_CLIENT` enabled)
 * @property {string} redirectUri Registered redirect URI (e.g. `http://127.0.0.1:PORT/callback` or `discord-<id>:/authorize/callback`)
 * @property {string[]|string} [scopes=['openid', 'sdk.social_layer_presence']] OAuth2 scopes to request
 * @property {string} [state] Custom CSRF state parameter (defaults to a random UUID)
 * @property {'web'|'android'} [platform='web'] Target platform (`'android'` uses the `discord://action/oauth2/authorize` deep link)
 */

/**
 * Result returned by {@link OAuth2RPCClient.createAuthorizationURL}.
 * @typedef {Object} OAuth2AuthorizationURLResult
 * @property {string} url The complete authorization URL to open
 * @property {string} state The CSRF state value
 * @property {string} codeVerifier The generated PKCE code verifier (keep secret for token exchange)
 * @property {string} codeChallenge The SHA-256 base64url PKCE code challenge embedded in `url`
 */

/**
 * Options for exchanging an OAuth2 authorization code for a token.
 * @typedef {Object} OAuth2ExchangeCodeOptions
 * @property {Snowflake} clientId Discord application ID
 * @property {string} code Authorization code returned to the redirect URI
 * @property {string} codeVerifier PKCE code verifier generated alongside the authorization URL
 * @property {string} redirectUri Redirect URI used in the original authorization request
 * @property {string} [apiBase='https://gaming-sdk.com/api'] Override API base URL
 */

/**
 * Options for refreshing an OAuth2 token.
 * @typedef {Object} OAuth2RefreshTokenOptions
 * @property {Snowflake} clientId Discord application ID
 * @property {string} refreshToken The refresh token to exchange
 * @property {string} [tokenType='Bearer'] Token type for the Authorization header
 * @property {string} [accessToken] Optional current access token for the Authorization header
 * @property {string} [apiBase='https://gaming-sdk.com/api'] Override API base URL
 */

/**
 * Caller-persisted Gateway session state used to resume a connection.
 * @typedef {Object} OAuth2RPCSessionState
 * @property {string} sessionId Session ID from the `READY` event
 * @property {string} resumeGatewayUrl Gateway resume URL from the `READY` event
 * @property {number} seq Last received dispatch sequence number
 */

/**
 * Options for constructing an {@link OAuth2RPCClient}.
 * @typedef {Object} OAuth2RPCClientOptions
 * @property {string} [token] Full Authorization header value (e.g. `'Bearer <access_token>'`)
 * @property {string} [tokenType='Bearer'] Token type used when constructing `token` from `accessToken`
 * @property {string} [accessToken] Raw OAuth2 access token
 * @property {string} [refreshToken] Optional OAuth2 refresh token
 * @property {Snowflake} [clientId] Discord application ID
 * @property {string} [gatewayUrl='wss://gateway.gaming-sdk.com'] Override Gateway WebSocket URL
 * @property {string} [apiBase='https://gaming-sdk.com/api'] Override REST API base URL
 * @property {number} [version=9] Gateway protocol version
 * @property {OAuth2RPCSessionState} [session] Session state to resume on the next `connect()`
 * @property {BitFieldResolvable} [capabilities] Gateway capabilities bitfield (defaults to SDK defaults)
 * @property {BitFieldResolvable} [intents] Gateway intents bitfield (defaults to SDK defaults)
 * @property {number} [helloTimeoutMs=20000] Timeout in milliseconds while waiting for `HELLO`
 * @property {Object} [superProperties] Custom `X-Super-Properties` payload
 * @property {string} [userAgent] Custom `User-Agent` header
 */

/**
 * Options for {@link OAuth2RPCClient#connect}.
 * @typedef {Object} OAuth2RPCConnectOptions
 * @property {string} [token] Override Authorization token for this connection
 * @property {OAuth2RPCSessionState} [session] Override session state to resume
 * @property {string} [gatewayUrl] Override Gateway WebSocket URL
 * @property {number} [version] Override Gateway protocol version
 * @property {BitFieldResolvable} [capabilities] Override Gateway capabilities bitfield
 * @property {BitFieldResolvable} [intents] Override Gateway intents bitfield
 * @property {Object} [properties] Override IDENTIFY `properties` payload
 * @property {Object} [wsHeaders] Extra headers for the WebSocket upgrade request
 * @property {number} [helloTimeoutMs] Timeout in milliseconds while waiting for `HELLO`
 * @property {AbortSignal} [signal] AbortSignal to cancel the connection attempt
 */

/**
 * Options for {@link OAuth2RPCClient#setPresence}.
 * @typedef {Object} OAuth2RPCPresenceOptions
 * @property {Array<RichPresence|SpotifyRPC|CustomStatus|Object>} [activities=[]] Activities to display
 * @property {string} [status='online'] Status (`'online'`, `'idle'`, `'dnd'`, `'invisible'`, `'offline'`)
 * @property {boolean} [afk=false] Whether the user is AFK
 * @property {number|string} [since=0] Timestamp since the user went idle
 */

/**
 * Lightweight Discord Social SDK OAuth2 RPC client.
 * Connects directly to Discord's `gaming-sdk.com` API & Gateway using an OAuth2 Bearer token
 * (no user account token required) to manage presences, Rich Presence, Spotify RPC, and Custom Status.
 * @extends {EventEmitter}
 */
class OAuth2RPCClient extends EventEmitter {
  /**
   * Default configuration constants for the Social SDK OAuth2 RPC endpoints.
   * @type {OAuth2RPCDefaults}
   * @readonly
   */
  static DEFAULTS = Object.freeze({
    API_BASE: 'https://gaming-sdk.com/api',
    GATEWAY_URL: 'wss://gateway.gaming-sdk.com',
    GATEWAY_VERSION: 9,
    USER_AGENT: 'Discord Embedded/1.9.15780',
    SUPER_PROPERTIES: Object.freeze({
      browser: 'Discord Embedded',
      browser_user_agent: 'Discord Embedded/1.9.15780',
      browser_version: '1.9.15780',
      client_build_number: 15780,
      client_version: '1.9.15780',
      design_id: 0,
      device: 'console',
      native_build_number: 15780,
      os: 'Android',
      release_channel: 'unknown',
    }),
    SCOPES: Object.freeze(['openid', 'sdk.social_layer_presence']),
    HELLO_TIMEOUT_MS: 20_000,
  });

  /**
   * @param {OAuth2RPCClientOptions} [options={}] Configuration options for the client
   */
  constructor(options = {}) {
    super();

    /**
     * Discord application ID associated with this client.
     * @type {?Snowflake}
     */
    this.clientId = options.clientId ?? null;

    /**
     * Token type used when formatting the Authorization header.
     * @type {string}
     */
    this.tokenType = options.tokenType ?? 'Bearer';

    /**
     * Raw OAuth2 access token, if provided.
     * @type {?string}
     */
    this.accessToken = options.accessToken ?? null;

    /**
     * OAuth2 refresh token, if provided.
     * @type {?string}
     */
    this.refreshTokenValue = options.refreshToken ?? null;

    /**
     * Full Authorization header value (e.g. `'Bearer <access_token>'`).
     * @type {string}
     */
    this.token = options.token ?? (this.accessToken ? `${this.tokenType} ${this.accessToken}` : '');

    /**
     * Base URL for the Social SDK REST API.
     * @type {string}
     */
    this.apiBase = options.apiBase ?? OAuth2RPCClient.DEFAULTS.API_BASE;

    /**
     * Base URL for the Social SDK Gateway WebSocket.
     * @type {string}
     */
    this.gatewayUrl = options.gatewayUrl ?? OAuth2RPCClient.DEFAULTS.GATEWAY_URL;

    /**
     * Gateway protocol version.
     * @type {number}
     */
    this.version = options.version ?? OAuth2RPCClient.DEFAULTS.GATEWAY_VERSION;

    /**
     * Timeout in milliseconds waiting for the Gateway `HELLO` packet.
     * @type {number}
     */
    this.helloTimeoutMs = options.helloTimeoutMs ?? OAuth2RPCClient.DEFAULTS.HELLO_TIMEOUT_MS;

    /**
     * Default Gateway capabilities bitfield override.
     * @type {?BitFieldResolvable}
     */
    this.capabilities = options.capabilities ?? null;

    /**
     * Default Gateway intents bitfield override.
     * @type {?BitFieldResolvable}
     */
    this.intents = options.intents ?? null;

    /**
     * Embedded client `X-Super-Properties` payload.
     * @type {Object}
     */
    this.superProperties = options.superProperties ?? { ...OAuth2RPCClient.DEFAULTS.SUPER_PROPERTIES };

    /**
     * Embedded client `User-Agent` header.
     * @type {string}
     */
    this.userAgent = options.userAgent ?? OAuth2RPCClient.DEFAULTS.USER_AGENT;

    /**
     * The authenticated user object received from the `READY` event or `fetchUser()`.
     * @type {?Object}
     */
    this.user = null;

    /**
     * Active WebSocket instance.
     * @type {?WebSocket}
     * @private
     */
    this.ws = null;

    /**
     * Heartbeat interval timer.
     * @type {?Timeout}
     * @private
     */
    this.heartbeatTimer = null;

    /**
     * Initial jittered heartbeat timeout timer.
     * @type {?Timeout}
     * @private
     */
    this.firstHeartbeatTimer = null;

    /**
     * Timeout waiting for `HELLO`.
     * @type {?Timeout}
     * @private
     */
    this.helloTimer = null;

    /**
     * Whether the last heartbeat was acknowledged.
     * @type {boolean}
     * @private
     */
    this.lastAck = true;

    /**
     * Timestamp of the most recent outbound heartbeat.
     * @type {number}
     * @private
     */
    this.lastHeartbeatAt = 0;

    /**
     * Most recent heartbeat round-trip latency in milliseconds (`-1` before first ACK).
     * @type {number}
     * @private
     */
    this.ping = -1;

    /**
     * Current Gateway session state for resuming.
     * @type {?OAuth2RPCSessionState}
     * @private
     */
    this.session = options.session ? { ...options.session } : null;

    /**
     * Last received dispatch sequence number.
     * @type {number}
     * @private
     */
    this.liveSeq = options.session?.seq ?? 0;

    /**
     * Guard against double-handling close events.
     * @type {boolean}
     * @private
     */
    this.closed = false;
  }

  /**
   * Latency in milliseconds of the most recent heartbeat round-trip, or `-1` before the first ACK.
   * @type {number}
   * @readonly
   */
  get latency() {
    return this.ping;
  }

  /**
   * Current Gateway session ID, or `null` if not connected/ready.
   * @type {?string}
   * @readonly
   */
  get sessionId() {
    return this.session?.sessionId ?? null;
  }

  /**
   * Snapshot of the session state needed to resume later, or `null` if no session exists.
   * @returns {?OAuth2RPCSessionState}
   */
  getSession() {
    return this.session ? { ...this.session } : null;
  }

  /**
   * Build a PKCE OAuth2 authorization URL for either web or Android deep-link flows.
   * @param {OAuth2AuthorizationURLOptions} options Authorization URL options
   * @returns {OAuth2AuthorizationURLResult}
   */
  static createAuthorizationURL({
    clientId,
    redirectUri,
    scopes = OAuth2RPCClient.DEFAULTS.SCOPES,
    state = randomUUID(),
    platform = 'web',
  } = {}) {
    if (!clientId) throw new Error('clientId is required to create an authorization URL');
    if (!redirectUri) throw new Error('redirectUri is required to create an authorization URL');

    const scope = Array.isArray(scopes) ? scopes.join(' ') : String(scopes);
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');

    const baseUrl =
      platform === 'android' ? 'discord://action/oauth2/authorize' : 'https://discord.com/oauth2/authorize';
    const url = new URL(baseUrl);
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', scope);
    url.searchParams.set('code_challenge', codeChallenge);
    url.searchParams.set('code_method', 'S256');
    url.searchParams.set('state', state);
    if (platform === 'android') {
      url.searchParams.set('fromAppsFlyer', 'false');
    }

    return {
      url: url.toString(),
      state,
      codeVerifier,
      codeChallenge,
    };
  }

  /**
   * Exchange an OAuth2 authorization code for a Bearer token using PKCE.
   * @param {OAuth2ExchangeCodeOptions} options Token exchange options
   * @returns {Promise<OAuth2TokenResponse>}
   */
  static async exchangeCode({
    clientId,
    code,
    codeVerifier,
    redirectUri,
    apiBase = OAuth2RPCClient.DEFAULTS.API_BASE,
  } = {}) {
    if (!clientId || !code || !codeVerifier || !redirectUri) {
      throw new Error('clientId, code, codeVerifier, and redirectUri are all required');
    }

    const res = await fetch(`${apiBase}/oauth2/token`, {
      method: 'POST',
      headers: {
        'User-Agent': OAuth2RPCClient.DEFAULTS.USER_AGENT,
        'X-Super-Properties': OAuth2RPCClient._encodeSuperProperties(OAuth2RPCClient.DEFAULTS.SUPER_PROPERTIES),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri,
      }).toString(),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Token exchange failed: ${res.status} - ${text}`);
    }

    return res.json();
  }

  /**
   * Refresh an OAuth2 Bearer token using a refresh token.
   * @param {OAuth2RefreshTokenOptions} options Token refresh options
   * @returns {Promise<OAuth2TokenResponse>}
   */
  static async refreshToken({
    clientId,
    refreshToken,
    tokenType = 'Bearer',
    accessToken,
    apiBase = OAuth2RPCClient.DEFAULTS.API_BASE,
  } = {}) {
    if (!clientId || !refreshToken) {
      throw new Error('clientId and refreshToken are required');
    }

    const headers = {
      'User-Agent': OAuth2RPCClient.DEFAULTS.USER_AGENT,
      'X-Super-Properties': OAuth2RPCClient._encodeSuperProperties(OAuth2RPCClient.DEFAULTS.SUPER_PROPERTIES),
      'Content-Type': 'application/x-www-form-urlencoded',
    };
    if (accessToken) {
      headers.Authorization = `${tokenType} ${accessToken}`;
    }

    const res = await fetch(`${apiBase}/oauth2/token`, {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        client_id: clientId,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
    });

    if (!res.ok) {
      let json = null;
      const text = await res.text();
      try {
        json = JSON.parse(text);
      } catch {
        // Non-JSON error body
      }
      if (json?.error === 'invalid_client') {
        throw new Error('You must have the PUBLIC_OAUTH2_CLIENT application flag set.');
      }
      throw new Error(`Failed to refresh token: ${res.status} - ${json ? JSON.stringify(json) : text}`);
    }

    return res.json();
  }

  /**
   * Base64-encode a super properties payload.
   * @param {Object} properties Super properties object
   * @returns {string}
   * @private
   */
  static _encodeSuperProperties(properties) {
    return Buffer.from(JSON.stringify(properties), 'utf8').toString('base64');
  }

  /**
   * Build standard headers for Social SDK REST API requests.
   * @param {Object} [extra={}] Additional headers to merge
   * @returns {Object}
   * @private
   */
  _buildHeaders(extra = {}) {
    const headers = {
      'User-Agent': this.userAgent,
      'X-Super-Properties': OAuth2RPCClient._encodeSuperProperties(this.superProperties),
      ...extra,
    };
    if (this.token) {
      headers.Authorization = this.token;
    }
    return headers;
  }

  /**
   * Refresh this client instance's OAuth2 token and update `token`, `accessToken`, `tokenType`, and `refreshTokenValue`.
   * @param {Object} [overrides={}] Optional overrides for `clientId` or `refreshToken`
   * @returns {Promise<OAuth2TokenResponse>}
   */
  async refresh(overrides = {}) {
    const data = await OAuth2RPCClient.refreshToken({
      clientId: overrides.clientId ?? this.clientId,
      refreshToken: overrides.refreshToken ?? this.refreshTokenValue,
      tokenType: this.tokenType,
      accessToken: this.accessToken,
      apiBase: this.apiBase,
    });
    this.tokenType = data.token_type ?? this.tokenType;
    this.accessToken = data.access_token;
    this.refreshTokenValue = data.refresh_token ?? this.refreshTokenValue;
    this.token = `${this.tokenType} ${this.accessToken}`;
    return data;
  }

  /**
   * Fetch the authenticated user's profile from `GET /users/@me`.
   * @returns {Promise<Object>}
   */
  async fetchUser() {
    if (!this.token) throw new Error('An OAuth2 Bearer token is required to fetch user info');
    const res = await fetch(`${this.apiBase}/users/@me`, {
      method: 'GET',
      headers: this._buildHeaders(),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to fetch user info: ${res.status} - ${text}`);
    }
    const user = await res.json();
    this.user = user;
    return user;
  }

  /**
   * Resolve up to 2 external image URLs into Discord `external_asset_path` proxy paths for Rich Presence.
   * @param {Snowflake} applicationId Discord application ID
   * @param {...string} images 1 or 2 valid external image URLs
   * @returns {Promise<Array<{ url: string, external_asset_path: string }>>}
   */
  async getExternalAssets(applicationId, ...images) {
    if (!this.token) throw new Error('An OAuth2 Bearer token is required to fetch external assets');
    if (!/^[0-9]{17,19}$/.test(applicationId)) {
      throw new Error('Application id must be a Discord Snowflake');
    }
    if (images.length > 2) {
      throw new Error('RichPresence can only have up to 2 external images');
    }
    if (images.some(image => !URL.canParse(image))) {
      throw new Error('Each image must be a valid URL.');
    }

    const res = await fetch(`${this.apiBase}/applications/${applicationId}/external-assets`, {
      method: 'POST',
      headers: this._buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ urls: images }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Failed to fetch external assets: ${res.status} - ${text}`);
    }
    return res.json();
  }

  /**
   * Open a Gateway WebSocket connection. Resolves once `READY` or `RESUMED` is received.
   * @param {OAuth2RPCConnectOptions} [options={}] Connection options
   * @returns {Promise<void>}
   */
  connect(options = {}) {
    if (this.ws) {
      throw new Error('OAuth2RPCClient is already connected; call destroy() before reconnecting');
    }

    const token = options.token ?? this.token;
    if (!token) throw new Error('An OAuth2 Bearer token is required to connect to the Gateway');
    this.token = token;

    if (options.session) {
      this.session = { ...options.session };
      this.liveSeq = options.session.seq ?? 0;
    } else if (options.session === null) {
      this.session = null;
      this.liveSeq = 0;
    }

    this.closed = false;
    this.lastAck = true;

    const base = this.session?.resumeGatewayUrl ?? options.gatewayUrl ?? this.gatewayUrl;
    const version = options.version ?? this.version;
    const url = `${base}/?v=${version}&encoding=json`;

    const wsOptions = {
      handshakeTimeout: 30_000,
      headers: options.wsHeaders,
    };

    this._debug(`[gateway] connecting ${url}`);
    const ws = new WebSocket(url, wsOptions);
    this.ws = ws;

    return new Promise((resolve, reject) => {
      const helloTimeout = options.helloTimeoutMs ?? this.helloTimeoutMs;
      this.helloTimer = setTimeout(() => {
        this._debug('[gateway] HELLO timeout');
        this._forceClose(4009, 'HELLO timeout');
      }, helloTimeout).unref();

      const onAbort = () => {
        this._debug('[gateway] connect aborted');
        this._forceClose(1000, 'aborted');
        reject(new Error('connect aborted'));
      };

      if (options.signal) {
        if (options.signal.aborted) {
          onAbort();
          return;
        }
        options.signal.addEventListener('abort', onAbort, { once: true });
      }

      const settle = (ok, err) => {
        options.signal?.removeEventListener('abort', onAbort);
        this.removeListener('ready', onReady);
        this.removeListener('resumed', onResumed);
        this.removeListener('close', onClose);
        if (ok) resolve();
        else reject(err ?? new Error('gateway closed before ready'));
      };

      const onReady = () => settle(true);
      const onResumed = () => settle(true);
      const onClose = info => settle(false, info);

      this.once('ready', onReady);
      this.once('resumed', onResumed);
      this.once('close', onClose);

      ws.on('open', () => {
        this._debug('[gateway] open');
        /**
         * Emitted when the Gateway WebSocket connection opens.
         * @event OAuth2RPCClient#open
         */
        this.emit('open');
      });

      ws.on('message', (data, isBinary) => this._handleMessage(data, isBinary, options));

      ws.on('error', err => {
        this._debug(`[gateway] ws error: ${err.message}`);
        /**
         * Emitted when the Gateway WebSocket encounters an error.
         * @event OAuth2RPCClient#error
         * @param {Error} err The error emitted by the socket
         */
        this.emit('error', err);
      });

      ws.on('close', (code, reasonBuf) => this._handleClose(code, reasonBuf.toString('utf8')));
    });
  }

  /**
   * Update the user's presence/activities over the Social SDK Gateway.
   * Accepts raw activity objects or `RichPresence` / `SpotifyRPC` / `CustomStatus` instances.
   * @param {OAuth2RPCPresenceOptions} [presence={}] Presence payload options
   * @returns {boolean} Whether the packet was sent
   */
  setPresence({ activities = [], status = 'online', afk = false, since = 0 } = {}) {
    const serialized = activities.map(activity => {
      const json = typeof activity?.toJSON === 'function' ? activity.toJSON() : { ...activity };
      if (json && this.sessionId && !json.session_id) {
        json.session_id = this.sessionId;
      }
      return json;
    });

    return this.send(GatewayOp.PRESENCE_UPDATE, {
      activities: serialized,
      afk: Boolean(afk),
      since: since ?? 0,
      status,
    });
  }

  /**
   * Send a raw Gateway opcode packet.
   * @param {number} op Gateway opcode
   * @param {*} d Packet payload
   * @returns {boolean} Whether the packet was queued (false if socket is not open)
   */
  send(op, d) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    const packet = { op, d };
    this.ws.send(JSON.stringify(packet), err => {
      if (err) this.emit('error', err);
    });
    /**
     * Emitted after a packet is sent over the Gateway WebSocket.
     * @event OAuth2RPCClient#sent
     * @param {Object} packet The sent packet `{ op, d }`
     */
    this.emit('sent', packet);
    return true;
  }

  /**
   * Gracefully close the Gateway connection and release all timers.
   * @param {number} [code=1000] WebSocket close code
   * @param {string} [reason] Optional close reason
   */
  destroy(code = 1000, reason) {
    this._stopHeartbeat();
    this._clearHelloTimer();
    if (!this.ws) return;
    const ws = this.ws;
    try {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close(code, reason);
      } else {
        this._handleClose(code, reason ?? '');
      }
    } catch {
      this._forceClose(code, reason ?? '');
    }
  }

  /**
   * Handle an inbound Gateway WebSocket message.
   * @param {Buffer|ArrayBuffer|Buffer[]} data Raw message data
   * @param {boolean} _isBinary Unused binary flag
   * @param {OAuth2RPCConnectOptions} options Connection options
   * @private
   */
  _handleMessage(data, _isBinary, options) {
    const buf = data instanceof ArrayBuffer ? Buffer.from(data) : Array.isArray(data) ? Buffer.concat(data) : data;
    const raw = buf.toString('utf8');

    let packet;
    try {
      packet = JSON.parse(raw);
    } catch (err) {
      this.emit('error', err);
      return;
    }

    if (packet.s !== null && packet.s !== undefined && packet.s > this.liveSeq) {
      this.liveSeq = packet.s;
      this._touchSession({ seq: packet.s });
    }

    /**
     * Emitted for every inbound Gateway packet.
     * @event OAuth2RPCClient#packet
     * @param {Object} packet Raw Gateway packet
     */
    this.emit('packet', packet);

    switch (packet.op) {
      case GatewayOp.HELLO: {
        const interval = packet.d.heartbeat_interval;
        this._clearHelloTimer();
        this._startHeartbeat(interval);
        this._debug(`[gateway] HELLO received, heartbeat_interval=${interval}ms`);
        /**
         * Emitted when the Gateway sends `HELLO`.
         * @event OAuth2RPCClient#hello
         * @param {{ heartbeat_interval: number }} data HELLO payload
         */
        this.emit('hello', { heartbeat_interval: interval });
        if (this.session) this._sendResume();
        else this._sendIdentify(options);
        break;
      }
      case GatewayOp.HEARTBEAT_ACK:
        this.lastAck = true;
        this.ping = Date.now() - this.lastHeartbeatAt;
        this._debug(`[gateway] heartbeat ack (${this.ping}ms)`);
        break;
      case GatewayOp.HEARTBEAT:
        this._debug('[gateway] received server heartbeat (op=1), sending forced heartbeat');
        this._sendHeartbeat(true);
        break;
      case GatewayOp.RECONNECT:
        this._debug('[gateway] server requested RECONNECT');
        this._forceClose(4000, 'server reconnect');
        break;
      case GatewayOp.INVALID_SESSION: {
        const resumable = packet.d === true;
        this._debug(`[gateway] INVALID_SESSION resumable=${resumable}`);
        if (!resumable) {
          this.session = null;
          this._touchSession({ sessionId: null, resumeGatewayUrl: null, seq: 0 });
        }
        /**
         * Emitted when the Gateway sends `INVALID_SESSION`.
         * @event OAuth2RPCClient#invalidSession
         * @param {boolean} resumable Whether the session can be resumed
         */
        this.emit('invalidSession', resumable);
        this._forceClose(resumable ? 4000 : 1000, 'invalid session');
        break;
      }
      case GatewayOp.DISPATCH:
        this._handleDispatch(packet);
        break;
      default:
        break;
    }
  }

  /**
   * Handle a Gateway `DISPATCH` packet (`op: 0`).
   * @param {Object} packet Parsed dispatch packet
   * @private
   */
  _handleDispatch(packet) {
    const t = packet.t ?? '';
    if (t === 'READY') {
      const d = packet.d;
      this.user = d.user ?? this.user;
      this.session = {
        sessionId: d.session_id,
        resumeGatewayUrl: d.resume_gateway_url,
        seq: this.liveSeq,
      };
      this._debug(`[gateway] READY: user=${d.user?.username} (${d.user?.id}) session=${d.session_id}`);
      this._touchSession({ ...this.session });
      /**
       * Emitted when the Gateway sends the `READY` dispatch event.
       * @event OAuth2RPCClient#ready
       * @param {Object} data Raw `READY` dispatch payload
       */
      this.emit('ready', d);
    } else if (t === 'RESUMED') {
      this._debug(`[gateway] RESUMED: session restored, seq=${this.liveSeq}`);
      this._touchSession({
        sessionId: this.session?.sessionId ?? null,
        seq: this.liveSeq,
        resumeGatewayUrl: this.session?.resumeGatewayUrl ?? null,
      });
      /**
       * Emitted when the Gateway sends the `RESUMED` dispatch event.
       * @event OAuth2RPCClient#resumed
       * @param {Object} data Raw `RESUMED` dispatch payload
       */
      this.emit('resumed', packet.d);
    } else {
      this._debug(`[gateway] dispatch ${t} seq=${packet.s ?? this.liveSeq}`);
    }
    /**
     * Emitted for every Gateway dispatch event (`op: 0`).
     * @event OAuth2RPCClient#dispatch
     * @param {string} eventName Dispatch event name
     * @param {*} data Dispatch event payload
     * @param {?number} seq Sequence number
     */
    this.emit('dispatch', t, packet.d, packet.s);
  }

  /**
   * Send the Gateway `IDENTIFY` packet (`op: 2`).
   * @param {OAuth2RPCConnectOptions} options Connection options
   * @private
   */
  _sendIdentify(options) {
    const capInput = options.capabilities ?? this.capabilities;
    const capabilities = new GatewayCapabilities(capInput ?? 0);
    if (capInput === null || capInput === undefined) {
      capabilities.add(
        GatewayCapabilities.FLAGS.DEDUPE_USER_OBJECTS,
        GatewayCapabilities.FLAGS.PRIORITIZED_READY_PAYLOAD,
        GatewayCapabilities.FLAGS.AUTO_CALL_CONNECT,
        GatewayCapabilities.FLAGS.AUTO_LOBBY_CONNECT,
      );
    }
    capabilities.freeze();

    const intentInput = options.intents ?? this.intents;
    const intents = new Intents(intentInput ?? 0);
    if (intentInput === null || intentInput === undefined) {
      intents.add(
        Intents.FLAGS.DIRECT_MESSAGES,
        Intents.FLAGS.PRIVATE_CHANNELS,
        Intents.FLAGS.CALLS,
        Intents.FLAGS.USER_RELATIONSHIPS,
        Intents.FLAGS.USER_PRESENCE,
        Intents.FLAGS.LOBBIES,
        Intents.FLAGS.LOBBY_DELETE,
        Intents.FLAGS.UNKNOWN_29,
      );
    }
    intents.freeze();

    const payload = {
      capabilities: capabilities.bitfield,
      intents: intents.bitfield,
      token: this.token,
      properties: options.properties ?? this.superProperties,
    };

    /**
     * Emitted immediately before sending `IDENTIFY`.
     * @event OAuth2RPCClient#identify
     */
    this.emit('identify');
    this._debug('[gateway] sending IDENTIFY', payload);
    this.send(GatewayOp.IDENTIFY, payload);
  }

  /**
   * Send the Gateway `RESUME` packet (`op: 6`).
   * @private
   */
  _sendResume() {
    if (!this.session) return;
    /**
     * Emitted immediately before sending `RESUME`.
     * @event OAuth2RPCClient#resume
     */
    this.emit('resume');
    this._debug('[gateway] sending RESUME');
    this.send(GatewayOp.RESUME, {
      token: this.token,
      session_id: this.session.sessionId,
      seq: this.liveSeq,
    });
  }

  /**
   * Start the jittered heartbeat loop.
   * @param {number} intervalMs Heartbeat interval from `HELLO`
   * @private
   */
  _startHeartbeat(intervalMs) {
    this._stopHeartbeat();
    this._debug(`[gateway] heartbeat every ${intervalMs}ms`);
    const firstDelay = Math.floor(intervalMs * Math.random());
    this.firstHeartbeatTimer = setTimeout(() => {
      this.firstHeartbeatTimer = null;
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      this._sendHeartbeat();
      this.heartbeatTimer = setInterval(() => this._sendHeartbeat(), intervalMs).unref();
    }, firstDelay).unref();
  }

  /**
   * Send a heartbeat packet or close with `4009` if the previous heartbeat was not acknowledged.
   * @param {boolean} [force=false] Send even if `lastAck` is false
   * @private
   */
  _sendHeartbeat(force = false) {
    if (!force && !this.lastAck) {
      this._debug('[gateway] zombie connection (no heartbeat ack); closing 4009');
      this._forceClose(4009, 'heartbeat ack missed');
      return;
    }
    this.lastAck = false;
    this.lastHeartbeatAt = Date.now();
    this.send(GatewayOp.HEARTBEAT, this.liveSeq || null);
    this._debug(`[gateway] heartbeat dispatched seq=${this.liveSeq || null}`);
  }

  /**
   * Stop and clear heartbeat timers.
   * @private
   */
  _stopHeartbeat() {
    if (this.firstHeartbeatTimer) {
      clearTimeout(this.firstHeartbeatTimer);
      this.firstHeartbeatTimer = null;
    }
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  /**
   * Clear the HELLO timeout timer.
   * @private
   */
  _clearHelloTimer() {
    if (this.helloTimer) {
      clearTimeout(this.helloTimer);
      this.helloTimer = null;
    }
  }

  /**
   * Emit a `session` snapshot update event.
   * @param {Partial<OAuth2RPCSessionState>} patch Updated fields
   * @private
   */
  _touchSession(patch) {
    /**
     * Emitted whenever the Gateway session state (`sessionId`, `seq`, `resumeGatewayUrl`) changes.
     * @event OAuth2RPCClient#session
     * @param {Object} data Session update snapshot
     */
    this.emit('session', {
      sessionId: this.session?.sessionId ?? null,
      seq: this.liveSeq,
      resumeGatewayUrl: this.session?.resumeGatewayUrl ?? null,
      ...patch,
    });
  }

  /**
   * Force-close or terminate the underlying WebSocket.
   * @param {number} code Close code
   * @param {string} reason Close reason
   * @private
   */
  _forceClose(code, reason) {
    if (!this.ws) return;
    try {
      this.ws.close(code, reason);
    } catch {
      try {
        this.ws.terminate();
      } catch {
        // Ignore terminate errors
      }
    }
  }

  /**
   * Handle socket close and clean up state.
   * @param {number} code Close code
   * @param {string} reason Close reason
   * @private
   */
  _handleClose(code, reason) {
    if (this.closed) return;
    this.closed = true;
    this._stopHeartbeat();
    this._clearHelloTimer();

    const fatal = NON_RESUMABLE_CLOSE_CODES.has(code);
    const session = this.session ? { ...this.session, seq: this.liveSeq } : null;
    if (fatal) this.session = null;
    this.ws = null;

    const info = {
      code,
      reason,
      resumable: !fatal && session !== null,
      session,
    };

    this._debug(`[gateway] close code=${code} reason=${reason} resumable=${info.resumable}`);
    /**
     * Emitted when the Gateway WebSocket closes.
     * @event OAuth2RPCClient#close
     * @param {{ code: number, reason: string, resumable: boolean, session: ?OAuth2RPCSessionState }} info Close metadata
     */
    this.emit('close', info);
  }

  /**
   * Emit a debug log event.
   * @param {...*} args Debug arguments
   * @private
   */
  _debug(...args) {
    /**
     * Emitted for general Gateway debug information.
     * @event OAuth2RPCClient#debug
     * @param {...*} args Debug message arguments
     */
    this.emit('debug', ...args);
  }
}

module.exports = OAuth2RPCClient;
