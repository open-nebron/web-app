import { expect, it, vi } from 'vitest';
import { recoverSession } from './call-retry';

it('ignores a late token after leaving the room', async () => {
  let active = true;
  expect(
    await recoverSession(
      async () => {
        active = false;
        return 'late';
      },
      () => active,
    ),
  ).toBeUndefined();
});
it('does not retry rejected joins', async () => {
  const request = vi.fn().mockRejectedValue({ status: 403 });
  await expect(recoverSession(request, () => true)).rejects.toMatchObject({ status: 403 });
  expect(request).toHaveBeenCalledTimes(1);
});
