import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "remote drafts survive uncertain receipts and late acceptance clears only the sent draft",
  () =>
    runUiFixture(
      "remote-recovery",
      `
  const {render}=await import("@solidjs/web");
  const {Show,createSignal,flush}=await import("solid-js");
  const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
  const {RemoteSidebar}=await import(${fixtureImport(new URL("./RemoteSidebar.tsx", import.meta.url))});
  const {remoteDraftKey,saveRemoteDraft,showRemoteChat}=await import(${fixtureImport(new URL("./remote-workspace.ts", import.meta.url))});
  const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
  await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
  ${fixtureHelpers}
  const root=document.getElementById('root');
  const [mounted,setMounted]=createSignal(false);
  let sends=0,original,receipt,late;
  const text='Remote\\nmessage';
  const records=[
    {id:'sample',parentId:null,branchId:'root',order:0,kind:'message',message:{role:'user',content:text,timestamp:1}},
    {id:'answer',parentId:'sample',branchId:'root',order:1,kind:'message',message:{role:'assistant',content:[{type:'text',text:'Plain answer'},{type:'toolCall',id:'call',name:'bash',arguments:{command:'ls'}}],api:'x',provider:'x',model:'x',usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}},stopReason:'stop',timestamp:2}},
  ];
  const snapshot={address:{hostId:'remote-host',sessionId:'s',epoch:1},snapshotSeq:1,info:{id:'s',cwd:'C:\\\\remote',title:'Test',modified:0},effort:'medium',effortLevels:[],transcript:{records,tools:{call:{status:'done',result:{content:[{type:'text',text:'listing'}]}}},current:null,running:false,liveToEntry:{}}};
  const hosts=[{id:'a',name:'Test PC',online:true,projects:[{id:'p',name:'Project'}]}];
  window.__requests={remoteHosts:async()=>hosts,remoteWorkspace:async({query:q})=>{
    if(q.op==='send'){ sends++;original=q;if(late)return late.promise;throw Error('lost acknowledgement'); }
    if(q.op==='receipt'){receipt=q;return {state:'unknown'};}
    if(q.op==='list')return {chats:[{chat:'b',title:'Test'}],total:1};
    return {snapshot,waitingForHost:false};
  }};
  const dispose=render(()=><Show when={mounted()}>
    <aside class="sidebar"><RemoteSidebar/></aside>
    <div style={{height:'400px',width:'100%'}}><Show when={useStore(s=>s.snapshots[s.active])()}>{s=><Chat snapshot={s()}/>}</Show></div>
  </Show>,root);
  window.__fixtureDispose=()=>{dispose();flush();};
  flush();
  const open=view=>{
    useStore.setState({remoteHosts:hosts});
    showRemoteChat({host:'a',hostName:'Test PC',project:'p',projectName:'Project',chat:'b',view},snapshot);
    setMounted(true);flush();
  };
  open('old');const area=()=>document.querySelector('textarea');
  const button=text=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent===text);
  await until(()=>document.querySelector('.message.user .user-bubble'),'shared bubble');
  check(document.querySelector('.message.user .user-bubble').textContent===text,'remote text keeps its line breaks');
  document.querySelector('.work-toggle[aria-expanded="false"]')?.click();flush();
  await until(()=>document.querySelector('.message.assistant [data-tool-call-id="call"]'),'remote tool calls use the shared chat renderers');
  check(!!area()?.closest('.composer-dock > form.composer') && area().matches('.chat-text-area'),'remote uses the common dock, form and input');
  document.querySelector('.project-toggle').click();flush();
  await until(()=>document.querySelector('.thread-row.active > button[aria-current="page"]'),'remote row uses the common selected state');
  check(!document.querySelector('.thread-row .thread-more'),'remote row does not offer local-only actions');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(area(),'keep my words');
  area().dispatchEvent(new Event('input',{bubbles:true}));flush();
  await until(()=>!button('送信').disabled,'send enabled');button('送信').click();flush();
  await until(()=>button('受付を確認') && !button('受付を確認').disabled,'uncertain');
  const form=area().form;
  check(form.querySelector('[role="status"]').compareDocumentPosition(area()) & Node.DOCUMENT_POSITION_FOLLOWING,'receipt state stays above the editor');
  check(form.lastElementChild.matches('.composer-toolbar'),'only actions are rendered after the editor');
  setMounted(false);flush();sessionStorage.clear();open('new');
  await until(()=>area()?.value==='keep my words','restored draft');
  button('受付を確認').click();flush();await wait();await until(()=>receipt && !button('再送せず下書きに戻す').disabled,'receipt lookup');
  check(receipt.view==='new' && receipt.id===original.id,'lookup original request using reopened chat');
  button('再送せず下書きに戻す').click();flush();
  await until(()=>!area().disabled,'unlocked');
  check(sends===1 && area().value==='keep my words','recover text without resending');
  late=Promise.withResolvers();
  await until(()=>!button('送信').disabled,'explicit send enabled');
  button('送信').click();flush();
  await until(()=>sends===2,'second send is in flight');
  const key=remoteDraftKey('a','b'), outbox=key+':pending:'+original.id;
  check(localStorage.getItem(outbox),'its receipt is persisted before dispatch');
  setMounted(false);flush();
  saveRemoteDraft(key,'a newer draft');
  open('new');
  await until(()=>area()?.value==='keep my words','reopening before the reply shows the unresolved send');
  late.resolve({disposition:'started'});
  await until(()=>!localStorage.getItem(outbox),'late acceptance clears its receipt offscreen');
  await until(()=>area()?.value==='a newer draft','the reopened thread keeps the newer draft');
  check(!button('受付を確認') && sends===2,'accepted send is not uncertain or repeated');
`,
    ),
  120_000,
);
