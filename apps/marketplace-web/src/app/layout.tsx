import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { MarketplaceChrome } from '../components/marketplace-chrome';
import './globals.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'DUKAAMO — Your Market. Your Choice.',
  description: 'Somali wholesale and retail marketplace for customers and sellers',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.variable} antialiased`}>
        <MarketplaceChrome>{children}</MarketplaceChrome>
      </body>
    </html>
  );
}
