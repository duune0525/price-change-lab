(function(root){
const C=typeof module!=='undefined'?require('./common.js'):root.Common;
const MAX_ROWS=5000;
const ALIASES={sku:['sku','item','itemnumber','part','partnumber','code'],name:['name','description','product','itemname'],
  price:['price','unitprice','cost','unitcost','listprice','newprice','oldprice'],pack:['pack','casepack','packsize','unitspercase'],
  units:['units','annualunits','yearlyunits','unitsperyear','annualusage','yearlyusage']};
const key=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
function read(label,text){
  const map=new Map(),errors=[];
  if(!String(text||'').trim())return{map,errors};
  const r=C.records(text,ALIASES);if(r.error)return{map,errors:[`${label}: ${r.error}`]};
  const missing=['sku','price'].filter(k=>!r.keys.includes(k));
  if(missing.length)return{map,errors:[`${label}: missing column ${missing.join(', ')}.`]};
  for(const x of r.records.slice(0,MAX_ROWS)){
    const price=C.num(x.price),pack=C.num(x.pack),units=C.num(x.units),k=key(x.sku);
    if(!k||!(price>=0&&price<=1e9)||(pack!==null&&!(pack>0&&pack<=1e6))||(units!==null&&!(units>=0&&units<=1e9))){errors.push(`${label} line ${x.line}: check sku, price, pack or units. Row left out.`);continue}
    if(map.has(k)){errors.push(`${label} line ${x.line}: ${x.sku} is listed twice. The first one is used.`);continue}
    map.set(k,{sku:x.sku,name:x.name||'',price,pack,units});
  }
  if(r.records.length>MAX_ROWS)errors.push(`${label}: only the first ${MAX_ROWS} rows were read.`);
  return{map,errors};
}
/* Prices are per selling pack. When a pack size is given, compare the price of one unit,
   so a smaller box at the same price shows up as an increase. Units are single units bought per year. */
function compare(oldText,newText,opts){
  const threshold=Math.max(0,+(opts&&opts.threshold)||0);
  const a=read('Old prices',oldText),b=read('New prices',newText),rows=[],added=[],dropped=[];
  for(const[k,n]of b.map){
    const o=a.map.get(k);if(!o){if(a.map.size)added.push(n);continue}
    const op=o.pack||n.pack||1,np=n.pack||o.pack||1,was=o.price/op,is=n.price/np,units=o.units??n.units;
    const change=is-was,pct=was?change/was*100:(is?null:0);
    rows.push({sku:o.sku,name:o.name||n.name,was,is,change,pct,units,impact:units===null?null:change*units,
      packChanged:op!==np,oldPack:op,newPack:np,flag:change>1e-9&&(pct===null||pct>threshold+1e-9)});
  }
  for(const[k,o]of a.map)if(!b.map.has(k)&&b.map.size)dropped.push(o);
  rows.sort((x,y)=>(y.impact??0)-(x.impact??0)||(y.pct??1e9)-(x.pct??1e9));
  const priced=rows.filter(r=>r.units!==null),spend=priced.reduce((s,r)=>s+r.was*r.units,0),impact=priced.reduce((s,r)=>s+r.impact,0);
  return{rows,added,dropped,spend,impact,percent:spend?impact/spend*100:null,up:rows.filter(r=>r.change>1e-9).length,down:rows.filter(r=>r.change<-1e-9).length,
    flagged:rows.filter(r=>r.flag).length,withoutUnits:rows.length-priced.length,errors:[...a.errors,...b.errors]};
}
const unit=n=>'$'+n.toFixed(4).replace(/(\.\d\d\d*?)0+$/,'$1');
/* A starting point for the buyer to edit. The page never sends it. */
function letter(res,supplier){
  const flagged=res.rows.filter(r=>r.flag).slice(0,15);
  if(!flagged.length)return'';
  return[`Hello ${supplier||'[supplier name]'},`,'','I compared your new price list with the one we have been buying from. Could you please review these increases?','',
    ...flagged.map((r,i)=>`${i+1}. ${r.sku}${r.name?' '+r.name:''}: ${unit(r.was)} to ${unit(r.is)} per unit${r.pct===null?'':` (up ${r.pct.toFixed(1)}%)`}${r.packChanged?`, pack changed from ${r.oldPack} to ${r.newPack}`:''}`),'',
    'Could you please let me know the reason for these changes and whether there is any flexibility, such as volume pricing or keeping current pricing for a period?','','Thank you,','[your name]'].join('\n');
}
const exportRows=res=>C.toCSV([['SKU','Name','Old unit price','New unit price','Change %','Units per year','Yearly impact','Old pack','New pack','Result'],
  ...res.rows.map(r=>[r.sku,r.name,r.was.toFixed(4),r.is.toFixed(4),r.pct===null?'':r.pct.toFixed(2),r.units??'',r.impact===null?'':r.impact.toFixed(2),r.oldPack,r.newPack,r.flag?'Review':r.change<-1e-9?'Lower':'']),
  ...res.added.map(n=>[n.sku,n.name,'',(n.price/(n.pack||1)).toFixed(4),'','','','',n.pack||1,'New item']),
  ...res.dropped.map(o=>[o.sku,o.name,(o.price/(o.pack||1)).toFixed(4),'','','','',o.pack||1,'','Not on new list'])]);
const R={compare,letter,exportRows,unit,MAX_ROWS};
if(typeof module!=='undefined')module.exports=R;else root.Prices=R;
})(this);
