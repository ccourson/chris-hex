import { BinaryBuffer, hex, ascii, parseHex, parseOffset, inspect, sampleBytes, MAX_BYTES } from './binary-buffer.js';
const $ = id => document.getElementById(id);
const model = new BinaryBuffer(sampleBytes());
const PAGE = 1024, WIDTH = 16;
let filename = 'sample.bin', cursor = 0, anchor = 0, page = 0, mode = 'hex', nibble = '', busy = false, dialogAction;
let lastSearch = null;
const say = msg => $('status').textContent = msg;
const addr = i => '0x' + hex(i,8);
const range = () => [Math.min(cursor,anchor),Math.max(cursor,anchor)];
const valid = () => model.length > 0;
const clamp = i => Math.max(0,Math.min(model.length-1,i));
const fmt = n => n === null ? '—' : Number.isInteger(n) ? String(n) : Number.isFinite(n) ? Number(n.toPrecision(9)).toString() : String(n);
function setMode(m) { mode=m; nibble=''; refresh(); }
function select(i, extend=false, reveal=true) {
  cursor=clamp(i); if(!extend) anchor=cursor;
  nibble=''; page=Math.floor(cursor/PAGE); refresh();
  if(reveal) revealCursor();
}
function revealCursor() {
  const el=$('grid').querySelector('.byte.cursor');
  if (el) {
    const editor=$('editor'), a=el.getBoundingClientRect(), b=editor.getBoundingClientRect();
    if(a.top < b.top+32 || a.bottom>b.bottom) editor.scrollTop += a.top-b.top-60;
  }
}
function element(tag,cls,value) {
  const el=document.createElement(tag); if(cls)el.className=cls; if(value!==undefined)el.textContent=value; return el;
}
function drawGrid() {
  const grid=$('grid'), scroll=$('editor').scrollTop;
  const fragment=document.createDocumentFragment();
  const head=element('div','hexrow head');
  head.append(element('span','offset-cell','OFFSET'));
  for(let i=0;i<WIDTH;i++)head.append(element('span','cell',hex(i)));
  head.append(element('span'));
  const asciiHead=element('span','','ASCII'); asciiHead.style.gridColumn='span 16'; head.append(asciiHead);
  fragment.append(head);
  if(!valid())fragment.append(element('div','empty','Empty file. Use Insert bytes to add data, or open a binary file.'));
  const start=page*PAGE, end=Math.min(start+PAGE,model.length), [lo,hi]=range();
  for(let base=start;base<end;base+=WIDTH){
    const row=element('div','hexrow'); row.append(element('span','offset-cell',hex(base,8)));
    for(const kind of ['hex','ascii']){
      if(kind==='ascii')row.append(element('span'));
      for(let i=base;i<base+WIDTH;i++){
        if(i>=end){row.append(element('span'));continue;}
        const b=model.bytes[i], isCursor=i===cursor, cls=kind==='hex'?'byte':'char';
        const display=kind==='hex'?(isCursor&&nibble?nibble+'·':hex(b)):ascii(b);
        const el=element('span',cls,display);
        el.dataset.offset=i; el.dataset.mode=kind; el.title=addr(i)+' · '+hex(b)+' · '+b;
        if(b===0)el.classList.add('zero');
        if(model.changed(i))el.classList.add('modified');
        if(i>=lo&&i<=hi)el.classList.add('selected');
        if(isCursor){el.classList.add('cursor');if(kind!==mode)el.classList.add('inactive');if(nibble&&kind==='hex')el.classList.add('pending');}
        row.append(el);
      }
    }
    fragment.append(row);
  }
  grid.replaceChildren(fragment); $('editor').scrollTop=scroll;
}
function drawInspector(){
  const b=valid()?model.bytes[cursor]:null; $('cursorTag').textContent=valid()?addr(cursor):'—';
  $('heroHex').textContent=b===null?'—':hex(b);
  $('heroDec').textContent=b===null?'—':b;
  $('heroAscii').textContent=b===null?'—':b===32?'SP':ascii(b);
  $('byteValue').value=b===null?'':hex(b); $('byteValue').disabled=b===null;
  $('editForm').querySelector('button').disabled=b===null;
  const bits=$('bits'); bits.replaceChildren();
  for(let bit=7;bit>=0;bit--){
    const cell=element('div','bit');cell.append(element('label','',bit));
    const btn=element('button',b!==null&&(b>>bit&1)?'on':'',b===null?'—':(b>>bit&1));
    btn.disabled=b===null;btn.setAttribute('aria-label','Toggle bit '+bit);btn.setAttribute('aria-pressed',String(b!==null&&!!(b>>bit&1)));
    btn.addEventListener('click',()=>overwrite(Uint8Array.of(b^(1<<bit)),false));cell.append(btn);bits.append(cell);
  }
  const vals=inspect(model.bytes,cursor,$('endian').value==='little');
  const fields=[['Unsigned 8-bit','u8'],['Signed 8-bit','i8'],['Unsigned 16-bit','u16'],['Signed 16-bit','i16'],['Unsigned 32-bit','u32'],['Signed 32-bit','i32'],['Float 32-bit','f32'],['Float 64-bit','f64']];
  $('numbers').replaceChildren(...fields.flatMap(([label,key])=>[element('dt','',label),element('dd','',fmt(vals[key]))]));
  const [lo,hi]=range(); $('selStart').textContent=valid()?addr(lo):'—'; $('selEnd').textContent=valid()?addr(hi):'—'; $('selLength').textContent=valid()?hi-lo+1+' byte(s)':'0 bytes';
}
function refresh() {
  drawGrid(); drawInspector(); $('filename').textContent=filename;
  $('filemeta').textContent=model.length.toLocaleString()+' bytes · Overwrite mode';
  $('dirty').hidden=!model.dirty;
  $('undo').disabled=!model.canUndo; $('redo').disabled=!model.canRedo;
  for(const id of ['delete','copy'])$(id).disabled=!valid();
  $('hexMode').setAttribute('aria-pressed',String(mode==='hex')); $('asciiMode').setAttribute('aria-pressed',String(mode==='ascii'));
  const pages=Math.max(1,Math.ceil(model.length/PAGE)); $('prevPage').disabled=page===0; $('nextPage').disabled=page>=pages-1;
  $('pageLabel').textContent='Page '+(page+1)+' / '+pages+' · '+(valid()?addr(page*PAGE)+' – '+addr(Math.min(model.length,(page+1)*PAGE)-1):'Empty');
  $('footerMeta').textContent=valid()?'OFFSET '+addr(cursor)+' · '+mode.toUpperCase():'0 bytes';
  document.title=(model.dirty?'* ':'')+filename+' · Chris Hex';
}
function overwrite(bytes,advance=true) {
  try {
    nibble='';
    if(!valid()){say('Insert bytes to start editing.');return;}
    const count=Math.min(bytes.length,model.length-cursor);
    if(bytes.length!==count){say('Overwrite would extend past end of file. Use Insert bytes.');refresh();return;}
    model.splice(cursor,count,bytes);const old=cursor;select(advance?cursor+bytes.length:cursor);say('Wrote '+bytes.length+' byte(s) at '+addr(old)+'.');
  }catch(e){say(e.message);}
}
function reset(bytes,name){model.reset(bytes);filename=name;cursor=anchor=page=0;nibble='';lastSearch=null;$('editor').scrollTop=0;refresh();say(name+' ready.');}
function discard(){return !model.dirty||confirm('Discard unsaved changes? Download your changes first if you want to keep them.');}
async function openFile(file) {
  if(!file||busy)return;
  if(file.size>MAX_BYTES){say('File exceeds the 64 MiB limit.');return;}
  if(!discard())return;
  busy=true;
  try{const bytes=new Uint8Array(await file.arrayBuffer());reset(bytes,file.name);}catch(e){say('Unable to open file: '+e.message);}finally{busy=false;}
}
function save(){
  nibble=''; const blob=new Blob([model.bytes],{type:'application/octet-stream'}), url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  model.markSaved();refresh();say('Download requested for '+filename+'. Check your browser downloads.');
}
function history(which){const pos=model[which]();if(pos!==null){select(pos);say(which==='undo'?'Undid last edit.':'Redid last edit.');}}
function dialog(title,description,label,action){
  $('dialogTitle').textContent=title;$('dialogDesc').textContent=description;$('dialogLabel').textContent=label;
  $('dialogInput').value='';$('dialogError').textContent='';dialogAction=action;$('actionDialog').showModal();$('dialogInput').focus();
}
$('actionForm').addEventListener('submit',e=>{e.preventDefault();try{dialogAction($('dialogInput').value);$('actionDialog').close();$('editor').focus();}catch(err){$('dialogError').textContent=err.message;}});
$('cancelDialog').onclick=()=>$('actionDialog').close();
$('new').onclick=()=>{if(discard())reset(new Uint8Array(),'untitled.bin');};
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value='';};
$('save').onclick=save;
$('sample').onclick=()=>{if(discard())reset(sampleBytes(),'sample.bin');};
$('undo').onclick=()=>history('undo');$('redo').onclick=()=>history('redo');
$('insert').onclick=()=>dialog('Insert bytes','Insert before the cursor, or prefix with APPEND: to append at end of file.','Hex bytes (e.g. DE AD BE EF)',s=>{const append=/^\s*append\s*:/i.test(s), bytes=parseHex(s.replace(/^\s*append\s*:/i,''));const pos=append?model.length:cursor;model.splice(pos,0,bytes);select(pos);say('Inserted '+bytes.length+' byte(s).');});
$('delete').onclick=()=>{if(!valid())return;const [lo,hi]=range();if(confirm('Delete '+(hi-lo+1)+' selected byte(s)?')){model.splice(lo,hi-lo+1);select(lo);say('Deleted '+(hi-lo+1)+' byte(s).');}};
$('copy').onclick=async()=>{if(!valid())return;const [lo,hi]=range();if(hi-lo+1>1024*1024){say('Copy is limited to 1 MiB of selected bytes.');return;}const s=Array.from(model.bytes.subarray(lo,hi+1),b=>hex(b)).join(' ');try{await navigator.clipboard.writeText(s);say('Copied '+(hi-lo+1)+' byte(s) as hex.');}catch{dialog('Copy hex','Select and copy the text below.','Hex bytes',()=>{});$('dialogInput').value=s;$('dialogInput').select();}};
$('paste').onclick=()=>dialog('Paste hex','Overwrite starting at cursor, or prefix with APPEND: to append at end of file.','Hex bytes, or APPEND: DE AD BE EF',s=>{
  const append=/^\s*append\s*:/i.test(s), bytes=parseHex(s.replace(/^\s*append\s*:/i,''));
  const pos=append?model.length:cursor;
  if(!append&&valid()&&pos+bytes.length>model.length)throw Error('Paste exceeds file length; use APPEND: or Insert bytes.');
  model.splice(pos,append||!valid()?0:bytes.length,bytes);select(pos);say((append?'Appended ':'Pasted ')+bytes.length+' byte(s).');
});
$('gotoForm').onsubmit=e=>{e.preventDefault();try{const i=parseOffset($('offset').value);if(i>=model.length)throw Error('Offset is outside the file.');select(i);say('Jumped to '+addr(i)+'.');$('editor').focus();}catch(err){say(err.message);}};
$('searchForm').onsubmit=e=>{e.preventDefault();try{
  const q=$('search').value,type=$('searchType').value,pattern=type==='hex'?parseHex(q):new TextEncoder().encode(q);if(!pattern.length)throw Error('Enter a search value.');
  const key=type+':'+q, from=lastSearch?.key===key&&lastSearch?.revision===model.revision&&lastSearch?.pos===cursor?cursor+1:cursor;
  let pos=model.find(pattern,from);let wrapped=false;if(pos<0&&from>0){pos=model.find(pattern,0);wrapped=true;}
  if(pos<0){say('No match found.');lastSearch=null;return;}
  cursor=pos;anchor=pos+pattern.length-1;page=Math.floor(pos/PAGE);nibble='';lastSearch={key,revision:model.revision,pos};refresh();revealCursor();say('Match at '+addr(pos)+(wrapped?' (wrapped)':'')+'.');
}catch(err){say(err.message);}};
$('searchType').onchange=()=>{$('search').placeholder=$('searchType').value==='hex'?'43 48 52':'CHRIS';lastSearch=null;};
$('hexMode').onclick=()=>{setMode('hex');$('editor').focus();};$('asciiMode').onclick=()=>{setMode('ascii');$('editor').focus();};
$('endian').onchange=drawInspector;
$('editForm').onsubmit=e=>{e.preventDefault();try{const b=parseHex($('byteValue').value);if(b.length!==1)throw Error('Enter one byte.');overwrite(b,false);}catch(err){say(err.message);}};
$('prevPage').onclick=()=>{select((page-1)*PAGE);$('editor').scrollTop=0;};
$('nextPage').onclick=()=>{select((page+1)*PAGE);$('editor').scrollTop=0;};
$('grid').addEventListener('click',e=>{const el=e.target.closest('[data-offset]');if(!el)return;mode=el.dataset.mode;select(Number(el.dataset.offset),e.shiftKey,false);$('editor').focus();});
$('editor').addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const moves={ArrowLeft:-1,ArrowRight:1,ArrowUp:-WIDTH,ArrowDown:WIDTH,PageUp:-PAGE,PageDown:PAGE};
  if(e.key in moves){e.preventDefault();select(cursor+moves[e.key],e.shiftKey);return;}
  if(e.key==='Home'||e.key==='End'){e.preventDefault();select(Math.floor(cursor/WIDTH)*WIDTH+(e.key==='End'?WIDTH-1:0),e.shiftKey);return;}
  if(e.key==='Escape'){nibble='';anchor=cursor;refresh();return;}
  if(!valid())return;
  if(mode==='hex'&&/^[0-9a-f]$/i.test(e.key)){e.preventDefault();if(!nibble){nibble=e.key.toUpperCase();drawGrid();}else{overwrite(Uint8Array.of(parseInt(nibble+e.key,16)));}return;}
  if(mode==='ascii'&&e.key.length===1&&e.key.charCodeAt(0)>=32&&e.key.charCodeAt(0)<=126){e.preventDefault();overwrite(Uint8Array.of(e.key.charCodeAt(0)));}
});
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||$('actionDialog').open||$('helpDialog').open)return;
  const k=e.key.toLowerCase();
  if(k==='o'){e.preventDefault();$('open').click();}
  else if(k==='s'){e.preventDefault();save();}
  else if(!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){
    if(k==='z'){e.preventDefault();history(e.shiftKey?'redo':'undo');}
    else if(k==='y'){e.preventDefault();history('redo');}
    else if(k==='c'&&document.activeElement===$('editor')){e.preventDefault();$('copy').click();}
  }
});
document.body.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
document.body.addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();openFile(e.dataTransfer.files[0]);}});
window.addEventListener('beforeunload',e=>{if(model.dirty){e.preventDefault();e.returnValue='';}});
$('help').onclick=()=>$('helpDialog').showModal();$('closeHelp').onclick=()=>$('helpDialog').close();
function theme(t){document.documentElement.dataset.theme=t;$('theme').textContent=t==='dark'?'Light mode':'Dark mode';try{localStorage.setItem('chris-hex-theme',t);}catch{}}
let initial='dark';try{initial=localStorage.getItem('chris-hex-theme')==='light'?'light':'dark';}catch{}theme(initial);
$('theme').onclick=()=>theme(document.documentElement.dataset.theme==='dark'?'light':'dark');
refresh();
