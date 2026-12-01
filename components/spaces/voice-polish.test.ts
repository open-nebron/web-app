import { beforeEach, describe, expect, it } from 'vitest';
import { useSpacesStore } from '@/lib/spaces-store';

describe('SPACES-3: SpacesStore Voice State, Moderation, PTT & AFK', () => {
  beforeEach(() => {
    useSpacesStore.setState({
      activeVoice: null,
      voiceConnectionState: 'disconnected',
      isMuted: false,
      isDeafened: false,
      serverMuted: false,
      serverDeafened: false,
      videoLimitReached: false,
      isCameraEnabled: false,
      isScreenShareEnabled: false,
      pushToTalk: false,
      pttKey: '`',
      afkAutoMove: true,
      participantsByChannel: {},
    });
  });

  it('starts muted when joining with Push-to-Talk enabled or entering AFK channel', () => {
    useSpacesStore.getState().setVoicePrefs({ pushToTalk: true, pttKey: 'KeyV', afkAutoMove: false });
    expect(useSpacesStore.getState()).toMatchObject({
      pushToTalk: true,
      pttKey: 'KeyV',
      afkAutoMove: false,
    });

    useSpacesStore.getState().setActiveVoice({
      spaceId: 'sp-1',
      spaceName: 'Nebron',
      channelId: 'ch-voice',
      channelName: 'Lounge',
      roomName: 'space_sp-1_channel_ch-voice',
      livekitUrl: 'ws://localhost:7880',
      token: 'tok',
      canPublish: true,
      canPublishVideo: true,
      videoLimitReached: false,
      joinedAt: new Date().toISOString(),
    });
    expect(useSpacesStore.getState().isMuted).toBe(true);

    // Disable PTT and join AFK channel -> still forced muted
    useSpacesStore.getState().setVoicePrefs({ pushToTalk: false });
    useSpacesStore.getState().setActiveVoice({
      spaceId: 'sp-1',
      spaceName: 'Nebron',
      channelId: 'ch-afk',
      channelName: 'AFK',
      roomName: 'space_sp-1_channel_ch-afk',
      livekitUrl: 'ws://localhost:7880',
      token: 'tok2',
      canPublish: false,
      canPublishVideo: false,
      videoLimitReached: false,
      isAfkChannel: true,
      joinedAt: new Date().toISOString(),
    });
    expect(useSpacesStore.getState().isMuted).toBe(true);
  });

  it('locks unmute/undeafen while serverMuted/serverDeafened and unlocks once cleared', () => {
    useSpacesStore.getState().setActiveVoice({
      spaceId: 'sp-1',
      spaceName: 'Nebron',
      channelId: 'ch-voice',
      channelName: 'Lounge',
      roomName: 'space_sp-1_channel_ch-voice',
      livekitUrl: 'ws://localhost:7880',
      token: 'tok',
      canPublish: true,
      videoLimitReached: true,
      joinedAt: new Date().toISOString(),
    });
    expect(useSpacesStore.getState().videoLimitReached).toBe(true);
    expect(useSpacesStore.getState().isMuted).toBe(false);

    // Admin applies server mute & server deafen
    useSpacesStore.getState().setServerModeration({ serverMuted: true, serverDeafened: true });
    expect(useSpacesStore.getState()).toMatchObject({
      serverMuted: true,
      serverDeafened: true,
      isMuted: true,
      isDeafened: true,
    });

    // Local user tries to unmute or undeafen -> blocked by server moderation
    useSpacesStore.getState().setMuted(false);
    useSpacesStore.getState().setDeafened(false);
    expect(useSpacesStore.getState().isMuted).toBe(true);
    expect(useSpacesStore.getState().isDeafened).toBe(true);

    // Server moderation lifted -> local unmute & undeafen succeed
    useSpacesStore.getState().setServerModeration({ serverMuted: false, serverDeafened: false });
    useSpacesStore.getState().setMuted(false);
    useSpacesStore.getState().setDeafened(false);
    expect(useSpacesStore.getState()).toMatchObject({
      serverMuted: false,
      serverDeafened: false,
      isMuted: false,
      isDeafened: false,
    });
  });
});
