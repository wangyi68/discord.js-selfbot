'use strict';

const BaseMessageComponent = require('./BaseMessageComponent');
const UnfurledMediaItem = require('./UnfurledMediaItem');
const { MessageComponentTypes } = require('../util/Constants');

class FileComponent extends BaseMessageComponent {
  /**
   * @property {UnfurledMediaItem} [file] This unfurled media item is unique in that it only supports attachment references using the attachment://<filename> syntax
   * @property {Boolean} [spoiler] Whether the container should be a spoiler (or blurred out). Defaults to false.
   */

  /**
   * @param {FileComponent | APIFileComponent} [data={}] The data
   */
  constructor(data = {}) {
    super({ type: 'FILE' });

    this.setup(data);
  }

  setup(data) {
    super.setup(data);
    /**
     * This unfurled media item is unique in that it only supports attachment references using the attachment://<filename> syntax
     * @type {?UnfurledMediaItem}
     */
    this.file = data.file ? new UnfurledMediaItem(data.file) : null;

    /**
     * Whether the container should be a spoiler (or blurred out). Defaults to false.
     * @type {boolean}
     */
    this.spoiler = data.spoiler ?? false;

    /**
     * The name of the file (only present on received components)
     * @type {?string}
     */
    this.name = data.name ?? null;

    /**
     * The size of the file in bytes (only present on received components)
     * @type {?number}
     */
    this.size = data.size ?? null;
  }

  /**
   * @returns {APIFileComponent}
   */
  toJSON() {
    return {
      type: MessageComponentTypes[this.type],
      file: this.file?.toJSON() ?? null,
      spoiler: this.spoiler,
      ...(this.name !== null ? { name: this.name } : {}),
      ...(this.size !== null ? { size: this.size } : {}),
    };
  }
}

module.exports = FileComponent;
