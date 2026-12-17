import { ListSkeleton } from '@/components/ListSkeleton';
import { Suspense } from 'react';
import { redirect, unstable_rethrow } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AppProvider } from '@/components/AppContext';
import { StoreShell } from '@/components/StoreShell';

async function Access({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await getSessionUser();
  } catch (error) {
    unstable_rethrow(error);
    redirect('/login');
  }
  if (user.role !== 'STORE_STAFF') redirect('/workspace');
  return (
    <AppProvider userId={user.id} endpoint="/api/store">
      <StoreShell>{children}</StoreShell>
    </AppProvider>
  );
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl p-4">
          <ListSkeleton variant="store" />
        </div>
      }
    >
      <Access>{children}</Access>
    </Suspense>
  );
}
