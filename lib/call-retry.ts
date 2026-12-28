export async function recoverSession<T>(request: () => Promise<T>, current: () => boolean) {
  for (let attempt = 0; current(); attempt++) {
    try {
      const result = await request();
      return current() ? result : undefined;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (!current()) return;
      if (attempt >= 6 || (status && status < 500 && status !== 429 && status !== 408)) throw error;
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          window.removeEventListener('online', finish);
          resolve();
        };
        const timer = setTimeout(finish, Math.min(15000, 1000 * 2 ** attempt));
        window.addEventListener('online', finish);
      });
    }
  }
}
