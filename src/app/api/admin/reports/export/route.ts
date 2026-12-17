import { getActiveUser } from '@/lib/auth';
import { requireAdmin, consoleFilters } from '@/lib/console-access';
import { reportRows } from '@/lib/console-reporting';
import { officialWorkbook } from '@/lib/console-excel';
import { consoleError } from '@/lib/console-http';
export async function GET(req:Request) {
  try{const user=await getActiveUser();requireAdmin(user);const params=new URL(req.url).searchParams;const filters=consoleFilters(params,user);const rows=await reportRows(filters,user);
    const buffer=await officialWorkbook(rows,params.get('group')==='district'?'district':'month',`${filters.start} ถึง ${filters.end}`);
    return new Response(new Uint8Array(buffer),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="Saraburi_Food_Surplus.xlsx"','Cache-Control':'private, no-store'}});
  }catch(error){return consoleError(error);}
}
