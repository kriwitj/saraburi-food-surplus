
import Link from 'next/link';
import { ArrowLeft, MonitorSmartphone, ShieldCheck, Smartphone } from 'lucide-react';


export function InstallGuide({ inApp = false }: { inApp?: boolean }) {
  const Title = inApp ? 'h2' : 'h1';
  return <article className={inApp ? 'install-guide-in-app @container space-y-4' : 'app-install-page public-install-guide @container mx-auto min-h-dvh max-w-3xl px-5 py-10 sm:py-16'}>
    <div className="flex flex-wrap justify-between gap-3"><Link href={inApp ? '/field/settings' : '/workspace?view=field'} className="inline-flex items-center gap-2 text-sm text-emerald-800"><ArrowLeft size={16}/>{inApp ? 'กลับไปตั้งค่า' : 'กลับไปใช้งานระบบ'}</Link><Link href="/" className="text-xs text-emerald-700 underline">หน้าโครงการ</Link></div>
    <div className={`${inApp ? 'mt-4' : 'mt-8'} flex w-fit rounded-2xl bg-emerald-800 p-4 text-white`}><MonitorSmartphone size={32}/></div>
    <Title className="mt-5 text-xl sm:text-2xl font-semibold text-emerald-950">เปิดใช้งานเหมือนแอปบนมือถือ</Title>
    <p className="mt-3 text-sm leading-7 text-slate-600">เพิ่ม Saraburi Food Surplus ลงหน้าจอหลัก แล้วแตะไอคอนเพื่อเปิดพื้นที่ทำงานโดยไม่มีแถบที่อยู่ของเบราว์เซอร์ ใช้บัญชีเจ้าหน้าที่เดิมได้เลย</p>
    <div className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-950"><ShieldCheck size={22} className="mt-1 shrink-0"/><p>ใช้ URL แบบ <strong>HTTPS ที่มือถือเชื่อถือ</strong> เพื่อติดตั้งเป็นแอปและเปิดกล้องสแกนสดได้ครบถ้วน หากเปิดผ่าน HTTP ของ IP ในวง Wi-Fi ให้ทดสอบการใช้งานเว็บก่อน เมื่อมี URL HTTPS แล้วจึงติดตั้งจาก URL นั้น</p></div>
    <div className="mt-6 grid gap-5 @min-[600px]:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-6"><Smartphone className="text-emerald-700"/><h2 className="mt-4 font-semibold">iPhone / iPad</h2><ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-7 text-slate-600"><li>เปิดเว็บไซต์ระบบด้วย Safari</li><li>แตะเมนูแชร์ แล้วเลือก <strong>เพิ่มไปยังหน้าจอโฮม</strong> (Add to Home Screen)</li><li>เปิด <strong>เปิดเป็นเว็บแอป</strong> (Open as Web App) หากมีตัวเลือกนี้ แล้วแตะเพิ่ม</li><li>ออกจาก Safari แล้วเปิดจากไอคอนบนหน้าจอโฮม</li></ol></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6"><Smartphone className="text-emerald-700"/><h2 className="mt-4 font-semibold">Android</h2><ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-7 text-slate-600"><li>เปิดเว็บไซต์ระบบด้วย Chrome</li><li>แตะเมนู <strong>⋮</strong> มุมขวาบน</li><li>เลือก <strong>ติดตั้งแอป</strong> (Install app) หรือ <strong>เพิ่มลงในหน้าจอหลัก</strong> แล้วเลือกติดตั้ง หากมีให้เลือก</li><li>เปิดจากไอคอน Saraburi Food Surplus บนหน้าจอหลัก</li></ol></section>
    </div>
    <p className="mt-6 text-xs leading-6 text-slate-500">ชื่อเมนูอาจต่างกันตามเวอร์ชันของระบบ ต้องเชื่อมต่อเครือข่ายเพื่อเข้าสู่ระบบ โหลดข้อมูลล่าสุด และยืนยันการบันทึกรายการ การติดตั้งแอปไม่ได้เพิ่มโหมดทำงานออฟไลน์ทั้งระบบ</p>
  </article>;
}
