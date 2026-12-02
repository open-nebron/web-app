'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Camera, ImageUp, QrCode, RefreshCw } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { parseNebronProfileQrUrl } from '@/lib/qr-utils';

const CAMERA_REGION_ID = 'nebron-qr-reader';
const FILE_REGION_ID = 'nebron-qr-file-reader';

export default function ScanQrPage() {
  const router = useRouter();
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const scannerRef = React.useRef<{
    stop: () => Promise<void>;
    clear: () => void;
    isScanning?: boolean;
  } | null>(null);

  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [invalidCode, setInvalidCode] = React.useState<string | null>(null);
  const [scanAttempt, setScanAttempt] = React.useState(0);

  const stopScanner = React.useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) return;
    scannerRef.current = null;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors if stream already closed
    }
    try {
      instance.clear();
    } catch {
      // Ignore clear errors
    }
    setCameraActive(false);
  }, []);

  const handleDecodedText = React.useCallback(
    async (decodedText: string) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      const targetPath = parseNebronProfileQrUrl(decodedText, origin);
      if (targetPath) {
        await stopScanner();
        router.push(targetPath);
        return;
      }
      await stopScanner();
      setInvalidCode(decodedText);
    },
    [router, stopScanner]
  );

  React.useEffect(() => {
    let cancelled = false;

    async function startCameraScanner() {
      setCameraError(null);
      setInvalidCode(null);

      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;

        const qr = new Html5Qrcode(CAMERA_REGION_ID);
        scannerRef.current = qr as unknown as typeof scannerRef.current;

        await qr.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            void handleDecodedText(decodedText);
          },
          () => {
            // Ignore per-frame decode misses while camera is searching
          }
        );

        if (!cancelled) {
          setCameraActive(true);
        } else {
          await qr.stop().catch(() => undefined);
          qr.clear();
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Camera access unavailable. You can upload a QR image instead.';
        setCameraError(message);
        setCameraActive(false);
      }
    }

    void startCameraScanner();

    return () => {
      cancelled = true;
      void stopScanner();
    };
  }, [scanAttempt, handleDecodedText, stopScanner]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setInvalidCode(null);
    setCameraError(null);

    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const fileScanner = new Html5Qrcode(FILE_REGION_ID);
      const decodedText = await fileScanner.scanFile(file, false);
      fileScanner.clear();
      await handleDecodedText(decodedText);
    } catch {
      setInvalidCode('Not a Nebron code');
    }
  };

  return (
    <div>
      <AppHeader title="Scan QR" />

      <div className="max-w-lg mx-auto px-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <QrCode className="h-5 w-5 text-primary" />
              Scan a Nebron Profile QR
            </CardTitle>
            <CardDescription>
              Point your camera at a friend&apos;s Nebron QR code or upload a QR image to open their profile.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="relative overflow-hidden rounded-xl border bg-muted/40 min-h-[280px] flex items-center justify-center">
              <div id={CAMERA_REGION_ID} className="w-full" />
              <div id={FILE_REGION_ID} className="hidden" />
              {!cameraActive && !cameraError && !invalidCode && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground p-6 text-center pointer-events-none">
                  <Camera className="h-8 w-8 animate-pulse" />
                  <p className="text-sm">Starting camera...</p>
                </div>
              )}
            </div>

            {invalidCode && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                data-testid="qr-invalid-error"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="flex-1 space-y-1">
                  <p className="font-medium">Not a Nebron code</p>
                  <p className="text-xs opacity-85">
                    The scanned QR code does not link to a valid Nebron user profile.
                  </p>
                </div>
              </div>
            )}

            {cameraError && (
              <div
                className="flex items-start gap-2.5 rounded-lg border border-muted bg-muted/40 p-3 text-xs text-muted-foreground"
                data-testid="qr-camera-error"
              >
                <Camera className="h-4 w-4 shrink-0 mt-0.5" />
                <p>{cameraError}</p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setScanAttempt((n) => n + 1)}
                className="gap-1.5"
                data-testid="qr-rescan-btn"
              >
                <RefreshCw className="h-4 w-4" />
                {cameraActive ? 'Restart camera' : 'Scan again'}
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="gap-1.5"
                data-testid="qr-upload-image-btn"
              >
                <ImageUp className="h-4 w-4" />
                Upload QR image
              </Button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
