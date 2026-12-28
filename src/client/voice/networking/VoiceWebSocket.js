'use strict';

const EventEmitter = require('events');
const { Buffer } = require('node:buffer');
const { setTimeout, setInterval } = require('node:timers');
const DaveSession = require('./DaveSession');
const WebSocket = require('../../../WebSocket');
const { Error } = require('../../../errors');
const { VoiceCloseCodes, VoiceOpcodes } = require('../../../util/Constants');

const FATAL_VOICE_CLOSE_CODES = new Set([
  4004, // AUTHENTICATION_FAILED
  4006, // SESSION_NO_LONGER_VALID
  4009, // SESSION_TIMEOUT
  4011, // SERVER_NOT_FOUND
  4012, // UNKNOWN_PROTOCOL
  4014, // DISCONNECTED
  4016, // UNKNOWN_ENCRYPTION_MODE
  4017, // E2EE_REQUIRED
  4020, // BAD_REQUEST
  4021, // RATE_LIMITED
  4022, // CALL_TERMINATED
]);

/**
 * Represents a Voice Connection's WebSocket.
 * @extends {EventEmitter}
 * @private
 */
class VoiceWebSocket extends EventEmitter {
  constructor(connection) {
    super();
    /**
     * The Voice Connection that this WebSocket serves
     * @type {VoiceConnection}
     */
    this.connection = connection;

    /**
     * How many connection attempts have been made
     * @type {number}
     */
    this.attempts = 0;

    this._sequenceNumber = -1;

    /**
     * User IDs currently connected to the voice session (used for DAVE MLS validation)
     * @type {Set<Snowflake>}
     */
    this.connectedClients = new Set();

    /**
     * Active DAVE E2EE session for this voice WebSocket, if initialized
     * @type {?DaveSession}
     */
    this.dave = null;

    this.dead = false;
    this.connection.on('closing', this.shutdown.bind(this));
  }

  /**
   * The client of this voice WebSocket
   * @type {Client}
   * @readonly
   */
  get client() {
    return this.connection.client;
  }

  shutdown() {
    this.emit('debug', `[WS] shutdown requested`);
    this.dead = true;
    this.reset();
  }

  /**
   * Resets the current WebSocket.
   */
  reset() {
    this.emit('debug', `[WS] reset requested`);
    if (this.ws) {
      if (this.ws.readyState !== WebSocket.CLOSED) this.ws.close();
      this.ws = null;
    }
    this.clearHeartbeat();
    if (this.dave) {
      this.dave.destroy();
      if (this.connection.daveSession === this.dave) this.connection.daveSession = null;
      this.dave = null;
    }
    this.connectedClients.clear();
  }

  /**
   * Starts connecting to the Voice WebSocket Server.
   */
  connect() {
    this.emit('debug', `[WS] connect requested`);
    if (this.dead) return;
    if (this.ws) this.reset();
    if (this.attempts >= 5) {
      this.emit('debug', new Error('VOICE_CONNECTION_ATTEMPTS_EXCEEDED', this.attempts));
      return;
    }

    this.attempts++;

    /**
     * The actual WebSocket used to connect to the Voice WebSocket Server.
     * @type {WebSocket}
     */
    this.ws = WebSocket.create(`wss://${this.connection.authentication.endpoint}/`, { v: 8 });
    this.emit('debug', `[WS] connecting, ${this.attempts} attempts, ${this.ws.url}`);
    this.ws.onopen = this.onOpen.bind(this);
    this.ws.onmessage = this.onMessage.bind(this);
    this.ws.onclose = this.onClose.bind(this);
    this.ws.onerror = this.onError.bind(this);
  }

  /**
   * Sends data to the WebSocket if it is open.
   * @param {string} data The data to send to the WebSocket
   * @returns {Promise<string>}
   */
  send(data) {
    this.emit('debug', `[WS] >> ${data}`);
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) throw new Error('WS_NOT_OPEN', data);
      this.ws.send(data, null, error => {
        if (error) reject(error);
        else resolve(data);
      });
    });
  }

  /**
   * JSON.stringify's a packet and then sends it to the WebSocket Server.
   * @param {Object} packet The packet to send
   * @returns {Promise<string>}
   */
  async sendPacket(packet) {
    packet = JSON.stringify(packet);
    return this.send(packet);
  }

  /**
   * Sends a binary DAVE MLS packet over the WebSocket (`[opcode, ...payload]`, no sequence number).
   * @param {number} opcode The Voice opcode
   * @param {Buffer|Uint8Array} payload The binary payload bytes
   * @returns {Promise<Buffer>}
   */
  sendBinary(opcode, payload) {
    const message = Buffer.concat([Buffer.from([opcode]), Buffer.from(payload)]);
    this.emit('debug', `[WS] >> [bin] opcode ${opcode}, ${payload.byteLength} bytes`);
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('WS_NOT_OPEN', `binary opcode ${opcode}`));
        return;
      }
      this.ws.send(message, null, error => {
        if (error) reject(error);
        else resolve(message);
      });
    });
  }

  /**
   * Initializes the DAVE E2EE session wrapper for this WebSocket.
   * @param {number} protocolVersion Negotiated DAVE protocol version from SESSION_DESCRIPTION
   * @returns {DaveSession}
   * @private
   */
  _initDaveSession(protocolVersion) {
    if (this.dave) {
      this.dave.removeAllListeners();
      this.dave.destroy();
    }
    const dave = new DaveSession(protocolVersion, this.client.user.id, this.connection.channel.id);
    dave.on('debug', msg => this.emit('debug', `[DAVE] ${msg}`));
    dave.on('keyPackage', keyPackage => {
      this.sendBinary(VoiceOpcodes.DAVE_MLS_KEY_PACKAGE, keyPackage).catch(err => this.emit('debug', err));
    });
    dave.on('invalidateTransition', transitionId => {
      this.sendPacket({
        op: VoiceOpcodes.DAVE_MLS_INVALID_COMMIT_WELCOME,
        d: { transition_id: transitionId },
      }).catch(err => this.emit('debug', err));
    });
    this.dave = dave;
    this.connection.daveSession = dave;
    dave.reinit();
    return dave;
  }

  /**
   * Called whenever the WebSocket opens.
   */
  onOpen() {
    this.emit('debug', `[WS] opened at gateway ${this.connection.authentication.endpoint}`);
    const maxDaveVersion = DaveSession.getMaxProtocolVersion();
    if (maxDaveVersion === 0) {
      this.emit(
        'debug',
        '[DAVE] Optional dependency @snazzah/davey is not installed; connecting with max_dave_protocol_version=0 (non-stage channels may reject with close code 4017)',
      );
    }
    this.sendPacket({
      op: VoiceOpcodes.IDENTIFY,
      d: {
        server_id: this.connection.serverId || this.connection.channel.guild?.id || this.connection.channel.id,
        user_id: this.client.user.id,
        token: this.connection.authentication.token,
        session_id: this.connection.authentication.sessionId,
        max_dave_protocol_version: maxDaveVersion,
        streams: [{ type: 'screen', rid: '100', quality: 100 }],
        video: true,
      },
    }).catch(() => {
      this.emit('error', new Error('VOICE_JOIN_SOCKET_CLOSED'));
    });
  }

  /**
   * Called whenever a message is received from the WebSocket.
   * Binary frames (DAVE MLS opcodes 25, 27, 29, 30) are parsed prior to JSON decoding.
   * @param {MessageEvent} event The message event that was received
   * @returns {void}
   */
  onMessage(event) {
    try {
      const { data } = event;
      if (Buffer.isBuffer(data) || data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
        const buffer = Buffer.isBuffer(data)
          ? data
          : data instanceof ArrayBuffer
            ? Buffer.from(data)
            : Buffer.from(data.buffer, data.byteOffset, data.byteLength);
        if (buffer.byteLength < 3) return;
        const seq = buffer.readUInt16BE(0);
        const op = buffer.readUInt8(2);
        const payload = buffer.subarray(3);
        this._sequenceNumber = seq;
        this.emit('debug', `[WS] << [bin] opcode ${op}, seq ${seq}, ${payload.byteLength} bytes`);
        this.onBinaryPacket(op, payload);
        return;
      }
      this.onPacket(WebSocket.unpack(data, 'json'));
    } catch (error) {
      this.onError(error);
    }
  }

  /**
   * Called whenever the connection to the WebSocket server is lost.
   * @param {CloseEvent} event The WebSocket close event
   */
  onClose(event) {
    const closeName = VoiceCloseCodes[event.code];
    this.emit(
      'debug',
      `[WS] closed with code ${event.code}${closeName ? ` (${closeName})` : ''} and reason: ${event.reason}`,
    );
    if (FATAL_VOICE_CLOSE_CODES.has(event.code)) {
      this.dead = true;
      this.clearHeartbeat();
      if (this.dave) {
        this.dave.destroy();
        if (this.connection.daveSession === this.dave) this.connection.daveSession = null;
        this.dave = null;
      }
      const message =
        event.code === 4017
          ? 'Voice gateway rejected connection with close code 4017 (E2EE/DAVE protocol required). Ensure @snazzah/davey is installed.'
          : `Voice WebSocket closed with fatal code ${event.code}${closeName ? ` (${closeName})` : ''}${event.reason ? `: ${event.reason}` : ''}`;
      const err = new globalThis.Error(message);
      err.code = event.code;
      this.emit('error', err);
      return;
    }
    if (!this.dead) setTimeout(this.connect.bind(this), this.attempts * 1000).unref();
  }

  /**
   * Called whenever an error occurs with the WebSocket.
   * @param {Error} error The error that occurred
   */
  onError(error) {
    this.emit('debug', `[WS] Error: ${error}`);
    this.emit('error', error);
  }

  /**
   * Called whenever a valid packet is received from the WebSocket.
   * @param {Object} packet The received packet
   */
  onPacket(packet) {
    this.emit('debug', `[WS] << ${JSON.stringify(packet)}`);
    if (packet.seq) this._sequenceNumber = packet.seq;
    switch (packet.op) {
      case VoiceOpcodes.HELLO:
        this.setHeartbeat(packet.d.heartbeat_interval);
        break;
      case VoiceOpcodes.READY:
        /**
         * Emitted once the voice WebSocket receives the ready packet.
         * @param {Object} packet The received packet
         * @event VoiceWebSocket#ready
         */
        this.emit('ready', packet.d);
        this.connection.setVideoStatus(false);
        break;
      /* eslint-disable no-case-declarations */
      case VoiceOpcodes.SESSION_DESCRIPTION:
        packet.d.secret_key = new Uint8Array(packet.d.secret_key);
        this._initDaveSession(packet.d.dave_protocol_version ?? 0);
        /**
         * Emitted once the Voice Websocket receives a description of this voice session.
         * @param {Object} packet The received packet
         * @event VoiceWebSocket#sessionDescription
         */
        this.emit('sessionDescription', packet.d);
        break;
      case VoiceOpcodes.CLIENTS_CONNECT:
        if (Array.isArray(packet.d?.user_ids)) {
          for (const userId of packet.d.user_ids) {
            this.connectedClients.add(userId);
          }
        }
        break;
      case VoiceOpcodes.CLIENT_DISCONNECT:
        if (packet.d?.user_id) {
          this.connectedClients.delete(packet.d.user_id);
        }
        const streamInfo = this.connection.receiver && this.connection.receiver.packets.streams.get(packet.d.user_id);
        if (streamInfo) {
          this.connection.receiver.packets.streams.delete(packet.d.user_id);
          streamInfo.stream.push(null);
        }
        break;
      case VoiceOpcodes.DAVE_PREPARE_TRANSITION:
        if (this.dave) {
          const shouldAck = this.dave.prepareTransition(packet.d);
          if (shouldAck) {
            this.sendPacket({
              op: VoiceOpcodes.DAVE_TRANSITION_READY,
              d: { transition_id: packet.d.transition_id },
            }).catch(err => this.emit('debug', err));
          }
          if (packet.d.transition_id === 0) {
            this.emit('daveTransitioned', 0);
          }
        }
        break;
      case VoiceOpcodes.DAVE_EXECUTE_TRANSITION:
        if (this.dave && this.dave.executeTransition(packet.d.transition_id)) {
          this.emit('daveTransitioned', packet.d.transition_id);
        }
        break;
      case VoiceOpcodes.DAVE_PREPARE_EPOCH:
        if (this.dave) {
          this.dave.prepareEpoch(packet.d);
        }
        break;
      case VoiceOpcodes.SPEAKING:
        /**
         * Emitted whenever a speaking packet is received.
         * @param {Object} data
         * @event VoiceWebSocket#startSpeaking
         */
        this.emit('startSpeaking', packet.d);
        break;
      case VoiceOpcodes.SOURCES:
        /**
         * Emitted whenever a streaming packet is received.
         * @param {Object} data
         * @event VoiceWebSocket#startStreaming
         */
        this.emit('startStreaming', packet.d);
        break;
      default:
        /**
         * Emitted when an unhandled packet is received.
         * @param {Object} packet
         * @event VoiceWebSocket#unknownPacket
         */
        this.emit('unknownPacket', packet);
        break;
    }
  }

  /**
   * Called whenever a binary DAVE MLS packet is received from the Voice WebSocket.
   * @param {number} op Voice opcode
   * @param {Buffer} payload Binary payload bytes (after 2-byte seq and 1-byte opcode)
   */
  onBinaryPacket(op, payload) {
    if (!this.dave) return;
    switch (op) {
      case VoiceOpcodes.DAVE_MLS_EXTERNAL_SENDER:
        this.dave.setExternalSender(payload);
        break;
      case VoiceOpcodes.DAVE_MLS_PROPOSALS: {
        const commitWelcome = this.dave.processProposals(payload, this.connectedClients);
        if (commitWelcome) {
          this.sendBinary(VoiceOpcodes.DAVE_MLS_COMMIT_WELCOME, commitWelcome).catch(err => this.emit('debug', err));
        }
        break;
      }
      case VoiceOpcodes.DAVE_MLS_ANNOUNCE_COMMIT_TRANSITION: {
        const { transitionId, success, prepared } = this.dave.processCommit(payload);
        if (success && prepared) {
          if (transitionId === 0) {
            this.emit('daveTransitioned', 0);
          } else {
            this.sendPacket({
              op: VoiceOpcodes.DAVE_TRANSITION_READY,
              d: { transition_id: transitionId },
            }).catch(err => this.emit('debug', err));
          }
        }
        break;
      }
      case VoiceOpcodes.DAVE_MLS_WELCOME: {
        const { transitionId, success } = this.dave.processWelcome(payload, this.connectedClients);
        if (success) {
          if (transitionId === 0) {
            this.emit('daveTransitioned', 0);
          } else {
            this.sendPacket({
              op: VoiceOpcodes.DAVE_TRANSITION_READY,
              d: { transition_id: transitionId },
            }).catch(err => this.emit('debug', err));
          }
        }
        break;
      }
      default:
        this.emit('unknownPacket', { op, payload });
        break;
    }
  }

  /**
   * Sets an interval at which to send a heartbeat packet to the WebSocket.
   * @param {number} interval The interval at which to send a heartbeat packet
   */
  setHeartbeat(interval) {
    if (!interval || isNaN(interval)) {
      this.onError(new Error('VOICE_INVALID_HEARTBEAT'));
      return;
    }
    if (this.heartbeatInterval) {
      /**
       * Emitted whenever the voice WebSocket encounters a non-fatal error.
       * @param {string} warn The warning
       * @event VoiceWebSocket#warn
       */
      this.emit('warn', 'A voice heartbeat interval is being overwritten');
      clearInterval(this.heartbeatInterval);
    }
    this.heartbeatInterval = setInterval(this.sendHeartbeat.bind(this), interval).unref();
  }

  /**
   * Clears a heartbeat interval, if one exists.
   */
  clearHeartbeat() {
    if (!this.heartbeatInterval) {
      this.emit('warn', 'Tried to clear a heartbeat interval that does not exist');
      return;
    }
    clearInterval(this.heartbeatInterval);
    this.heartbeatInterval = null;
  }

  /**
   * Sends a heartbeat packet.
   */
  sendHeartbeat() {
    this.sendPacket({
      op: VoiceOpcodes.HEARTBEAT,
      d: {
        t: Date.now(),
        seq_ack: this._sequenceNumber,
      },
    }).catch(() => {
      this.emit('warn', 'Tried to send heartbeat, but connection is not open');
      this.clearHeartbeat();
    });
  }
}

module.exports = VoiceWebSocket;
