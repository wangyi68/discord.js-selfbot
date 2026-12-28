'use strict';

const { Buffer } = require('node:buffer');
const EventEmitter = require('node:events');
const { SILENCE_FRAME } = require('../util/Silence');

let davey = null;
try {
  davey = require('@snazzah/davey');
} catch {
  davey = null;
}

const TRANSITION_EXPIRY = 10;
const TRANSITION_EXPIRY_PENDING_DOWNGRADE = 24;
const DEFAULT_DECRYPTION_FAILURE_TOLERANCE = 36;

/**
 * Manages a DAVE (Discord Audio & Video End-to-End Encryption) MLS session for a voice connection.
 * Gracefully degrades when the optional `@snazzah/davey` dependency is not installed.
 * @extends {EventEmitter}
 */
class DaveSession extends EventEmitter {
  /**
   * @param {number} protocolVersion Initial DAVE protocol version negotiated by the voice gateway
   * @param {Snowflake} userId The local user ID
   * @param {Snowflake} channelId The voice channel ID (MLS group ID)
   * @param {Object} [options] Session options
   * @param {number} [options.decryptionFailureTolerance=36] Consecutive decrypt failures before triggering recovery
   */
  constructor(protocolVersion, userId, channelId, options = {}) {
    super();

    /**
     * The negotiated DAVE protocol version (0 means E2EE disabled / downgraded)
     * @type {number}
     */
    this.protocolVersion = protocolVersion;

    /**
     * The local user ID for this DAVE session
     * @type {Snowflake}
     */
    this.userId = userId;

    /**
     * The voice channel ID (MLS group ID) for this DAVE session
     * @type {Snowflake}
     */
    this.channelId = channelId;

    /**
     * The last executed transition ID
     * @type {?number}
     */
    this.lastTransitionId = null;

    /**
     * Pending transitions mapped from transition ID to target protocol version
     * @type {Map<number, number>}
     */
    this.pendingTransitions = new Map();

    /**
     * Whether this session was previously downgraded to protocol version 0
     * @type {boolean}
     */
    this.downgraded = false;

    /**
     * Number of consecutive decryption failures since the last successful frame
     * @type {number}
     */
    this.consecutiveFailures = 0;

    /**
     * Maximum consecutive decryption failures tolerated before invalidating and reinitializing
     * @type {number}
     */
    this.failureTolerance = options.decryptionFailureTolerance ?? DEFAULT_DECRYPTION_FAILURE_TOLERANCE;

    /**
     * Whether the session is currently reinitializing due to an invalid transition
     * @type {boolean}
     */
    this.reinitializing = false;

    /**
     * The underlying `@snazzah/davey` `DAVESession` instance, if active
     * @type {?Object}
     */
    this.session = null;

    /**
     * Reference to the loaded `@snazzah/davey` module (or null if unavailable)
     * @type {?Object}
     * @private
     */
    this._davey = options._davey !== undefined ? options._davey : davey;
  }

  /**
   * Whether the optional `@snazzah/davey` package is installed and loadable.
   * @returns {boolean}
   */
  static isAvailable() {
    return Boolean(davey);
  }

  /**
   * Maximum DAVE protocol version supported by this environment (`0` when `@snazzah/davey` is unavailable).
   * @returns {number}
   */
  static getMaxProtocolVersion() {
    return davey ? davey.DAVE_PROTOCOL_VERSION : 0;
  }

  /**
   * Whether the underlying DAVE session is ready to encrypt/decrypt.
   * @type {boolean}
   * @readonly
   */
  get ready() {
    return Boolean(this.session?.ready);
  }

  /**
   * Whether the underlying DAVE session currently has an active encryption key.
   * @type {boolean}
   * @readonly
   */
  get canEncrypt() {
    return Boolean(this.session?.canEncrypt);
  }

  /**
   * The current 30-digit voice privacy code of the group, or `null` if inactive.
   * @type {?string}
   * @readonly
   */
  get voicePrivacyCode() {
    if (this.protocolVersion === 0 || !this.session?.voicePrivacyCode) {
      return null;
    }
    return this.session.voicePrivacyCode;
  }

  /**
   * Gets the pairwise verification code for another member in the voice group.
   * @param {Snowflake} userId Target user ID
   * @returns {Promise<string>}
   */
  async getVerificationCode(userId) {
    if (!this.session) throw new Error('DAVE session is not available');
    return this.session.getVerificationCode(userId);
  }

  /**
   * Initializes or re-initializes the underlying MLS session and emits a fresh key package when `protocolVersion > 0`.
   * @returns {void}
   */
  reinit() {
    if (!this._davey) {
      this.emit('debug', 'Cannot initialize DAVE session: optional dependency @snazzah/davey is not installed');
      return;
    }

    if (this.protocolVersion > 0) {
      if (this.session) {
        this.session.reinit(this.protocolVersion, this.userId, this.channelId);
        this.emit('debug', `Session reinitialized for protocol version ${this.protocolVersion}`);
      } else {
        this.session = new this._davey.DAVESession(this.protocolVersion, this.userId, this.channelId);
        this.emit('debug', `Session initialized for protocol version ${this.protocolVersion}`);
      }
      /**
       * Emitted when a new serialized MLS key package is ready to be sent via Voice Opcode 26.
       * @event DaveSession#keyPackage
       * @param {Buffer} keyPackage Serialized MLS key package
       */
      this.emit('keyPackage', this.session.getSerializedKeyPackage());
    } else if (this.session) {
      this.session.reset();
      this.session.setPassthroughMode(true, TRANSITION_EXPIRY);
      this.emit('debug', 'Session reset (protocol version 0)');
    }
  }

  /**
   * Sets the external sender package received from Voice Opcode 25.
   * @param {Buffer} externalSender Serialized external sender bytes
   * @returns {void}
   */
  setExternalSender(externalSender) {
    if (!this.session) throw new Error('No DAVE session available');
    this.session.setExternalSender(externalSender);
    this.emit('debug', 'Set MLS external sender');
  }

  /**
   * Handles Voice Opcode 21 (`DAVE_PREPARE_TRANSITION`).
   * @param {{ transition_id: number, protocol_version: number }} data Transition data
   * @returns {boolean} Whether the caller should send Voice Opcode 23 (`DAVE_TRANSITION_READY`)
   */
  prepareTransition(data) {
    this.emit('debug', `Preparing for transition (${data.transition_id}, v${data.protocol_version})`);
    this.pendingTransitions.set(data.transition_id, data.protocol_version);
    if (this.session && typeof this.session.prepareTransition === 'function') {
      try {
        this.session.prepareTransition(data.transition_id, data.protocol_version);
      } catch (error) {
        this.emit('debug', `Native prepareTransition notice (${data.transition_id}): ${error.message}`);
      }
    }
    if (data.transition_id === 0) {
      this.executeTransition(0);
      return false;
    }
    if (data.protocol_version === 0) {
      this.session?.setPassthroughMode(true, TRANSITION_EXPIRY_PENDING_DOWNGRADE);
    }
    return true;
  }

  /**
   * Handles Voice Opcode 22 (`DAVE_EXECUTE_TRANSITION`).
   * @param {number} transitionId The transition ID to execute
   * @returns {boolean} Whether a pending transition was executed
   */
  executeTransition(transitionId) {
    this.emit('debug', `Executing transition (${transitionId})`);
    if (!this.pendingTransitions.has(transitionId)) {
      this.emit('debug', `Received execute transition for unknown id ${transitionId}`);
      return false;
    }

    const oldVersion = this.protocolVersion;
    this.protocolVersion = this.pendingTransitions.get(transitionId);

    if (this.session && typeof this.session.executeTransition === 'function') {
      try {
        this.session.executeTransition(transitionId);
      } catch (error) {
        this.emit('debug', `Native executeTransition notice (${transitionId}): ${error.message}`);
      }
    }

    if (oldVersion !== this.protocolVersion && this.protocolVersion === 0) {
      this.downgraded = true;
      this.session?.setPassthroughMode(true, TRANSITION_EXPIRY);
      this.emit('debug', 'Session downgraded to protocol version 0');
    } else if (transitionId > 0 && this.downgraded) {
      this.downgraded = false;
      this.session?.setPassthroughMode(true, TRANSITION_EXPIRY);
      this.emit('debug', `Session upgraded to protocol version ${this.protocolVersion}`);
    }

    this.reinitializing = false;
    this.lastTransitionId = transitionId;
    this.emit('debug', `Transition executed (v${oldVersion} -> v${this.protocolVersion}, id: ${transitionId})`);
    this.pendingTransitions.delete(transitionId);
    return true;
  }

  /**
   * Handles Voice Opcode 24 (`DAVE_PREPARE_EPOCH`).
   * @param {{ epoch: number, protocol_version: number }} data Epoch data
   * @returns {void}
   */
  prepareEpoch(data) {
    this.emit('debug', `Preparing for epoch (${data.epoch}, v${data.protocol_version})`);
    if (data.epoch === 1) {
      this.protocolVersion = data.protocol_version;
      this.reinit();
    }
  }

  /**
   * Invalidates a broken transition (emitting Voice Opcode 31) and reinitializes the MLS session.
   * @param {number} transitionId The failed transition ID
   * @returns {void}
   */
  recoverFromInvalidTransition(transitionId) {
    if (this.reinitializing) return;
    this.emit('debug', `Invalidating transition ${transitionId}`);
    this.reinitializing = true;
    this.consecutiveFailures = 0;
    /**
     * Emitted when a commit/welcome or decryption failure requires sending Voice Opcode 31.
     * @event DaveSession#invalidateTransition
     * @param {number} transitionId The transition ID to invalidate
     */
    this.emit('invalidateTransition', transitionId);
    this.reinit();
  }

  /**
   * Processes binary MLS proposals from Voice Opcode 27.
   * @param {Buffer} payload Binary payload (byte 0: operation type, bytes 1..end: proposals vector)
   * @param {Set<Snowflake>|Array<Snowflake>} connectedClients Currently connected user IDs
   * @returns {?Buffer} Concatenated commit (+ optional welcome) buffer to send via Voice Opcode 28, or null
   */
  processProposals(payload, connectedClients) {
    if (!this.session) throw new Error('No DAVE session available');
    const operationType = payload.readUInt8(0);
    const { commit, welcome } = this.session.processProposals(
      operationType,
      payload.subarray(1),
      Array.from(connectedClients),
    );
    this.emit('debug', 'MLS proposals processed');
    if (!commit) return null;
    return welcome ? Buffer.concat([commit, welcome]) : commit;
  }

  /**
   * Processes a binary MLS commit from Voice Opcode 29.
   * @param {Buffer} payload Binary payload (bytes 0..1: uint16BE transition_id, bytes 2..end: commit)
   * @returns {{ transitionId: number, success: boolean, prepared: boolean }}
   */
  processCommit(payload) {
    if (!this.session) throw new Error('No DAVE session available');
    const transitionId = payload.readUInt16BE(0);
    try {
      const shouldPrepare = this.session.processCommit(payload.subarray(2));
      const prepared = shouldPrepare !== false;
      if (prepared) {
        if (typeof this.session.prepareTransition === 'function') {
          this.session.prepareTransition(transitionId, this.protocolVersion);
        }
        if (transitionId === 0) {
          if (typeof this.session.executeTransition === 'function') {
            this.session.executeTransition(0);
          }
          this.reinitializing = false;
          this.lastTransitionId = 0;
        } else {
          this.pendingTransitions.set(transitionId, this.protocolVersion);
        }
      }
      this.emit('debug', `MLS commit processed (transition id: ${transitionId}, prepared: ${prepared})`);
      return { transitionId, success: true, prepared };
    } catch (error) {
      this.emit('debug', `MLS commit errored for transition ${transitionId}: ${error}`);
      this.recoverFromInvalidTransition(transitionId);
      return { transitionId, success: false, prepared: false };
    }
  }

  /**
   * Processes a binary MLS welcome from Voice Opcode 30.
   * @param {Buffer} payload Binary payload (bytes 0..1: uint16BE transition_id, bytes 2..end: welcome)
   * @param {Set<Snowflake>|Array<Snowflake>} [connectedClients] Currently connected user IDs
   * @returns {{ transitionId: number, success: boolean }}
   */
  processWelcome(payload, connectedClients) {
    if (!this.session) throw new Error('No DAVE session available');
    const transitionId = payload.readUInt16BE(0);
    try {
      const recognized = connectedClients ? Array.from(connectedClients) : undefined;
      this.session.processWelcome(payload.subarray(2), recognized);
      if (typeof this.session.prepareTransition === 'function') {
        this.session.prepareTransition(transitionId, this.protocolVersion);
      }
      if (transitionId === 0) {
        if (typeof this.session.executeTransition === 'function') {
          this.session.executeTransition(0);
        }
        this.reinitializing = false;
        this.lastTransitionId = 0;
      } else {
        this.pendingTransitions.set(transitionId, this.protocolVersion);
      }
      this.emit('debug', `MLS welcome processed (transition id: ${transitionId})`);
      return { transitionId, success: true };
    } catch (error) {
      this.emit('debug', `MLS welcome errored for transition ${transitionId}: ${error}`);
      this.recoverFromInvalidTransition(transitionId);
      return { transitionId, success: false };
    }
  }

  /**
   * End-to-end encrypts an Opus audio frame prior to RTP transport encryption.
   * Passes through silence frames and frames when DAVE is inactive or not yet ready.
   * @param {Buffer} packet Raw Opus frame
   * @returns {Buffer}
   */
  encryptOpus(packet) {
    if (
      this.protocolVersion === 0 ||
      !this.session?.ready ||
      this.session.canEncrypt === false ||
      SILENCE_FRAME.equals(packet)
    ) {
      return packet;
    }
    return this.session.encryptOpus(packet);
  }

  /**
   * End-to-end encrypts an encoded video frame prior to RTP packetization/transport encryption.
   * Safely falls back to the input frame if DAVE is inactive or the codec transform is unsupported.
   * @param {string} codecName Video codec name (`H264`, `H265`, `VP8`, `VP9`, `AV1`)
   * @param {Buffer} frame Encoded video frame bytes
   * @returns {Buffer}
   */
  encryptVideo(codecName, frame) {
    if (this.protocolVersion === 0 || !this.session?.ready || this.session.canEncrypt === false || !this._davey) {
      return frame;
    }
    const codec = this._davey.Codec?.[codecName];
    const mediaType = this._davey.MediaType?.VIDEO ?? 1;
    if (!codec) return frame;
    try {
      return this.session.encrypt(mediaType, codec, frame);
    } catch (error) {
      this.emit('debug', `Video DAVE encrypt skipped (${codecName}): ${error.message}`);
      return frame;
    }
  }

  /**
   * End-to-end decrypts a media payload received after RTP transport decryption.
   * Returns `null` when a frame could not be decrypted and should be silently dropped.
   * @param {Buffer} packet Media payload bytes
   * @param {Snowflake} userId Sender user ID
   * @param {'AUDIO'|'VIDEO'} [mediaType='AUDIO'] Media type
   * @returns {?Buffer}
   */
  decrypt(packet, userId, mediaType = 'AUDIO') {
    if (!this.session || !this._davey) return packet;
    if (mediaType === 'AUDIO' && SILENCE_FRAME.equals(packet)) return packet;

    const canDecrypt = this.session.ready && (this.protocolVersion !== 0 || this.session.canPassthrough(userId));
    if (!canDecrypt) return packet;

    const mt = mediaType === 'VIDEO' ? (this._davey.MediaType?.VIDEO ?? 1) : (this._davey.MediaType?.AUDIO ?? 0);
    try {
      const buffer = this.session.decrypt(userId, mt, packet);
      this.consecutiveFailures = 0;
      return buffer;
    } catch (error) {
      if (!this.reinitializing && this.pendingTransitions.size === 0) {
        this.consecutiveFailures++;
        this.emit('debug', `Failed to decrypt a packet (${this.consecutiveFailures} consecutive fails)`);
        if (this.consecutiveFailures > this.failureTolerance) {
          if (this.lastTransitionId !== null) {
            this.recoverFromInvalidTransition(this.lastTransitionId);
          } else {
            this.emit('debug', `Decryption failure tolerance exceeded with no prior transition: ${error.message}`);
          }
        }
      } else if (this.reinitializing) {
        this.emit('debug', 'Failed to decrypt a packet (reinitializing session)');
      } else if (this.pendingTransitions.size > 0) {
        this.emit('debug', `Failed to decrypt a packet (${this.pendingTransitions.size} pending transition[s])`);
      }
      return null;
    }
  }

  /**
   * Resets and cleans up the underlying DAVE session.
   * @returns {void}
   */
  destroy() {
    this.protocolVersion = 0;
    this.pendingTransitions.clear();
    try {
      this.session?.reset();
    } catch {
      // Ignore cleanup errors
    }
    this.session = null;
  }
}

module.exports = DaveSession;
