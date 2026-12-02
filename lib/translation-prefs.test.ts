import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  AUTO_TRANSLATE_STORAGE_KEY,
  getAutoTranslateEnabled,
  setAutoTranslateEnabled,
} from './translation-prefs';
import { chatApi } from './chat-api';
import * as apiModule from './api';

describe('V6-2 Message translation preferences & API', () => {
  const storageMap = new Map<string, string>();
  const dispatchedEvents: string[] = [];

  beforeEach(() => {
    vi.restoreAllMocks();
    storageMap.clear();
    dispatchedEvents.length = 0;

    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => storageMap.get(key) ?? null,
        setItem: (key: string, val: string) => {
          storageMap.set(key, val);
        },
        removeItem: (key: string) => {
          storageMap.delete(key);
        },
        clear: () => {
          storageMap.clear();
        },
      },
      dispatchEvent: (ev: { type?: string }) => {
        if (ev?.type) dispatchedEvents.push(ev.type);
        return true;
      },
    });
    vi.stubGlobal(
      'CustomEvent',
      class {
        type: string;
        detail: unknown;
        constructor(type: string, init?: { detail?: unknown }) {
          this.type = type;
          this.detail = init?.detail;
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('defaults auto-translate preference to false and persists toggles in localStorage', () => {
    expect(getAutoTranslateEnabled()).toBe(false);

    setAutoTranslateEnabled(true);
    expect(storageMap.get(AUTO_TRANSLATE_STORAGE_KEY)).toBe('1');
    expect(getAutoTranslateEnabled()).toBe(true);
    expect(dispatchedEvents).toContain('nebron:auto-translate-change');

    setAutoTranslateEnabled(false);
    expect(storageMap.get(AUTO_TRANSLATE_STORAGE_KEY)).toBe('0');
    expect(getAutoTranslateEnabled()).toBe(false);
  });

  it('calls POST /messages/:messageId/translate with and without ?lang=', async () => {
    const fetchSpy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValue({
      translatedText: 'Hello friend',
      detectedLang: 'es',
      sourceLang: 'es',
      targetLang: 'en',
      fromCache: false,
    });

    const resDefault = await chatApi.translateMessage('msg-123');
    expect(resDefault.translatedText).toBe('Hello friend');
    expect(fetchSpy).toHaveBeenNthCalledWith(1, '/api/chat/messages/msg-123/translate', {
      method: 'POST',
    });

    await chatApi.translateMessage('msg-123', 'fr');
    expect(fetchSpy).toHaveBeenNthCalledWith(2, '/api/chat/messages/msg-123/translate?lang=fr', {
      method: 'POST',
    });
  });
});
