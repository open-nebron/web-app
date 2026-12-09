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
  style?: 'Primary' | 'Secondary' | 'Danger' | 'Link' | 'primary' | 'secondary' | 'danger' | 'link' | 1 | 2 | 4 | 5;
  url?: string;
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

export interface BotCommandOptionItem {
  name: string;
  description: string;
  type: 'string' | 'integer' | 'boolean' | 'user' | 'channel';
  required?: boolean;
}

export interface BotCommandItem {
  id: string;
  botId: string;
  botName: string;
  botAvatarUrl: string | null;
  name: string;
  description: string;
  type?: 'slash' | 'message_context' | 'user_context';
  options: BotCommandOptionItem[];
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
    | 'modal_submit';
  botId: string;
  conversationId: string;
  messageId?: string;
  targetMessageId?: string;
  targetUserId?: string;
  id?: string;
  customId?: string;
  values?: string[];
  triggerName?: string;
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
