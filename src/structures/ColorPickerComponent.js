'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');
const Util = require('../util/Util');

/**
 * Represents a color picker component in a modal.
 * @extends {BaseMessageComponent}
 */
class ColorPickerComponent extends BaseMessageComponent {
  /**
   * @param {ColorPickerComponent|APIColorPickerComponent} [data={}] The data for this color picker component
   */
  constructor(data = {}) {
    super({ type: 'COLOR_PICKER' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);

    /**
     * A unique string to be sent in the interaction when submitted
     * @type {?string}
     */
    this.customId = data.custom_id ?? data.customId ?? null;

    /**
     * Whether selecting a color is required
     * @type {boolean}
     */
    this.required = data.required ?? true;

    /**
     * The default RGB color value
     * @type {?number}
     */
    this.default = data.default ?? null;

    /**
     * The selected RGB color value for modal submission
     * @type {?number}
     */
    this.value = data.value ?? this.default;
  }

  /**
   * Sets the custom id for this color picker component.
   * @param {string} customId The custom id
   * @returns {ColorPickerComponent}
   */
  setCustomId(customId) {
    this.customId = customId;
    return this;
  }

  /**
   * Sets whether this color picker component is required.
   * @param {boolean} [required=true] Whether required
   * @returns {ColorPickerComponent}
   */
  setRequired(required = true) {
    this.required = required;
    return this;
  }

  /**
   * Sets the default color for this color picker component.
   * @param {?ColorResolvable} color The default color
   * @returns {ColorPickerComponent}
   */
  setDefault(color) {
    this.default = color === null || color === undefined ? null : Util.resolveColor(color);
    return this;
  }

  /**
   * Sets the selected color for modal submission.
   * @param {?ColorResolvable} color The selected color
   * @returns {ColorPickerComponent}
   */
  setValue(color) {
    this.value = color === null || color === undefined ? null : Util.resolveColor(color);
    return this;
  }

  /**
   * Transforms this color picker component to a plain API object.
   * @returns {APIColorPickerComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      custom_id: this.customId,
      required: this.required,
      ...(this.default !== null ? { default: this.default } : {}),
    };
  }
}

module.exports = ColorPickerComponent;
