import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { IconTintDefs } from '@/components/icons';
import { Shell } from '@/components/shell/shell';
import { themeInitScript } from '@/components/shell/theme-toggle';
import { getNowPosts } from '@/lib/now-source';
import { sectionsInitScript } from '@/lib/sections';
import { site } from '@/lib/site';
import './globals.css';

// Inter variable en todo el sitio, como en Olibia; Geist Mono para código y
// atajos. Los títulos de 20 px o más van en Season Mix (`--font-display`),
// que se carga aparte: ver `scripts/sync-fonts.mjs`.
const inter = Inter({ subsets: ['latin'], axes: ['opsz'], variable: '--font-inter', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono', display: 'swap' });

export const metadata: Metadata = {
  ...(site.url ? { metadataBase: new URL(site.url) } : {}),
  title: { default: site.title, template: `%s · ${site.title}` },
  description: site.description,
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // El tema lo pone un script antes de pintar: por eso `<html>` puede
    // diferir de lo que rindió el servidor.
    <html
      lang="es"
      data-theme="light"
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: sectionsInitScript }} />
      </head>
      <body>
        <a className="skip-link" href="#content">
          Saltar al contenido
        </a>
        <IconTintDefs />
        {/* El armazón corre en el navegador y no puede leer `content/now`: recibe la lista ya armada. */}
        <Shell nowPosts={getNowPosts()}>{children}</Shell>
      </body>
    </html>
  );
}
