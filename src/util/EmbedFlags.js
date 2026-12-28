'use strict';

const BitField = require('./BitField');

/**
 * Data structure that makes it easy to interact with a {@link MessageEmbed#flags} bitfield.
 * @extends {BitField}
 */
class EmbedFlags extends BitField {}

/**
 * @name EmbedFlags
 * @kind constructor
 * @memberof EmbedFlags
 * @param {BitFieldResolvable} [bits=0] Bit(s) to read from
 */

/**
 * Bitfield of the packed bits
 * @type {number}
 * @name EmbedFlags#bitfield
 */

/**
 * Numeric embed flags. All available properties:
 * * `CONTAINS_EXPLICIT_CONTENT`
 * * `IS_CONTENT_INVENTORY_ENTRY`
 * * `CONTAINS_GORE_CONTENT`
 * * `CONTAINS_SELF_HARM_CONTENT`
 * @type {Object}
 * @see {@link https://discord.com/developers/docs/resources/message#embed-object-embed-flags}
 */
EmbedFlags.FLAGS = {
  CONTAINS_EXPLICIT_CONTENT: 1 << 4,
  IS_CONTENT_INVENTORY_ENTRY: 1 << 5,
  CONTAINS_GORE_CONTENT: 1 << 6,
  CONTAINS_SELF_HARM_CONTENT: 1 << 7,
};

/**
 * Data that can be resolved to give an embed flag bitfield. This can be:
 * * A string (see {@link EmbedFlags.FLAGS})
 * * An embed flag
 * * An instance of EmbedFlags
 * * An Array of EmbedFlagsResolvable
 * @typedef {string|number|EmbedFlags|EmbedFlagsResolvable[]} EmbedFlagsResolvable
 */

module.exports = EmbedFlags;
