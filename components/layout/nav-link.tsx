'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type NavLinkProps = Omit<ComponentProps<typeof Link>, 'prefetch' | 'href'> & { href: string };

// Keep the two main destinations warm without downloading every visible sidebar route.
export function NavLink({ href, onMouseEnter, onFocus, onTouchStart, ...props }: NavLinkProps) {
  const router = useRouter();
  const eager = href === '/chat' || href === '/spaces';
  const warm = () => {
    if (!eager) router.prefetch(href);
  };

  return (
    <Link
      {...props}
      href={href}
      prefetch={eager}
      onMouseEnter={(event) => {
        onMouseEnter?.(event);
        warm();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        warm();
      }}
      onTouchStart={(event) => {
        onTouchStart?.(event);
        warm();
      }}
    />
  );
}
