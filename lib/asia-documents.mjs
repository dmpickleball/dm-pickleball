import { gunzipSync } from 'node:zlib';

// These are traveler-only records stored in a sensitive, production-only env.
// Nothing private is part of this public repository or its static bundle.
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
function string(value, max=1000) { return typeof value==='string' && value.length<=max ? value : ''; }
function gmailSource(value) {
 try { const url=new URL(value); return url.origin==='https://mail.google.com' && url.pathname.startsWith('/mail/') ? url.href : ''; } catch { return ''; }
}
export function documentsFromEnv(value=process.env.ASIA_2027_DOCUMENTS) {
 if (!value) return [];
 const json=value.startsWith('gzip:')?gunzipSync(Buffer.from(value.slice(5),'base64'),{maxOutputLength:500000}).toString('utf8'):value;
 const rows=JSON.parse(json);
 if(!Array.isArray(rows)||rows.length>40) throw new Error('Invalid documents');
 const seen=new Set();
 return rows.map(d=>{
  if(!d || !ID.test(d.id) || seen.has(d.id) || !['flight','hotel'].includes(d.kind) || !string(d.title,200) || !string(d.body,100000)) throw new Error('Invalid document');
  seen.add(d.id);
  return {id:d.id,kind:d.kind,title:d.title,date:string(d.date,200),from:string(d.from,500),emailDate:string(d.emailDate,200),subject:string(d.subject,1000),body:d.body,note:string(d.note,1000),summary:Array.isArray(d.summary)?d.summary.filter(x=>string(x,400)).slice(0,6):[],sourceUrl:gmailSource(d.sourceUrl)};
 });
}
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function confirmationHtml(docs) {
 const title=docs.length===1?docs[0].title:'Asia 2027 · Flight & hotel confirmations';
 const content=docs.map(d=>`<article><p class="tag">${d.kind==='flight'?'FLIGHT':'HOTEL'} · ${escape(d.date)}</p><h2>${escape(d.title)}</h2>${d.note?'<p class="note">'+escape(d.note)+'</p>':''}<ul>${d.summary.map(s=>'<li>'+escape(s)+'</li>').join('')}</ul><section class="meta"><strong>From:</strong> ${escape(d.from)}<br><strong>Email date:</strong> ${escape(d.emailDate)}<br><strong>Subject:</strong> ${escape(d.subject)}</section><h3>Confirmation email text</h3><pre>${escape(d.body)}</pre></article>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><title>${escape(title)}</title><style>body{margin:0 auto;padding:24px;max-width:800px;background:#fff;color:#162438;font:16px/1.5 system-ui,-apple-system,sans-serif}h1{font-size:1.6rem}h2{font-size:1.4rem;margin:4px 0 12px}.tag{font-size:.76rem;font-weight:800;letter-spacing:.08em;color:#425d79}.meta,.note{padding:12px;background:#f2f5f9;border-radius:6px;overflow-wrap:anywhere}.note{background:#fff1d6}.meta{margin:18px 0}article{padding:22px 0;border-top:1px solid #95a4b6}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}li{margin:.35rem 0}@media print{body{padding:0;font-size:11pt}.meta,.note{border:1px solid #ccc}article+article{break-before:page}}</style></head><body><h1>${escape(title)}</h1><p>Private traveler copy of the original booking email text. Formatting, images, tracking links and routine footer material may be removed. Keep the original message as the authoritative record. Use your device’s Print or Share menu to save a PDF.</p>${content}</body></html>`;
}
function planningSource(value=process.env.ASIA_2027_PLANNING_LINK) {
 try{const data=JSON.parse(value),url=new URL(data.url);return url.origin==='https://docs.google.com' && /^\/spreadsheets\/d\/[A-Za-z0-9_-]+\/edit$/.test(url.pathname)?{url:url.href,label:string(data.label,150)||'Original planning spreadsheet'}:null;}catch{return null;}
}
export function handleAsiaDocuments(req,res,action) {
 const send=(status,data)=>res.status(status).json(data);
 if(req.method!=='GET')return send(405,{ok:false,error:'Method not allowed'});
 let docs;
 try{docs=documentsFromEnv()}catch{return send(503,{ok:false,error:'Travel confirmations temporarily unavailable.'});}
 res.setHeader('Cache-Control','private, no-store, max-age=0');
 res.setHeader('CDN-Cache-Control','no-store');
 res.setHeader('Vercel-CDN-Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive');
 if(action==='asia-documents')return send(200,{ok:true,documents:docs.map(({body,...meta})=>meta),planningLink:planningSource()});
 const id=req.query?.id;
 if(id!=='all' && (typeof id!=='string'||!ID.test(id)))return send(400,{ok:false,error:'Invalid confirmation.'});
 const selected=id==='all'?docs:docs.filter(d=>d.id===id);
 if(!selected.length)return send(404,{ok:false,error:'Confirmation not found.'});
 const filename=id==='all'?'asia2027-travel-confirmations.html':`asia2027-confirmation-${id}.html`;
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Content-Disposition',`${req.query?.download==='1'?'attachment':'inline'}; filename="${filename}"`);
 return res.status(200).send(confirmationHtml(selected));
}
