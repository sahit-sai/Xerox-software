import type { Metadata, Viewport } from 'next';
import { Inter_Tight } from 'next/font/google';
import './globals.css';

const interTight = Inter_Tight({ subsets: ['latin'], variable: '--font-inter-tight', display: 'swap', weight: ['400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: { default: 'PrintQ: print from your phone', template: '%s · PrintQ' },
  description: 'Self-service print kiosks. Scan the QR, upload your file, pay with UPI and collect your prints.',
  applicationName: 'PrintQ',
};

export const viewport: Viewport = {
  themeColor: '#f3f5fb',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={interTight.variable}>
      <body>{children}</body>
    </html>
  );
}
