import { Geist } from 'next/font/google';
import './globals.css';
import { UiHost } from '@/components/layout/UiHost';
import { THEME_INIT_SCRIPT } from '@/lib/shared/theme';
import { APP_CONFIG } from '@/lib/shared/app-config';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });

export const metadata = {
  title: { default: APP_CONFIG.applicationName, template: `%s | ${APP_CONFIG.applicationName}` },
  description: APP_CONFIG.applicationDescription,
  robots: { index: false, follow: false }, // Internal administration app.
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: APP_CONFIG.themeColor[APP_CONFIG.defaultTheme],
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" data-theme={APP_CONFIG.defaultTheme} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={geist.variable}>
        {children}
        <UiHost />
      </body>
    </html>
  );
}
