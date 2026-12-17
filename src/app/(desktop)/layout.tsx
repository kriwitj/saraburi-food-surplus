import { ListSkeleton } from '@/components/ListSkeleton';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthError, getSessionUser } from '@/lib/auth';
import { AppProvider } from '@/components/AppContext';
import { ConsoleProvider } from '@/components/desktop/ConsoleContext';
import { ConsoleShell } from '@/components/desktop/ConsoleShell';
async function Authenticated({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await getSessionUser();
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) redirect('/login?view=desktop');
    redirect('/login?view=desktop&unavailable=1');
  }
  if (user.role === 'STORE_STAFF') redirect('/store');
  return (
    <AppProvider userId={user.id}>
      <ConsoleProvider user={user}>
        <ConsoleShell>{children}</ConsoleShell>
      </ConsoleProvider>
    </AppProvider>
  );
}
export default function DesktopLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl p-4">
          <ListSkeleton variant="table" />
        </div>
      }
    >
      <Authenticated>{children}</Authenticated>
    </Suspense>
  );
}
