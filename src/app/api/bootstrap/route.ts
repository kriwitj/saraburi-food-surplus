import { NextResponse } from 'next/server';
import { apiError, getActiveUser } from '@/lib/auth';
import { isDatabaseConfigured } from '@/lib/db';
import {
  dailyActivity,
  listBranches,
  listCommunities,
  listProducts,
  listUserStock,
  listUsers,
} from '@/lib/store';

export async function GET() {
  try {
    const activeUser = await getActiveUser();
    const [users, products, branches, communities, myStock, today] = await Promise.all([
      listUsers(),
      listProducts(),
      listBranches(activeUser),
      listCommunities(),
      listUserStock(activeUser.id),
      dailyActivity(activeUser.id),
    ]);

    return NextResponse.json({
      mode: isDatabaseConfigured() ? 'postgresql' : 'demo',
      activeUser,
      users: users.filter(u => u.role!=='STORE_STAFF' && ( u.id === activeUser.id || (u.role !== 'PROVINCE_ADMIN' && (!activeUser.districtId || u.districtId === activeUser.districtId)))),
      stockCounts: { [activeUser.id]: myStock.reduce((n, s) => n + s.quantityPcs, 0) },
      products,
      branches: activeUser.role === 'PROVINCE_ADMIN' ? branches : branches.filter(b => b.districtId === activeUser.districtId),
      communities: activeUser.role === 'PROVINCE_ADMIN' ? communities : communities.filter(c => c.districtId === activeUser.districtId),
      myStock,
      today,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err: unknown) {
    return apiError(err, 500);
  }
}
