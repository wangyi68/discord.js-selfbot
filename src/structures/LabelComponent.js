'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents a label component wrapping an interactive component in a modal.
 * @extends {BaseMessageComponent}
 */
class LabelComponent extends BaseMessageComponent {
  /**
   * @typedef {TextInputComponent|MessageSelectMenu|FileUploadComponent|RadioGroupComponent|CheckboxGroupComponent|CheckboxComponent|ColorPickerComponent} LabelChildComponent
   */

  /**
   * @param {LabelComponent|APILabelComponent} [data={}] The data for this label component
   * @param {Client} [client] The client constructing this component, if provided
   */
  constructor(data = {}, client = null) {
    super({ type: 'LABEL' });

    this.setup(data, client);
  }

  setup(data, client = null) {
    super.setup(data);

    /**
     * The label text displayed above the component
     * @type {?string}
     */
    this.label = data.label ?? null;

    /**
     * Optional description text displayed below the label
     * @type {?string}
     */
    this.description = data.description ?? null;

    /**
     * The interactive component inside this label
     * @type {?LabelChildComponent}
     */
    this.component = data.component ? (BaseMessageComponent.create(data.component, client) ?? null) : null;
  }

  /**
   * Sets the label text of this component.
   * @param {string} label The label text
   * @returns {LabelComponent}
   */
  setLabel(label) {
    this.label = label;
    return this;
  }

  /**
   * Sets the description text of this component.
   * @param {?string} description The description text
   * @returns {LabelComponent}
   */
  setDescription(description) {
    this.description = description;
    return this;
  }

  /**
   * Sets the child component of this label.
   * @param {LabelChildComponent|Object} component The child component
   * @returns {LabelComponent}
   */
  setComponent(component) {
    this.component = component ? (BaseMessageComponent.create(component) ?? null) : null;
    return this;
  }

  /**
   * Transforms this label component to a plain API object.
   * @returns {APILabelComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      label: this.label,
      ...(this.description !== null ? { description: this.description } : {}),
      component: this.component?.toJSON() ?? null,
    };
  }
}

module.exports = LabelComponent;
