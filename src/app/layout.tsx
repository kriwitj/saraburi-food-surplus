import type { Metadata, Viewport } from 'next';
import { Prompt, Sarabun } from 'next/font/google';
import './globals.css';

const prompt = Prompt({
  variable: '--font-prompt',
  subsets: ['thai', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
});

const sarabun = Sarabun({
  variable: '--font-sarabun',
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  applicationName: 'Saraburi Food Surplus',
  appleWebApp: { capable: true, title: 'สระบุรีฟู้ด', statusBarStyle: 'default' },
  icons: { icon: '/icons/app-192.png', apple: '/icons/apple-touch-icon.png' },
  title: 'Saraburi Food Surplus - ระบบบริหารจัดการอาหารส่วนเกิน',
  description:
    'ระบบบริหารจัดการการรับ ตรวจคุณภาพ โอนต่อ ตัดสต็อก และรายงานข้อมูลอาหารส่วนเกิน จังหวัดสระบุรี เชื่อมการรับ โอน และส่งมอบอาหารใน 13 อำเภอ',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#008060',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="th" data-scroll-behavior="smooth" className={`${prompt.variable} ${sarabun.variable} h-full antialiased`}>
      <body className="min-h-screen bg-[#f7faf6] text-slate-800">
        <div id="app-content">{children}</div>
      </body>
    </html>
  );
}
