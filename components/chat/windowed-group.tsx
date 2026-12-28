'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@/lib/chat-types';

// Keep the native scroll container, anchor targets and measured height during eviction.
const heights = new Map<string, number>();
type Listener = (entry: IntersectionObserverEntry) => void;
const pools = new Map<
  Element | null,
  { observer: IntersectionObserver; listeners: Map<Element, Listener> }
>();
function observe(node: Element, listener: Listener) {
  const root = node.closest('[data-chat-scroll]');
  let pool = pools.get(root);
  if (!pool) {
    const listeners = new Map<Element, Listener>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) listeners.get(entry.target)?.(entry);
      },
      { root, rootMargin: '800px 0px' },
    );
    pool = { observer, listeners };
    pools.set(root, pool);
  }
  pool.listeners.set(node, listener);
  pool.observer.observe(node);
  return () => {
    pool.observer.unobserve(node);
    pool.listeners.delete(node);
    if (!pool.listeners.size) {
      pool.observer.disconnect();
      pools.delete(root);
    }
  };
}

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
    return observe(node, (entry) => {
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
    });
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
