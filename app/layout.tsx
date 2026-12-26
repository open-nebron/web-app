import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['500', '600', '700'],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.nebron.live';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Nebron',
    template: '%s · Nebron',
  },
  description: 'Communities, chat, voice, and reels — powered by Zenuxs.',
  icons: {
    icon: '/logo-icon.jpg',
    apple: '/logo-icon.jpg',
  },
  openGraph: {
    type: 'website',
    siteName: 'Nebron',
    title: 'Nebron',
    description: 'Communities, chat, voice, and reels — powered by Zenuxs.',
    images: [{ url: '/logo-icon.jpg', width: 512, height: 512, alt: 'Nebron' }],
  },
  twitter: {
    card: 'summary',
    title: 'Nebron',
    description: 'Communities, chat, voice, and reels — powered by Zenuxs.',
    images: ['/logo-icon.jpg'],
  },
  verification: {
    other: {
      'kadam-verification': 'kadame20c421a39f2b57e49d831ac60d6b271',
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakartaSans.variable}`}
      suppressHydrationWarning
    >
      <body className={`${inter.className} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
