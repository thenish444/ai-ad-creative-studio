import type { Metadata } from 'next';
import './globals.css';
import { BRAND } from '@/lib/brand';
import { HostedBar } from '@/components/HostedBar';

export const metadata: Metadata = {
  title: `${BRAND.appName}: AI video and static ads from product photos`,
  description: 'Open-source, self-hosted AI ad creative studio. Product photos and a brief in; AI storylines, static ads and multi-scene video ads out, with Seedance, Gemini Omni, Kling, Nano Banana and GPT Image on your own API keys.',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body><HostedBar tool="Creative Studio" guide="studio" />{children}</body></html>);
}
