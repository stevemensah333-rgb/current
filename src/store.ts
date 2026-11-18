import {create} from 'zustand'
import {type Device,type Rates,type Room} from './energy.ts'
import {api,type Snapshot} from './telemetry.ts'
interface State {devices:Device[];selected:string;room:Room|'All rooms';soc:number;rates:Rates;energy:number;cost:number;notice:string;telemetry:Snapshot|null;connection:'connecting'|'connected'|'error';error:string|null;busy:boolean;
 select:(id:string)=>void;setRoom:(room:Room|'All rooms')=>void;setCritical:(id:string)=>void;moveDevice:(id:string,room:string)=>Promise<void>;remove:(id:string)=>void;setRate:(key:keyof Rates,value:number)=>void;refresh:()=>Promise<void>;mutate:(path:string,method:string,body?:unknown)=>Promise<boolean>}
export const useEnergy=create<State>((set,get)=>({devices:[],selected:'',room:'All rooms',soc:NaN,rates:{grid:0,generator:0,battery:0},energy:0,cost:0,notice:'',telemetry:null,connection:'connecting',error:null,busy:false,
 select:selected=>set({selected}),setRoom:room=>set({room}),
 refresh:async()=>{try{const t=await api<Snapshot>('/snapshot');const devices=t.devices.filter(d=>d.role==='appliance').map(d=>({id:d.id,name:d.name.replace(/\b\p{Ll}/gu,c=>c.toUpperCase()),room:d.room as Room,kind:d.kind,monitorId:d.id,watts:d.nominal_power_w??0,critical:d.critical,on:d.power_w!=null&&d.power_w>0,online:d.fresh&&d.power_w!=null,reading:Math.round(d.power_w??d.last_known_power_w??0),energy:(d.energy_wh??0)/1000,cost:d.cost_at_grid_rate_ghs??0}));set({telemetry:t,devices,selected:devices.some(d=>d.id===get().selected)?get().selected:devices[0]?.id||'',soc:t.battery_soc_pct??NaN,rates:{grid:t.settings.rates.grid??0,generator:t.settings.rates.generator??0,battery:t.settings.rates.battery??0},energy:(t.energy_wh??0)/1000,cost:t.cost_at_grid_rate_ghs??0,connection:'connected',error:null})}catch(e){set({connection:'error',error:(e as Error).message,telemetry:get().telemetry?{...get().telemetry!,demand_w:null,sources:{solar:null,grid:null,battery:null,generator:null},battery_soc_pct:null,devices:get().telemetry!.devices.map(d=>({...d,fresh:false,power_w:null}))}:null,devices:get().devices.map(d=>({...d,online:false})),notice:'Backend unavailable. Last readings are not current.'})}},
 mutate:async(path,method,body)=>{if(get().busy)return false;set({busy:true,error:null});try{await api(path,method,body);await get().refresh();return true}catch(e){set({error:(e as Error).message,notice:(e as Error).message});return false}finally{set({busy:false})}},
 // Moves an appliance to another room. Throws on failure, so the caller can say so.
 moveDevice:async(id,room)=>{await api(`/devices/${id}`,'PATCH',{room});await get().refresh()},
 setCritical:id=>{const d=get().devices.find(d=>d.id===id);if(d)void get().mutate(`/devices/${id}`,'PATCH',{critical:!d.critical})},
 remove:id=>{void get().mutate(`/devices/${id}`,'DELETE')},
 setRate:(key,value)=>{const rates=get().telemetry?.settings.rates;if(rates&&Number.isFinite(value)&&value>=0)void get().mutate('/settings','PUT',{rates:{...rates,[key]:value}})}
}))
export function getFlow(s:Pick<State,'telemetry'|'connection'|'devices'>){
 const t=s.telemetry,connected=s.connection==='connected';const demand=connected?t?.demand_w??0:0
 return {demand,solar:connected?t?.sources.solar??0:0,grid:connected?t?.sources.grid??0:0,battery:connected?t?.sources.battery??0:0,generator:connected?t?.sources.generator??0:0,unserved:0,runtime:0,usableKwh:0,costPerHour:0}
}
