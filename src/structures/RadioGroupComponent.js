'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents a radio group component in a modal.
 * @extends {BaseMessageComponent}
 */
class RadioGroupComponent extends BaseMessageComponent {
  /**
   * @typedef {Object} RadioGroupOption
   * @property {string} value The dev-defined value of this option
   * @property {string} label The user-facing label of this option
   * @property {?string} [description] Optional description for this option
   * @property {boolean} [default=false] Whether this option is selected by default
   */

  /**
   * @param {RadioGroupComponent|APIRadioGroupComponent} [data={}] The data for this radio group component
   */
  constructor(data = {}) {
    super({ type: 'RADIO_GROUP' });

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
     * Options for this radio group
     * @type {RadioGroupOption[]}
     */
    this.options = (data.options ?? []).map(option => ({
      value: option.value,
      label: option.label,
      description: option.description ?? null,
      default: Boolean(option.default),
    }));

    /**
     * Whether a selection is required
     * @type {boolean}
     */
    this.required = data.required ?? true;

    /**
     * The currently selected option value
     * @type {?string}
     */
    this.value = data.value ?? this.options.find(option => option.default)?.value ?? null;
  }

  /**
   * Sets the custom id for this radio group component.
   * @param {string} customId The custom id
   * @returns {RadioGroupComponent}
   */
  setCustomId(customId) {
    this.customId = customId;
    return this;
  }

  /**
   * Sets the options for this radio group component.
   * @param {RadioGroupOption[]} options The radio options
   * @returns {RadioGroupComponent}
   */
  setOptions(options) {
    this.options = options.map(option => ({
      value: option.value,
      label: option.label,
      description: option.description ?? null,
      default: Boolean(option.default),
    }));
    return this;
  }

  /**
   * Sets whether this radio group component is required.
   * @param {boolean} [required=true] Whether required
   * @returns {RadioGroupComponent}
   */
  setRequired(required = true) {
    this.required = required;
    return this;
  }

  /**
   * Sets the selected option value for modal submission.
   * @param {?string} value The selected option value
   * @returns {RadioGroupComponent}
   */
  setValue(value) {
    this.value = value;
    return this;
  }

  /**
   * Transforms this radio group component to a plain API object.
   * @returns {APIRadioGroupComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      custom_id: this.customId,
      options: this.options.map(option => ({
        value: option.value,
        label: option.label,
        ...(option.description !== null ? { description: option.description } : {}),
        ...(option.default ? { default: option.default } : {}),
      })),
      required: this.required,
    };
  }
}

module.exports = RadioGroupComponent;
