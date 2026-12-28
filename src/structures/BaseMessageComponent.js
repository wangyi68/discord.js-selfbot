'use strict';

const { TypeError } = require('../errors');
const { MessageComponentTypes, Events } = require('../util/Constants');

/**
 * Represents an interactive component of a Message or Modal. It should not be necessary to construct this directly.
 * See {@link MessageComponent}
 */
class BaseMessageComponent {
  /**
   * Options for a BaseMessageComponent
   * @typedef {Object} BaseMessageComponentOptions
   * @property {MessageComponentTypeResolvable} type The type of this component
   */

  /**
   * Data that can be resolved into options for a component. This can be:
   * * MessageActionRowOptions
   * * MessageButtonOptions
   * * MessageSelectMenuOptions
   * * TextInputComponentOptions
   * @typedef {MessageActionRowOptions|MessageButtonOptions|MessageSelectMenuOptions} MessageComponentOptions
   */

  /**
   * Components that can be sent in a payload. These can be:
   * * MessageActionRow
   * * MessageButton
   * * MessageSelectMenu
   * * TextInputComponent
   * @typedef {MessageActionRow|MessageButton|MessageSelectMenu} MessageComponent
   * @see {@link https://discord.com/developers/docs/interactions/message-components#component-object-component-types}
   */

  /**
   * Data that can be resolved to a MessageComponentType. This can be:
   * * MessageComponentType
   * * string
   * * number
   * @typedef {string|number|MessageComponentType} MessageComponentTypeResolvable
   */

  /**
   * @param {BaseMessageComponent|BaseMessageComponentOptions} [data={}] The options for this component
   */
  constructor(data) {
    /**
     * The type of this component
     * @type {?MessageComponentType}
     */
    this.type = 'type' in data ? BaseMessageComponent.resolveType(data.type) : null;
  }

  setup(data) {
    /**
     * The data for this component
     * @type {MessageComponentOptions}
     */
    this.data = data;
  }

  /**
   * The id of this component
   * @type {number}
   * @readonly
   */
  get id() {
    return this.data.id;
  }

  /**
   * Constructs a component based on the type of the incoming data
   * @param {MessageComponentOptions} data Data for a MessageComponent
   * @param {Client|WebhookClient} [client] Client constructing this component
   * @returns {?(MessageComponent|ModalComponent)}
   * @private
   */
  static create(data, client) {
    if (!data) return null;
    let component;
    let type = data.type;

    if (typeof type === 'string') type = MessageComponentTypes[type];

    switch (type) {
      case MessageComponentTypes.ACTION_ROW: {
        const MessageActionRow = require('./MessageActionRow');
        component = data instanceof MessageActionRow ? data : new MessageActionRow(data, client);
        break;
      }
      case MessageComponentTypes.BUTTON: {
        const MessageButton = require('./MessageButton');
        component = data instanceof MessageButton ? data : new MessageButton(data);
        break;
      }
      case MessageComponentTypes.STRING_SELECT:
      case MessageComponentTypes.USER_SELECT:
      case MessageComponentTypes.ROLE_SELECT:
      case MessageComponentTypes.MENTIONABLE_SELECT:
      case MessageComponentTypes.CHANNEL_SELECT: {
        const MessageSelectMenu = require('./MessageSelectMenu');
        component = data instanceof MessageSelectMenu ? data : new MessageSelectMenu(data);
        break;
      }
      case MessageComponentTypes.TEXT_INPUT: {
        const TextInputComponent = require('./TextInputComponent');
        component = data instanceof TextInputComponent ? data : new TextInputComponent(data);
        break;
      }
      case MessageComponentTypes.SECTION: {
        const SectionComponent = require('./SectionComponent');
        component = data instanceof SectionComponent ? data : new SectionComponent(data, client);
        break;
      }
      case MessageComponentTypes.TEXT_DISPLAY: {
        const TextDisplayComponent = require('./TextDisplayComponent');
        component = data instanceof TextDisplayComponent ? data : new TextDisplayComponent(data);
        break;
      }
      case MessageComponentTypes.THUMBNAIL: {
        const ThumbnailComponent = require('./ThumbnailComponent');
        component = data instanceof ThumbnailComponent ? data : new ThumbnailComponent(data);
        break;
      }
      case MessageComponentTypes.MEDIA_GALLERY: {
        const MediaGalleryComponent = require('./MediaGalleryComponent');
        component = data instanceof MediaGalleryComponent ? data : new MediaGalleryComponent(data);
        break;
      }
      case MessageComponentTypes.FILE: {
        const FileComponent = require('./FileComponent');
        component = data instanceof FileComponent ? data : new FileComponent(data);
        break;
      }
      case MessageComponentTypes.SEPARATOR: {
        const SeparatorComponent = require('./SeparatorComponent');
        component = data instanceof SeparatorComponent ? data : new SeparatorComponent(data);
        break;
      }
      case MessageComponentTypes.CONTAINER: {
        const ContainerComponent = require('./ContainerComponent');
        component = data instanceof ContainerComponent ? data : new ContainerComponent(data, client);
        break;
      }
      case MessageComponentTypes.LABEL: {
        const LabelComponent = require('./LabelComponent');
        component = data instanceof LabelComponent ? data : new LabelComponent(data, client);
        break;
      }
      case MessageComponentTypes.FILE_UPLOAD: {
        const FileUploadComponent = require('./FileUploadComponent');
        component = data instanceof FileUploadComponent ? data : new FileUploadComponent(data);
        break;
      }
      case MessageComponentTypes.RADIO_GROUP: {
        const RadioGroupComponent = require('./RadioGroupComponent');
        component = data instanceof RadioGroupComponent ? data : new RadioGroupComponent(data);
        break;
      }
      case MessageComponentTypes.CHECKBOX_GROUP: {
        const CheckboxGroupComponent = require('./CheckboxGroupComponent');
        component = data instanceof CheckboxGroupComponent ? data : new CheckboxGroupComponent(data);
        break;
      }
      case MessageComponentTypes.CHECKBOX: {
        const CheckboxComponent = require('./CheckboxComponent');
        component = data instanceof CheckboxComponent ? data : new CheckboxComponent(data);
        break;
      }
      case MessageComponentTypes.COLLAPSIBLE: {
        const CollapsibleComponent = require('./CollapsibleComponent');
        component = data instanceof CollapsibleComponent ? data : new CollapsibleComponent(data, client);
        break;
      }
      case MessageComponentTypes.OVERFLOW_MENU: {
        const OverflowMenuComponent = require('./OverflowMenuComponent');
        component = data instanceof OverflowMenuComponent ? data : new OverflowMenuComponent(data, client);
        break;
      }
      case MessageComponentTypes.MENU_ACTION_ITEM: {
        const MenuActionItemComponent = require('./MenuActionItemComponent');
        component = data instanceof MenuActionItemComponent ? data : new MenuActionItemComponent(data);
        break;
      }
      case MessageComponentTypes.COLOR_PICKER: {
        const ColorPickerComponent = require('./ColorPickerComponent');
        component = data instanceof ColorPickerComponent ? data : new ColorPickerComponent(data);
        break;
      }
      default:
        if (client) {
          client.emit(Events.DEBUG, `[BaseMessageComponent] Received component with unknown type: ${data.type}`);
        } else {
          throw new TypeError('INVALID_TYPE', 'data.type', 'valid MessageComponentType');
        }
    }
    return component;
  }

  /**
   * Resolves the type of a component
   * @param {MessageComponentTypeResolvable} type The type to resolve
   * @returns {MessageComponentType}
   * @private
   */
  static resolveType(type) {
    return typeof type === 'string' ? type : MessageComponentTypes[type];
  }

  static extractInteractiveComponents(component) {
    if (!component) return [];
    if (Array.isArray(component)) {
      return component.flatMap(BaseMessageComponent.extractInteractiveComponents);
    }
    let type = component.type;
    if (typeof type === 'string') type = MessageComponentTypes[type];
    switch (type) {
      case MessageComponentTypes.ACTION_ROW:
        return (component.components ?? []).flatMap(BaseMessageComponent.extractInteractiveComponents);
      case MessageComponentTypes.SECTION:
        return [...(component.components ?? []), ...(component.accessory ? [component.accessory] : [])].flatMap(
          BaseMessageComponent.extractInteractiveComponents,
        );
      case MessageComponentTypes.CONTAINER:
        return (component.components ?? []).flatMap(BaseMessageComponent.extractInteractiveComponents);
      case MessageComponentTypes.COLLAPSIBLE:
        return (component.items ?? []).flatMap(item =>
          (item.components ?? []).flatMap(BaseMessageComponent.extractInteractiveComponents),
        );
      case MessageComponentTypes.OVERFLOW_MENU:
        return (component.groups ?? []).flatMap(group => group.components ?? []);
      case MessageComponentTypes.LABEL:
        return component.component ? BaseMessageComponent.extractInteractiveComponents(component.component) : [];
      default:
        return [component];
    }
  }
}

module.exports = BaseMessageComponent;
