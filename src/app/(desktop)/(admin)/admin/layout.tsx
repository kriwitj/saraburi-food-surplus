import { ListSkeleton } from '@/components/ListSkeleton';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { logSecurityEvent } from '@/lib/monitor-security';
import { isAdmin } from '@/lib/console-types';
async function Guard({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!isAdmin(user)) {
    await logSecurityEvent({action:'ACCESS_DENIED',actorId:user.id,context:'admin',status:403});
    redirect(user.role === 'STORE_STAFF' ? '/store' : '/operations/stock');
  }
  return children;
}
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ListSkeleton variant="table" />}>
      <Guard>{children}</Guard>
    </Suspense>
  );
}
