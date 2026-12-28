'use client';

import { useCallStore } from '@/lib/call-store';
import { useSpacesStore } from '@/lib/spaces-store';
import * as React from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Monitor,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SettingsSection } from '@/components/settings/settings-section';
import {
  getDesktopBridge,
  type DesktopSettings,
} from '@/lib/desktop-bridge';

const RELEASES_URL = 'https://github.com/open-nebron/desktop-app/releases/latest';

export default function DesktopSettingsPage() {
  const inCall = useCallStore(s => s.state.kind !== 'idle');
  const inSpace = useSpacesStore(s => Boolean(s.activeVoice));
  const deferRestart = inCall || inSpace;
  const [bridge, setBridge] = React.useState<ReturnType<typeof getDesktopBridge>>(null);
  const [settings, setSettings] = React.useState<DesktopSettings | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [cacheEntries, setCacheEntries] = React.useState<number | null>(null);
  const [clearingCache, setClearingCache] = React.useState(false);
  const [updateInfo, setUpdateInfo] = React.useState<{ available: boolean; version?: string } | null>(null);

  React.useEffect(() => {
    const b = getDesktopBridge();
    setBridge(b);
    if (b) {
      b.getSettings()
        .then((s) => setSettings(s))
        .catch(() => undefined);
      b.getCacheStats?.()
        .then((st) => setCacheEntries(st.entries))
        .catch(() => undefined);
    }
  }, []);

  if (!bridge) {
    return (
      <div className="space-y-6 max-w-2xl">
        <SettingsSection
          title="Nebron Desktop"
          description="Lightweight native app built with Rust & Tauri v2 for Windows, macOS, and Linux."
        >
          <div className="rounded-xl border border-zinc-800 bg-card p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 shrink-0">
                <Monitor className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold">You&apos;re using Nebron in the browser</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Install the desktop app for system tray support with unread badge dot, close-to-tray voice call protection,
                  global mute / deafen / push-to-talk shortcuts, persistent zoom, native notifications, and <code>nebron://</code> deep links.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {[
                { os: 'Windows', ext: 'Win 10 / 11 · .exe / .msi' },
                { os: 'macOS', ext: 'Apple Silicon & Intel · .dmg' },
                { os: 'Linux', ext: 'AppImage · .deb · .rpm' },
              ].map((p) => (
                <div key={p.os} className="rounded-lg border bg-muted/30 p-3">
                  <p className="font-semibold text-foreground">{p.os}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{p.ext}</p>
                </div>
              ))}
            </div>

            <Button asChild size="sm" className="gap-1.5">
              <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">
                <Download className="h-3.5 w-3.5" />
                Download Nebron Desktop
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            </Button>
          </div>
        </SettingsSection>
      </div>
    );
  }

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const updated = await bridge.saveSettings(settings);
      setSettings(updated);
      setStatusMsg('Desktop settings saved and applied.');
    } catch {
      setStatusMsg('Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCheckUpdates = async () => {
    setChecking(true);
    setStatusMsg(null);
    try {
      const res = await bridge.checkForUpdates();
      setUpdateInfo(res);
      if (!res.available) {
        setStatusMsg(`You're on the latest version (v${bridge.version}).`);
      }
    } catch {
      setStatusMsg('Could not check for updates right now.');
    } finally {
      setChecking(false);
    }
  };

  const handleZoomChange = (factor: number) => {
    if (!settings) return;
    const clamped = Math.min(1.5, Math.max(0.7, Math.round(factor * 20) / 20));
    setSettings({ ...settings, zoomFactor: clamped });
    if (bridge.setZoom) {
      void bridge.setZoom(clamped);
    }
  };

  const handleCopyDiagnostics = async () => {
    const text = [
      `Nebron Desktop v${bridge.version}`,
      `Platform: ${bridge.platform}`,
      `Server: ${settings?.serverUrl ?? 'https://app.nebron.live'}`,
      `Zoom: ${Math.round(((settings?.zoomFactor ?? 1) * 100))}%`,
      `Tray Badge: ${settings?.badgeOnTray !== false ? 'on' : 'off'}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg('Diagnostics copied to clipboard.');
    } catch {
      setStatusMsg('Could not copy diagnostics.');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <SettingsSection
        title="Desktop App"
        description={`Running Nebron Desktop v${bridge.version} (${bridge.platform}).`}
      >
        {!settings ? (
          <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading desktop settings…
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border divide-y bg-card">
              {[
                {
                  key: 'closeToTray' as const,
                  label: 'Close to system tray',
                  desc: 'Clicking × hides Nebron to the tray instead of quitting (always enabled during active VC).',
                },
                {
                  key: 'startMinimized' as const,
                  label: 'Start minimized',
                  desc: 'Open silently into the system tray on launch.',
                },
                {
                  key: 'launchOnStartup' as const,
                  label: 'Launch on startup',
                  desc: 'Automatically start Nebron when you sign in to your computer.',
                },
                {
                  key: 'notificationsEnabled' as const,
                  label: 'Native OS notifications',
                  desc: 'Route message, mention, and incoming call alerts through system notifications.',
                },
                {
                  key: 'badgeOnTray' as const,
                  label: 'Unread badge on tray icon',
                  desc: 'Show a red notification dot on the system tray icon when you have unread messages.',
                },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-4 p-4">
                  <div>
                    <p className="text-xs font-semibold">{item.label}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={item.key === 'badgeOnTray' ? settings.badgeOnTray !== false : Boolean(settings[item.key])}
                    onChange={(e) => setSettings({ ...settings, [item.key]: e.target.checked })}
                    className="h-4 w-4 accent-indigo-500 shrink-0"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-xl border bg-card p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-semibold">Interface Zoom</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Use <code>Ctrl +</code> / <code>Ctrl −</code> / <code>Ctrl 0</code> anytime.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs tabular-nums w-11 text-right">
                    {Math.round((settings.zoomFactor ?? 1) * 100)}%
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleZoomChange(1)}
                    className="h-7 px-2 text-[11px]"
                  >
                    Reset
                  </Button>
                </div>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.05}
                value={settings.zoomFactor ?? 1}
                onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div className="rounded-xl border bg-card p-4 space-y-3">
              <h4 className="text-xs font-semibold">Global Shortcuts</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="text-muted-foreground">Toggle Mute</span>
                  <input
                    type="text"
                    value={settings.muteShortcut}
                    onChange={(e) => setSettings({ ...settings, muteShortcut: e.target.value })}
                    placeholder="CommandOrControl+Shift+M"
                    className="w-full rounded-lg border bg-background px-3 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-muted-foreground">Toggle Deafen</span>
                  <input
                    type="text"
                    value={settings.deafenShortcut}
                    onChange={(e) => setSettings({ ...settings, deafenShortcut: e.target.value })}
                    placeholder="CommandOrControl+Shift+D"
                    className="w-full rounded-lg border bg-background px-3 py-1.5 font-mono text-xs"
                  />
                </label>
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-muted-foreground">Global Hold-to-Talk (Push-to-Talk)</span>
                  <input
                    type="text"
                    value={settings.pttShortcut}
                    onChange={(e) => setSettings({ ...settings, pttShortcut: e.target.value })}
                    placeholder="Optional, e.g. F8 or CommandOrControl+Alt+Space"
                    className="w-full rounded-lg border bg-background px-3 py-1.5 font-mono text-xs"
                  />
                </label>
              </div>
            </div>

            <div className="rounded-xl border bg-card p-4 space-y-2 text-xs">
              <label className="space-y-1 block">
                <span className="font-semibold">Server URL</span>
                <input
                  type="url"
                  value={settings.serverUrl}
                  onChange={(e) => setSettings({ ...settings, serverUrl: e.target.value })}
                  placeholder="https://app.nebron.live"
                  className="w-full rounded-lg border bg-background px-3 py-1.5 font-mono text-xs"
                />
              </label>
            </div>

            {bridge.clearCache && (
              <div className="rounded-xl border bg-card p-4 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold">Local Asset Cache</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {cacheEntries === null
                      ? 'Caches static scripts, fonts, and avatars locally for instant launches.'
                      : `${cacheEntries} cached assets stored on disk for instant loading.`}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={clearingCache || deferRestart}
                  onClick={() => {
                    setClearingCache(true);
                    void bridge
                      .clearCache?.()
                      .then(() => {
                        setCacheEntries(0);
                        setStatusMsg('Local asset cache cleared. Reloading…');
                        setTimeout(() => {
                          if (useCallStore.getState().state.kind === 'idle' && !useSpacesStore.getState().activeVoice) window.location.reload();
                          else setStatusMsg('Cache cleared. Reload after the call.');
                        }, 500);
                      })
                      .finally(() => setClearingCache(false));
                  }}
                >
                  {clearingCache ? 'Clearing…' : 'Clear Cache'}
                </Button>
              </div>
            )}

            {deferRestart && <p className="text-xs text-muted-foreground">Updates and reloads are paused during your call.</p>}
            {statusMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => void handleSave()} disabled={saving} className="gap-1.5">
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save Settings
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleCheckUpdates()}
                disabled={checking}
                className="gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
                Check for Updates
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={deferRestart}
                onClick={() => {
                  if (bridge.reload) {
                    void bridge.reload();
                  } else {
                    window.location.reload();
                  }
                }}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reload App
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleCopyDiagnostics()}
                className="gap-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Diagnostics
              </Button>
              {updateInfo?.available && (
                <Button
                  size="sm"
                  disabled={deferRestart}
                  onClick={() => void bridge.installUpdate()}
                  className="gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  Install v{updateInfo.version}
                </Button>
              )}
            </div>
          </div>
        )}
      </SettingsSection>
    </div>
  );
}
