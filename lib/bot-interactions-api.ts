import { apiFetch } from '@/lib/api';

export interface BotCardField {
  name: string;
  value: string;
  inline?: boolean;
}
export type BotEmbedField = BotCardField;

export interface BotCard {
  title?: string;
  description?: string;
  url?: string;
  color?: string | number;
  fields?: BotCardField[];
  image?: { url: string } | string;
  thumbnail?: { url: string } | string;
  footer?: { text: string; iconUrl?: string } | string;
  timestamp?: string;
}
export type BotEmbed = BotCard;

export interface BotClickableComponent {
  type: 'clickable' | 2 | 'button';
  id?: string;
  customId?: string;
  custom_id?: string;
  label: string;
  style?:
    | 'Primary'
    | 'Secondary'
    | 'Danger'
    | 'Link'
    | 'Activity'
    | 'primary'
    | 'secondary'
    | 'danger'
    | 'link'
    | 'activity'
    | 1
    | 2
    | 4
    | 5
    | 6;
  url?: string;
  activitySlug?: string;
  instanceId?: string;
  disabled?: boolean;
}
export type BotButtonComponent = BotClickableComponent;

export interface BotDropdownOption {
  label: string;
  value: string;
  description?: string;
}
export type BotSelectOption = BotDropdownOption;

export interface BotDropdownComponent {
  type: 'dropdown' | 3 | 'select';
  id?: string;
  customId?: string;
  custom_id?: string;
  placeholder?: string;
  options: BotDropdownOption[];
  disabled?: boolean;
}
export type BotSelectComponent = BotDropdownComponent;

export type BotComponentItem = BotClickableComponent | BotDropdownComponent;

export interface BotPanel {
  type?: 'panel' | 1 | 'action_row';
  components: BotComponentItem[];
}
export type BotActionRow = BotPanel;

export type BotCommandOptionType =
  | 'USER'
  | 'CHANNEL'
  | 'ROLE'
  | 'STRING'
  | 'INTEGER'
  | 'NUMBER'
  | 'BOOLEAN'
  | 'string'
  | 'integer'
  | 'number'
  | 'boolean'
  | 'user'
  | 'channel'
  | 'role';

export interface BotCommandOptionChoice {
  name: string;
  value: string | number;
}

export interface BotCommandOptionItem {
  name: string;
  description: string;
  type: BotCommandOptionType;
  required?: boolean;
  autocomplete?: boolean;
  choices?: BotCommandOptionChoice[];
}

export interface BotCommandItem {
  id: string;
  botId: string;
  botName: string;
  botAvatarUrl: string | null;
  name: string;
  description: string;
  type?: 'slash' | 'message_context' | 'user_context';
  defaultMemberPermissions?: string;
  options: BotCommandOptionItem[];
}

const ADMINISTRATOR_BIT = BigInt(128);

export function canExecuteBotCommand(
  cmd: Pick<BotCommandItem, 'defaultMemberPermissions'>,
  userPermissions?: string | null,
  isSpaceOwner?: boolean
): boolean {
  if (isSpaceOwner) return true;
  let required = BigInt(0);
  try {
    required = BigInt(cmd.defaultMemberPermissions ?? '0');
  } catch {
    required = BigInt(0);
  }
  if (required === BigInt(0)) return true;
  if (!userPermissions) return false;
  try {
    const userPerms = BigInt(userPermissions);
    if ((userPerms & ADMINISTRATOR_BIT) !== BigInt(0)) return true;
    return (userPerms & required) === required;
  } catch {
    return false;
  }
}

export interface BotPresenceEntry {
  status: 'online' | 'idle' | 'dnd' | 'offline';
  activity: string | null;
  updatedAt: string | null;
}

export interface InstalledSpaceBot {
  botId: string;
  name: string;
  avatarUrl: string | null;
  permissions?: string;
}

export interface BotModalFieldPrompt {
  id?: string;
  customId?: string;
  label: string;
  style?: 'short' | 'paragraph';
  placeholder?: string;
  required?: boolean;
  value?: string;
  minLength?: number;
  maxLength?: number;
}

export interface BotModalPrompt {
  targetUserId?: string;
  interactionId: string;
  botId: string;
  botName?: string;
  conversationId: string;
  id?: string;
  customId?: string;
  title: string;
  fields: BotModalFieldPrompt[];
  form?: {
    id?: string;
    title?: string;
    fields?: BotModalFieldPrompt[];
  };
}

export interface ParsedBotPayload {
  isBotPayload: boolean;
  text: string;
  cards: BotCard[];
  panels: BotPanel[];
  embeds: BotCard[];
  components: BotPanel[];
  botName?: string | null;
  interactionId?: string | null;
}

export function parseBotMessagePayload(message: {
  body?: string | null;
  kind?: string | null;
  isBot?: boolean;
  cards?: Array<Record<string, unknown>>;
  panels?: Array<Record<string, unknown>>;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  interactionId?: string | null;
  botName?: string | null;
}): ParsedBotPayload {
  let text = message.body ?? '';
  const initialCards = message.cards ?? message.embeds;
  const initialPanels = message.panels ?? message.components;
  let cards: BotCard[] = Array.isArray(initialCards)
    ? (initialCards as unknown as BotCard[])
    : [];
  let panels: BotPanel[] = Array.isArray(initialPanels)
    ? (initialPanels as unknown as BotPanel[])
    : [];
  let botName = message.botName ?? null;
  let interactionId = message.interactionId ?? null;
  let isBotPayload = Boolean(
    message.isBot ||
      message.kind === 'bot' ||
      cards.length > 0 ||
      panels.length > 0
  );

  if (typeof message.body === 'string' && message.body.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(message.body);
      if (parsed && typeof parsed === 'object' && parsed.type === 'bot_message') {
        isBotPayload = true;
        text = typeof parsed.text === 'string' ? parsed.text : '';
        const parsedCards = parsed.cards ?? parsed.embeds;
        const parsedPanels = parsed.panels ?? parsed.components;
        if (cards.length === 0 && Array.isArray(parsedCards)) {
          cards = parsedCards as BotCard[];
        }
        if (panels.length === 0 && Array.isArray(parsedPanels)) {
          panels = parsedPanels as BotPanel[];
        }
        if (!botName && typeof parsed.botName === 'string') {
          botName = parsed.botName;
        }
        if (!interactionId && typeof parsed.interactionId === 'string') {
          interactionId = parsed.interactionId;
        }
      }
    } catch {
      // treat as normal plaintext
    }
  }

  return {
    isBotPayload,
    text,
    cards,
    panels,
    embeds: cards,
    components: panels,
    botName,
    interactionId,
  };
}

export function normalizeEmbedColor(color?: string | number): string {
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;
  }
  if (typeof color === 'string' && /^#?[0-9a-f]{3,8}$/i.test(color.trim())) {
    const clean = color.trim();
    return clean.startsWith('#') ? clean : `#${clean}`;
  }
  return '#5865f2';
}

export async function listChannelCommands(conversationId: string): Promise<BotCommandItem[]> {
  try {
    const res = await apiFetch<{ commands?: BotCommandItem[] }>(
      `/api/bots/channels/${encodeURIComponent(conversationId)}/commands`
    );
    return res?.commands ?? [];
  } catch {
    return [];
  }
}

export async function listSpaceBots(spaceId: string): Promise<InstalledSpaceBot[]> {
  try {
    const res = await apiFetch<{ bots?: InstalledSpaceBot[] }>(
      `/api/spaces/spaces/${encodeURIComponent(spaceId)}/bots`
    );
    return res?.bots ?? [];
  } catch {
    return [];
  }
}

export async function getBotPresences(
  botIds: string[]
): Promise<Record<string, BotPresenceEntry>> {
  const clean = botIds.filter(Boolean);
  if (clean.length === 0) return {};
  try {
    const res = await apiFetch<{ presences?: Record<string, BotPresenceEntry> }>(
      `/api/bots/bots/presence?botIds=${encodeURIComponent(clean.join(','))}`
    );
    return res?.presences ?? {};
  } catch {
    return {};
  }
}

export interface ConnectedUserApp {
  botId: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  isVerified: boolean;
  scopes: string[];
  installedAt: string;
}

export async function listConnectedUserApps(): Promise<ConnectedUserApp[]> {
  try {
    const res = await apiFetch<{ apps?: ConnectedUserApp[] }>('/api/bots/user-app/installs');
    return res?.apps ?? [];
  } catch {
    return [];
  }
}

export async function authorizeUserApp(
  botId: string,
  scopes?: string[]
): Promise<{ access_token: string; scopes: string[] }> {
  return apiFetch<{ access_token: string; scopes: string[] }>('/api/bots/user-app/authorize', {
    method: 'POST',
    body: JSON.stringify({ botId, ...(scopes ? { scopes } : {}) }),
  });
}

export async function revokeConnectedUserApp(botId: string): Promise<{ revoked: boolean }> {
  return apiFetch<{ revoked: boolean }>(
    `/api/bots/user-app/installs/${encodeURIComponent(botId)}`,
    { method: 'DELETE' }
  );
}

export interface DirectoryAppItem {
  id: string;
  name: string;
  description: string;
  avatarUrl: string | null;
  flags: number;
  user_app_scopes: string[];
  isVerified: boolean;
  isPublic: boolean;
  featured: boolean;
  category: string;
  installCount: number;
  isBot: true;
  createdAt: string;
}

export interface DirectoryListResponse {
  apps: DirectoryAppItem[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  categories: string[];
}

export async function listDirectoryApps(params?: {
  q?: string;
  category?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
}): Promise<DirectoryListResponse> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.category && params.category !== 'All') sp.set('category', params.category);
  if (params?.featured) sp.set('featured', 'true');
  if (params?.page) sp.set('page', String(params.page));
  if (params?.limit) sp.set('limit', String(params.limit));
  const qs = sp.toString();
  return apiFetch<DirectoryListResponse>(
    `/api/bots/directory/apps${qs ? `?${qs}` : ''}`
  );
}

export async function getDirectoryAppDetail(botId: string): Promise<{
  app: DirectoryAppItem;
  commands: Array<{
    id: string;
    name: string;
    description: string;
    type: 'slash' | 'message_context' | 'user_context';
    options: BotCommandOptionItem[];
  }>;
}> {
  return apiFetch(`/api/bots/directory/apps/${encodeURIComponent(botId)}`);
}

export async function installBotInSpace(
  botId: string,
  spaceId: string,
  permissions: string = '120577'
): Promise<{ spaceEncryptionEnabled?: boolean }> {
  return apiFetch<{ spaceEncryptionEnabled?: boolean }>(
    `/api/bots/bots/${encodeURIComponent(botId)}/install`,
    {
      method: 'POST',
      body: JSON.stringify({
        targetId: spaceId,
        targetType: 'space',
        permissions,
      }),
    }
  );
}

export async function sendBotInteraction(payload: {
  type:
    | 'clickable'
    | 'dropdown'
    | 'trigger'
    | 'form_submit'
    | 'context_message'
    | 'context_user'
    | 'message_context'
    | 'user_context'
    | 'button'
    | 'select'
    | 'command'
    | 'COMMAND_EXECUTE'
    | 'modal_submit';
  botId: string;
  conversationId: string;
  spaceId?: string;
  messageId?: string;
  targetMessageId?: string;
  targetUserId?: string;
  id?: string;
  customId?: string;
  values?: string[];
  triggerName?: string;
  commandId?: string;
  commandName?: string;
  options?: Record<string, unknown>;
  fields?: Record<string, unknown>;
  parentInteractionId?: string;
}): Promise<{ interactionId: string; token: string; dispatched: boolean }> {
  return apiFetch<{ interactionId: string; token: string; dispatched: boolean }>(
    '/api/bots/bot-gateway/interactions',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function requestCommandAutocomplete(payload: {
  botId: string;
  conversationId: string;
  commandId?: string;
  commandName: string;
  focusedOption: string;
  focusedValue: string;
  options?: Record<string, unknown>;
}): Promise<BotCommandOptionChoice[]> {
  try {
    const res = await apiFetch<{ choices?: BotCommandOptionChoice[] }>(
      '/api/bots/interactions/autocomplete',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return Array.isArray(res?.choices) ? res.choices : [];
  } catch {
    return [];
  }
}

export interface ActivityPlayerInfo {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isVerified: boolean;
  joinedAt: string;
}

export interface LaunchedActivitySession {
  ticket: string;
  launchUrl: string;
  frameOrigin: string | null;
  activity: {
    id: string;
    botId: string;
    slug: string;
    name: string;
    description: string;
    sourceType: 'html' | 'zip' | 'external';
    externalDomain: string | null;
    mode: 'modal' | 'inline';
    minPlayers: number;
    maxPlayers: number;
  };
  context: {
    spaceId: string | null;
    channelId: string;
    instanceId: string;
    botId: string;
    activityId: string;
    theme: string;
    platform: string;
  };
  user: ActivityPlayerInfo;
  players: ActivityPlayerInfo[];
  state: unknown;
}

export async function launchBotActivity(payload: {
  botId: string;
  slug: string;
  conversationId: string;
  spaceId?: string | null;
  instanceId?: string;
}): Promise<LaunchedActivitySession> {
  return apiFetch<LaunchedActivitySession>('/api/bots/activities/launch', {
    method: 'POST',
    body: JSON.stringify({ ...payload, platform: 'web' }),
  });
}

export async function sendActivityAction(
  instanceId: string,
  ticket: string,
  action: string,
  payload?: unknown
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/api/bots/activities/session/${encodeURIComponent(instanceId)}/action`,
    {
      method: 'POST',
      body: JSON.stringify({ ticket, action, payload: payload ?? null }),
    }
  );
}

export async function submitActivityScore(
  instanceId: string,
  ticket: string,
  score: number,
  meta?: Record<string, unknown> | null
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/api/bots/activities/session/${encodeURIComponent(instanceId)}/score`,
    {
      method: 'POST',
      body: JSON.stringify({ ticket, score, meta: meta ?? null }),
    }
  );
}

export async function leaveBotActivity(
  instanceId: string,
  ticket: string
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(
    `/api/bots/activities/session/${encodeURIComponent(instanceId)}/leave`,
    {
      method: 'POST',
      body: JSON.stringify({ ticket }),
    }
  );
}
