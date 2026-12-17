import { RootProvider } from 'fumadocs-ui/provider/next';
import type { Metadata } from 'next';
import type React from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: {
    template: '%s | Convey',
    default: 'Convey — Communication Service & Recipient Gateway',
  },
  description:
    'One self-hosted communication API for Email, SMS, WhatsApp, Push, and Chat—with transactional PG 18 outbox durability, AES-256-GCM PII encryption, automatic channel fallback, typed SDKs, and an optional Go recipient gateway.',
  keywords: [
    'convey',
    'notification engine',
    'transactional outbox',
    'hono',
    'bun',
    'bullmq',
    'postgresql',
    'redis',
    'messaging gateway',
    'email',
    'sms',
    'whatsapp',
    'push notifications',
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-fd-background text-fd-foreground antialiased selection:bg-blue-100 selection:text-blue-900 min-h-screen">
        <RootProvider search={{ options: { type: 'static' } }} theme={{ enabled: true, defaultTheme: 'light' }}>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
