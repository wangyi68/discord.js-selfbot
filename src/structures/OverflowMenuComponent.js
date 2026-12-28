'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const { MessageComponentTypes } = require('../util/Constants');

/**
 * Represents an overflow menu message component containing grouped menu action items.
 * @extends {BaseMessageComponent}
 */
class OverflowMenuComponent extends BaseMessageComponent {
  /**
   * @typedef {Object} OverflowMenuGroup
   * @property {?string} [label] Optional label for the group
   * @property {MenuActionItemComponent[]} components The menu action items in this group
   */

  /**
   * @param {OverflowMenuComponent|APIOverflowMenuComponent} [data={}] The data for this overflow menu component
   * @param {Client} [client] The client constructing this component, if provided
   */
  constructor(data = {}, client = null) {
    super({ type: 'OVERFLOW_MENU' });

    this.setup(data, client);
  }

  setup(data, client = null) {
    super.setup(data);

    /**
     * Groups of menu action items in this overflow menu
     * @type {OverflowMenuGroup[]}
     */
    this.groups = (data.groups ?? []).map(group => ({
      label: group.label ?? null,
      components: group.components?.map(c => BaseMessageComponent.create(c, client)).filter(Boolean) ?? [],
    }));
  }

  /**
   * Sets the groups for this overflow menu component.
   * @param {OverflowMenuGroup[]} groups The overflow menu groups
   * @returns {OverflowMenuComponent}
   */
  setGroups(groups) {
    this.groups = groups.map(group => ({
      label: group.label ?? null,
      components: group.components?.map(c => BaseMessageComponent.create(c)).filter(Boolean) ?? [],
    }));
    return this;
  }

  /**
   * Transforms this overflow menu component to a plain API object.
   * @returns {APIOverflowMenuComponent}
   */
  toJSON() {
    return {
      ...(this.id !== undefined ? { id: this.id } : {}),
      type: MessageComponentTypes[this.type],
      groups: this.groups.map(group => ({
        ...(group.label !== null ? { label: group.label } : {}),
        components: group.components.filter(Boolean).map(c => c.toJSON()),
      })),
    };
  }
}

module.exports = OverflowMenuComponent;
