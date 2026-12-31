// Reuse the existing location table, but reserve a separate row for Asia.
// The Italy tracker only reads/writes id=1. No location history is stored.
export const ASIA_LOCATION_ROW = 2027;
export const CHECKIN_END = Date.parse('2027-01-16T08:00:00Z');
const CHECKIN_START = Date.parse('2026-12-30T00:00:00Z');
export const checkinOpen = (now=Date.now()) => now>=CHECKIN_START && now<CHECKIN_END;
function round(n){return Math.round(n*100)/100;}
export function approximatePosition(lat,lng){
 if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return null;
 return {lat:round(lat),lng:round(lng)};
}
const CITIES=[
 ['San Francisco Bay Area',37.62,-122.38,60],['Taipei area',25.08,121.23,55],['Ho Chi Minh City area',10.82,106.68,45],
 ['Kansai airport area',34.43,135.23,18],['Kobe area',34.69,135.20,27],['Osaka area',34.69,135.50,30],
 ['Kyoto area',35.01,135.77,28],['Tokyo area',35.68,139.69,48],['Narita airport area',35.77,140.39,24],
 ['Incheon area',37.46,126.44,28],['Seoul area',37.57,126.98,36]
];
function distance(a,b,c,d){const rad=Math.PI/180;const k=Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(k)));}
export function nearestCity(lat,lng){
 const near=CITIES.map(([label,a,b,max])=>({label,km:distance(lat,lng,a,b),max})).filter(x=>x.km<=x.max).sort((a,b)=>a.km-b.km)[0];
 return near?.label||'Travel location';
}
export function locationStore(supabase){
 return {
   async get(){const {data,error}=await supabase.from('italy_location').select('lat,lng,city,updated_at').eq('id',ASIA_LOCATION_ROW).maybeSingle();if(error)throw Error('Location storage unavailable');if(!data||data.lat==null||data.lng==null)return null;const pos=approximatePosition(Number(data.lat),Number(data.lng));if(!pos)return null;return {...pos,city:nearestCity(pos.lat,pos.lng),updated_at:data.updated_at};},
   async put(position){const updated_at=new Date().toISOString(),city=nearestCity(position.lat,position.lng);const {error}=await supabase.from('italy_location').upsert({id:ASIA_LOCATION_ROW,...position,city,updated_at},{onConflict:'id'});if(error)throw Error('Location storage unavailable');return {...position,city,updated_at};},
   async clear(){const {error}=await supabase.from('italy_location').delete().eq('id',ASIA_LOCATION_ROW);if(error)throw Error('Location storage unavailable');}
 };
}
