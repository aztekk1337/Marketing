
const maxBytes=768000, forms=new Set(['image/png','image/gif','image/webp']);
const signature=(bytes,t)=>{
 const a=(pos,len)=>String.fromCharCode(...bytes.slice(pos,pos+len));
 return t==='image/png'?bytes.length>24&&bytes[0]===137&&a(1,7)==='PNG\r\n\x1a\n'&&a(12,4)==='IHDR' :
        t==='image/gif'?bytes.length>10&&/^GIF8[79]a$/.test(a(0,6)) :
        t==='image/webp'?bytes.length>16&&a(0,4)==='RIFF'&&a(8,4)==='WEBP':false;
};
export async function atlasBackground(request,db,headers,originOkay){
 const json=(body,status)=>Response.json(body,{status,headers});
 if(['GET','HEAD'].includes(request.method)){
  let row;
  try{row=await db.prepare('SELECT mime, payload FROM hq_atlas_background WHERE id=1').first();}
  catch{return json({error:'No private background yet'},404);}
  if(!row||!forms.has(row.mime)||typeof row.payload!=='string'||row.payload.length>maxBytes*2)return json({error:'No private background yet'},404);
  const bytes=Uint8Array.from(atob(row.payload),c=>c.charCodeAt(0));
  if(bytes.length>maxBytes||!signature(bytes,row.mime))return json({error:'Background unavailable'},404);
  return new Response(request.method==='HEAD'?null:bytes,{headers:{...headers,'Content-Type':row.mime}});
 }
 if(request.method!=='PUT')return json({error:'Method not allowed'},405);
 if(!originOkay)return json({error:'Invalid origin'},403);
 const mime=request.headers.get('Content-Type');
 if(!forms.has(mime))return json({error:'Choose a PNG, GIF, or WebP file.'},415);
 if(!request.body)return json({error:'Choose an image file.'},400);
 const chunks=[];let total=0;const reader=request.body.getReader();
 for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
  if(total>maxBytes){await reader.cancel();return json({error:'Choose an image under 750 KB.'},413);}
  chunks.push(value);
 }
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 if(!signature(bytes,mime))return json({error:'The file does not match its image format.'},415);
 const fragments=[];for(let i=0;i<total;i+=8192)fragments.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
 await db.prepare('CREATE TABLE IF NOT EXISTS hq_atlas_background (id INTEGER PRIMARY KEY CHECK (id=1), mime TEXT NOT NULL, payload TEXT NOT NULL)').run();
 await db.prepare('INSERT INTO hq_atlas_background (id,mime,payload) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET mime=excluded.mime,payload=excluded.payload').bind(mime,btoa(fragments.join(''))).run();
 return json({type:mime},200);
}
