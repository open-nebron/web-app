// Route changes may temporarily detach the React host. Keep the same transport
// through that handoff, including while the initial connection is pending.
export function voiceConnection<T extends { disconnect(): Promise<void> }>(create: () => T) {
  let current: { session: string; token: string; room: T; ready: Promise<void> } | undefined;
  let cleanup: ReturnType<typeof setTimeout> | undefined;

  function close() {
    clearTimeout(cleanup);
    const old = current;
    current = undefined;
    if (old) void old.room.disconnect().catch(() => undefined);
  }

  function acquire(session: string, token: string, connect: (room: T) => Promise<void>) {
    clearTimeout(cleanup);
    if (!current || current.session !== session || current.token !== token) {
      close();
      const room = create();
      current = { session, token, room, ready: connect(room) };
    }
    const lease = current;
    return {
      room: lease.room,
      ready: lease.ready,
      release() {
        if (current === lease) cleanup = setTimeout(close, 1500);
      },
    };
  }
  return { acquire, close };
}
