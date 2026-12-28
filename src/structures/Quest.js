'use strict';

const Base = require('./Base');
const { QuestTaskTypes } = require('../util/Constants');

const SUPPORTED_TASK_PRIORITY = [
  QuestTaskTypes.WATCH_VIDEO,
  QuestTaskTypes.PLAY_ON_DESKTOP,
  QuestTaskTypes.PLAY_ON_XBOX,
  QuestTaskTypes.PLAY_ON_PLAYSTATION,
  QuestTaskTypes.STREAM_ON_DESKTOP,
  QuestTaskTypes.PLAY_ACTIVITY,
  QuestTaskTypes.WATCH_VIDEO_ON_MOBILE,
  QuestTaskTypes.ACHIEVEMENT_IN_ACTIVITY,
  QuestTaskTypes.PLAY_ON_DESKTOP_V2,
  QuestTaskTypes.ACHIEVEMENT_IN_GAME,
];

/**
 * Represents a Discord Quest.
 * @extends {Base}
 */
class Quest extends Base {
  /**
   * @param {Client} client The instantiating client
   * @param {Object} data Raw API data for the quest
   */
  constructor(client, data) {
    super(client);

    /**
     * The ID of the quest
     * @type {Snowflake}
     */
    this.id = data.id;

    /**
     * The configuration and metadata for the quest
     * @type {?Object}
     */
    this.config = null;

    /**
     * The user's quest status and progress, if enrolled
     * @type {?Object}
     */
    this.userStatus = null;

    /**
     * The content areas where the quest can be shown
     * @type {?number}
     */
    this.targetedContent = null;

    /**
     * Whether the quest is unreleased and in preview
     * @type {boolean}
     */
    this.preview = false;

    /**
     * Raw traffic metadata echoed back on enrollment and reward claim
     * @type {?string}
     */
    this.trafficMetadataRaw = null;

    /**
     * Sealed traffic metadata echoed back on enrollment and reward claim
     * @type {?string}
     */
    this.trafficMetadataSealed = null;

    this._patch(data);
  }

  _patch(data) {
    if ('id' in data) {
      this.id = data.id;
    }
    if ('config' in data) {
      this.config = data.config ?? null;
    }
    if ('user_status' in data) {
      this.userStatus = data.user_status ?? null;
    }
    if ('targeted_content' in data) {
      this.targetedContent = data.targeted_content ?? null;
    }
    if ('preview' in data) {
      this.preview = Boolean(data.preview);
    }
    if ('traffic_metadata_raw' in data) {
      this.trafficMetadataRaw = data.traffic_metadata_raw ?? null;
    }
    if ('traffic_metadata_sealed' in data) {
      this.trafficMetadataSealed = data.traffic_metadata_sealed ?? null;
    }
  }

  /**
   * Updates the cached `userStatus` for this quest.
   * @param {?Object} status Raw user status payload returned by Discord
   * @returns {Quest}
   */
  _patchUserStatus(status) {
    this.userStatus = status ?? null;
    return this;
  }

  /**
   * The display name of the quest.
   * @type {?string}
   * @readonly
   */
  get name() {
    return this.config?.messages?.quest_name ?? null;
  }

  /**
   * The application ID associated with the quest.
   * @type {?Snowflake}
   * @readonly
   */
  get applicationId() {
    return this.config?.application?.id ?? null;
  }

  /**
   * The application name associated with the quest.
   * @type {?string}
   * @readonly
   */
  get applicationName() {
    return this.config?.application?.name ?? null;
  }

  /**
   * The task configuration object (prefers `task_config_v2`).
   * @type {?Object}
   * @readonly
   */
  get taskConfig() {
    return this.config?.task_config_v2 ?? this.config?.task_config ?? null;
  }

  /**
   * The primary task type for this quest.
   * @type {?string}
   * @readonly
   */
  get taskType() {
    const tasks = this.taskConfig?.tasks;
    if (!tasks) return null;
    return SUPPORTED_TASK_PRIORITY.find(type => tasks[type] != null) ?? Object.keys(tasks)[0] ?? null;
  }

  /**
   * The target value required to complete the primary task.
   * @type {?number}
   * @readonly
   */
  get target() {
    const type = this.taskType;
    if (!type) return null;
    return this.taskConfig?.tasks?.[type]?.target ?? null;
  }

  /**
   * The current progress value for the primary task.
   * @type {number}
   * @readonly
   */
  get progress() {
    const type = this.taskType;
    if (!type) return 0;
    return this.userStatus?.progress?.[type]?.value ?? 0;
  }

  /**
   * The start date of the quest.
   * @type {?Date}
   * @readonly
   */
  get startsAt() {
    return this.config?.starts_at ? new Date(this.config.starts_at) : null;
  }

  /**
   * The expiration date of the quest.
   * @type {?Date}
   * @readonly
   */
  get expiresAt() {
    return this.config?.expires_at ? new Date(this.config.expires_at) : null;
  }

  /**
   * When the user enrolled in the quest.
   * @type {?Date}
   * @readonly
   */
  get enrolledAt() {
    return this.userStatus?.enrolled_at ? new Date(this.userStatus.enrolled_at) : null;
  }

  /**
   * When the user completed the quest.
   * @type {?Date}
   * @readonly
   */
  get completedAt() {
    return this.userStatus?.completed_at ? new Date(this.userStatus.completed_at) : null;
  }

  /**
   * When the user claimed rewards for the quest.
   * @type {?Date}
   * @readonly
   */
  get claimedAt() {
    return this.userStatus?.claimed_at ? new Date(this.userStatus.claimed_at) : null;
  }

  /**
   * Whether the user is currently enrolled in this quest.
   * @type {boolean}
   * @readonly
   */
  get isEnrolled() {
    return Boolean(this.userStatus?.enrolled_at);
  }

  /**
   * Whether the user has completed this quest.
   * @type {boolean}
   * @readonly
   */
  get isCompleted() {
    return Boolean(this.userStatus?.completed_at);
  }

  /**
   * Whether the user has claimed rewards for this quest.
   * @type {boolean}
   * @readonly
   */
  get hasClaimedRewards() {
    return Boolean(this.userStatus?.claimed_at);
  }

  /**
   * Whether this quest only supports mobile video watching and requires Android enrollment headers.
   * @type {boolean}
   * @readonly
   */
  get needsAndroidEnroll() {
    const tasks = this.taskConfig?.tasks;
    return Boolean(tasks?.WATCH_VIDEO_ON_MOBILE) && !tasks?.WATCH_VIDEO;
  }

  /**
   * Checks whether this quest is expired relative to a reference date.
   * @param {Date} [reference=new Date()] Reference date to compare against
   * @returns {boolean}
   */
  isExpired(reference = new Date()) {
    const expires = this.expiresAt;
    if (!expires) return false;
    return reference.getTime() > expires.getTime();
  }

  /**
   * Enrolls the client user in this quest.
   * @param {QuestEnrollOptions} [options] Enrollment options
   * @returns {Promise<Quest>}
   */
  enroll(options) {
    return this.client.quests.enroll(this, options);
  }

  /**
   * Reports video progress for this quest.
   * @param {number} timestamp Playback timestamp in seconds
   * @returns {Promise<Object>}
   */
  sendVideoProgress(timestamp) {
    return this.client.quests.sendVideoProgress(this, timestamp);
  }

  /**
   * Sends a quest heartbeat for this quest.
   * @param {QuestHeartbeatOptions} [options] Heartbeat options
   * @returns {Promise<Object>}
   */
  sendHeartbeat(options) {
    return this.client.quests.sendHeartbeat(this, options);
  }

  /**
   * Claims rewards for this quest.
   * @param {QuestClaimRewardOptions} [options] Claim options
   * @returns {Promise<Object>}
   */
  claimReward(options) {
    return this.client.quests.claimReward(this, options);
  }

  /**
   * Automatically enrolls (if needed) and progresses this quest to completion.
   * <warn>Automating Discord Quest completion violates Discord's Terms of Service and may result in account action.</warn>
   * @param {QuestCompleteOptions} [options] Completion options
   * @returns {Promise<Quest>}
   */
  complete(options) {
    return this.client.quests.complete(this, options);
  }

  toJSON() {
    return {
      id: this.id,
      config: this.config,
      user_status: this.userStatus,
      targeted_content: this.targetedContent,
      preview: this.preview,
      traffic_metadata_raw: this.trafficMetadataRaw,
      traffic_metadata_sealed: this.trafficMetadataSealed,
    };
  }
}

module.exports = Quest;
