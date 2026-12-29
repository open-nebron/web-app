import { useAuthStore } from './auth-store';

type Kind = 'space' | 'call';
export function voiceKey(setting: string) {
  const id = useAuthStore.getState().user?.userId;
  return id ? `nebron:voice:${id}:${setting}` : null;
}

export function preferredMute(kind: Kind) {
  const key = voiceKey(kind + ':muted');
  try {
    if (key) return localStorage.getItem(key) === 'true';
  } catch { /* Storage disabled */ }
  return false;
}

// Only explicit mic controls change this preference. Device and moderation
// events reflect the current room, not the user's choice for the next one.
export function saveMute(kind: Kind, muted: boolean) {
  const key = voiceKey(kind + ':muted');
  try {
    if (key) localStorage.setItem(key, String(muted));
  } catch { /* Storage disabled */ }
}
