'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ConsoleMeta } from '@/lib/console-types';
import type { UserProfile } from '@/lib/types';
interface Value { meta:ConsoleMeta|null;user:UserProfile;params:URLSearchParams;period:string;setPeriod:(v:string)=>void;district:string;setDistrict:(v:string)=>void;refresh:()=>Promise<void>;notice:string;setNotice:(v:string)=>void; }
const Context=createContext<Value|null>(null);
export function ConsoleProvider({user,children}:{user:UserProfile;children:React.ReactNode}) {
  const [meta,setMeta]=useState<ConsoleMeta|null>(null);const [period,setPeriod]=useState(()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Bangkok'}).slice(0,4));const [district,setDistrict]=useState(user.role!=='PROVINCE_ADMIN'&&user.districtId?String(user.districtId):'');const [notice,setNotice]=useState('');
  const refresh=useCallback(async()=>{try{const r=await fetch('/api/console/meta',{cache:'no-store'});const body=await r.json();if(!r.ok)throw new Error(body.error);setMeta(body);}catch(e){setNotice(e instanceof Error?e.message:'โหลดข้อมูลไม่สำเร็จ');}},[]);
  useEffect(()=>{const controller=new AbortController();fetch('/api/console/meta',{cache:'no-store',signal:controller.signal}).then(async r=>{const body=await r.json();if(!r.ok)throw new Error(body.error);return body;}).then(body=>{if(!controller.signal.aborted)setMeta(body);}).catch(e=>{if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:'โหลดข้อมูลไม่สำเร็จ');});return()=>controller.abort();},[]);
  const params=useMemo(()=>{const [year,month]=period.split('-');const start=month?`${year}-${month}-01`:`${year}-01-01`;const end=month?`${year}-${month}-${new Date(Number(year),Number(month),0).getDate()}`:`${year}-12-31`;return new URLSearchParams({start,end,...(district?{districtId:district}:{})});},[period,district]);
  return <Context.Provider value={{meta,user,params,period,setPeriod,district,setDistrict,refresh,notice,setNotice}}>{children}</Context.Provider>;
}
export function useConsole(){const v=useContext(Context);if(!v)throw new Error('ConsoleProvider missing');return v;}
export function useConsoleQuery<T>(path:string){const [data,setData]=useState<T|null>(null);const [error,setError]=useState('');const [version,setVersion]=useState(0);const [loading,setLoading]=useState(true);
  useEffect(()=>{const controller=new AbortController();async function run(){setLoading(true);setError('');try{const r=await fetch(path,{cache:'no-store',signal:controller.signal});const json=await r.json();if(!r.ok)throw new Error(typeof json.error==='string'?json.error:'โหลดข้อมูลไม่สำเร็จ');if(!controller.signal.aborted)setData(json);}catch(e){if(!controller.signal.aborted){setData(null);setError(e instanceof Error?e.message:'โหลดข้อมูลไม่สำเร็จ');}}finally{if(!controller.signal.aborted)setLoading(false);}}void run();return()=>controller.abort();},[path,version]);
  return {data,error,loading,reload:()=>setVersion(v=>v+1)};
}
