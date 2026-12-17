import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Saraburi Food Surplus',
    short_name: 'สระบุรีฟู้ด',
    description: 'รับอาหาร จัดการสต็อก และส่งต่ออาหารสู่ชุมชน จังหวัดสระบุรี',
    lang: 'th',
    start_url: '/homescreen?view=field',
    scope: '/',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#008060',
    icons: [
      { src: '/icons/app-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
