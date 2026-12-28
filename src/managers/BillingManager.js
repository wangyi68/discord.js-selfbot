'use strict';

const { Collection } = require('@discordjs/collection');
const BaseManager = require('./BaseManager');
const GuildBoost = require('../structures/GuildBoost');

/**
 * Manages the API methods of a data model.
 * @extends {CachedManager}
 */
class BillingManager extends BaseManager {
  constructor(client) {
    super(client);
    /**
     * All the payment sources of the client
     * @type {Collection<Snowflake, Object>}
     */
    this.paymentSources = new Collection();
    /**
     * All the guild boosts of the client
     * @type {Collection<Snowflake, GuildBoost>}
     */
    this.guildBoosts = new Collection();
    /**
     * The current subscription of the client
     * @type {Collection<Snowflake, Object>}
     */
    this.currentSubscription = new Collection();
  }

  /**
   * Fetches all the payment sources of the client
   * @returns {Collection<Snowflake, Object>}
   */
  async fetchPaymentSources() {
    // https://discord.com/api/v9/users/@me/billing/payment-sources
    const d = await this.client.api.users('@me').billing['payment-sources'].get();
    // ! TODO: Create a PaymentSource class
    this.paymentSources = new Collection(d.map(s => [s.id, s]));
    return this.paymentSources;
  }

  /**
   * Fetches all the guild boosts of the client
   * @returns {Collection<Snowflake, GuildBoost>}
   */
  async fetchGuildBoosts() {
    // https://discord.com/api/v9/users/@me/guilds/premium/subscription-slots
    const d = await this.client.api.users('@me').guilds.premium['subscription-slots'].get();
    this.guildBoosts = new Collection(d.map(s => [s.id, new GuildBoost(this.client, s)]));
    return this.guildBoosts;
  }

  /**
   * Fetches the current subscription of the client
   * @returns {Collection<Snowflake, Object>}
   */
  async fetchCurrentSubscription() {
    // https://discord.com/api/v9/users/@me/billing/subscriptions
    const d = await this.client.api.users('@me').billing.subscriptions.get();
    this.currentSubscription = new Collection(d.map(s => [s.id, s]));
    return this.currentSubscription;
  }

  /**
   * Options for cancelling a billing subscription.
   * @typedef {Object} CancelSubscriptionOptions
   * @property {string} [currency='usd'] The expected invoice currency
   * @property {string[]} [locationStack] The Discord analytics location stack query parameter
   * @property {Object} [expectedInvoicePrice] The expected invoice price object
   * @property {Object} [expectedRenewalPrice] The expected renewal price object
   * @property {?string} [paymentSourceToken=null] The payment source token
   * @property {?Object} [gatewayCheckoutContext=null] The gateway checkout context
   */

  /**
   * Cancels a billing subscription.
   * @param {Snowflake} subscriptionId The ID of the subscription to cancel
   * @param {CancelSubscriptionOptions} [options={}] Options for cancelling the subscription
   * @returns {Promise<Object>}
   */
  async cancelSubscription(subscriptionId, options = {}) {
    const currency = options.currency ?? 'usd';
    const locationStack = options.locationStack ?? [
      'user settings',
      'subscription header',
      'premium subscription cancellation modal',
    ];
    const data = await this.client.api
      .users('@me')
      .billing.subscriptions(subscriptionId)
      .patch({
        query: { location_stack: locationStack },
        data: {
          payment_source_token: options.paymentSourceToken ?? null,
          gateway_checkout_context: options.gatewayCheckoutContext ?? null,
          expected_invoice_price: options.expectedInvoicePrice ?? { amount: 0, currency },
          expected_renewal_price: options.expectedRenewalPrice ?? { amount: 0, currency },
          items: [],
        },
      });
    if (data?.id) {
      this.currentSubscription.set(data.id, data);
    }
    return data;
  }
}

module.exports = BillingManager;
