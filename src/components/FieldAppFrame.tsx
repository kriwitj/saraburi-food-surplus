import type { UserProfile } from '@/lib/types';
import { AppProvider } from './AppContext';
import { MobileShell } from './MobileShell';

export function FieldAppFrame({ user, children }: { user: UserProfile; children: React.ReactNode }) {
  return <div className="field-workspace w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#e6f4ea] via-[#f0fdf4] to-[#fff7ed]"><AppProvider userId={user.id}><MobileShell>{children}</MobileShell></AppProvider></div>;
}
