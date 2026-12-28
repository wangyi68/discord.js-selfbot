'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MenuActionItemStyles, MessageComponentTypes } = require('../util/Constants');
const Util = require('../util/Util');

/**
 * Represents a menu action item component inside an {@link OverflowMenuComponent}.
 * @extends {BaseMessageComponent}
 */
class MenuActionItemComponent extends BaseMessageComponent {
  /**
   * @param {MenuActionItemComponent|APIMenuActionItemComponent} [data={}] The data for this menu action item component
   */
  constructor(data = {}) {
    super({ type: 'MENU_ACTION_ITEM' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);

    /**
     * A unique string to be sent in the interaction when clicked
     * @type {?string}
     */
    this.customId = data.custom_id ?? data.customId ?? null;

    /**
     * The URL this item links to, if it is a Link style item
     * @type {?string}
     */
    this.url = data.url ?? null;

    /**
     * The label displayed on this menu action item
     * @type {?string}
     */
    this.label = data.label ?? null;

    /**
     * Optional description displayed on this menu action item
     * @type {?string}
     */
    this.description = data.description ?? null;

    /**
     * Emoji displayed on this menu action item
     * @type {?RawEmoji}
     */
    this.emoji = data.emoji ? Util.resolvePartialEmoji(data.emoji) : null;

    /**
     * Whether this menu action item is disabled
     * @type {boolean}
     */
    this.disabled = data.disabled ?? false;

    /**
     * The style of this menu action item
     * @type {?MenuActionItemStyle}
     */
    this.style = data.style ? MenuActionItemComponent.resolveStyle(data.style) : null;
  }

  /**
   * Sets the custom id for this menu action item.
   * @param {string} customId The custom id
   * @returns {MenuActionItemComponent}
   */
  setCustomId(customId) {
    this.customId = customId;
    return this;
  }

  /**
   * Sets the URL for this menu action item.
   * @param {string} url The link URL
   * @returns {MenuActionItemComponent}
   */
  setURL(url) {
    this.url = url;
    return this;
  }

  /**
   * Sets the label for this menu action item.
   * @param {string} label The label text
   * @returns {MenuActionItemComponent}
   */
  setLabel(label) {
    this.label = label;
    return this;
  }

  /**
   * Sets the description for this menu action item.
   * @param {?string} description The description text
   * @returns {MenuActionItemComponent}
   */
  setDescription(description) {
    this.description = description;
    return this;
  }

  /**
   * Sets the emoji for this menu action item.
   * @param {EmojiIdentifierResolvable} emoji The emoji
   * @returns {MenuActionItemComponent}
   */
  setEmoji(emoji) {
    this.emoji = emoji ? Util.resolvePartialEmoji(emoji) : null;
    return this;
  }

  /**
   * Sets whether this menu action item is disabled.
   * @param {boolean} [disabled=true] Whether disabled
   * @returns {MenuActionItemComponent}
   */
  setDisabled(disabled = true) {
    this.disabled = disabled;
    return this;
  }

  /**
   * Sets the style for this menu action item.
   * @param {MenuActionItemStyle|number} style The style
   * @returns {MenuActionItemComponent}
   */
  setStyle(style) {
    this.style = MenuActionItemComponent.resolveStyle(style);
    return this;
  }

  /**
   * Transforms this menu action item component to a plain API object.
   * @returns {APIMenuActionItemComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      label: this.label,
      ...(this.description !== null ? { description: this.description } : {}),
      ...(this.emoji ? { emoji: this.emoji } : {}),
      disabled: this.disabled,
      ...(this.style ? { style: MenuActionItemStyles[this.style] } : {}),
      ...(this.url ? { url: this.url } : { custom_id: this.customId }),
    };
  }

  /**
   * Resolves the style of a menu action item.
   * @param {MenuActionItemStyle|number} style The style to resolve
   * @returns {MenuActionItemStyle}
   * @private
   */
  static resolveStyle(style) {
    return typeof style === 'string' ? style : MenuActionItemStyles[style];
  }
}

module.exports = MenuActionItemComponent;
