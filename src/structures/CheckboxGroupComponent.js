'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents a checkbox group component in a modal.
 * @extends {BaseMessageComponent}
 */
class CheckboxGroupComponent extends BaseMessageComponent {
  /**
   * @typedef {Object} CheckboxGroupOption
   * @property {string} value The dev-defined value of this option
   * @property {string} label The user-facing label of this option
   * @property {?string} [description] Optional description for this option
   * @property {boolean} [default=false] Whether this option is selected by default
   */

  /**
   * @param {CheckboxGroupComponent|APICheckboxGroupComponent} [data={}] The data for this checkbox group component
   */
  constructor(data = {}) {
    super({ type: 'CHECKBOX_GROUP' });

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
     * Options for this checkbox group
     * @type {CheckboxGroupOption[]}
     */
    this.options = (data.options ?? []).map(option => ({
      value: option.value,
      label: option.label,
      description: option.description ?? null,
      default: Boolean(option.default),
    }));

    /**
     * The minimum number of selections required
     * @type {?number}
     */
    this.minValues = data.min_values ?? data.minValues ?? null;

    /**
     * The maximum number of selections allowed
     * @type {?number}
     */
    this.maxValues = data.max_values ?? data.maxValues ?? null;

    /**
     * Whether this checkbox group component is required
     * @type {boolean}
     */
    this.required = data.required ?? true;

    /**
     * The currently selected option values
     * @type {string[]}
     */
    this.values = Array.isArray(data.values)
      ? [...data.values]
      : this.options.filter(option => option.default).map(option => option.value);
  }

  /**
   * Sets the custom id for this checkbox group component.
   * @param {string} customId The custom id
   * @returns {CheckboxGroupComponent}
   */
  setCustomId(customId) {
    this.customId = customId;
    return this;
  }

  /**
   * Sets the options for this checkbox group component.
   * @param {CheckboxGroupOption[]} options The checkbox options
   * @returns {CheckboxGroupComponent}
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
   * Sets the minimum number of selections.
   * @param {?number} minValues Minimum selections
   * @returns {CheckboxGroupComponent}
   */
  setMinValues(minValues) {
    this.minValues = minValues;
    return this;
  }

  /**
   * Sets the maximum number of selections.
   * @param {?number} maxValues Maximum selections
   * @returns {CheckboxGroupComponent}
   */
  setMaxValues(maxValues) {
    this.maxValues = maxValues;
    return this;
  }

  /**
   * Sets whether this checkbox group component is required.
   * @param {boolean} [required=true] Whether required
   * @returns {CheckboxGroupComponent}
   */
  setRequired(required = true) {
    this.required = required;
    return this;
  }

  /**
   * Sets the selected option values for modal submission.
   * @param {string[]} values Selected values
   * @returns {CheckboxGroupComponent}
   */
  setValues(values) {
    this.values = [...values];
    return this;
  }

  /**
   * Transforms this checkbox group component to a plain API object.
   * @returns {APICheckboxGroupComponent}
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
      ...(this.minValues !== null ? { min_values: this.minValues } : {}),
      ...(this.maxValues !== null ? { max_values: this.maxValues } : {}),
      required: this.required,
    };
  }
}

module.exports = CheckboxGroupComponent;
