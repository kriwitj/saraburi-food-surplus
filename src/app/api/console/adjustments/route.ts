import { assertSameOrigin, getActiveUser } from '@/lib/auth';
import { adjustTransaction } from '@/lib/console-mutations';
import { consoleError } from '@/lib/console-http';
export async function POST(req:Request) {try{await assertSameOrigin();const user=await getActiveUser();return Response.json(await adjustTransaction(await req.json(),user));}catch(error){return consoleError(error);}}
