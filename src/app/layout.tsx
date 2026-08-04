import type { Metadata } from 'next';

import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';

import './globals.css';

export const metadata: Metadata = {
  title: 'Vilno',
  description: 'Meeting room booking for a small office.',
};

const roomRailPreferenceScript = `try{if(localStorage.getItem('vilno:rooms-rail-collapsed')==='true'){document.documentElement.dataset.roomRail='collapsed'}}catch{}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: roomRailPreferenceScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
