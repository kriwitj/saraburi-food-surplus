import { ListSkeleton } from '@/components/ListSkeleton';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthError, getSessionUser } from '@/lib/auth';
import { FieldAppFrame } from '@/components/FieldAppFrame';
async function Authenticated({ children }: { children: React.ReactNode }) {
  let user;
  try {
    user = await getSessionUser();
  } catch (error) {
    if (error instanceof AuthError && error.status === 401) redirect('/login?view=field');
    redirect('/login?view=field&unavailable=1');
  }
  if (user.role === 'STORE_STAFF') redirect('/store');
  return <FieldAppFrame user={user}>{children}</FieldAppFrame>;
}
export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-5xl p-4">
          <ListSkeleton variant="stock" />
        </div>
      }
    >
      <Authenticated>{children}</Authenticated>
    </Suspense>
  );
}
