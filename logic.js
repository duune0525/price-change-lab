(function(root){
const C=typeof module!=='undefined'?require('./common.js'):root.Common;
const ALIASES={sku:['sku','item','itemnumber','part','partnumber','code'],name:['name','description','product','itemname'],price:['price','unitprice','cost','unitcost','listprice','newprice','oldprice'],minqty:['minqty','minimum','minorder','breakqty','fromqty'],ordersize:['ordersize','usualorder','orderqty'],pack:['pack','casepack','packsize','unitspercase'],units:['units','annualunits','yearlyunits','unitsperyear','annualusage','yearlyusage']};
const key=s=>String(s||'').toUpperCase().replace(/[\s-]+/g,'');
function read(label,text){
  const map=new Map(),errors=[];
  if(!String(text||'').trim())return{map,errors};
  const r=C.records(text,ALIASES);if(r.error)return{map,errors:[label+': '+r.error]};
  const missing=['sku','price'].filter(k=>!r.keys.includes(k));
  if(missing.length)return{map,errors:[label+': missing column '+missing.join(', ')+'.']};
  for(const x of r.records){
    const bad=[];if(!key(x.sku))bad.push('sku is required.');
    for(const k of ['price','pack','units','minqty','ordersize']){
      const e=C.issue(x[k],k,k==='pack'?Number.MIN_VALUE:0,C.MAX_TOTAL,k==='price');if(e)bad.push(e);
    }
    if(bad.length){errors.push(label+' row '+x.line+': '+bad.join(' ')+' Row left out.');continue}
    const row={sku:x.sku,name:x.name||'',price:C.num(x.price),pack:C.num(x.pack),units:C.num(x.units),minqty:C.num(x.minqty)??0,ordersize:C.num(x.ordersize),line:x.line},k=key(x.sku),had=map.get(k);
    if(!had){map.set(k,{...row,tiers:[row],breaks:new Set([row.minqty])});continue}
    if(had.breaks.has(row.minqty)){errors.push(label+' row '+x.line+', column minqty: '+x.sku+' has this quantity break twice. The first one is used.');continue}
    if(row.ordersize!==null&&had.ordersize!==null&&row.ordersize!==had.ordersize){errors.push(label+' row '+x.line+', column ordersize: use one usual order size for all tiers of '+x.sku+'.');continue}
    if(row.units!==null&&had.units!==null&&row.units!==had.units){errors.push(label+' row '+x.line+', column units: use one annual quantity for all tiers of '+x.sku+'.');continue}
    had.breaks.add(row.minqty);had.tiers.push(row);had.ordersize??=row.ordersize;had.units??=row.units;
  }
  return{map,errors};
}
function compare(oldText,newText,opts={}){
  const errors=[];
  for(const k of ['threshold','oldFreight','newFreight','fx']){
    const e=C.issue(opts[k],k,k==='fx'?Number.MIN_VALUE:0);if(e)errors.push('Settings, '+e);
  }
  const a=read('Old prices',oldText),b=read('New prices',newText),rows=[],added=[],dropped=[],unqualified=[];
  errors.push(...a.errors,...b.errors);
  const threshold=C.num(opts.threshold)??0,oldFreight=1+(C.num(opts.oldFreight)??0)/100,newFreight=1+(C.num(opts.newFreight)??0)/100,fx=C.num(opts.fx)??1;
  if(!errors.some(e=>e.startsWith('Settings,'))){
    const select=(item,size)=>item.tiers.filter(t=>t.minqty<=size).sort((x,y)=>y.minqty-x.minqty)[0];
    for(const[k,n]of b.map){
      const o=a.map.get(k),oldSize=o?.ordersize??n.ordersize??1,newSize=n.ordersize??o?.ordersize??1,nt=select(n,newSize),ot=o?select(o,oldSize):null;
      if(!nt||(o&&!ot)){
        const label=!nt?'new':'old',item=!nt?n:o,size=!nt?newSize:oldSize,min=item.tiers.reduce((a,t)=>Math.min(a,t.minqty),Infinity);
        errors.push(n.sku+', '+label+' row '+item.line+', column minqty: the minimum order is '+min+', above your usual '+size+'. No eligible price; excluded from totals.');
        unqualified.push({sku:n.sku,name:n.name});continue;
      }
      if(!o){if(a.map.size){const price=nt.price*newFreight*fx;if(C.safeAmount(price/(nt.pack??1)))added.push({...nt,price});else errors.push(n.sku+': converted new price exceeds 1 trillion.')}continue}
      const op=ot.pack??nt.pack??1,np=nt.pack??ot.pack??1,was=ot.price*oldFreight/op,is=nt.price*newFreight*fx/np,units=o.units??n.units,change=is-was,pct=was?change/was*100:(is?null:0);
      const impact=units===null?null:C.moneyDelta([ot.price,oldFreight],op,[nt.price,newFreight,fx],np,units),spend=units===null?0:C.moneyDelta([0],1,[ot.price,oldFreight],op,units);
      if(![was,is,impact??0,spend].every(C.safeAmount)||!(pct===null||Number.isFinite(pct))){errors.push(n.sku+', column price/pack/units: the calculated amount exceeds the supported total of 1 trillion. Excluded from totals.');continue}
      rows.push({sku:o.sku,name:o.name||n.name,was,is,change,pct,units,impact,spend,packChanged:op!==np,oldPack:op,newPack:np,oldSize,newSize,flag:change>1e-9&&(pct===null||pct>threshold+1e-9)});
    }
    for(const[k,o]of a.map)if(!b.map.has(k)&&b.map.size){
      const ot=select(o,o.ordersize??1),price=(ot?.price??o.price)*oldFreight,pack=ot?.pack??o.pack;
      if(C.safeAmount(price/(pack??1)))dropped.push({...o,price,pack});else errors.push(o.sku+': converted old price exceeds 1 trillion.');
    }
  }
  rows.sort((x,y)=>(y.impact??0)-(x.impact??0)||(y.pct??1e9)-(x.pct??1e9));
  const priced=rows.filter(r=>r.units!==null),spend=C.round(priced.reduce((s,r)=>s+r.spend,0)),impact=C.round(priced.reduce((s,r)=>s+r.impact,0));
  if(![spend,impact].every(C.safeAmount)){errors.push('Combined yearly totals exceed 1 trillion. Compare smaller groups of items.');return{rows:[],added:[],dropped:[],unqualified,spend:0,impact:0,percent:null,up:0,down:0,flagged:0,withoutUnits:0,errors}}
  for(const item of added)if(!C.safeAmount(item.price/(item.pack??1)))errors.push(item.sku+': converted new price exceeds 1 trillion.');
  return{rows,added,dropped,unqualified,spend,impact,percent:spend?impact/spend*100:null,up:rows.filter(r=>r.change>1e-9).length,down:rows.filter(r=>r.change<-1e-9).length,flagged:rows.filter(r=>r.flag).length,withoutUnits:rows.length-priced.length,errors};
}
const cleanUnit=n=>Math.abs(n)>=1e-6?C.round(n,6):Number(n.toPrecision(6));
const unit=n=>{const value=cleanUnit(n),text=value.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:20});return '$'+(value!==0&&Number(text.replace(/,/g,''))===0?String(value):text)};
const unitCSV=n=>{const value=cleanUnit(n),text=Math.abs(value)>=1e-6?value.toFixed(6):value.toLocaleString('en-US',{maximumFractionDigits:20});return value!==0&&Number(text.replace(/,/g,''))===0?String(value):text};
function letter(res,supplier){
  const flagged=res.rows.filter(r=>r.flag);if(!flagged.length)return'';
  return['Hello '+(supplier||'[supplier name]')+',','','I compared your new price list with the one we have been buying from. Could you please review these increases?','',...flagged.map((r,i)=>(i+1)+'. '+r.sku+(r.name?' '+r.name:'')+': '+unit(r.was)+' to '+unit(r.is)+' per unit'+(r.pct===null?'':' (up '+r.pct.toFixed(1)+'%)')+(r.packChanged?', pack changed from '+r.oldPack+' to '+r.newPack:'')),'','Prices include the freight percentages and exchange multiplier entered for this comparison.','Could you please explain the changes and let me know whether volume pricing or a period at current pricing is available?','','Thank you,','[your name]'].join('\n');
}
const exportRows=res=>C.toCSV([['SKU','Name','Old unit price','New unit price','Change %','Units per year','Yearly impact','Old pack','New pack','Result'],...res.rows.map(r=>[r.sku,r.name,unitCSV(r.was),unitCSV(r.is),r.pct===null?'':r.pct.toFixed(2),r.units??'',r.impact===null?'':r.impact.toFixed(2),r.oldPack,r.newPack,r.flag?'Review':r.change<-1e-9?'Lower':'']),...res.added.map(n=>[n.sku,n.name,'',unitCSV(n.price/(n.pack??1)),'','','','',n.pack??1,'New item']),...res.dropped.map(o=>[o.sku,o.name,unitCSV(o.price/(o.pack??1)),'','','','',o.pack??1,'','Not on new list']),...res.unqualified.map(o=>[o.sku,o.name,'','','','','','','','No eligible quantity break']),...res.errors.map(e=>['Validation warning',e,'','','','','','','','Review input'])]);
const R={compare,letter,exportRows,unit};if(typeof module!=='undefined')module.exports=R;else root.Prices=R;
})(this);
