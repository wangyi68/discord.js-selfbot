'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents a collapsible message component containing expandable sections.
 * @extends {BaseMessageComponent}
 */
class CollapsibleComponent extends BaseMessageComponent {
  /**
   * @typedef {Object} CollapsibleItem
   * @property {?string} label The header label of the collapsible item
   * @property {?string} [description] Optional description for the collapsible item
   * @property {boolean} [expanded=false] Whether the item is expanded by default
   * @property {BaseMessageComponent[]} components The child components inside this item
   */

  /**
   * @param {CollapsibleComponent|APICollapsibleComponent} [data={}] The data for this collapsible component
   * @param {Client} [client] The client constructing this component, if provided
   */
  constructor(data = {}, client = null) {
    super({ type: 'COLLAPSIBLE' });

    this.setup(data, client);
  }

  setup(data, client = null) {
    super.setup(data);

    /**
     * The items in this collapsible component
     * @type {CollapsibleItem[]}
     */
    this.items = (data.items ?? []).map(item => ({
      label: item.label ?? null,
      description: item.description ?? null,
      expanded: Boolean(item.expanded),
      components: item.components?.map(c => BaseMessageComponent.create(c, client)).filter(Boolean) ?? [],
    }));
  }

  /**
   * Sets the items for this collapsible component.
   * @param {CollapsibleItem[]} items The collapsible items
   * @returns {CollapsibleComponent}
   */
  setItems(items) {
    this.items = items.map(item => ({
      label: item.label ?? null,
      description: item.description ?? null,
      expanded: Boolean(item.expanded),
      components: item.components?.map(c => BaseMessageComponent.create(c)).filter(Boolean) ?? [],
    }));
    return this;
  }

  /**
   * Transforms this collapsible component to a plain API object.
   * @returns {APICollapsibleComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      items: this.items.map(item => ({
        label: item.label,
        ...(item.description !== null ? { description: item.description } : {}),
        expanded: item.expanded,
        components: item.components.filter(Boolean).map(c => c.toJSON()),
      })),
    };
  }
}

module.exports = CollapsibleComponent;
