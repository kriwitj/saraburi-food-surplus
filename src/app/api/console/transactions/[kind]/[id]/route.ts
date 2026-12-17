import { z } from 'zod';
import { getActiveUser } from '@/lib/auth';
import { transactionDetail } from '@/lib/console-transactions';
import { consoleError } from '@/lib/console-http';
export async function GET(_req:Request,ctx:{params:Promise<{kind:string;id:string}>}) {
  try {const user=await getActiveUser();const p=z.object({kind:z.enum(['pickup','transfer','delivery']),id:z.guid()}).parse(await ctx.params);return Response.json(await transactionDetail(p.kind,p.id,user),{headers:{'Cache-Control':'private, no-store'}});}catch(error){return consoleError(error);}
}
