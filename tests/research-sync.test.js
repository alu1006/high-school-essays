const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../assets/research-sync.js'),'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function createTab(storage = new Map()) {
  const elements = new Map(), sent = [];
  const el = id => {
    if (!elements.has(id)) elements.set(id, {hidden:true, classList:{toggle(){}},addEventListener(){}});
    return elements.get(id);
  };
  let result, subscribe, draft;
  const window = {addEventListener(){}, CodingLuMember:{
    subscribe:fn=>subscribe=fn, onWritingResult:fn=>result=fn, sendWriting:message=>sent.push(message)
  }};
  const sessionStorage = {getItem:key=>storage.get(key), setItem:(key,val)=>storage.set(key,val), removeItem:key=>storage.delete(key)};
  const context = vm.createContext({window,sessionStorage,document:{addEventListener(){}},confirm:()=>true,
    setTimeout:fn=>setTimeout(fn,20000).unref(),clearTimeout});
  vm.runInContext(source,context);
  const sync = context.researchSync({el,wipe:()=>draft=null,restore:async data=>{draft=data;},snapshot:()=>structuredClone(draft)});
  return {el, sent, storage, sync, draft:()=>draft,
    change:session=>subscribe({session,name:session,status:session?'member':'guest'}),
    write:data=>{draft=data;sync.edit(true);},
    respond:async(request,overrides={})=>{
      result({...request,type:'result',status:200,revision:request.revision+1,...overrides});
      await tick();
    },
  };
}

test('a new device restores the full draft, and old session replies cannot populate another account', async()=>{
  const a=createTab(),b=createTab();
  const draft={stage:2,paperId:'129692',checks:[true,false],fields:{topic:'午間排隊'},analyses:{129692:{quizDone:true}}};
  a.change('alice-1');
  await a.respond(a.sent[0],{revision:0,data:null});
  a.write(draft);
  const req=a.sent[1];
  assert.equal(req.guide,'research');
  assert(req.id<0);
  assert.equal(a.storage.size,0);
  await a.respond(req);
  b.change('alice-2');
  await b.respond(b.sent[0],{data:req.data});
  assert.deepEqual(b.draft(),draft);
  b.change('bob');
  assert.equal(b.draft(),null);
  await b.respond(b.sent[0],{data:req.data});
  assert.equal(b.draft(),null);
  await b.respond(b.sent[1],{data:null,revision:0});
  b.change('');
  await tick();
  assert(!b.draft());
});

test('guest import needs explicit selection, and removes the local copy only after acknowledgement',async()=>{
  const tab=createTab();
  const guest={stage:1,fields:{topic:'訪客'}};
  tab.change('');
  await tick();
  tab.write(guest);
  tab.change('account');
  await tab.respond(tab.sent[0],{data:null,revision:0});
  assert.equal(tab.sent.length,1);
  assert.equal(tab.el('import').hidden,false);
  tab.el('import').onclick();
  await tick();
  assert.equal(tab.storage.size,1);
  assert.deepEqual(tab.sent[1].data,guest);
  await tab.respond(tab.sent[1],{status:503});
  assert.equal(tab.storage.size,1);
  tab.el('retry').onclick();
  await tab.respond(tab.sent[2]);
  assert.equal(tab.storage.size,0);
});

test('queued edits use the next revision, 409 preserves unsaved work until explicit reload',async()=>{
  const t=createTab();
  t.change('member');
  await t.respond(t.sent[0],{revision:5,data:null});
  t.write({stage:1});
  t.write({stage:2});
  assert.equal(t.sent.length,2);
  await t.respond(t.sent[1]);
  assert.equal(t.sent[2].revision,6);
  assert.equal(t.sent[2].data.stage,2);
  await t.respond(t.sent[2],{status:409});
  t.write({stage:3});
  assert.equal(t.sent.length,3);
  assert.equal(t.el('backup').hidden,false);
  assert.equal(t.draft().stage,3);
  t.el('retry').onclick();
  assert.equal(t.sent[3].type,'load');
  await t.respond(t.sent[3],{revision:7,data:{stage:0}});
  assert.equal(t.draft().stage,0);
});

test('guest requests cost nothing and AI replies are isolated from saves and other sessions',async()=>{
  const t=createTab();
  const signal=new AbortController().signal;
  t.change('');
  await tick();
  await assert.rejects(t.sync.ask(0,['排隊','午休'],signal));
  assert.equal(t.sent.length,0);
  t.change('alice');
  await t.respond(t.sent[0],{revision:0,data:null});
  t.write({stage:0});
  const result=t.sync.ask(0,['排隊','午休'],signal);
  assert.equal(t.sent[2].type,'ask');
  assert.notEqual(t.sent[2].id,t.sent[1].id);
  await t.respond(t.sent[2],{question:'你想比較哪個時段？'});
  assert.equal((await result).question,'你想比較哪個時段？');
  await t.respond(t.sent[1]);
  assert.match(t.el('save').textContent,/已存到帳號/);
  const stale=t.sync.ask(1,['作品','問題','方法','證據'],signal);
  t.change('bob');
  await assert.rejects(stale);
});
