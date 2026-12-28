'use strict';

const { Collection } = require('@discordjs/collection');
const Base = require('./Base');
const { GuildMember } = require('./GuildMember');

/**
 * Represents a Discord user profile returned from `GET /users/:id/profile`.
 * @extends {Base}
 */
class UserProfile extends Base {
  /**
   * @param {Client} client The instantiating client
   * @param {Object} data Raw API user profile payload
   * @param {Guild} [guild] Optional guild context for member profile data
   */
  constructor(client, data, guild = null) {
    super(client);

    /**
     * The guild context for this profile, if any
     * @type {?Guild}
     */
    this.guild = guild;

    this._patch(data);
  }

  _patch(data = {}) {
    /**
     * The user this profile belongs to
     * @type {?User}
     */
    this.user = data.user ? this.client.users._add(data.user, true) : null;

    /**
     * Connected accounts displayed on the user's profile
     * @type {Object[]}
     */
    this.connectedAccounts = data.connected_accounts ?? [];

    /**
     * The timestamp when the user started subscribing to Nitro
     * @type {?number}
     */
    this.premiumSinceTimestamp = data.premium_since ? Date.parse(data.premium_since) : null;

    /**
     * The Nitro subscription type of the user (0: None, 1: Nitro Classic, 2: Nitro, 3: Nitro Basic)
     * @type {?number}
     * @see {@link https://discord-userdoccers.vercel.app/resources/user#premium-type}
     */
    this.premiumType = data.premium_type ?? null;

    /**
     * The timestamp when the user started boosting guilds
     * @type {?number}
     */
    this.premiumGuildSinceTimestamp = data.premium_guild_since ? Date.parse(data.premium_guild_since) : null;

    /**
     * The profile themes experiment bucket
     * @type {?number}
     */
    this.profileThemesExperimentBucket = data.profile_themes_experiment_bucket ?? null;

    /**
     * The user's mutual guilds with the client user
     * @type {?Object[]}
     */
    this.mutualGuilds = data.mutual_guilds ?? null;

    /**
     * The user's mutual friends with the client user
     * @type {?Collection<Snowflake, User>}
     */
    this.mutualFriends = data.mutual_friends
      ? new Collection(data.mutual_friends.map(friend => [friend.id, this.client.users._add(friend, true)]))
      : null;

    /**
     * The number of mutual friends with the client user
     * @type {?number}
     */
    this.mutualFriendsCount = data.mutual_friends_count ?? this.mutualFriends?.size ?? null;

    /**
     * The raw user profile customization object (bio, accent_color, banner, theme_colors, pronouns, etc.)
     * @type {?Object}
     */
    this.userProfile = data.user_profile ?? null;

    /**
     * The raw guild member profile customization object, if fetched in a guild context
     * @type {?Object}
     */
    this.guildMemberProfile = data.guild_member_profile ?? null;

    /**
     * The guild member instance for this profile, if present and guild is resolved
     * @type {?GuildMember}
     */
    if (data.guild_member) {
      const guild =
        this.guild ??
        (data.guild_member_profile?.guild_id && this.client.guilds.cache.get(data.guild_member_profile.guild_id));
      this.guildMember = guild
        ? guild.members._add(data.guild_member, true)
        : new GuildMember(this.client, data.guild_member, null);
    } else {
      this.guildMember = null;
    }

    /**
     * The badges shown on the user's profile
     * @type {Object[]}
     */
    this.badges = data.badges ?? [];

    /**
     * The guild-specific badges shown on the user's profile
     * @type {Object[]}
     */
    this.guildBadges = data.guild_badges ?? [];

    /**
     * The user's legacy username (e.g. `User#0001`), if applicable
     * @type {?string}
     */
    this.legacyUsername = data.legacy_username ?? null;

    /**
     * The user's application info, if the user is a bot
     * @type {?Object}
     */
    this.application = data.application ?? null;
  }

  /**
   * The user's id
   * @type {?Snowflake}
   * @readonly
   */
  get id() {
    return this.user?.id ?? null;
  }

  /**
   * The Date when the user started subscribing to Nitro
   * @type {?Date}
   * @readonly
   */
  get premiumSince() {
    return this.premiumSinceTimestamp ? new Date(this.premiumSinceTimestamp) : null;
  }

  /**
   * The Date when the user started boosting guilds
   * @type {?Date}
   * @readonly
   */
  get premiumGuildSince() {
    return this.premiumGuildSinceTimestamp ? new Date(this.premiumGuildSinceTimestamp) : null;
  }

  /**
   * The user's global profile bio
   * @type {?string}
   * @readonly
   */
  get bio() {
    return this.userProfile?.bio ?? null;
  }

  /**
   * The user's global profile pronouns
   * @type {?string}
   * @readonly
   */
  get pronouns() {
    return this.userProfile?.pronouns ?? null;
  }

  /**
   * The user's theme colors `[primary, accent]`
   * @type {?number[]}
   * @readonly
   */
  get themeColors() {
    return this.userProfile?.theme_colors ?? null;
  }

  /**
   * The user's popout animation particle type
   * @type {?string}
   * @readonly
   */
  get popoutAnimationParticleType() {
    return this.userProfile?.popout_animation_particle_type ?? null;
  }

  toJSON() {
    return {
      ...super.toJSON({
        premiumSince: true,
        premiumGuildSince: true,
        bio: true,
        pronouns: true,
        themeColors: true,
      }),
      user: this.user?.id ?? null,
      mutualFriends: this.mutualFriends ? [...this.mutualFriends.keys()] : null,
    };
  }
}

module.exports = UserProfile;
