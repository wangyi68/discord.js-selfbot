'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents a single checkbox component in a modal.
 * @extends {BaseMessageComponent}
 */
class CheckboxComponent extends BaseMessageComponent {
  /**
   * @param {CheckboxComponent|APICheckboxComponent} [data={}] The data for this checkbox component
   */
  constructor(data = {}) {
    super({ type: 'CHECKBOX' });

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
     * Whether this checkbox is checked by default
     * @type {boolean}
     */
    this.default = Boolean(data.default);

    /**
     * The current checked value for modal submission
     * @type {boolean}
     */
    this.value = typeof data.value === 'boolean' ? data.value : this.default;
  }

  /**
   * Sets the custom id for this checkbox component.
   * @param {string} customId The custom id
   * @returns {CheckboxComponent}
   */
  setCustomId(customId) {
    this.customId = customId;
    return this;
  }

  /**
   * Sets whether this checkbox is checked by default.
   * @param {boolean} [isDefault=true] Whether checked by default
   * @returns {CheckboxComponent}
   */
  setDefault(isDefault = true) {
    this.default = Boolean(isDefault);
    return this;
  }

  /**
   * Sets the checked state for modal submission.
   * @param {boolean} value Whether checked
   * @returns {CheckboxComponent}
   */
  setValue(value) {
    this.value = Boolean(value);
    return this;
  }

  /**
   * Transforms this checkbox component to a plain API object.
   * @returns {APICheckboxComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      custom_id: this.customId,
      default: this.default,
    };
  }
}

module.exports = CheckboxComponent;
