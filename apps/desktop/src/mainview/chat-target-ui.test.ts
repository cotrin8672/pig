import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "new-chat target selection keeps the draft and sends only to the chosen PC and project",
  () =>
    runUiFixture(
      "chat-target",
      `
      const {render}=await import("@solidjs/web");
      const {Show,flush}=await import("solid-js");
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      const {ChatOpening}=await import(${fixtureImport(new URL("./ChatOpening.tsx", import.meta.url))});
      const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
      const {openChat,openRemoteDraft}=await import(${fixtureImport(new URL("./rpc.ts", import.meta.url))});
      const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
      const {drafts,emptyContent}=await import(${fixtureImport(new URL("./draft-store.ts", import.meta.url))});
      ${fixtureHelpers}
      const work='Work with a very long project name';
      const host={id:'home',name:'Home PC',online:true,projects:[{id:'one',name:'First'},{id:'two',name:'Second'}]};
      useStore.setState(s=>({
        bootstrap:{...s.bootstrap,generalCwd:'general',projects:[work]},
        settings:{...s.settings,language:'ja'},
        remoteHosts:[host,{id:'off',name:'Offline PC',online:false}],
      }));
      const calls=[],catalogCalls=[];
      let reply;
      window.__requests={remoteWorkspace:async({id,query:q})=>{
        if(q.op==='projects'){
          catalogCalls.push([id,q]);
          return id===host.id?host.projects:[];
        }
        calls.push([id,q]);
        const snapshot={address:{hostId:'h',sessionId:'s',epoch:1},snapshotSeq:1,info:{id:'s',cwd:'remote',title:'',modified:0},effort:'medium',effortLevels:[],transcript:{records:[],tools:{},current:null,running:false,liveToEntry:{}}};
        if(q.op==='new')return {chat:'chat',view:'view',snapshot};
        if(q.op==='send')return new Promise((_,reject)=>{reply=reject});
        return {snapshot,waitingForHost:false};
      }};
      function View() {
        const remote=useStore(s=>s.page==='chat'&&s.remoteChats[s.active]?s.snapshots[s.active]:undefined);
        const openId=useStore(state=>state.openId);
        return <Show when={remote()} fallback={<ChatOpening openId={openId()}/>}>{s=><Chat snapshot={s()}/>}</Show>;
      }
      await openChat('general');
      const current=()=>useStore.getState().openingTarget;
      const first=current().draftId;
      const disposeRoot=render(()=><div style={{width:'285px',height:'620px',position:'relative'}}><View/></div>,document.getElementById('root'));flush();
      const input=()=>document.querySelector('textarea');
      const write=text=>{
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input(),text);
        input().dispatchEvent(new Event('input',{bubbles:true}));
      };
      const trigger=i=>document.querySelectorAll('.chat-target summary')[i];
      const option=text=>Array.from(document.querySelectorAll('.chat-target-picker[open] .chat-target-panel [role="option"]')).find(el=>el.textContent.includes(text));
      async function choose(i,text){
        trigger(i).click();
        await until(()=>option(text),'target '+text);
        const panel=document.querySelector('.chat-target-picker[open] .chat-target-panel');
        const tray=document.querySelector('.chat-target').getBoundingClientRect();
        const rect=panel.getBoundingClientRect();
        check(rect.left>=tray.left && rect.right<=tray.right+1 && rect.width>100,'picker fits a narrow pane');
        check(panel.contains(document.activeElement),'search focused');
        const row=option(text);
        await until(()=>{
          const {left,top,width,height}=row.getBoundingClientRect();
          return row.contains(document.elementFromPoint(left+width/2,top+height/2));
        },'picker row is not clipped and can be clicked: '+text);
        row.click();
        await until(()=>!document.querySelector('.chat-target-picker[open]'),'picker dismissed');
      }
      write('  Keep this draft  ');flush();
      await choose(1,work);
      check(current().cwd===work && current().draftId===first,'local Project retargets the same draft');
      await choose(0,'Home PC');
      await choose(1,'Second');
      check(current().remote.project==='two' && input().value==='  Keep this draft  ','remote project retains the draft');
      const status=()=>trigger(0).querySelector('.chat-target-status.connection-dot');
      const position=()=>JSON.stringify(status().getBoundingClientRect());
      const connectedPosition=position();
      const connectedColor=getComputedStyle(status()).backgroundColor;
      check(status().matches('.connected')&&trigger(0).getAttribute('aria-description')==='接続済み','PC trigger shows the shared connected dot and describes its state');
      const setOnline=online=>{useStore.setState(s=>({
        remoteHosts:s.remoteHosts.map(item=>item.id===host.id?{...item,online}:item),
      }));flush();};
      setOnline(false);
      check(status().matches('.offline')&&trigger(0).getAttribute('aria-description')==='オフライン','selected PC going offline updates the dot and description');
      check(position()===connectedPosition&&getComputedStyle(status()).backgroundColor!==connectedColor,'connection changes color without moving the dot');
      setOnline(true);
      trigger(0).click();
      await until(()=>option('Offline PC'),'offline PC row');
      check(option('Offline PC').disabled&&!option('Offline PC').id,'offline PC cannot be selected or keyboard-highlighted');
      const selected=option('Home PC');
      check(selected.getAttribute('aria-selected')==='true'&&selected.querySelector('.model-selected-mark[aria-hidden=true] .lucide-check'),'selected PC exposes selection and decorates it with a check');
      check(document.activeElement.getAttribute('aria-activedescendant')===selected.id,'picker keeps keyboard focus on the selected option through the search field');
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      await until(()=>!document.querySelector('.chat-target-picker[open]'),'escape dismisses picker');
      check(calls.length===0,'selection does not create a session');
      const form=document.querySelector('.composer');
      const submit=()=>{form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));flush();};
      drafts.edit(first,draft=>({...draft,files:[{id:'file',path:'local-only',name:'file.txt'}]}));
      await until(()=>document.querySelector('.composer-attachments'),'local attachment present');
      submit();
      check(calls.length===0 && input().value==='  Keep this draft  ','unsupported attachments never reach remote or lose the draft');
      drafts.edit(first,emptyContent);
      await until(()=>!document.querySelector('.composer-attachments'),'attachment removed');
      submit();submit();
      await until(()=>reply && !!useStore.getState().remoteChats[useStore.getState().active] && !trigger(0),'first send binds to remote thread');
      check(calls.filter(([,q])=>q.op==='new').length===1 && calls[0][0]==='home' && calls[0][1].project==='two','exactly one remote open for the selected PC and Project');
      check(calls.filter(([,q])=>q.op==='send').length===1 && calls[1][1].text==='  Keep this draft  ','exactly one send with unchanged text');
      reply(Error('lost acknowledgement'));
      await until(()=>document.body.textContent.includes('受付を確認'),'uncertain receipt');
      check(input().value==='  Keep this draft  ' && Object.keys(localStorage).some(k=>k.endsWith(calls[1][1].id)),'uncertain first send remains recoverable');
      openRemoteDraft({host:host.id,hostName:host.name,project:'one'});
      await until(()=>trigger(1)?.textContent.includes('First'),'remote sidebar starts with its own Project selected');
      check(calls.filter(([,q])=>q.op==='new').length===1,'opening from the sidebar path is also deferred');
      disposeRoot();
      `,
      { realRpc: true },
    ),
  120_000,
);
