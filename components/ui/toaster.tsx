'use client';

import * as React from 'react';
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast';
import { useToast } from '@/components/ui/use-toast';

export function Toaster() {
  const { toasts } = useToast();
  const [liveMessage, setLiveMessage] = React.useState('');

  React.useEffect(() => {
    const latest = toasts[0];
    if (latest) {
      const msg = [latest.title, latest.description].filter(Boolean).join(': ');
      if (msg) setLiveMessage(String(msg));
    }
  }, [toasts]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onAnnounce = (e: Event) => {
      const text = (e as CustomEvent<{ message?: string }>).detail?.message;
      if (text) setLiveMessage(text);
    };
    window.addEventListener('nebron:announce', onAnnounce);
    return () => window.removeEventListener('nebron:announce', onAnnounce);
  }, []);

  return (
    <ToastProvider duration={3000}>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport />
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>
    </ToastProvider>
  );
}
