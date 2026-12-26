const assert=require('assert'),P=require('./logic.js');
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} vs ${b}`);
const old='sku,price,pack,units\nA,2.00,1,1000\nB,12,12,600\nC,5,,\nD,1,,10';
let r=P.compare(old,'sku,price,pack\nA,2.20,\nB,12,10\nC,4,\nE,9,',{threshold:3});
const by=s=>r.rows.find(x=>x.sku===s);
near(by('A').impact,200);near(by('A').pct,10);assert(by('A').flag);
near(by('B').was,1);near(by('B').is,1.2);near(by('B').impact,120);assert(by('B').packChanged,'shrinking pack is an increase');
assert.strictEqual(by('C').impact,null);near(by('C').change,-1);assert(!by('C').flag);
near(r.impact,320);near(r.spend,2600);assert.strictEqual(r.added[0].sku,'E');assert.strictEqual(r.dropped[0].sku,'D');
assert.strictEqual(r.up,2);assert.strictEqual(r.down,1);assert.strictEqual(r.withoutUnits,1);
assert(!P.compare(old,'sku,price\nA,2.04',{threshold:3}).rows[0].flag,'small rise is under the threshold');
assert.strictEqual(P.compare('sku,price\nA,0','sku,price\nA,1').rows[0].pct,null);
assert(P.letter(r,'Acme').startsWith('Hello Acme,'));assert.strictEqual(P.letter(P.compare('','')),'');
assert.strictEqual(P.compare(old,'sku,price\nA,x\nA,1\nA,2').errors.length,2);
assert.strictEqual(P.compare(old,'').dropped.length,0);
assert(P.exportRows(P.compare('sku,price\n=A,1','sku,price\n=A,2')).includes("'=A"));
const tiers='sku,price,minqty,ordersize\nA,10,,20\nA,9,10,';
let t=P.compare(tiers,'sku,price,minqty\nA,10,\nA,9.5,10');near(t.rows[0].was,9);near(t.rows[0].is,9.5);
t=P.compare(tiers,'sku,price,minqty\nA,10,\nA,8,50');near(t.rows[0].is,10);
assert(P.compare('sku,price\nA,1','sku,price,minqty\nA,1,12').errors[0].includes('minimum order'));
t=P.compare('sku,price\nA,10','sku,price\nA,8',{oldFreight:5,newFreight:10,fx:1.25});near(t.rows[0].was,10.5);near(t.rows[0].is,11);

assert.strictEqual(P.unit(.81),'$0.81');assert.strictEqual(P.unit(.0125),'$0.0125');assert.strictEqual(P.unit(2),'$2.00');assert.strictEqual(P.unit(10.5),'$10.50');

// Regression coverage added during the release review.
const Common=require('./common.js');
let regressionCases=0;
function regression(name,fn){try{fn();regressionCases++}catch(e){e.message=name+': '+e.message;throw e}}
const aliases={name:['name','description'],qty:['qty','quantity'],price:['price','unitprice']};
regression('quoted delimiters, escaped quotes, BOM, CRLF and blank rows',()=>{
  assert.deepStrictEqual(Common.parseCSV('\uFEFF\r\nname,qty\r\n"Tape, 2"" wide",2\r\n\r\n'),[['name','qty'],['Tape, 2" wide','2']]);
});
regression('semicolon and quoted commas',()=>assert.deepStrictEqual(Common.parseCSV('name;price\r\n"Box, large";"$1,234.50"'),[['name','price'],['Box, large','$1,234.50']]));
regression('tabs inside quotes do not affect delimiter detection',()=>assert.deepStrictEqual(Common.parseCSV('"na\tme",qty\nX,2'),[['na\tme','qty'],['X','2']]));
regression('tab-separated files',()=>assert.strictEqual(Common.records('name\tqty\r\nBox\t3',aliases).records[0].qty,'3'));
regression('multiline fields retain physical row numbers',()=>assert.strictEqual(Common.records('name,qty\r\n"two\r\nlines",2\r\n\r\nX,3',aliases).records[1].line,5));
regression('duplicate headers fail instead of overwriting',()=>assert.match(Common.records('name,qty,quantity\nA,1,9',aliases).error,/column 3.*duplicate/));
regression('duplicate unknown and blank headers are diagnosed',()=>{assert.match(Common.records('name,extra,EXTRA\nA,1,2',aliases).error,/duplicate/);assert.match(Common.records('name,,qty\nA,x,1',aliases).error,/blank header/)});
regression('wrong row widths and malformed quotes are diagnosed',()=>{
  assert.match(Common.records('name,qty\nA,1,2',aliases).error,/Row 2, column 3/);
  assert.match(Common.records('name,qty\nA',aliases).error,/Row 2, column 2/);
  assert.match(Common.records('name,qty\n"A,1',aliases).error,/closing quote/);
  assert.match(Common.records('name,qty\n"A"x,1',aliases).error,/closing quote/);
});
regression('blank input and header-only input',()=>{assert.strictEqual(Common.parseCSV('').length,0);assert(Common.records('name,qty',aliases).error)});
regression('currency symbols and grouped thousands',()=>{
  assert.strictEqual(Common.num('$1,234,567.89'),1234567.89);assert.strictEqual(Common.num('1 234.50'),1234.5);assert.strictEqual(Common.num('£2.50'),2.5);assert.strictEqual(Common.num('1\u00a0234.50'),1234.5);
});
regression('accounting negatives',()=>{assert.strictEqual(Common.num('($1,234.50)'),-1234.5);assert.strictEqual(Common.num('(2.005)'),-2.005)});
regression('blank and invalid numeric formats stay distinct from zero',()=>{
  assert.strictEqual(Common.num(''),null);assert.strictEqual(Common.num('0'),0);
  for(const x of ['1,00','1,2345','1,23,456','1.234,50','0x10','1e8','Infinity','(-1)'])assert(Number.isNaN(Common.num(x)),x);
  assert(Common.issue('','qty',0,100,true));
});
regression('decimal money rounding is symmetric',()=>{
  assert.strictEqual(Common.round(1.005),1.01);assert.strictEqual(Common.round(-1.005),-1.01);assert.strictEqual(Common.round(2.675),2.68);
  assert.strictEqual(Common.moneyProduct(1.005,1),1.01);assert.strictEqual(Common.moneyProduct(-1,.005),-.01);assert.strictEqual(Common.moneyProduct(.1,.05),.01);assert.strictEqual(Common.round(Infinity),Infinity);
});
regression('spreadsheet formulas with leading spaces are neutralized',()=>{
  for(const x of ['=1+1','  =HYPERLINK("x")','\t@SUM(1)',' +cmd'])assert(Common.csvCell(x).startsWith("'")||Common.csvCell(x).startsWith('"\''));
  assert.strictEqual(Common.csvCell(-2.5),'-2.5');assert(Common.toCSV([['a','b']]).endsWith('\r\n'));
});
regression('oversized text fails explicitly',()=>assert.match(Common.records('x'.repeat(Common.MAX_TEXT+1),aliases).error,/5 MiB/));
regression('malformed imports do not pollute object prototypes',()=>{
  const x=Common.records('__proto__,name,qty\nattack,A,1',aliases);assert.strictEqual(x.records[0].name,'A');assert.strictEqual({}.attack,undefined);
});
regression('keyboard tabs, panel labels and safe text rendering',()=>{
  const vm=require('vm'),nodes={};
  class Element{
    constructor(){this.attrs={};this.children=[];this.dataset={}}
    setAttribute(k,v){this.attrs[k]=String(v)}
    append(...kids){this.children.push(...kids)}
    focus(){doc.activeElement=this}
    set innerHTML(v){throw new Error('HTML injection sink used')}
  }
  const buttons=[new Element(),new Element()];buttons.forEach((b,i)=>{b.dataset.tab='p'+i;nodes['p'+i]=new Element()});
  const doc={activeElement:null,getElementById:id=>nodes[id],querySelectorAll:q=>q==='[role=tab]'?buttons:[],createElement:()=>new Element()};
  const context={document:doc,console,setTimeout,clearTimeout};vm.createContext(context);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),context);
  const show=context.tabs();assert.strictEqual(buttons[0].attrs['aria-controls'],'p0');assert.strictEqual(nodes.p0.attrs['aria-labelledby'],'sectionTab0');
  let prevented=false;buttons[0].onkeydown({key:'ArrowRight',preventDefault(){prevented=true}});assert(prevented);assert.strictEqual(doc.activeElement,buttons[1]);assert(nodes.p0.hidden);
  buttons[1].onkeydown({key:'Home',preventDefault(){}});assert.strictEqual(doc.activeElement,buttons[0]);
  buttons[0].onkeydown({key:'End',preventDefault(){}});assert.strictEqual(doc.activeElement,buttons[1]);
  show('p0');assert.strictEqual(doc.activeElement,buttons[0]);
  const malicious='<img src=x onerror="throw 1">';assert.strictEqual(context.el('div',null,malicious).children[0],malicious);
});

regression('blank required price cannot become free',()=>{const z=P.compare('sku,price\nA,','sku,price\nA,2');assert.strictEqual(z.rows.length,0);assert.match(z.errors[0],/row 2.*price/)});
regression('ineligible quantity breaks are excluded',()=>{
  const z=P.compare('sku,price,ordersize\nA,1,2','sku,price,minqty\nA,.8,10');assert.strictEqual(z.rows.length,0);assert.strictEqual(z.unqualified.length,1);assert(z.errors.some(e=>e.includes('minimum order')));
});
regression('old quantity break eligibility is also required',()=>{const z=P.compare('sku,price,minqty,ordersize\nA,1,10,1','sku,price\nA,2');assert.strictEqual(z.rows.length,0);assert(z.errors.some(e=>e.includes('old row')))});
regression('zero order size does not qualify for minimum one',()=>assert.strictEqual(P.compare('sku,price,ordersize\nA,1,0','sku,price,minqty\nA,2,1').rows.length,0));
regression('eligible tiers are selected regardless of row order',()=>{
  const z=P.compare('sku,price,minqty,ordersize,pack\nA,80,10,20,8\nA,12,1,,1','sku,price,minqty,pack\nA,110,10,10\nA,13,1,1');assert.strictEqual(z.rows[0].was,10);assert.strictEqual(z.rows[0].is,11);assert(z.rows[0].packChanged);
});
regression('conflicting annual usage and order sizes are reported',()=>{assert(P.compare('sku,price,minqty,ordersize\nA,1,0,2\nA,.8,10,20','sku,price\nA,2').errors.some(e=>e.includes('ordersize')))});
regression('zero or invalid exchange multipliers cannot become one',()=>{
  for(const fx of ['0','abc','-1']){const z=P.compare(old,'sku,price\nA,1',{fx});assert.strictEqual(z.rows.length,0);assert(z.errors.length)}
});
regression('formatted freight percentages and exchange multiplier',()=>{
  const z=P.compare('sku;price;pack;units\nA;"$1,000";10;100','sku;price;pack\nA;800;10',{oldFreight:'5',newFreight:'10',fx:'1.25'});near(z.rows[0].was,105);near(z.rows[0].is,110);near(z.impact,500);
});
regression('annual money is rounded to cents',()=>assert.strictEqual(P.compare('sku,price,units\nA,0,1','sku,price\nA,1.005').impact,1.01));
regression('subcent unit prices remain visible',()=>assert.strictEqual(P.unit(.0000004),'$0.0000004'));
regression('SKU punctuation and non-Latin identifiers do not collide',()=>{const z=P.compare('sku,price\nA/B,1\nAB,3\n部品,1','sku,price\nA/B,2\nAB,3\n部品,2');assert.strictEqual(z.rows.length,3)});
regression('over 5000 price rows and over 15 draft lines are retained',()=>{
  const n=5001,a='sku,price\n'+Array.from({length:n},(_,i)=>'A'+i+',1').join('\n'),b=a.replace(/,1/g,',2'),z=P.compare(a,b);assert.strictEqual(z.rows.length,n);assert(P.letter(z,'Supplier').includes('5001. '));
});
regression('unsafe converted prices are excluded',()=>{const z=P.compare('sku,price\nA,1','sku,price\nA,1000000000000',{fx:2});assert.strictEqual(z.rows.length,0);assert(z.errors.length)});
regression('export carries ineligible tiers and validation warnings',()=>{
  const z=P.compare('sku,price\nA,1','sku,price,minqty\nA,2,12');assert(P.exportRows(z).includes('No eligible quantity break'));assert(P.exportRows(z).includes('Validation warning'));
});



regression('new list order size selects its own eligible tier',()=>{const z=P.compare('sku,price,ordersize\nA,10,20','sku,price,minqty,ordersize\nA,12,1,2\nA,8,10,');assert.strictEqual(z.rows[0].is,12)});
regression('annual impact rounds half-cent changes exactly',()=>assert.strictEqual(P.compare('sku,price,units\nA,1.01,1','sku,price\nA,1.015').impact,.01));

regression('saved projects reject wrong field types and preserve long data',()=>{
  const vm=require('vm'),ctx={document:{querySelectorAll:()=>[]}};vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const expected={app:'test',po:'',services:[]};assert(ctx.validProject({app:'test',po:'x'.repeat(500001),services:[{price:'1',taxable:false}]},expected));
  assert(!ctx.validProject({app:'test',po:1,services:[]},expected));assert(!ctx.validProject({app:'test',po:'',services:[null]},expected));assert(!ctx.validProject({app:'other',po:'',services:[]},expected));
  assert.strictEqual(vm.runInContext('str('+JSON.stringify('x'.repeat(500001))+')',ctx).length,500001);
});
regression('money differences preserve half cents after subtraction and division',()=>{
  assert.strictEqual(Common.moneyDelta([1.01],1,[1.015],1,1),.01);assert.strictEqual(Common.moneyDelta([1.015],1,[1.01],1,1),-.01);assert.strictEqual(Common.moneyDelta([10.1],10,[10.15],10,1),.01);
});
regression('numeric underflow is not accepted as zero',()=>assert(Number.isNaN(Common.num('0.'+'0'.repeat(400)+'1'))));
regression('table pagination retains all rows for printing',()=>{
  const vm=require('vm'),node={closest:()=>null},ctx={document:{querySelectorAll:()=>[],getElementById:()=>node}};vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const rows=Array.from({length:201},(_,i)=>i);assert.strictEqual(ctx.pageRows('rows',rows,()=>{}).length,100);ctx.lastTablePage('rows',201);assert.strictEqual(ctx.pageRows('rows',rows,()=>{})[0],200);
  vm.runInContext('printAllRows=true',ctx);assert.strictEqual(ctx.pageRows('rows',rows,()=>{}).length,201);
});
async function clipboardChecks(){
  const vm=require('vm'),nodes={},body={children:[],append(n){this.children.push(n)}};
  class Node{
    constructor(tag){this.tag=tag;this.attrs={};this.children=[]}
    setAttribute(k,v){this.attrs[k]=v;if(k==='id')nodes[v]=this}
    append(...kids){this.children.push(...kids);if(this.tag==='textarea')this.value=kids.join('')}
    focus(){doc.activeElement=this}select(){this.selected=true}showModal(){this.open=true}close(){this.open=false}remove(){body.children=body.children.filter(n=>n!==this)}addEventListener(k,fn){(this.events??={})[k]=fn}
  }
  const doc={activeElement:null,querySelectorAll:()=>[],getElementById:id=>nodes[id],createElement:tag=>new Node(tag),body,execCommand:()=>false};nodes.toast=new Node('div');
  const ctx={document:doc,navigator:{clipboard:{writeText:()=>Promise.reject(Error('blocked'))}},setTimeout:()=>0,clearTimeout(){}};vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const target=new Node('button');await ctx.copyText('Quote\nTotal: $10.00',target);assert.strictEqual(body.children.length,1);const dialog=body.children[0],area=dialog.children.find(n=>n.tag==='textarea');assert(dialog.open);assert(area.selected);assert(area.value.includes('Total: $10.00'));dialog.children.find(n=>n.tag==='button').events.click();assert.strictEqual(doc.activeElement,target);
  body.children=[];ctx.navigator.clipboard=undefined;await ctx.copyText('No API');assert.strictEqual(body.children.length,1);
  body.children=[];ctx.navigator.clipboard={writeText:()=>Promise.resolve()};await ctx.copyText('Copy succeeds');assert.strictEqual(body.children.length,0);
  regressionCases++;
}

regression('unit prices hide binary division artifacts',()=>assert.strictEqual(P.unit(6.3999999999999995),'$6.40'));
regression('tiny unit prices survive CSV export',()=>assert(P.exportRows(P.compare('sku,price\nA,0','sku,price\nA,.0000004')).includes('0.0000004')));

regression('storage failure is visible and does not repeatedly add banners',()=>{
  const vm=require('vm'),nodes={},main={children:[],prepend(n){this.children.unshift(n)}};
  class Node{constructor(){this.children=[]}setAttribute(k,v){if(k==='id')nodes[v]=this}append(...kids){this.children.push(...kids)}}
  const ctx={document:{querySelectorAll:()=>[],querySelector:()=>main,getElementById:id=>nodes[id],createElement:()=>new Node()},localStorage:{getItem(){throw Error('blocked')},setItem(){throw Error('full')}}};
  vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);vm.runInContext("store.get('x');store.set('x',{});store.set('x',{})",ctx);
  assert.strictEqual(main.children.length,1);assert(main.children[0].children[0].includes('Save project'));
});
regression('file-size and read failures have clear messages',()=>{
  const vm=require('vm'),toastNode={},ctx={document:{querySelectorAll:()=>[],getElementById:()=>toastNode},Common,setTimeout:()=>0,clearTimeout(){}};let read=false;
  ctx.FileReader=class{readAsText(){read=true;this.onerror()}};
  vm.createContext(ctx);vm.runInContext(require('fs').readFileSync(require('path').join(__dirname,'ui.js'),'utf8'),ctx);
  const input={files:[{size:Common.MAX_TEXT+1}],value:'file'};ctx.readFile(input,()=>assert.fail());assert(!read);assert.strictEqual(input.value,'');assert(toastNode.textContent.includes('5 MiB'));
  ctx.readFile({files:[{size:1}],value:'file'},()=>assert.fail());assert(read);assert(toastNode.textContent.includes('could not be read'));
});


regression('unsafe adjusted prices for dropped items are rejected',()=>{
  const z=P.compare('sku,price\nA,1000000000000','sku,price\nB,1',{oldFreight:100});assert.strictEqual(z.dropped.length,0);assert(z.errors.some(e=>e.includes('converted old price')));
});

regression('finite numeric values remain valid independently of text notation',()=>{assert.strictEqual(Common.num(.0000001),.0000001);assert(Number.isNaN(Common.num(Infinity)))});
clipboardChecks().then(()=>console.log('all tests passed ('+regressionCases+' regression cases plus original cases)'),e=>{console.error(e);process.exitCode=1});
