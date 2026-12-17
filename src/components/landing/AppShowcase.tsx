import Image from 'next/image';
import { LayoutDashboard, Smartphone } from 'lucide-react';

export function AppShowcase() {
  return (
    <figure className="app-showcase" aria-label="ตัวอย่างหน้าจอจริงของ Saraburi Food Surplus บนคอมพิวเตอร์และมือถือ">
      <div className="app-showcase-halo" aria-hidden="true" />
      <div className="app-showcase-desktop">
        <div className="app-showcase-toolbar" aria-hidden="true">
          <span className="flex gap-1.5"><i className="bg-[#eaa398]" /><i className="bg-[#ebcf89]" /><i className="bg-[#8bc4a3]" /></span>
          <span className="app-showcase-address">Saraburi Food Surplus · Back-Office</span>
          <LayoutDashboard size={12} />
        </div>
        <Image src="/images/app-desktop.png" width={1918} height={992} alt="หน้าจอ Back-Office จริง แสดงภาพรวมจังหวัด สถิติอาหาร และผลงานรายอำเภอ" sizes="(min-width: 1360px) 575px, (min-width: 1024px) 45vw, (min-width: 768px) 575px, 90vw" preload className="block h-auto w-full" />
      </div>
      <div className="app-showcase-phone">
        <Image src="/images/app-mobile.png" width={442} height={863} alt="หน้าจอมือถือจริง แสดงสต็อกของฉัน ปุ่มสแกนรับอาหาร และจัดการส่งมอบ" sizes="(min-width: 1024px) 200px, (min-width: 768px) 210px, 32vw" className="block h-auto w-full" />
      </div>
      <figcaption className="app-showcase-caption">
        <span className="app-showcase-icon"><Smartphone size={20} strokeWidth={1.5} /></span>
        <span><span className="block text-[10px] sm:text-xs text-[#7d8e7c]">ภาพหน้าจอจากระบบจริง</span><span className="mt-1 block text-xs sm:text-sm font-medium text-[#28573b]">ภาคสนามถึงภาพรวมจังหวัด</span><span className="mt-1.5 block text-[9px] sm:text-[11px] text-[#7d8e7c]">บัญชีเดียว เชื่อมทุกการส่งต่อ</span></span>
      </figcaption>
    </figure>
  );
}
