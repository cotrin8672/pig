import { test } from "bun:test";
import { existsSync } from "node:fs";
import {
  fixtureEdge,
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

for (const recent of [40, 50])
  test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
    `Chat with ${recent} recent rows scrolls back through two pages and paints both ends of the oldest message`,
    () =>
      runUiFixture(
        "virtual-history-readback",
        `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const row=i=>({id:"r"+i,entryId:"r"+i,parentId:i?"r"+(i-1):null,branchId:"b",order:i,kind:"message",
      message:i%2?{role:"assistant",content:[{type:"text",text:"## Reply "+i+"\\n\\n"+"1. 可変長の返信\\n".repeat(4+i%9)}],api:"openai-responses",provider:"fixture",model:"fixture",stopReason:"stop",timestamp:i,usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}}}:{role:"user",content:"START-"+i+"\\n"+"本文の高さが異なる行\\n".repeat(i===0?45:i%6+1)+"END-"+i,timestamp:i}});
    const page=start=>({records:Array.from({length:start===100?${recent}:50},(_,i)=>row(start+i)),history:{revision:"b",before:start?"r"+start:undefined},tools:{},liveToEntry:{},current:null,running:false});
    const calls=[],snap={address:{hostId:"fixture",sessionId:"readback",epoch:1},info:{id:"readback",cwd:"fixture",title:"Read back",modified:0},snapshotSeq:1,effort:"off",effortLevels:[],transcript:page(100)};
    let reply;
    window.__requests={listSlashCommands:()=>[],getSessionHistory:request=>{
      calls.push(request.before);return new Promise(resolve=>{reply=resolve;});}};
    useStore.setState({snapshots:{readback:snap}});flush();
    function StoredChat(){const snapshot=useStore(s=>s.snapshots.readback);return <Chat snapshot={snapshot()}/>;}
    const dispose=render(()=><div style={{height:"600px"}}><StoredChat/></div>,document.getElementById("root"));flush();await wait();
    const thread=document.querySelector(".thread-scroll"), mounted=()=>thread.querySelectorAll("[data-turn-key]").length;
    const detail=()=>JSON.stringify({top:thread.scrollTop,height:thread.scrollHeight,count:mounted(),calls,first:thread.querySelector("[data-turn-key]")?.dataset.turnKey,last:[...thread.querySelectorAll("[data-turn-key]")].at(-1)?.dataset.turnKey});
    const wheel=async deltaY=>{const box=thread.getBoundingClientRect();window.__fixtureInput={method:"Input.dispatchMouseEvent",params:{type:"mouseWheel",x:box.left+box.width/2,y:box.top+100,deltaX:0,deltaY:Math.round(deltaY)}};await until(()=>!window.__fixtureInput,"trusted wheel delivery");await wait();};
    await until(()=>thread.querySelector('[data-record-id="r${99 + recent}"]')&&thread.scrollTop>3*thread.clientHeight,"recent tail is visible: "+detail());
    check(calls.length===0&&Boolean(thread.querySelector("[data-virtual-turns]"))===${recent > 40},"start at the recent tail without fetching older pages: "+detail());
    for(const start of [100,50]){
      for(let step=0;thread.scrollTop>1&&step<100;step++){
        await wheel(-thread.clientHeight*0.85);
        const box=thread.getBoundingClientRect();
        for(const dy of [40,150,300]){
          const hit=document.elementsFromPoint(box.left+box.width/2,box.top+dy);
          check(hit.some(el=>el.hasAttribute("data-turn-key")),"blank strip inside the reading viewport: "+detail());
        }
      }
      check(thread.scrollTop<2,"upward wheels must reach the loaded head: "+detail());
      await until(()=>calls.at(-1)==="r"+start,"scrolling back must fetch older records: "+detail());
      await until(()=>thread.querySelector('[data-record-id="r'+start+'"]'),"reader must reach loaded head");
      const reader=thread.querySelector('[data-record-id="r'+start+'"]'),y=reader.getBoundingClientRect().top;
      reply(page(start-50));
      await until(()=>Number(thread.querySelector('[data-turn-key="r'+start+'"]')?.dataset.index)===50,"older keys must be committed without losing reader: "+detail());await wait();
      check(reader.isConnected&&Math.abs(reader.getBoundingClientRect().top-y)<3,"prepended page displaced the reader: "+JSON.stringify({before:y,after:reader.getBoundingClientRect().top})+detail());
    }
    await wheel(-thread.scrollHeight);
    await until(()=>thread.querySelector('[data-record-id="r0"]')&&thread.scrollTop<2,"oldest record not reachable: "+detail());
    const marker=word=>{
      const root=thread.querySelector('[data-record-id="r0"] .user-bubble'),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
      while(walk.nextNode()){const node=walk.currentNode,i=node.textContent.indexOf(word);if(i<0)continue;
        const range=document.createRange();range.setStart(node,i);range.setEnd(node,i+word.length);return range.getBoundingClientRect();}
      throw Error("Missing marker "+word);
    };
    const painted=async word=>{
      const rect=marker(word);
      if(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)?.closest("[data-record-id]")?.dataset.recordId!=="r0")return false;
      const pixel=await capturePixels();
      for(let y=Math.ceil(rect.top);y<Math.floor(rect.bottom);y++)
        if(lineDeviation(pixel,Math.ceil(rect.left),y,Math.floor(rect.width)-1)>10)return true;
      return false;
    };
    check(await painted("START-0"),"first line is clipped at the scroll limit: "+detail());
    await wheel(marker("END-0").bottom-(thread.getBoundingClientRect().top+180));
    check(await painted("END-0"),"last line of tall oldest message cannot be seen: "+detail());
    check(calls.join(",")==="r100,r50"&&mounted()<50,"exactly two fetched pages, bounded mounted rows: "+detail());
    dispose();
  `,
        {
          virtualTurns: true,
          nativeCompiler: true,
          viewport: { width: 550, height: 692 },
        },
      ),
    60_000,
  );

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "non-virtual history in Edge: prefetch, native input, stable anchors, retries and stale replies",
  () =>
    runUiFixture(
      "history-paging",
      `
    const {render}=await import("@solidjs/web");
    const {For,Show,createMemo,getOwner,isDisposed,onCleanup,flush}=await import("solid-js");
    const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useHistoryPaging}=await import(${fixtureImport(new URL("./use-history-paging.ts", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    const {addressKey}=await import(${fixtureImport(new URL("./chat-snapshot.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const calls=[];
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
    const first=deferred(),second=deferred(),stale=deferred(),oldEpoch=deferred();
    const user=i=>({id:'r'+i,entryId:'r'+i,parentId:null,branchId:'branch',order:i,kind:'message',
      message:{role:'user',content:'Question '+i+'\\n'+'Full preserved line 日本語\\n'.repeat(5),timestamp:i}});
    const assistant=(id,order,text)=>({id,entryId:id,parentId:null,branchId:'branch',order,kind:'message',message:{role:'assistant',
      content:[{type:'text',text}],api:'openai-responses',provider:'fixture',model:'model',timestamp:order,stopReason:'stop',
      usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}}}});
    const page=(start,revision='branch',before)=>({history:{revision,before},records:Array.from({length:50},(_,i)=>user(start+i)),tools:{},current:null,running:false,liveToEntry:{}});
    const snapshot=(revision='branch',epoch=1)=>({address:{hostId:'paging',sessionId:'chat',epoch},snapshotSeq:1,
      info:{id:'chat',cwd:'fixture',title:'Paging',modified:1},effort:'off',effortLevels:[],
      transcript:{...page(100,revision,'r100'),records:Array.from({length:100},(_,i)=>user(100+i))}});
    window.__requests={listSlashCommands:async()=>[],syncDraft:async params=>({applied:true,draft:{...params.content,revision:params.expectedRevision+1}}),getSessionHistory:request=>{
      calls.push(request);
      if(request.revision==='stale')return stale.promise;
      if(request.epoch===2)return oldEpoch.promise;
      if(request.revision==='broken')return Promise.resolve(page(50,'broken',calls.length===6?'r100':undefined));
      if(calls.length===1)return first.promise;
      if(calls.length===2)return Promise.reject(Error('Temporary history failure'));
      if(calls.length===3)return second.promise;
      throw Error('Unexpected duplicate request '+JSON.stringify(request));
    }};
    const publish=next=>{useStore.setState(s=>({snapshots:{...s.snapshots,chat:next}}));flush();};
    useStore.setState(s=>({snapshots:{chat:snapshot()},notices:[],settings:{...s.settings,language:'en'}}));flush();
    function StoredChat(){const value=useStore(s=>s.snapshots.chat);return <For each={[value()]} keyed={snapshot=>addressKey(snapshot.address)}>{snapshot=><Chat snapshot={snapshot()}/>}</For>;}
    const disposeRoot=render(()=><div style={{height:'600px'}}><StoredChat/></div>,document.getElementById('root'));flush();
    await until(()=>document.querySelector('textarea'),'editor must mount');await wait();
    let thread=document.querySelector('.thread-scroll');
    check(thread.scrollTop>thread.clientHeight*3&&calls.length===0,'opening the recent tail must not eagerly load the entire conversation');
    check(![...document.querySelectorAll('button')].some(button=>button.textContent.includes('Load earlier')),'there must be no manual history-load button');
    const input=async(method,params)=>{window.__fixtureInput={method,params};await until(()=>!window.__fixtureInput,'trusted input must be delivered');};
    let wheel;
    thread.addEventListener('wheel',event=>{wheel=event;},{passive:true});
    // Wheel over the messages, clear of the turn rail on the left edge.
    const rect=thread.getBoundingClientRect();
    await input('Input.dispatchMouseEvent',{type:'mouseWheel',x:rect.left+rect.width/2,y:rect.top+Math.min(rect.height,innerHeight-rect.top)/2,
      deltaX:0,deltaY:Math.round(2.5*thread.clientHeight-thread.scrollTop)});
    await until(()=>calls.length===1,'approaching the top must prefetch without reaching the edge');await wait();
    check(wheel?.isTrusted&&!wheel.defaultPrevented&&thread.scrollTop>2*thread.clientHeight,'prefetch must start with at least two screens of content still above the reader');
    const requestTop=thread.scrollTop;
    await input('Input.dispatchMouseEvent',{type:'mouseWheel',x:rect.left+rect.width/2,y:rect.top+120,deltaX:0,deltaY:70});await wait();
    check(thread.scrollTop>requestTop+10&&calls.length===1,'a pending page must neither block native scrolling nor duplicate the request');
    const editor=document.querySelector('textarea');editor.focus();let typed;
    editor.addEventListener('input',event=>{typed=event;},{once:true});
    const inputStart=performance.now();
    await input('Input.insertText',{text:'Draft while loading 日本語'});await wait();
    check(typed?.isTrusted&&editor.value==='Draft while loading 日本語'&&calls.length===1,'input must be processed while history I/O is pending');
    const inputMs=performance.now()-inputStart;
    const visibleReader=()=>[...thread.querySelectorAll('[data-record-id]')].find(row=>row.getBoundingClientRect().top>=thread.getBoundingClientRect().top+24);
    const reader=visibleReader(),readerTop=reader.getBoundingClientRect().top;
    const text=reader.querySelector('.user-bubble'),selection=getSelection(),range=document.createRange();range.selectNodeContents(text);selection.removeAllRanges();selection.addRange(range);
    const selected=selection.toString();
    check(selected.trim().length>0&&text.contains(selection.anchorNode),'reader text must actually be selected before prepend');
    let frame=0,last=performance.now(),maxFrameGap=0,frames=0;
    const tick=now=>{maxFrameGap=Math.max(maxFrameGap,now-last);last=now;frames++;frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);
    const rich=page(50,'branch','r50');
    let longestFrame;
    const loaf=new PerformanceObserver(list=>{for(const e of list.getEntries())if(!longestFrame||longestFrame.duration<e.duration)
      longestFrame={duration:e.duration,render:e.startTime+e.duration-e.renderStart,scripts:e.scripts.map(s=>[s.invoker,s.sourceFunctionName,s.duration,s.forcedStyleAndLayoutDuration])};});
    loaf.observe({type:'long-animation-frame'});
    for(let i=1;i<rich.records.length;i+=2)rich.records[i]=assistant('r'+(50+i),50+i,'Answer '+i+'\\n\\n~~~js\\n'+'const example = 123;\\n'.repeat(40)+'~~~');
    let moved=false,partialFrames=0,maxAdded=0,lastCount=100,gestureFrames=0,gestureStartCount;
    let previousSample,prependFrameGapMs=0;
    const sample=now=>{const count=thread.querySelectorAll('[data-record-id]').length;
      if(previousSample!==undefined)prependFrameGapMs=Math.max(prependFrameGapMs,now-previousSample);
      previousSample=now;
      maxAdded=Math.max(maxAdded,count-lastCount);lastCount=count;
      if(count>100&&count<150){
        partialFrames++;
        if(gestureFrames<3){
          // Deliver intent before movement, as native wheel/touch do. Move in
          // this frame rather than race the external input driver's polling.
          thread.dispatchEvent(new WheelEvent('wheel',{deltaY:-100}));
          gestureStartCount??=count;
          check(count===gestureStartCount,'while scrolling with runway the next batch must wait');
          if(!moved){thread.scrollBy(0,-100);moved=true;}
          gestureFrames++;
        }
      }
      if(count<150)requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    const applyStart=performance.now();first.resolve(rich);
    await until(()=>thread.querySelectorAll('[data-record-id]').length===150,'the prefetched page must appear automatically');await wait();
    const pageApplyMs=performance.now()-applyStart;
    check(gestureFrames===3&&partialFrames>3&&maxAdded<=8,'a page of formatted responses must mount in small batches');
    check(moved&&reader.isConnected&&Math.abs(reader.getBoundingClientRect().top-readerTop-100)<=2,'later batches must preserve scrolling during prepend, not restore the initial reader position');
    check(document.querySelector('textarea')===editor,'prepend replaced the composer textarea');
    check(editor.value==='Draft while loading 日本語','prepend changed the composer draft');
    check(selection.toString()===selected,'prepend changed the selected transcript text');
    await pause(100);check(calls.length===1,'one prefetched page must not drain all remaining history while the reader stays away from the top');selection.removeAllRanges();
    thread.focus();let keyEvent;thread.addEventListener('keydown',event=>{keyEvent=event;},{once:true});
    await input('Input.dispatchKeyEvent',{type:'keyDown',key:'Home',code:'Home',windowsVirtualKeyCode:36,nativeVirtualKeyCode:36});
    await input('Input.dispatchKeyEvent',{type:'keyUp',key:'Home',code:'Home',windowsVirtualKeyCode:36,nativeVirtualKeyCode:36});
    check(keyEvent?.isTrusted&&!keyEvent.defaultPrevented,'keyboard readers must be able to reach and load earlier history');
    try { await until(()=>calls.length===2&&useStore.getState().notices.length===1,'history errors must use the existing notification UI'); }
    catch(error){throw Error(String(error)+' '+JSON.stringify({calls,notices:useStore.getState().notices,top:thread.scrollTop,history:useStore.getState().snapshots.chat.transcript.history}));}
    for(let i=0;i<4;i++){thread.dispatchEvent(new Event('scroll'));await wait();}
    check(calls.length===2&&!document.querySelector('.transcript [role="alert"]'),'a failure must not spin or insert an error row that shifts the conversation');
    window.dispatchEvent(new Event('focus'));await until(()=>calls.length===3,'focus recovery must retry a failed page without a load button');
    const oldFirst=thread.querySelector('[data-record-id="r50"]'),oldTop=oldFirst.getBoundingClientRect().top;
    const earlier=page(0);earlier.records[49]=assistant('math',49,'$$x^2 + y^2 = z^2$$\\n\\n'.repeat(8));
    second.resolve(earlier);
    await until(()=>thread.querySelectorAll('[data-record-id]').length===200,'the final older page must be retained');
    await until(()=>thread.querySelector('[data-record-id="math"] .katex'),'older Markdown must finish formatting');await wait();
    check(oldFirst.isConnected&&Math.abs(oldFirst.getBoundingClientRect().top-oldTop)<=2,'late Markdown layout above the reader must not move the reading position');
    check(thread.querySelector('[data-record-id="r0"]')&&thread.querySelector('[data-record-id="r199"]'),'all loaded history must remain mounted and accessible');
    const scrollProperty=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');let scrollWrites=0;
    Object.defineProperty(thread,'scrollTop',{configurable:true,get(){return scrollProperty.get.call(this);},set(value){scrollWrites++;scrollProperty.set.call(this,value);}});
    const nativeTop=thread.scrollTop;
    await input('Input.dispatchMouseEvent',{type:'mouseWheel',x:rect.left+rect.width/2,y:rect.top+120,deltaX:0,deltaY:-140});await wait();
    check(Math.abs(thread.scrollTop-(nativeTop-140))<=2&&scrollWrites===0,'post-prepend wheel scrolling must remain native without viewport corrections');
    const afterWheel=oldFirst.getBoundingClientRect().top,firstRow=thread.querySelector('[data-record-id="r0"]');firstRow.style.minHeight=(firstRow.getBoundingClientRect().height+90)+'px';await wait();
    check(scrollWrites===0&&Math.abs(oldFirst.getBoundingClientRect().top-afterWheel)<=2,'after user scrolling, late growth must use browser anchoring rather than pull the reader back');
    thread.scrollTop=0;thread.dispatchEvent(new Event('scroll'));await wait();check(calls.length===3,'history exhaustion must stop prefetching');
    cancelAnimationFrame(frame);
    const staleSnapshot=snapshot('stale');publish(staleSnapshot);await wait();thread=document.querySelector('.thread-scroll');thread.scrollTop=0;thread.dispatchEvent(new Event('scroll'));
    await until(()=>calls.length===4,'stale-revision fixture must start its request');
    const replacement=snapshot('replacement');replacement.transcript={...page(0,'replacement'),records:[user(999)]};publish(replacement);await wait();stale.resolve(page(50,'stale'));await wait();
    check(thread.querySelectorAll('[data-record-id]').length===1&&thread.querySelector('[data-record-id="r999"]'),'an old branch reply must not resurrect history');
    publish(snapshot('epoch',2));await wait();thread=document.querySelector('.thread-scroll');thread.scrollTop=0;thread.dispatchEvent(new Event('scroll'));
    await until(()=>calls.length===5,'old epoch fixture must start its request');
    const newOwner=snapshot('new-owner',3);newOwner.transcript={...page(0,'new-owner'),records:[user(777)]};publish(newOwner);await wait();oldEpoch.resolve(page(50,'epoch'));await wait();
    check(document.querySelectorAll('[data-record-id]').length===1&&document.querySelector('[data-record-id="r777"]'),'unmounted old owners must not apply replies');
    publish(snapshot('broken',3));await wait();thread=document.querySelector('.thread-scroll');thread.scrollTop=0;thread.dispatchEvent(new Event('scroll'));
    await until(()=>calls.length===6&&useStore.getState().notices.length===2,'a nonadvancing cursor must report one failure');await pause(150);
    check(calls.length===6&&thread.querySelectorAll('[data-record-id]').length===100,'a nonadvancing cursor must not duplicate rows or enter an automatic loop');
    await pause(550);
    await input('Input.dispatchMouseEvent',{type:'mouseWheel',x:rect.left+rect.width/2,y:rect.top+120,deltaX:0,deltaY:-100});
    await until(()=>calls.length===7&&thread.querySelectorAll('[data-record-id]').length===150,'scrolling upward again at the hard top must retry without a button or leaving the prefetch area');
    loaf.disconnect();
    window.__fixtureMetrics={initialRows:100,finalLoadedRows:200,requests:calls.length,inputWhilePendingMs:inputMs,pageApplyMs,maxAdded,partialFrames,prependFrameGapMs,maxFrameGapMs:maxFrameGap,frames,longestFrame,
      note:'Synthetic Edge fixture; input includes runner polling, not physical key latency; frame gaps are observations, not a real-session guarantee'};
    disposeRoot();

    // Match PaneChat's keyed Show: its computation owner survives replacement.
    const abaOld=deferred(),abaFresh=deferred(),abaRequests=[],abaInstances=[];
    const abaA=snapshot('aba',4);
    const abaB={...abaA,address:{...abaA.address,sessionId:'other'},info:{...abaA.info,id:'other'}};
    window.__requests.getSessionHistory=request=>{
      abaRequests.push(request);
      check(abaRequests.length<=2,'ABA must not issue duplicate history requests');
      return abaRequests.length===1?abaOld.promise:abaFresh.promise;
    };
    useStore.setState({active:'chat',snapshots:{chat:abaA,other:abaB}});flush();
    function PagingInstance(props){
      const instance={owner:getOwner(),disposed:false,prepares:0};
      instance.paging=useHistoryPaging(()=>props.snapshot,()=>null,()=>{instance.prepares++;});
      onCleanup(()=>{instance.disposed=true;});
      abaInstances.push(instance);
      return <span data-paging-owner="true">{props.snapshot.info.id}</span>;
    }
    function PagingOwners(){
      const current=useStore(s=>s.snapshots[s.active]);
      const identity=createMemo(()=>addressKey(current().address));
      return <Show when={identity()} keyed>{_identity=><PagingInstance snapshot={current()}/>}</Show>;
    }
    const disposeAba=render(()=><PagingOwners/>,document.getElementById('root'));flush();
    const retiredFlight=abaInstances[0].paging.loadEarlier();
    await until(()=>abaRequests.length===1,'first A history request must be pending');
    useStore.setState({active:'other'});flush();
    useStore.setState({active:'chat'});flush();
    check(abaInstances.length===3&&abaInstances[0].disposed&&abaInstances[1].disposed,
      'A to B to A must replace both abandoned instances');
    check(abaInstances.every(instance=>instance.owner===abaInstances[0].owner)&&!isDisposed(abaInstances[0].owner),
      'the regression fixture must reuse a still-live Show owner');
    const currentFlight=abaInstances[2].paging.loadEarlier();
    check(abaInstances[2].paging.loadEarlier()===currentFlight,'the new A must deduplicate its own cursor request');
    await until(()=>abaRequests.length===2,'new A must own a separate pending request');
    abaOld.resolve({...page(50,'aba'),records:[user(50)]});
    await retiredFlight;flush();
    check(useStore.getState().snapshots.chat===abaA&&abaInstances[0].prepares===0,
      'retired A response must not publish or prepare a prepend after A is revisited');
    check(abaInstances[2].paging.loadingHistory,'retired completion must not clear the new A request');
    abaFresh.resolve({...page(0,'aba'),records:[user(0)]});
    await currentFlight;flush();
    check(useStore.getState().snapshots.chat.transcript.records.length===101&&
      useStore.getState().snapshots.chat.transcript.records[0].id==='r0'&&abaInstances[2].prepares===1,
      'only the current A response may prepend history');
    window.__fixtureMetrics.ownerAba={requests:abaRequests.length,retiredResponseRejected:true};
    disposeAba();
  `,
      { virtualTurns: false },
    ),
  60_000,
);
