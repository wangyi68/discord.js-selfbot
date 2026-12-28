'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { InteractionTypes, MessageComponentTypes } = require('../util/Constants');
const SnowflakeUtil = require('../util/SnowflakeUtil');
const Util = require('../util/Util');

function serializeModalSubmitInput(component) {
  if (!component) return null;
  const numericType = typeof component.type === 'string' ? MessageComponentTypes[component.type] : component.type;
  const base = {
    ...(component.id !== undefined ? { id: component.id } : {}),
    type: numericType,
    custom_id: component.customId ?? component.custom_id,
  };
  switch (numericType) {
    case MessageComponentTypes.TEXT_INPUT:
      return {
        ...base,
        value: component.value ?? '',
      };
    case MessageComponentTypes.STRING_SELECT:
    case MessageComponentTypes.USER_SELECT:
    case MessageComponentTypes.ROLE_SELECT:
    case MessageComponentTypes.MENTIONABLE_SELECT:
    case MessageComponentTypes.CHANNEL_SELECT:
    case MessageComponentTypes.FILE_UPLOAD:
    case MessageComponentTypes.CHECKBOX_GROUP:
      return {
        ...base,
        values: Array.isArray(component.values) ? component.values : [],
      };
    case MessageComponentTypes.RADIO_GROUP:
      return {
        ...base,
        value: component.value ?? null,
      };
    case MessageComponentTypes.CHECKBOX:
      return {
        ...base,
        value: Boolean(component.value),
      };
    case MessageComponentTypes.COLOR_PICKER:
      return {
        ...base,
        value: component.value ?? null,
      };
    default:
      return null;
  }
}

/**
 * Represents a modal (form) to be shown in response to an interaction
 */
class Modal {
  /**
   * @param {Object} data Modal to clone or raw data
   * @param {Client} client The client constructing this Modal, if provided
   */
  constructor(data = {}, client = null) {
    /**
     * A list of top-level components in the modal (MessageActionRow, LabelComponent, or TextDisplayComponent)
     * @type {Array<MessageActionRow|LabelComponent|TextDisplayComponent>}
     */
    this.components = data.components?.map(c => BaseMessageComponent.create(c, client)).filter(Boolean) ?? [];

    /**
     * A unique string to be sent in the interaction when submitted
     * @type {?string}
     */
    this.customId = data.custom_id;

    /**
     * The title to be displayed on this modal
     * @type {?string}
     */
    this.title = data.title;

    /**
     * Timestamp (Discord epoch) of when this modal was created
     * @type {Snowflake}
     */
    this.nonce = data.nonce;

    /**
     * ID slash / button / menu when modal is displayed
     * @type {Snowflake}
     */
    this.id = data.id;

    /**
     * Application sending the modal
     * @type {?Snowflake}
     */
    this.applicationId = data.application?.id ?? data.application_id ?? null;

    /**
     * The id of the channel the message was sent in
     * @type {Snowflake}
     */
    this.channelId = data.channel_id;

    /**
     * Whether this interaction has already been replied to
     * @type {boolean}
     */
    this.replied = false;

    Object.defineProperty(this, 'client', {
      value: client,
      writable: false,
    });
  }

  /**
   * The id of the guild the message was sent in, if any
   * @type {?Snowflake}
   * @readonly
   */
  get guildId() {
    return this.client.channels.cache.get(this.channelId)?.guildId || null;
  }

  /**
   * The channel that the message was sent in
   * @type {TextBasedChannels}
   * @readonly
   */
  get channel() {
    return this.client.channels.resolve(this.channelId);
  }

  /**
   * The guild the message was sent in (if in a guild channel)
   * @type {?Guild}
   * @readonly
   */
  get guild() {
    return this.client.guilds.resolve(this.guildId) ?? this.channel?.guild ?? null;
  }

  toJSON() {
    return {
      components: this.components.filter(Boolean).map(c => c.toJSON()),
      custom_id: this.customId,
      title: this.title,
      id: this.id,
    };
  }

  /**
   * Reply to this modal with data. (Event only)
   * @returns {Promise<Message|Modal>}
   * @example
   * client.on('interactionModalCreate', modal => {
   *    // Legacy: Modal > ActionRow > TextInput
   *    modal.components[0].components[0].setValue('1+1');
   *    // Modern V2: Modal > Label > InputComponent
   *    modal.components[1].component.setValue('hello');
   *    modal.reply();
   * })
   */
  reply() {
    if (!this.applicationId || !this.client || !this.channelId || this.replied) throw new Error('Modal cannot reply');
    const submittedComponents = [];
    for (const component of this.components) {
      if (!component) continue;
      const numericType = typeof component.type === 'string' ? MessageComponentTypes[component.type] : component.type;
      if (numericType === MessageComponentTypes.ACTION_ROW) {
        const children = (component.components ?? [])
          .filter(child => child && typeof child.value === 'string')
          .map(child => serializeModalSubmitInput(child))
          .filter(Boolean);
        if (children.length > 0) {
          submittedComponents.push({
            ...(component.id !== undefined ? { id: component.id } : {}),
            type: MessageComponentTypes.ACTION_ROW,
            components: children,
          });
        }
      } else if (numericType === MessageComponentTypes.LABEL) {
        const child = serializeModalSubmitInput(component.component);
        if (child) {
          submittedComponents.push({
            ...(component.id !== undefined ? { id: component.id } : {}),
            type: MessageComponentTypes.LABEL,
            component: child,
          });
        }
      } else if (numericType === MessageComponentTypes.TEXT_DISPLAY) {
        submittedComponents.push({
          ...(component.id !== undefined ? { id: component.id } : {}),
          type: MessageComponentTypes.TEXT_DISPLAY,
        });
      }
    }
    const dataFinal = {
      components: submittedComponents,
      custom_id: this.customId,
      id: this.id,
    };
    const nonce = SnowflakeUtil.generate();
    const postData = {
      type: InteractionTypes.MODAL_SUBMIT, // Modal
      application_id: this.applicationId,
      guild_id: this.guildId,
      channel_id: this.channelId,
      data: dataFinal,
      nonce,
      session_id: this.client.sessionId,
    };
    this.client.api.interactions.post({
      data: postData,
    });
    this.replied = true;
    return Util.createPromiseInteraction(this.client, nonce, 5_000, true, this);
  }

  // TypeScript
  /**
   * Check data
   * @type {boolean}
   * @readonly
   */
  get isMessage() {
    return false;
  }
}

module.exports = Modal;
