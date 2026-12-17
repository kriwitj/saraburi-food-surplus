import { getActiveUser } from '@/lib/auth';
import { consoleError } from '@/lib/console-http';
import { consoleMeta } from '@/lib/console-meta';
import { consoleFilters, requireAdmin } from '@/lib/console-access';
import { dashboard, reportRows } from '@/lib/console-reporting';
import { transactions } from '@/lib/console-transactions';
export async function GET(req:Request,ctx:{params:Promise<{module:string}>}) {
  try {
    const user=await getActiveUser();const {module}=await ctx.params;
    if(module==='meta')return Response.json(await consoleMeta(user),{headers:{'Cache-Control':'private, no-store'}});
    const filters=consoleFilters(new URL(req.url).searchParams,user);
    let data;
    if(module==='dashboard'){requireAdmin(user);data=await dashboard(filters,user);}
    else if(module==='transactions')data=await transactions(filters,user);
    else if(module==='reports'){requireAdmin(user);data={rows:await reportRows(filters,user)};}
    else return Response.json({error:'ไม่พบหน้าที่ร้องขอ'},{status:404});
    return Response.json(data,{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return consoleError(error);}
}
