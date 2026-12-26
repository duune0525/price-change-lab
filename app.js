const KEY='price-change-v1',APP='price-change-project',FIELDS=['old','new'];
const TEMPLATES={old:'sku,name,price,pack,units,min qty,order size\nPK-100,Packing tape,75.60,36,3600,1,10\n',new:'sku,name,price,pack,min qty\nPK-100,Packing tape,79.20,36,1\n'};
const SAMPLE={old:'sku,name,price,pack,units\nPK-100,Packing tape case,75.60,36,3600\nBX-210,Medium box bundle,18.50,25,22000\nLB-050,Thermal labels case,76.80,12,1100\nGL-330,Work gloves dozen,39.00,12,600\nPW-400,Pallet wrap case,58.00,4,320\nMK-120,Marker box,10.80,12,900\nOD-010,Old dispenser,14.00,1,20\n',
  new:'sku,name,price,pack\nPK-100,Packing tape case,79.20,36\nBX-210,Medium box bundle,20.25,25\nLB-050,Thermal labels case,76.80,10\nGL-330,Work gloves dozen,39.60,12\nPW-400,Pallet wrap case,55.00,4\nMK-120,Marker box,10.80,12\nOD-020,New dispenser,16.50,1\n'};
let result=null;
const state=()=>({app:APP,old:$('oldText').value,new:$('newText').value,threshold:$('threshold').value,supplier:$('supplier').value,oldFreight:$('oldFreight').value,newFreight:$('newFreight').value,fx:$('fx').value});
function fill(d){FIELDS.forEach(k=>$(k+'Text').value=str(d&&d[k]));$('threshold').value=str(d&&d.threshold,12)||'3';$('supplier').value=str(d&&d.supplier,80);['oldFreight','newFreight','fx'].forEach(k=>$(k).value=str(d&&d[k],12));compute()}
function compute(){const s=state();store.set(KEY,s);result=Prices.compare(s.old,s.new,{threshold:s.threshold,oldFreight:s.oldFreight,newFreight:s.newFreight,fx:s.fx});render()}
const signed=n=>(n>0?'+':'')+money(n);
function render(){
  const r=result;
  showErrors('problems',r.errors);
  $('kpis').replaceChildren(kpi('Yearly cost change',signed(r.impact)),kpi('Across your spend',r.percent===null?'-':(r.percent>0?'+':'')+r.percent.toFixed(1)+'%'),kpi('Prices up / down',`${r.up} / ${r.down}`),kpi('To review',fmt(r.flagged)));
  replaceContent('rows',(r.rows.length?pageRows('rows',r.rows,render).map(x=>el('tr',null,el('td',null,el('strong',null,x.sku),el('div',{class:'sub'},x.name),x.packChanged?el('span',{class:'status warn'},`Pack ${x.oldPack} to ${x.newPack}`):null),
    el('td',{class:'n'},el('div',null,Prices.unit(x.is)),el('div',{class:'sub'},`was ${Prices.unit(x.was)}`)),
    el('td',{class:'n'},el('span',{class:'status '+(x.flag?'bad':x.change<-1e-9?'ok':'')},x.pct===null?'New cost':(x.pct>0?'+':'')+x.pct.toFixed(1)+'%')),
    el('td',{class:'n'},x.impact===null?'-':signed(x.impact)))):[emptyRow(4,'Add both price lists on the Price lists tab, or load the samples.')]));
  $('note').textContent=(r.errors.length?'Partial comparison: resolve the errors above. ':'')+'Sorted by yearly cost. Red means above your limit.'+(r.withoutUnits?` ${r.withoutUnits} item${r.withoutUnits===1?' has':'s have'} no yearly units, so no yearly amount.`:'');
  const other=[...r.unqualified.map(n=>[n,'No eligible quantity break; excluded from totals']),...r.added.map(n=>[n,'New on this list']),...r.dropped.map(o=>[o,'Not on the new list. Ask if it is discontinued.'])];
  replaceContent('other',(other.length?pageRows('other',other,render).map(([i,t])=>el('tr',null,el('td',null,el('strong',null,i.sku),el('div',{class:'sub'},i.name)),el('td',null,t))):[emptyRow(2,'Both lists carry the same items.')]));
  $('letter').value=Prices.letter(r,$('supplier').value.trim());
  $('csvBtn').disabled=!(r.rows.length+other.length);$('copyBtn').disabled=!$('letter').value;
}
const showTab=tabs();
sources(FIELDS,TEMPLATES,compute);
project(APP,state,d=>{fill(d);showTab('resultTab')});
['threshold','supplier','oldFreight','newFreight','fx'].forEach(k=>$(k).oninput=compute);
$('runBtn').onclick=()=>{compute();showTab('resultTab');window.scrollTo(0,0)};
$('sampleBtn').onclick=()=>{if(FIELDS.some(k=>$(k+'Text').value.trim())&&!confirm('Replace your data with the samples?'))return;fill(SAMPLE);showTab('resultTab');window.scrollTo(0,0);toast('Sample lists loaded. All names and numbers are made up.')};
$('csvBtn').onclick=()=>download('price-changes.csv',Prices.exportRows(result));
$('copyBtn').onclick=()=>copyText($('letter').value,$('copyBtn'));
$('printBtn').onclick=()=>window.print();
$('newBtn').onclick=()=>{if(confirm('Clear all data from this browser?'))fill(null)};
fill(store.get(KEY));

window.addEventListener('beforeprint',()=>{printAllRows=true;render()});
window.addEventListener('afterprint',()=>{printAllRows=false;render()});
