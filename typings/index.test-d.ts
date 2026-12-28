import { expectAssignable, expectType } from 'tsd';
import {
  AttachmentFlags,
  ChannelFlags,
  CheckboxComponent,
  CheckboxGroupComponent,
  Client,
  CollapsibleComponent,
  ColorPickerComponent,
  Constants,
  ContainerComponent,
  DaveSession,
  EmbedFlags,
  FileComponent,
  FileUploadComponent,
  GatewayCapabilities,
  GroupDMChannel,
  Guild,
  GuildMember,
  GuildMemberFlags,
  Invite,
  InviteFlags,
  LabelComponent,
  MenuActionItemComponent,
  Message,
  MessageButton,
  MessageEmbed,
  Modal,
  OAuth2RPCClient,
  OverflowMenuComponent,
  Permissions,
  Poll,
  Quest,
  QuestManager,
  QuestSummary,
  RadioGroupComponent,
  RichPresence,
  QuestTaskType,
  Role,
  RoleColorsResolvable,
  SectionComponent,
  Snowflake,
  TextDisplayComponent,
  ThreadMemberFlags,
  ThumbnailComponent,
  User,
  UserProfile,
  VoiceChannel,
  VoiceConnection,
} from '.';

declare const client: Client;
declare const guild: Guild;
declare const member: GuildMember;
declare const role: Role;
declare const message: Message;
declare const poll: Poll;
declare const user: User;
declare const invite: Invite;
declare const groupDM: GroupDMChannel;
declare const voiceChannel: VoiceChannel;
declare const voiceConnection: VoiceConnection;
declare const modal: Modal;

// Permissions & Flags
expectType<bigint>(Permissions.FLAGS.PIN_MESSAGES);
expectType<bigint>(Permissions.FLAGS.BYPASS_SLOWMODE);
expectType<bigint>(Permissions.FLAGS.MANAGE_GUILD_EXPRESSIONS);
expectType<number>(AttachmentFlags.FLAGS.IS_SPOILER);
expectType<number>(ChannelFlags.FLAGS.IS_SPOILER_CHANNEL);
expectType<number>(GuildMemberFlags.FLAGS.AUTOMOD_QUARANTINED_GUILD_TAG);
expectType<number>(ThreadMemberFlags.FLAGS.HAS_INTERACTED);
expectType<number>(EmbedFlags.FLAGS.CONTAINS_EXPLICIT_CONTENT);
expectType<number>(InviteFlags.FLAGS.IS_GUEST_INVITE);

// Constants & Enums
expectAssignable<0>(Constants.SortOrderTypes.LATEST_ACTIVITY);
expectAssignable<1>(Constants.SortOrderTypes.CREATION_DATE);
expectType<'E2EE_REQUIRED'>(Constants.VoiceCloseCodes[4017]);
expectType<31>(Constants.VoiceOpcodes.DAVE_MLS_INVALID_COMMIT_WELCOME);
expectType<41>(Constants.Opcodes.UPDATE_TIME_SPENT_SESSION_ID);

// Components V2 & Modal V2
const fileComp = new FileComponent();
expectType<string | null>(fileComp.name);
expectType<number | null>(fileComp.size);

const thumbComp = new ThumbnailComponent();
thumbComp.setSize('SMALL');
expectAssignable<object>(thumbComp.toJSON());

const section = new SectionComponent<MessageButton>();
expectType<MessageButton | null>(section.accessory);

const container = new ContainerComponent();
expectType<ContainerComponent>(new ContainerComponent(container));

const premiumBtn = new MessageButton().setStyle('PREMIUM').setSKUId('123456789012345678');
expectType<Snowflake | null>(premiumBtn.skuId);

const label = new LabelComponent().setLabel('Name').setComponent(new RadioGroupComponent());
const upload = new FileUploadComponent().setValues(['123456789012345678']);
const checkGroup = new CheckboxGroupComponent().setValues(['a']);
const checkbox = new CheckboxComponent().setValue(true);
const colorPicker = new ColorPickerComponent().setValue('#ff0000');
const collapsible = new CollapsibleComponent();
const overflow = new OverflowMenuComponent();
const actionItem = new MenuActionItemComponent().setStyle('DANGER');

expectType<'LABEL'>(label.type);
expectType<'FILE_UPLOAD'>(upload.type);
expectType<'CHECKBOX_GROUP'>(checkGroup.type);
expectType<'CHECKBOX'>(checkbox.type);
expectType<'COLOR_PICKER'>(colorPicker.type);
expectType<'COLLAPSIBLE'>(collapsible.type);
expectType<'OVERFLOW_MENU'>(overflow.type);
expectType<'MENU_ACTION_ITEM'>(actionItem.type);
expectAssignable<(typeof modal.components)[number]>(new TextDisplayComponent());

// Fixed & new structure/manager methods
expectType<Promise<GroupDMChannel>>(groupDM.leave(true));
expectType<Promise<GroupDMChannel>>(groupDM.delete(true));
expectType<Promise<void>>(groupDM.stopRinging());
expectType<Promise<VoiceChannel>>(voiceChannel.setStatus('Playing'));
expectType<User | null>(message.actor);
expectType<Date | null>(poll.expiresAt);
expectType<number>(guild.maximumStageBitrate);
expectAssignable<RoleColorsResolvable>({ primaryColor: '#ffffff', secondaryColor: null, tertiaryColor: null });
expectType<Promise<Role>>(role.setColors({ primaryColor: '#ffffff', secondaryColor: null }));
expectType<Promise<GuildMember>>(member.setFlags('IS_GUEST', 'reason'));
expectType<Promise<UserProfile>>(user.fetchProfile({ guild }));
expectType<Promise<UserProfile>>(client.users.fetchProfile(user, { guild }));
expectType<Promise<void>>(invite.addTargetUser('123456789012345678'));
expectType<DaveSession | null>(voiceConnection.daveSession);
expectType<number>(voiceConnection.daveProtocolVersion);
expectType<string | null>(voiceConnection.voicePrivacyCode);

const embed = new MessageEmbed();
expectType<Readonly<EmbedFlags> | null>(embed.flags);
expectType<Record<string, unknown>[]>(embed.components);

// Quest & QuestManager
expectType<QuestManager>(client.quests);
expectType<Promise<Quest>>(client.quests.fetchQuest('123456789012345678'));
expectType<boolean>(client.quests.isEnrollmentBlocked);
expectType<QuestSummary[]>(client.quests.summary());
expectType<QuestTaskType>(Constants.QuestTaskTypes.WATCH_VIDEO);
expectAssignable<number>(Constants.QuestContentTypes.QUEST_HOME_DESKTOP);
expectAssignable<number>(Constants.QuestContentTypes.QUEST_HOME_MOBILE);

// OAuth2RPCClient, GatewayCapabilities & standalone RichPresence
const caps = new GatewayCapabilities(['DEDUPE_USER_OBJECTS', 'AUTO_LOBBY_CONNECT']);
expectType<number>(caps.bitfield);
const rpc = new OAuth2RPCClient({ clientId: '123456789012345678', accessToken: 'token', capabilities: caps });
const rpcAuth = OAuth2RPCClient.createAuthorizationURL({
  clientId: '123456789012345678',
  redirectUri: 'http://127.0.0.1/callback',
});
expectType<string>(rpcAuth.codeChallenge);
const standalonePresence = new RichPresence().setName('Test Game').setDetails('Testing');
rpc.setPresence({ activities: [standalonePresence] });
expectType<ReturnType<typeof RichPresence.getExternal>>(
  RichPresence.getExternal(rpc, '123456789012345678', 'https://example.com/a.png'),
);
expectType<string>(Constants.SDKDefaults.API_BASE);
