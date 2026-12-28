'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents a file upload component in a modal.
 * @extends {BaseMessageComponent}
 */
class FileUploadComponent extends BaseMessageComponent {
  /**
   * @param {FileUploadComponent|APIFileUploadComponent} [data={}] The data for this file upload component
   */
  constructor(data = {}) {
    super({ type: 'FILE_UPLOAD' });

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
     * The minimum number of files required
     * @type {?number}
     */
    this.minValues = data.min_values ?? data.minValues ?? null;

    /**
     * The maximum number of files allowed
     * @type {?number}
     */
    this.maxValues = data.max_values ?? data.maxValues ?? null;

    /**
     * Allowed file MIME types or categories
     * @type {?string[]}
     */
    this.fileTypes = data.file_types ?? data.fileTypes ?? null;

    /**
     * Whether this file upload component is required
     * @type {boolean}
     */
    this.required = data.required ?? true;

    /**
     * Selected attachment IDs for modal submission
     * @type {Snowflake[]}
     */
    this.values = Array.isArray(data.values) ? [...data.values] : [];
  }

  /**
   * Sets the custom id for this file upload component.
   * @param {string} customId The custom id
   * @returns {FileUploadComponent}
   */
  setCustomId(customId) {
    this.customId = customId;
    return this;
  }

  /**
   * Sets the minimum number of files.
   * @param {?number} minValues The minimum number of files
   * @returns {FileUploadComponent}
   */
  setMinValues(minValues) {
    this.minValues = minValues;
    return this;
  }

  /**
   * Sets the maximum number of files.
   * @param {?number} maxValues The maximum number of files
   * @returns {FileUploadComponent}
   */
  setMaxValues(maxValues) {
    this.maxValues = maxValues;
    return this;
  }

  /**
   * Sets the allowed file types.
   * @param {?string[]} fileTypes Allowed file types
   * @returns {FileUploadComponent}
   */
  setFileTypes(fileTypes) {
    this.fileTypes = fileTypes;
    return this;
  }

  /**
   * Sets whether this component is required.
   * @param {boolean} [required=true] Whether required
   * @returns {FileUploadComponent}
   */
  setRequired(required = true) {
    this.required = required;
    return this;
  }

  /**
   * Sets the submitted attachment IDs for this component.
   * @param {Snowflake[]} values Uploaded attachment IDs
   * @returns {FileUploadComponent}
   */
  setValues(values) {
    this.values = [...values];
    return this;
  }

  /**
   * Transforms this file upload component to a plain API object.
   * @returns {APIFileUploadComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      custom_id: this.customId,
      ...(this.minValues !== null ? { min_values: this.minValues } : {}),
      ...(this.maxValues !== null ? { max_values: this.maxValues } : {}),
      ...(this.fileTypes !== null ? { file_types: this.fileTypes } : {}),
      required: this.required,
    };
  }
}

module.exports = FileUploadComponent;
