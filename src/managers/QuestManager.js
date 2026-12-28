'use strict';

const { Buffer } = require('node:buffer');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { fetch } = require('undici');
const CachedManager = require('./CachedManager');
const DiscordAPIError = require('../rest/DiscordAPIError');
const HTTPError = require('../rest/HTTPError');
const RateLimitError = require('../rest/RateLimitError');
const Quest = require('../structures/Quest');
const { QuestContentTypes, QuestTaskTypes } = require('../util/Constants');

const ANDROID_USER_AGENT = 'Discord-Android/316011;RNA';

function buildAndroidHeaders() {
  const properties = {
    os: 'Android',
    browser: 'Discord Android',
    device: 'b0q',
    system_locale: 'en-US',
    has_client_mods: false,
    client_version: '316.11 - rn',
    release_channel: 'googleRelease',
    device_vendor_id: randomUUID(),
    design_id: 2,
    browser_user_agent: '',
    browser_version: '',
    os_version: '28',
    client_build_number: 5169,
    client_event_source: null,
    client_launch_id: randomUUID(),
    launch_signature: '1771754995045142953',
    client_app_state: 'active',
    client_heartbeat_session_id: randomUUID(),
  };

  return {
    'User-Agent': ANDROID_USER_AGENT,
    'x-super-properties': Buffer.from(JSON.stringify(properties), 'utf8').toString('base64'),
    // Remove desktop browser-specific headers added by APIRequest.js
    origin: undefined,
    referer: undefined,
    priority: undefined,
    'sec-ch-ua': undefined,
    'sec-ch-ua-mobile': undefined,
    'sec-ch-ua-platform': undefined,
    'sec-fetch-dest': undefined,
    'sec-fetch-mode': undefined,
    'sec-fetch-site': undefined,
  };
}

function buildActivityHeaders(questId, authToken, activityReferrer, userAgent) {
  const headers = {
    'Content-Type': 'application/json',
    'User-Agent': userAgent,
    'X-Auth-Token': authToken || '',
    'X-Discord-Quest-ID': questId,
  };
  if (activityReferrer) {
    headers.Referer = activityReferrer;
  }
  return headers;
}

function createAbortError(signal) {
  if (signal?.reason instanceof Error) return signal.reason;
  const err = new Error('Quest completion was aborted.');
  err.name = 'AbortError';
  return err;
}

async function sleep(ms, signal) {
  if (signal?.aborted) throw createAbortError(signal);
  await delay(ms, undefined, signal ? { signal } : undefined);
}

/**
 * Maximum number of retries for transient heartbeat/progress failures before rethrowing.
 * @type {number}
 * @private
 */
const MAX_TRANSIENT_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 1_000;
const RETRY_MAX_DELAY_MS = 30_000;

/**
 * Returns the wait time (ms) of a rate-limit error that bubbled up from the REST layer, or `null`
 * if the error is not a rate-limit error. The REST layer already waits out and retries regular 429s,
 * so this only sees errors that were deliberately surfaced (e.g. via `rejectOnRateLimit`).
 * @param {*} error The error to inspect
 * @returns {?number}
 * @private
 */
function getRateLimitWaitMs(error) {
  if (error instanceof RateLimitError) {
    return Math.max(0, Number(error.timeout) || 0);
  }
  if (error instanceof DiscordAPIError && error.httpStatus === 429) {
    const retryAfter = Number(error.requestData?.json?.retry_after ?? error.retry_after);
    return Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1_000 : 0;
  }
  return null;
}

/**
 * Whether the error represents a transient server-side failure (5xx) that may succeed on retry.
 * @param {*} error The error to inspect
 * @returns {boolean}
 * @private
 */
function isTransientServerError(error) {
  if (error instanceof HTTPError) return error.code >= 500 && error.code < 600;
  if (error instanceof DiscordAPIError) return error.httpStatus >= 500 && error.httpStatus < 600;
  return false;
}

function createQuestError(message, code, extra = {}) {
  const err = new Error(message);
  err.code = code;
  Object.assign(err, extra);
  return err;
}

/**
 * @typedef {Object} QuestFetchOptions
 * @property {boolean} [fetchExcluded=false] Whether to also fetch details for excluded quests
 */

/**
 * @typedef {Object} QuestEnrollOptions
 * @property {boolean} [isAndroid] Whether to send Android enrollment headers and location
 * @property {number} [location] Override the quest content location (defaults to 12 for Android, 11 for desktop)
 */

/**
 * @typedef {Object} QuestHeartbeatOptions
 * @property {Snowflake} [applicationId] The application ID for play-on-platform quests
 * @property {string} [streamKey] The stream key for activity quests
 * @property {boolean} [terminal=false] Whether this is the final heartbeat
 */

/**
 * @typedef {Object} QuestClaimRewardOptions
 * @property {number} [platform] The reward platform (defaults to the first platform in `rewards_config.platforms`)
 * @property {number} [location=11] The quest content location
 */

/**
 * @typedef {Object} QuestCompleteOptions
 * @property {string} [streamKey='call:1:1'] Stream key used for `PLAY_ACTIVITY` quests
 * @property {AbortSignal} [signal] AbortSignal to cancel ongoing polling/heartbeat loops
 * @property {Function} [onProgress] Optional callback invoked with progress updates
 */

/**
 * Manages Discord Quests for the client user.
 * <warn>Automating Discord Quest completion violates Discord's Terms of Service and may result in account action.</warn>
 * @extends {CachedManager}
 */
class QuestManager extends CachedManager {
  constructor(client, iterable) {
    super(client, Quest, iterable);

    /**
     * If quest enrollment is temporarily blocked, the timestamp when it unlocks.
     * @type {?Date}
     */
    this.enrollmentBlockedUntil = null;
  }

  /**
   * The cache of Quests
   * @type {Collection<Snowflake, Quest>}
   * @name QuestManager#cache
   */

  /**
   * Whether quest enrollment is currently blocked (based on the last {@link QuestManager#fetch}).
   * @type {boolean}
   * @readonly
   */
  get isEnrollmentBlocked() {
    return Boolean(this.enrollmentBlockedUntil) && this.enrollmentBlockedUntil.getTime() > Date.now();
  }

  /**
   * Throws if quest enrollment is currently blocked.
   * @private
   */
  _assertNotEnrollmentBlocked() {
    if (this.isEnrollmentBlocked) {
      throw createQuestError(
        `Quest enrollment is blocked until ${this.enrollmentBlockedUntil.toISOString()}.`,
        'QUEST_ENROLLMENT_BLOCKED',
        { blockedUntil: this.enrollmentBlockedUntil },
      );
    }
  }

  /**
   * Runs a heartbeat/progress request, retrying with bounded exponential backoff on rate-limit errors
   * that bubbled up from the REST layer or on transient 5xx errors, then rethrowing.
   * @param {Function} fn Function performing the request
   * @param {AbortSignal} [signal] Optional abort signal
   * @returns {Promise<*>}
   * @private
   */
  async _withRetry(fn, signal) {
    for (let attempt = 0; ; attempt++) {
      try {
        // eslint-disable-next-line no-await-in-loop
        return await fn();
      } catch (error) {
        const rateLimitMs = getRateLimitWaitMs(error);
        const retryable = rateLimitMs !== null || isTransientServerError(error);
        if (!retryable || attempt >= MAX_TRANSIENT_RETRIES || signal?.aborted) throw error;
        const backoffMs = Math.min(RETRY_MAX_DELAY_MS, RETRY_BASE_DELAY_MS * 2 ** attempt);
        // eslint-disable-next-line no-await-in-loop
        await sleep(Math.max(backoffMs, rateLimitMs ?? 0), signal);
      }
    }
  }

  /**
   * Resolves a Quest or quest ID to a cached Quest (if available) and ID.
   * @param {Quest|Snowflake} questOrId Quest instance or quest ID
   * @returns {{ id: Snowflake, quest: ?Quest }}
   * @private
   */
  _resolveQuest(questOrId) {
    if (questOrId instanceof Quest) {
      return { id: questOrId.id, quest: questOrId };
    }
    if (typeof questOrId === 'string') {
      return { id: questOrId, quest: this.cache.get(questOrId) ?? null };
    }
    throw new TypeError('INVALID_TYPE', 'quest', 'Quest or Snowflake');
  }

  /**
   * Fetches all active quests for the current user (`GET /quests/@me`).
   * If enrollment is temporarily blocked, the cache is still populated and
   * {@link QuestManager#enrollmentBlockedUntil} is set; {@link QuestManager#enroll} and
   * {@link QuestManager#complete} will throw while the block is active.
   * @param {QuestFetchOptions} [options={}] Fetch options
   * @returns {Promise<Collection<Snowflake, Quest>>}
   */
  async fetch({ fetchExcluded = false } = {}) {
    const response = await this.client.api.quests('@me').get();
    const blockedUntil = response?.quest_enrollment_blocked_until
      ? new Date(response.quest_enrollment_blocked_until)
      : null;
    this.enrollmentBlockedUntil = blockedUntil && !Number.isNaN(blockedUntil.getTime()) ? blockedUntil : null;

    this.cache.clear();
    if (Array.isArray(response?.quests)) {
      for (const rawQuest of response.quests) {
        this._add(rawQuest, true);
      }
    }

    if (fetchExcluded && Array.isArray(response?.excluded_quests)) {
      for (const excluded of response.excluded_quests) {
        if (excluded?.id) {
          try {
            // eslint-disable-next-line no-await-in-loop
            await this.fetchQuest(excluded.id);
          } catch {
            // Ignore inaccessible excluded quests
          }
        }
      }
    }

    return this.cache;
  }

  /**
   * Fetches a single quest by ID (`GET /quests/:id`) and caches it.
   * @param {Snowflake} id Quest ID
   * @returns {Promise<Quest>}
   */
  async fetchQuest(id) {
    const config = await this.client.api.quests(id).get();
    const existing = this.cache.get(id);
    return this._add(
      {
        id,
        config,
        user_status: existing?.userStatus ?? null,
        targeted_content: existing?.targetedContent ?? 0,
        preview: existing?.preview ?? false,
      },
      true,
    );
  }

  /**
   * Fetches public application metadata for the given application IDs.
   * @param {Snowflake[]} ids Application IDs to fetch
   * @returns {Promise<Object[]>}
   */
  fetchApplications(ids) {
    return this.client.api.applications.public.get({
      query: { application_ids: ids },
    });
  }

  /**
   * Enrolls the user in a quest (`POST /quests/:id/enroll`).
   * Throws an error with code `QUEST_ENROLLMENT_BLOCKED` while enrollment is blocked, and an error with
   * code `QUEST_ENROLL_RATE_LIMITED` (and a `retryAfter` property in milliseconds) if rate limited.
   * @param {Quest|Snowflake} questOrId Quest instance or quest ID
   * @param {QuestEnrollOptions} [options={}] Enrollment options
   * @returns {Promise<Quest>}
   */
  async enroll(questOrId, options = {}) {
    const { id, quest } = this._resolveQuest(questOrId);
    this._assertNotEnrollmentBlocked();
    const isAndroid = options.isAndroid ?? quest?.needsAndroidEnroll ?? false;
    const location =
      options.location ?? (isAndroid ? QuestContentTypes.QUEST_HOME_MOBILE : QuestContentTypes.QUEST_HOME_DESKTOP);

    const requestOptions = {
      data: {
        location,
        is_targeted: false,
        metadata_sealed: null,
        traffic_metadata_raw: quest?.trafficMetadataRaw,
        traffic_metadata_sealed: quest?.trafficMetadataSealed,
      },
    };

    if (isAndroid) {
      requestOptions.headers = buildAndroidHeaders();
    }

    let userStatus;
    try {
      userStatus = await this.client.api.quests(id).enroll.post(requestOptions);
    } catch (error) {
      const waitMs = getRateLimitWaitMs(error);
      if (waitMs === null) throw error;
      throw createQuestError(
        `Quest enrollment is rate limited. Retry after ${Math.ceil(waitMs / 1_000)} second(s).`,
        'QUEST_ENROLL_RATE_LIMITED',
        { retryAfter: waitMs, cause: error },
      );
    }
    if (quest) {
      quest._patchUserStatus(userStatus);
      return quest;
    }
    return this._add({ id, user_status: userStatus }, true);
  }

  /**
   * Reports video progress for a quest (`POST /quests/:id/video-progress`).
   * @param {Quest|Snowflake} questOrId Quest instance or quest ID
   * @param {number} timestamp Playback timestamp in seconds
   * @returns {Promise<Object>}
   */
  async sendVideoProgress(questOrId, timestamp) {
    const { id, quest } = this._resolveQuest(questOrId);
    const res = await this.client.api.quests(id)['video-progress'].post({
      data: { timestamp },
    });
    if (quest && res && typeof res === 'object') {
      quest._patchUserStatus(res);
    }
    return res;
  }

  /**
   * Sends a heartbeat for a play/activity quest (`POST /quests/:id/heartbeat`).
   * @param {Quest|Snowflake} questOrId Quest instance or quest ID
   * @param {QuestHeartbeatOptions} [options={}] Heartbeat options
   * @returns {Promise<Object>}
   */
  async sendHeartbeat(questOrId, { applicationId, streamKey, terminal = false } = {}) {
    const { id, quest } = this._resolveQuest(questOrId);
    const body = { terminal };
    if (streamKey !== undefined) {
      body.stream_key = streamKey;
    } else {
      body.application_id = applicationId ?? quest?.applicationId;
    }

    const res = await this.client.api.quests(id).heartbeat.post({
      data: body,
    });
    if (quest && res && typeof res === 'object') {
      quest._patchUserStatus(res);
    }
    return res;
  }

  /**
   * Claims rewards for a completed quest (`POST /quests/:id/claim-reward`).
   * Does not perform any CAPTCHA solving; if Discord requires verification, the API error is thrown directly.
   * @param {Quest|Snowflake} questOrId Quest instance or quest ID
   * @param {QuestClaimRewardOptions} [options={}] Claim options
   * @returns {Promise<Object>}
   */
  async claimReward(questOrId, { platform, location = QuestContentTypes.QUEST_HOME_DESKTOP } = {}) {
    const { id, quest } = this._resolveQuest(questOrId);
    const resolvedPlatform = platform ?? quest?.config?.rewards_config?.platforms?.[0];

    const res = await this.client.api.quests(id)['claim-reward'].post({
      data: {
        platform: resolvedPlatform,
        location,
        is_targeted: false,
        metadata_raw: null,
        metadata_sealed: null,
        traffic_metadata_raw: quest?.trafficMetadataRaw,
        traffic_metadata_sealed: quest?.trafficMetadataSealed,
      },
    });
    if (quest && res && typeof res === 'object') {
      quest._patchUserStatus(res);
    }
    return res;
  }

  /**
   * Returns all quests that are neither completed nor expired.
   * @param {Date} [reference=new Date()] Reference date for expiration check
   * @returns {Collection<Snowflake, Quest>}
   */
  getValidToDo(reference = new Date()) {
    return this.cache.filter(quest => !quest.isCompleted && !quest.isExpired(reference));
  }

  /**
   * Returns all completed quests.
   * @returns {Collection<Snowflake, Quest>}
   */
  getCompleted() {
    return this.cache.filter(quest => quest.isCompleted);
  }

  /**
   * Returns all completed quests whose rewards have not yet been claimed.
   * @returns {Collection<Snowflake, Quest>}
   */
  getClaimable() {
    return this.cache.filter(quest => quest.isCompleted && !quest.hasClaimedRewards);
  }

  /**
   * Returns all expired quests.
   * @param {Date} [reference=new Date()] Reference date for expiration check
   * @returns {Collection<Snowflake, Quest>}
   */
  getExpired(reference = new Date()) {
    return this.cache.filter(quest => quest.isExpired(reference));
  }

  /**
   * @typedef {Object} QuestSummary
   * @property {Snowflake} id The quest ID
   * @property {?string} name The quest name
   * @property {?string} taskType The primary task type
   * @property {number} progress The current progress value
   * @property {?number} target The target value
   * @property {boolean} enrolled Whether the user is enrolled
   * @property {boolean} completed Whether the quest is completed
   * @property {boolean} claimed Whether the rewards have been claimed
   * @property {?Date} expiresAt When the quest expires
   */

  /**
   * Returns plain-object summaries of the cached quests (no requests are made).
   * @returns {QuestSummary[]}
   */
  summary() {
    return this.cache.map(quest => ({
      id: quest.id,
      name: quest.name,
      taskType: quest.taskType,
      progress: quest.progress,
      target: quest.target,
      enrolled: quest.isEnrolled,
      completed: quest.isCompleted,
      claimed: quest.hasClaimedRewards,
      expiresAt: quest.expiresAt,
    }));
  }

  /**
   * Throws if the quest expired.
   * @param {Quest} quest Quest instance
   * @private
   */
  _assertNotExpired(quest) {
    if (quest.isExpired()) {
      throw createQuestError(`Quest "${quest.name ?? quest.id}" has expired.`, 'QUEST_EXPIRED');
    }
  }

  /**
   * Enrolls (if not already enrolled) and progresses a quest to completion.
   * <warn>Automating Discord Quest completion violates Discord's Terms of Service and may result in account action.</warn>
   * Throws an error with code `QUEST_ENROLLMENT_BLOCKED` while enrollment is blocked, and an error with
   * code `QUEST_EXPIRED` if the quest is (or becomes) expired.
   * @param {Quest|Snowflake} questOrId Quest instance or quest ID
   * @param {QuestCompleteOptions} [options={}] Completion options
   * @returns {Promise<Quest>}
   */
  async complete(questOrId, { streamKey = 'call:1:1', signal, onProgress } = {}) {
    if (signal?.aborted) throw createAbortError(signal);

    const { quest } = this._resolveQuest(questOrId);
    if (!quest) {
      throw new Error('Quest not found in cache. Call client.quests.fetch() first or pass a Quest instance.');
    }
    this._assertNotEnrollmentBlocked();
    this._assertNotExpired(quest);

    const taskType = quest.taskType;
    if (!taskType) {
      throw new Error(`Quest "${quest.name ?? quest.id}" has no supported task configuration.`);
    }

    if (taskType === QuestTaskTypes.STREAM_ON_DESKTOP) {
      throw new Error(
        `Task type "${taskType}" is not supported in Node.js for quest "${quest.name ?? quest.id}". Use the Discord desktop app.`,
      );
    }

    const supportedTypes = new Set([
      QuestTaskTypes.WATCH_VIDEO,
      QuestTaskTypes.WATCH_VIDEO_ON_MOBILE,
      QuestTaskTypes.PLAY_ON_DESKTOP,
      QuestTaskTypes.PLAY_ON_XBOX,
      QuestTaskTypes.PLAY_ON_PLAYSTATION,
      QuestTaskTypes.PLAY_ACTIVITY,
      QuestTaskTypes.ACHIEVEMENT_IN_ACTIVITY,
    ]);

    if (!supportedTypes.has(taskType)) {
      throw new Error(`Unsupported quest task type "${taskType}" for quest "${quest.name ?? quest.id}".`);
    }

    if (!quest.isEnrolled) {
      await this.enroll(quest, { isAndroid: quest.needsAndroidEnroll });
    }

    const secondsNeeded = quest.target ?? 0;

    switch (taskType) {
      case QuestTaskTypes.WATCH_VIDEO:
      case QuestTaskTypes.WATCH_VIDEO_ON_MOBILE:
        await this._completeWatchVideo(quest, secondsNeeded, signal, onProgress);
        break;
      case QuestTaskTypes.PLAY_ON_DESKTOP:
      case QuestTaskTypes.PLAY_ON_XBOX:
      case QuestTaskTypes.PLAY_ON_PLAYSTATION:
        await this._completePlayOnPlatform(quest, secondsNeeded, signal, onProgress);
        break;
      case QuestTaskTypes.PLAY_ACTIVITY:
        await this._completePlayActivity(quest, secondsNeeded, streamKey, signal, onProgress);
        break;
      case QuestTaskTypes.ACHIEVEMENT_IN_ACTIVITY:
        await this._completeAchievementInActivity(quest, secondsNeeded, signal, onProgress);
        break;
      default:
        throw new Error(`Unsupported quest task type "${taskType}".`);
    }

    return quest;
  }

  /**
   * Completes a `WATCH_VIDEO` or `WATCH_VIDEO_ON_MOBILE` quest.
   * @param {Quest} quest Quest instance
   * @param {number} secondsNeeded Target duration in seconds
   * @param {AbortSignal} [signal] Optional abort signal
   * @param {Function} [onProgress] Optional progress callback
   * @private
   */
  async _completeWatchVideo(quest, secondsNeeded, signal, onProgress) {
    const maxFuture = 10;
    const speed = 7;
    const intervalMs = 7_000;
    const enrolledAt = quest.enrolledAt?.getTime() ?? Date.now();
    let secondsDone = quest.progress;
    let completed = quest.isCompleted;

    while (!completed) {
      if (signal?.aborted) throw createAbortError(signal);
      this._assertNotExpired(quest);

      const maxAllowed = Math.floor((Date.now() - enrolledAt) / 1000) + maxFuture;
      const diff = maxAllowed - secondsDone;
      const timestamp = secondsDone + speed;

      if (diff >= speed) {
        // eslint-disable-next-line no-await-in-loop
        const res = await this._withRetry(
          () => this.sendVideoProgress(quest, Math.min(secondsNeeded, timestamp + Math.random())),
          signal,
        );
        completed = Boolean(res?.completed_at);
        // Prefer the progress reported by the server over the locally assumed value
        const serverProgress = res?.progress?.[quest.taskType]?.value;
        secondsDone = Math.min(
          secondsNeeded,
          typeof serverProgress === 'number' && Number.isFinite(serverProgress) ? serverProgress : timestamp,
        );
        onProgress?.({ quest, taskType: quest.taskType, current: secondsDone, target: secondsNeeded, completed });
      }

      if (completed || secondsDone >= secondsNeeded || timestamp >= secondsNeeded) break;
      // eslint-disable-next-line no-await-in-loop
      await sleep(intervalMs, signal);
    }

    if (!completed) {
      if (signal?.aborted) throw createAbortError(signal);
      this._assertNotExpired(quest);
      const res = await this._withRetry(() => this.sendVideoProgress(quest, secondsNeeded), signal);
      completed = Boolean(res?.completed_at);
      onProgress?.({ quest, taskType: quest.taskType, current: secondsNeeded, target: secondsNeeded, completed });
    }
  }

  /**
   * Completes a `PLAY_ON_DESKTOP`, `PLAY_ON_XBOX`, or `PLAY_ON_PLAYSTATION` quest.
   * @param {Quest} quest Quest instance
   * @param {number} secondsNeeded Target duration in seconds
   * @param {AbortSignal} [signal] Optional abort signal
   * @param {Function} [onProgress] Optional progress callback
   * @private
   */
  async _completePlayOnPlatform(quest, secondsNeeded, signal, onProgress) {
    const intervalMs = 20_000;
    const applicationId = quest.applicationId;

    try {
      while (!quest.isCompleted) {
        if (signal?.aborted) throw createAbortError(signal);
        this._assertNotExpired(quest);

        // eslint-disable-next-line no-await-in-loop
        await this._withRetry(() => this.sendHeartbeat(quest, { applicationId, terminal: false }), signal);
        onProgress?.({
          quest,
          taskType: quest.taskType,
          current: quest.progress,
          target: secondsNeeded,
          completed: quest.isCompleted,
        });

        if (quest.isCompleted) break;
        // eslint-disable-next-line no-await-in-loop
        await sleep(intervalMs, signal);
      }
    } finally {
      // Always close the session, even on abort or error (best-effort)
      try {
        await this.sendHeartbeat(quest, { applicationId, terminal: true });
      } catch {
        // Ignore cleanup errors
      }
    }

    onProgress?.({
      quest,
      taskType: quest.taskType,
      current: quest.progress,
      target: secondsNeeded,
      completed: quest.isCompleted,
    });
  }

  /**
   * Completes a `PLAY_ACTIVITY` quest.
   * @param {Quest} quest Quest instance
   * @param {number} secondsNeeded Target duration in seconds
   * @param {string} streamKey Stream key for heartbeat payload
   * @param {AbortSignal} [signal] Optional abort signal
   * @param {Function} [onProgress] Optional progress callback
   * @private
   */
  async _completePlayActivity(quest, secondsNeeded, streamKey, signal, onProgress) {
    const intervalMs = 20_000;

    try {
      while (!quest.isCompleted) {
        if (signal?.aborted) throw createAbortError(signal);
        this._assertNotExpired(quest);

        // eslint-disable-next-line no-await-in-loop
        await this._withRetry(() => this.sendHeartbeat(quest, { streamKey, terminal: false }), signal);
        onProgress?.({
          quest,
          taskType: quest.taskType,
          current: quest.progress,
          target: secondsNeeded,
          completed: quest.isCompleted,
        });

        if (quest.isCompleted) break;
        // eslint-disable-next-line no-await-in-loop
        await sleep(intervalMs, signal);
      }
    } finally {
      // Always close the session, even on abort or error (best-effort)
      try {
        await this.sendHeartbeat(quest, { streamKey, terminal: true });
      } catch {
        // Ignore cleanup errors
      }
    }

    onProgress?.({
      quest,
      taskType: quest.taskType,
      current: quest.progress,
      target: secondsNeeded,
      completed: quest.isCompleted,
    });
  }

  /**
   * Completes an `ACHIEVEMENT_IN_ACTIVITY` quest via OAuth2 authorization, proxy ticket,
   * Discord Says activity endpoints, and OAuth2 token cleanup.
   * @param {Quest} quest Quest instance
   * @param {number} target Target achievement progress value
   * @param {AbortSignal} [signal] Optional abort signal
   * @param {Function} [onProgress] Optional progress callback
   * @private
   */
  async _completeAchievementInActivity(quest, target, signal, onProgress) {
    if (signal?.aborted) throw createAbortError(signal);

    const applicationId = quest.applicationId;
    const userAgent = this.client.options.http.headers['User-Agent'];

    // 1. Authorize the activity application
    const authRes = await this.client.api.oauth2.authorize.post({
      query: {
        response_type: 'code',
        client_id: applicationId,
        scope: 'identify applications.commands applications.entitlements',
        state: '',
      },
      data: {
        permissions: '0',
        authorize: true,
        integration_type: 1,
        location_context: {
          guild_id: '10000',
          channel_id: '10000',
          channel_type: 10000,
        },
      },
    });

    try {
      const authCode = authRes?.location ? new URL(authRes.location).searchParams.get('code') : null;
      if (!authCode) {
        throw new Error(`No OAuth2 authorization code received for application ${applicationId}.`);
      }
      if (signal?.aborted) throw createAbortError(signal);

      // 2. Request proxy ticket and build activity referrer
      const ticketRes = await this.client.api.applications(applicationId)['proxy-tickets'].post({
        data: {},
      });
      if (signal?.aborted) throw createAbortError(signal);
      const referrerUrl = new URL(`https://${applicationId}.discordsays.com/`);
      referrerUrl.searchParams.set('instance_id', 'example-cl-instance');
      referrerUrl.searchParams.set('platform', 'desktop');
      referrerUrl.searchParams.set('discord_proxy_ticket', ticketRes.ticket);
      const activityReferrer = referrerUrl.toString();

      // 3. Exchange auth code with Discord Says activity backend
      const acfAuthRes = await fetch(`https://${applicationId}.discordsays.com/.proxy/acf/authorize`, {
        method: 'POST',
        headers: buildActivityHeaders(quest.id, '', activityReferrer, userAgent),
        body: JSON.stringify({ code: authCode }),
        signal,
      });
      if (!acfAuthRes.ok) {
        throw new Error(`Failed to authorize with Discord Says (${acfAuthRes.status}).`);
      }
      const { token } = await acfAuthRes.json();
      if (!token) {
        throw new Error(`No Discord Says token returned for application ${applicationId}.`);
      }

      // 4. Submit achievement progress
      const progressRes = await fetch(`https://${applicationId}.discordsays.com/.proxy/acf/quest/progress`, {
        method: 'POST',
        headers: buildActivityHeaders(quest.id, token, activityReferrer, userAgent),
        body: JSON.stringify({ progress: target }),
        signal,
      });
      if (!progressRes.ok) {
        throw new Error(`Failed to progress quest with Discord Says (${progressRes.status}).`);
      }

      onProgress?.({
        quest,
        taskType: quest.taskType,
        current: target,
        target,
        completed: true,
      });
    } finally {
      // 5. Deauthorize OAuth2 token (always, including on abort or error)
      try {
        const tokens = await this.client.api.oauth2.tokens.get();
        const tokenInfo = Array.isArray(tokens) ? tokens.find(t => t.application?.id === applicationId) : null;
        if (tokenInfo?.id) {
          await this.client.api.oauth2.tokens(tokenInfo.id).delete();
        }
      } catch {
        // Best-effort cleanup
      }
    }
  }
}

module.exports = QuestManager;
