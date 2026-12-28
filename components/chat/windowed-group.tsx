'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@/lib/chat-types';

// Keep the native scroll container, anchor targets and measured height during eviction.
const heights = new Map<string, number>();
export function WindowedGroup({
  messages,
  children,
  eager,
}: {
  messages: ChatMessage[];
  children: React.ReactNode;
  eager: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const id = messages[0].id;
  const [visible, setVisible] = useState(eager);
  useEffect(() => {
    const node = ref.current;
    if (!node || !window.IntersectionObserver) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (
          !entry.isIntersecting &&
          (node.contains(document.activeElement) ||
            Array.from(node.querySelectorAll<HTMLMediaElement>('audio,video')).some((m) => !m.paused))
        )
          return;
        if (!entry.isIntersecting && node.dataset.rendered && node.offsetHeight) {
          if (heights.size >= 1500) heights.delete(heights.keys().next().value!);
          heights.set(id, node.offsetHeight);
        }
        setVisible(entry.isIntersecting);
      },
      { root: node.closest('[data-chat-scroll]'), rootMargin: '800px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [id]);
  return (
    <div
      ref={ref}
      data-rendered={visible ? 'yes' : undefined}
      className="flow-root"
      style={visible ? undefined : { height: heights.get(id) ?? 38 + messages.length * 42 }}
    >
      {visible
        ? children
        : messages.map((m) => (
            <div key={m.id} id={'message-' + m.id} style={{ height: 100 / messages.length + '%' }} />
          ))}
    </div>
  );
}
