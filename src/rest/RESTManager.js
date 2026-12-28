'use strict';

const { setInterval } = require('node:timers');
const { Collection } = require('@discordjs/collection');
const makeFetchCookie = require('fetch-cookie');
const { CookieJar } = require('tough-cookie');
const { fetch: fetchOriginal, buildConnector, Client: UndiciClient, ProxyAgent } = require('undici');
const APIRequest = require('./APIRequest');
const routeBuilder = require('./APIRouter');
const RequestHandler = require('./RequestHandler');
const { Error } = require('../errors');
const { Endpoints, ciphers } = require('../util/Constants');
const Util = require('../util/Util');

class RESTManager {
  constructor(client) {
    this.client = client;
    this.handlers = new Collection();
    this.versioned = true;
    this.globalLimit = client.options.restGlobalRateLimit > 0 ? client.options.restGlobalRateLimit : Infinity;
    this.globalRemaining = this.globalLimit;
    this.globalReset = null;
    this.globalDelay = null;
    this.cookieJar = new CookieJar();
    this.fetch = makeFetchCookie.default(fetchOriginal, this.cookieJar);
    this.agent = null;
    this._agentOrigin = null;
    if (client.options.restSweepInterval > 0) {
      this.sweepInterval = setInterval(() => {
        this.handlers.sweep(handler => handler._inactive);
      }, client.options.restSweepInterval * 1_000).unref();
    }
  }

  get api() {
    return routeBuilder(this);
  }

  getAuth() {
    const token = this.client.token ?? this.client.accessToken;
    if (token) return token?.replace(/Bot /g, '');
    throw new Error('TOKEN_MISSING');
  }

  get cdn() {
    return Endpoints.CDN(this.client.options.http.cdn);
  }

  request(method, url, options = {}) {
    const apiRequest = new APIRequest(this, method, url, options);
    let handler = this.handlers.get(apiRequest.route);

    if (!handler) {
      handler = new RequestHandler(this);
      this.handlers.set(apiRequest.route, handler);
    }

    return handler.push(apiRequest);
  }

  getAgent() {
    let origin = 'https://discord.com';
    try {
      origin = new URL(this.client.options.http.api).origin;
    } catch {
      // Fallback to default Discord origin
    }
    if (!this.agent || this._agentOrigin !== origin) {
      this.agent?.close?.().catch(() => {});
      const proxyConfig = Util.checkUndiciProxyAgent(this.client.options.http.agent);
      if (!proxyConfig) {
        this.agent = new UndiciClient(origin, {
          connect: buildConnector({ ciphers: ciphers.join(':') }),
        });
      } else {
        this.agent = new ProxyAgent({
          ...proxyConfig,
          ciphers: ciphers.join(':'),
        });
      }
      this._agentOrigin = origin;
    }
    return this.agent;
  }

  get endpoint() {
    return this.client.options.http.api;
  }

  set endpoint(endpoint) {
    this.client.options.http.api = endpoint;
    this.agent?.close?.().catch(() => {});
    this.agent = null;
    this._agentOrigin = null;
  }

  /**
   * Destroys resources owned by this REST manager.
   * @returns {void}
   */
  destroy() {
    if (this.sweepInterval) {
      clearInterval(this.sweepInterval);
      this.sweepInterval = null;
    }
    this.agent?.close?.().catch(() => {});
    this.agent = null;
    this._agentOrigin = null;
  }
}

module.exports = RESTManager;
