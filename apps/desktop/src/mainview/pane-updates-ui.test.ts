import { test } from "bun:test";
import { existsSync } from "node:fs";
import {
  fixtureEdge,
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "native development refs mount panes and release thread refs, shells and capture listeners",
  () =>
    runUiFixture(
      "pane-ref-lifecycle",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,Show,onCleanup,flush}=await import("solid-js");
    const {PaneWorkspace}=await import(${fixtureImport(new URL("./PaneWorkspace.tsx", import.meta.url))});
    const {ChatLayout}=await import(${fixtureImport(new URL("./ChatLayout.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root'),thread={current:null};
    let setMounted,guardError;
    useStore.setState(s=>({initialized:false,page:'chat',activePane:1,
      paneTree:{type:'pane',id:1},panes:{1:{}},snapshots:{},
      settings:{...s.settings,language:'en'}}));flush();
    const dispose=render(()=>{
      const [mounted,updateMounted]=createSignal(true);setMounted=updateMounted;
      return <>
        <span ref={()=>{
          try{onCleanup(()=>{});}catch(error){guardError=String(error);}
        }}/>
        <Show when={mounted()}><div style={{height:'360px'}}>
          <PaneWorkspace renderChat={()=>null}>
            <ChatLayout threadRef={thread} composer={null}>{null}</ChatLayout>
          </PaneWorkspace>
        </div></Show>
      </>;
    },root);flush();await wait();
    check(guardError?.includes('CLEANUP_IN_FORBIDDEN_SCOPE'),
      'fixture must use the real client development ref guard, not SSR or production no-op checks');
    const pane=root.querySelector('.pane-view'),shell=root.querySelector('.chat-shell'),firstThread=thread.current;
    check(pane&&shell&&firstThread?.isConnected,'production pane and thread refs must mount under development guards');
    shell.style.setProperty('--chat-width','731px');
    setMounted(false);flush();
    check(thread.current===null&&!pane.isConnected&&!shell.isConnected,
      'removing the owning scope must clear the external thread ref and detach pane DOM');
    check(shell.style.getPropertyValue('--chat-width')==='',
      'removing the owning scope must release the registered chat shell');
    useStore.setState({activePane:2,panes:{1:{},2:{}}});flush();
    pane.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));
    pane.dispatchEvent(new FocusEvent('focus'));
    flush();
    check(useStore.getState().activePane===2,'detached panes must release both capture listeners');
    useStore.setState({activePane:1});setMounted(true);flush();await wait();
    check(thread.current?.isConnected&&thread.current!==firstThread,'a replacement scope must bind its own thread');
    dispose();flush();
    check(thread.current===null,'final root disposal must also clear the replacement thread ref');
  `,
      { development: true },
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "relaunch restores resized panes, focus and saved chats without starting SDK sessions",
  () =>
    runUiFixture(
      "pane-relaunch",
      `
    const {render}=await import("@solidjs/web");
    const {App}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const initial=useStore.getState(),cwd='fixture',hostId='pane-relaunch';
    const info=id=>({id,cwd,title:'Saved '+id,modified:1});
    const a=info('a'),b=info('b'),opens=[];
    const leaf=id=>({type:'pane',id});
    const split=(axis,first,second,weights)=>({type:'split',axis,children:[first,second],weights});
    const paneTree=split('columns',split('rows',leaf(1),leaf(3),[0.65,0.35]),split('rows',leaf(2),leaf(4),[0.4,0.6]),[0.32,0.68]);
    useStore.setState({initialized:true});
    useStore.setState({paneTree,activePane:2,panes:{
      1:{sessionId:a.id},2:{sessionId:b.id},3:{openId:'local-draft'},4:{sessionId:'deleted'},
    }});
    useStore.setState(initial,true);
    const waitForB=Promise.withResolvers();
    window.__requests={
      bootstrap:async()=>({...initial.bootstrap,generalCwd:cwd}),
      settings:async()=>({...initial.settings,language:'en'}),
      appearance:async()=>initial.appearance,
      actionKeymaps:async()=>[],listSessions:async()=>[a,b],listInstalled:async()=>[],
      getRecovery:async()=>({hostId}),listSlashCommands:async()=>[],
      runtimeState:async()=>({hostId,publicationSeq:0,sessions:[],pendingUI:[],drafts:[],statuses:[]}),
      openSession:async ({id,historyOnly})=>{
        opens.push({id,historyOnly});
        if(id==='b')await waitForB.promise;
        return {address:{hostId,sessionId:id,epoch:1},snapshotSeq:1,info:info(id),
          effort:'off',effortLevels:[],suspended:true,
          transcript:{records:[{id:'last-'+id,parentId:null,branchId:'last-'+id,order:0,
            kind:'message',message:{role:'user',content:'Previous message '+id,timestamp:0}}],
            tools:{},current:null,running:false,liveToEntry:{}}};
      },
    };
    const root=document.getElementById('root');
    render(()=><App/>,root);
    const pane=id=>document.querySelector('[data-pane-id="'+id+'"]');
    await until(()=>pane(2)?.querySelector('[role="status"]')&&pane(1)?.textContent.includes('Previous message a'),
      'the focused chat can still be loading while the unfocused one is restored');
    check(pane(2).dataset.active==='true'&&!pane(2).querySelector('textarea'),'loading must not replace the restored selection with a new chat');
    waitForB.resolve();
    await until(()=>pane(2)?.textContent.includes('Previous message b')&&pane(3)?.querySelector('textarea')&&pane(4)?.querySelector('textarea'),
      'saved history and independent empty editors must return in the same panes');
    const workspace=pane(2).parentElement.getBoundingClientRect();
    const first=pane(1).getBoundingClientRect();
    check(Math.abs(first.width/workspace.width-0.32)<0.01&&Math.abs(first.height/workspace.height-0.65)<0.01,
      'nested split proportions must survive relaunch');
    check(pane(2).dataset.active==='true'&&useStore.getState().active==='b','background loads must not steal focus');
    check(opens.length===2&&opens.every(open=>open.historyOnly),'no SDK session or missing chat may be opened');
  `,
      { realRpc: true },
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "annotations belong only to the pane containing the selected response",
  () =>
    runUiFixture(
      "pane-annotations",
      `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {fauxAssistantMessage}=await import(${fixtureImport(import.meta.resolve("@earendil-works/pi-ai"))});
    const {App}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    const {drafts}=await import(${fixtureImport(new URL("./draft-store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root');
    const snapshot=id=>({address:{hostId:'annotations',sessionId:id,epoch:1},snapshotSeq:1,
      info:{id,cwd:'fixture',title:'Chat '+id,modified:1},effort:'off',effortLevels:[],
      transcript:{records:[{id:'answer-'+id,parentId:null,branchId:id,order:0,kind:'message',
        message:fauxAssistantMessage('Same passage in both panes')}],tools:{},current:null,running:false,liveToEntry:{}}});
    const a=snapshot('a'),b=snapshot('b'),snapshots={a,b};
    window.__requests={
      listSlashCommands:async()=>[],
      syncDraft:async params=>({applied:true,draft:{...params.content,revision:params.expectedRevision+1}}),
    };
    useStore.setState(s=>({
      initialized:true,page:'chat',active:'a',activePane:1,
      paneTree:{type:'split',axis:'columns',weights:[0.5,0.5],children:[{type:'pane',id:1},{type:'pane',id:2}]},
      panes:{1:{sessionId:'a'},2:{sessionId:'b'}},snapshots,addresses:{a:a.address,b:b.address},sessions:{},
      bootstrap:{...s.bootstrap,generalCwd:'fixture'},settings:{...s.settings,language:'en'},
    }));flush();
    const dispose=render(()=><App/>,root);flush();
    const pane=id=>document.querySelector('[data-pane-id="'+id+'"]');
    await until(()=>pane(1)?.querySelector('.prose p')&&pane(2)?.querySelector('.prose p'),'both responses must mount');
    const counts={a:0,b:0};
    for(const id of [1,2,1]){
      const session=id===1?'a':'b',other=id===1?'b':'a';
      const source=pane(id).querySelector('.prose p');
      source.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,pointerId:1}));
      const range=document.createRange();range.selectNodeContents(source);
      getSelection().removeAllRanges();getSelection().addRange(range);await wait();
      check(!document.querySelector('.annotation-popover'),'dragging must not open a popover');
      document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,button:0,pointerId:1}));
      await until(()=>document.querySelector('.annotation-popover > button'),'selection must offer annotation');
      check(document.querySelectorAll('.annotation-popover').length===1,'only the source pane may offer annotation');
      document.querySelector('.annotation-popover > button').click();await wait();
      check(document.querySelectorAll('.annotation-popover textarea').length===1,'only one comment editor may open');
      check(document.activeElement===document.querySelector('.annotation-popover textarea'),'opening a quote must focus its comment without a second click');
      document.querySelector('.annotation-popover button[type="submit"]').click();await wait();
      counts[session]++;
      check(drafts.read(snapshots[session].address).content.annotations?.length===counts[session],'annotation must reach its source draft');
      check((drafts.read(snapshots[other].address).content.annotations?.length??0)===counts[other],'another pane must not receive the annotation');
      check(document.activeElement===pane(id).querySelector('.composer textarea')&&useStore.getState().activePane===id,'adding must focus only the source composer');
      check(!document.querySelector('.annotation-popover'),'adding must close the popover');
    }
    dispose();
  `,
      { realRpc: true },
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "pane winbars stay transparent and truncate long names at narrow widths and larger text sizes",
  () =>
    runUiFixture(
      "pane-winbars",
      `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {PaneWorkspace}=await import(${fixtureImport(new URL("./PaneWorkspace.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root'),host=root;
    host.style.cssText='width:640px;height:360px;background:repeating-linear-gradient(90deg,rgb(30,50,70) 0 4px,rgb(100,120,140) 4px 8px)';
    const snapshot=id=>({address:{hostId:'bars',sessionId:id,epoch:1},snapshotSeq:1,
      info:{id,cwd:'long-project-name-'.repeat(20),title:'Long session title '.repeat(30),modified:1},
      effort:'off',effortLevels:[],transcript:{records:[],tools:{},current:null,running:false,liveToEntry:{}}});
    useStore.setState(s=>({
      activePane:1,panes:{1:{sessionId:'a'},2:{sessionId:'b'}},snapshots:{a:snapshot('a'),b:snapshot('b')},
      paneTree:{type:'split',axis:'columns',weights:[0.5,0.5],children:[{type:'pane',id:1},{type:'pane',id:2}]},
      settings:{...s.settings,language:'en'},
    }));flush();
    render(()=><PaneWorkspace renderChat={()=>null}>{null}</PaneWorkspace>,root);flush();await wait();
    const bars=[...document.querySelectorAll('.pane-winbar')];
    for(const width of [640,320])for(const scale of [1,1.5]){
      host.style.width=width+'px';document.documentElement.style.setProperty('--font-scale',String(scale));await wait();
      for(const bar of bars){
        const rect=bar.getBoundingClientRect(),content=bar.parentElement.querySelector('.pane-content').getBoundingClientRect();
        check(rect.height===18*scale+8&&content.top===rect.bottom,'one scaled text line must stay above the conversation');
        for(const node of bar.querySelectorAll('.pane-winbar-project,.pane-winbar-title')){
          const bounds=node.getBoundingClientRect(),style=getComputedStyle(node);
          check(bounds.width>0&&bounds.left>=rect.left&&bounds.right<=rect.right,'both labels must remain inside narrow panes');
          check(node.scrollWidth>node.clientWidth&&style.textOverflow==='ellipsis'&&node.getAttribute('aria-description')===node.textContent&&!node.hasAttribute('title'),'long names must truncate while retaining an accessible description without a native tooltip');
        }
        check(bar.scrollWidth===bar.clientWidth,'long labels must not overflow the winbar');
      }
    }
    host.style.width='640px';document.documentElement.style.setProperty('--font-scale','1');await wait();
    const pixel=await capturePixels();
    for(const bar of bars){
      const rect=bar.getBoundingClientRect(),x=rect.left+rect.width-8,y=rect.top+2;
      check(JSON.stringify(pixel(x,y))===JSON.stringify(pixel(x,rect.bottom+4)),'the striped shared background must remain unchanged through the winbar');
    }
    // Keep the bars mounted for the fixture's final screenshot.
  `,
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "pane updates in Edge: isolated subscriptions, live background panes and retained editors",
  () =>
    runUiFixture(
      "pane-updates",
      `
      const {render}=await import("@solidjs/web");
      const {flush}=await import("solid-js");
      const {App}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
      const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
      const {navigationRevision}=await import(${fixtureImport(new URL("./navigation.ts", import.meta.url))});
      const {getTranslationDictionary}=await import(${fixtureImport(new URL("./i18n.ts", import.meta.url))});
      const {interruptedSession}=await import(${fixtureImport(new URL("./session-status.ts", import.meta.url))});
      const {splitPane}=await import(${fixtureImport(new URL("./pane-layout.ts", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      const root=document.getElementById('root'),reads={a:0,b:0};
      let requestIdReads=0;
      let staleReads=0, freshReads=0, failSlashRead=false;
      window.__requests={listSlashCommands:async ({sessionId,epoch})=>{
        if(sessionId==='a'&&epoch===1){staleReads++;throw new Error('STALE_SESSION_ADDRESS');}
        if(sessionId==='a'){freshReads++;if(failSlashRead)throw new Error('Fixture command lookup failed');}
        return [];
      }};
      function snapshot(id,seq=1,epoch=1){
        const transcript={history:{revision:id},records:Array.from({length:32},(_,i)=>{
          const content='Question '+id+' '+i+' '+(i===31?'update '+seq:'words '.repeat(20));
          return {id:id+'-'+i,entryId:id+'-'+i,parentId:i?id+'-'+(i-1):null,branchId:id,order:i,kind:'message',
            get requestId(){requestIdReads++;return undefined;},
            message:{role:'user',get content(){reads[id]++;return content;},timestamp:i}};
        }),tools:{},current:null,running:false,liveToEntry:{}};
        return {address:{hostId:'panes',sessionId:id,epoch},snapshotSeq:seq,
          info:{id,cwd:'fixture',title:'Chat '+id,modified:1},effort:'off',effortLevels:[],transcript};
      }
      const a=snapshot('a'),b=snapshot('b');
      // Status selection may read the latest role/stopReason without rendering
      // any body. Measure body access itself, not access to the records array.
      interruptedSession(a);interruptedSession(b);
      check(reads.a===0&&reads.b===0,'metadata-only status selection must not count as body rendering');
      void a.transcript.records[0].message.content;
      check(reads.a===1,'the body-rendering probe must detect an actual body read');
      reads.a=reads.b=0;
      useStore.setState(s=>({
        initialized:true,page:'chat',active:'a',activePane:1,
        paneTree:{type:'split',axis:'columns',weights:[0.5,0.5],children:[{type:'pane',id:1},{type:'pane',id:2}]},
        panes:{1:{sessionId:'a'},2:{sessionId:'b'}},snapshots:{a,b},addresses:{a:a.address,b:b.address},sessions:{},
        bootstrap:{...s.bootstrap,generalCwd:'fixture'},settings:{...s.settings,language:'en'},
      }));flush();
      const dispose=render(()=><App/>,root);flush();
      const pane=id=>document.querySelector('[data-pane-id="'+id+'"]');
      await until(()=>pane(1)?.querySelector('textarea')&&pane(2)?.querySelector('textarea'),'both real chat editors must mount');
      await until(()=>staleReads>0,'old slash command read must be attempted');
      await wait();
      check(!useStore.getState().noticeHistory.some(n=>n.message.includes('STALE_SESSION_ADDRESS')),'retired slash reads must not show an error');
      const winbar=id=>pane(id).querySelector('.pane-winbar');
      check(winbar(1).textContent.includes('Chat a')&&winbar(2).textContent.includes('Chat b'),'each pane must show its own session title');
      for(const id of [1,2]){
        const bar=winbar(id),style=getComputedStyle(bar),rect=bar.getBoundingClientRect();
        check(style.backgroundColor==='rgba(0, 0, 0, 0)'&&style.opacity==='1'&&style.borderTopWidth==='0px','winbars must have a completely transparent background and no border, without fading their text');
        check(rect.height===26&&rect.top===pane(id).getBoundingClientRect().top,'winbars must occupy one compact line at the top of each pane');
        check(pane(id).querySelector('.pane-content').getBoundingClientRect().top===rect.bottom,'winbars must not overlap the conversation');
      }
      // This label is read only by App: count shell renders without production hooks.
      const translations=getTranslationDictionary(),toggleLabel=translations['Toggle sidebar'];
      let shellReads=0;
      Object.defineProperty(translations,'Toggle sidebar',{configurable:true,get(){shellReads++;return toggleLabel;}});
      const shell=document.querySelector('.app-shell');
      const originalAppearance=useStore.getState().appearance;
      const background=()=>getComputedStyle(shell).backgroundImage;
      const originalBackground=background();
      const opacity=node=>getComputedStyle(node).getPropertyValue('--window-opacity').trim();
      for(const alpha of [0,0.37,1]){
        useStore.setState({appearance:{
          ...originalAppearance,opacity:{...originalAppearance.opacity,[originalAppearance.backdrop]:alpha},
        }});flush();
        check(opacity(shell)===String(alpha)&&background()!==originalBackground,'opacity must update only the shell background');
        check(opacity(pane(1))==='0.85','window opacity must not inherit into the panes');
      }
      useStore.setState({appearance:originalAppearance});flush();await wait();
      check(background()===originalBackground&&shellReads===0,'opacity preview and rollback must not render the app shell');
      const editorA=pane(1).querySelector('textarea'),editorB=pane(2).querySelector('textarea');
      const threadA=pane(1).querySelector('.thread-scroll'),threadB=pane(2).querySelector('.thread-scroll');
      threadA.scrollTop=160;threadA.dispatchEvent(new Event('scroll'));threadB.scrollTop=260;threadB.dispatchEvent(new Event('scroll'));
      const topA=threadA.scrollTop,topB=threadB.scrollTop;
      check(topA>0&&topB>topA,'histories must scroll independently');
      reads.a=reads.b=0;
      useStore.setState({openMessage:'Unrelated startup progress'});flush();await wait();
      check(reads.a===0&&reads.b===0,'unrelated startup progress must not render ready chat transcripts: '+JSON.stringify(reads));
      const setText=(editor,text,isComposing=false)=>{
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(editor,text);
        editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:text,isComposing}));
      };
      editorA.focus();setText(editorA,'draft a');await wait();
      editorA.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));
      setText(editorA,'draft a 未確定',true);editorA.setSelectionRange(8,11);await wait();
      const caret=[editorA.selectionStart,editorA.selectionEnd];
      const publish=(id,seq,epoch=1)=>{useStore.setState(s=>({snapshots:{...s.snapshots,[id]:snapshot(id,seq,epoch)}}));flush();};
      reads.a=reads.b=shellReads=requestIdReads=0;
      for(let seq=2;seq<=7;seq++){
        publish('a',seq);await wait();
        check(pane(1).textContent.includes('update '+seq),'active pane must show its latest snapshot');
      }
      check(reads.a>0&&reads.b===0,'active updates must not render/read another chat transcript: '+JSON.stringify(reads));
      check(shellReads===0,'six active snapshot updates must not render the app shell: '+shellReads+' label reads');
      check(requestIdReads===0,'Chat, Composer and optimistic bubbles must not scan request IDs when no sends are pending: '+requestIdReads);
      check(editorA===pane(1).querySelector('textarea')&&editorA.value==='draft a 未確定'&&document.activeElement===editorA,'active publications must retain IME editor DOM, text and focus');
      check(editorA.selectionStart===caret[0]&&editorA.selectionEnd===caret[1],'active publications must preserve the composing caret');
      reads.a=reads.b=0;
      publish('b',2);await wait();
      check(shellReads===0,'background snapshot updates must not render the app shell');
      check(pane(2).textContent.includes('update 2')&&reads.b>0&&reads.a===0,'unfocused panes must keep updating without rendering the active transcript: '+JSON.stringify(reads));
      check(threadA.scrollTop===topA&&threadB.scrollTop===topB,'publications must retain independent reader positions');
      const beforeTitle=winbar(2).getBoundingClientRect();
      useStore.setState(s=>({snapshots:{...s.snapshots,b:{...s.snapshots.b,info:{...s.snapshots.b.info,title:'Background renamed'}}}}));flush();await wait();
      check(winbar(2).querySelector('.pane-winbar-title').textContent==='Background renamed'&&winbar(1).textContent.includes('Chat a'),'background metadata must update only its own winbar');
      check(winbar(2).getBoundingClientRect().height===beforeTitle.height&&threadA.scrollTop===topA&&threadB.scrollTop===topB,'title updates must not move the conversation');
      // Restore metadata so subsequent publish() calls measure token-only updates.
      publish('b',2);await wait();
      editorA.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'確定'}));
      setText(editorA,'draft a 確定');await wait();
      editorB.focus();setText(editorB,'draft b');await wait();
      check(useStore.getState().activePane===2,'focus must select the pane');
      check(pane(1).querySelector('textarea')===editorA&&editorA.value==='draft a 確定'&&pane(2).querySelector('textarea')===editorB,'focus changes must not remount either editor');
      reads.a=reads.b=shellReads=0;
      publish('b',3);await wait();
      check(pane(2).textContent.includes('update 3')&&reads.a===0&&reads.b>0,'the new active pane must also isolate its updates: '+JSON.stringify(reads));
      check(shellReads===0,'the newly active pane must not render the app shell for token updates');
      useStore.setState(s=>({snapshots:{...s.snapshots,b:{...s.snapshots.b,info:{...s.snapshots.b.info,title:'Renamed active chat',cwd:'changed-project',modified:2}}}}));flush();await wait();
      check(!document.querySelector('.window-titlebar').textContent.includes('Renamed active chat'),'session metadata must stay out of the window titlebar');
      check(winbar(2).querySelector('.pane-winbar-project').textContent==='changed-project'&&winbar(2).querySelector('.pane-winbar-title').textContent==='Renamed active chat','the active winbar must also follow title and project changes');
      check(shellReads===0&&pane(2).querySelector('textarea')===editorB&&editorB.value==='draft b'&&document.activeElement===editorB,'metadata changes must update the winbar without rendering the shell, remounting or blurring the editor');
      const divider=document.querySelector('.pane-preview-divider');
      divider.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true,cancelable:true}));await wait();
      check(pane(1).querySelector('textarea')===editorA&&pane(2).querySelector('textarea')===editorB&&editorB.value==='draft b'&&document.activeElement===editorB,'resizing must retain drafts, editors and focus');
      useStore.setState(s=>({paneTree:splitPane(s.paneTree,2,3,'rows'),panes:{...s.panes,3:{}}}));flush();await wait();
      check(pane(3)&&pane(1).querySelector('textarea')===editorA&&pane(2).querySelector('textarea')===editorB&&editorB.value==='draft b'&&document.activeElement===editorB,'splitting must retain existing chat and editor DOM, drafts and focus');
      publish('a',8,2);await wait();
      await until(()=>freshReads>0,'slash commands must be read again with the replacement address');
      check(pane(1).textContent.includes('update 8')&&pane(1).querySelector('textarea')!==editorA,'an epoch replacement must render the new owner, not stale memoized content');
      check(pane(2).querySelector('textarea')===editorB&&editorB.value==='draft b','replacing another chat must not remount the active editor');
      useStore.setState(s=>({
        opening:true,openingViewRevision:navigationRevision,openingTarget:{cwd:'fixture',id:'b'},
        openingAddress:s.snapshots.b.address,openMessage:'Preparing this runtime',
        snapshots:{...s.snapshots,b:{...s.snapshots.b,ready:false}},
      }));flush();await wait();
      check(pane(2).textContent.includes('Preparing this runtime'),'the owning startup preview must still show progress');
      const previewProgress=()=>pane(2).querySelector('.thread-scroll > .transcript > p[role="status"]')?.textContent??null;
      const otherPanes=[...document.querySelectorAll('.pane-view')].filter(node=>node!==pane(2));
      let otherChanges=0;
      const progressIsolation=new MutationObserver(records=>{otherChanges+=records.length;});
      for(const node of otherPanes)progressIsolation.observe(node,{subtree:true,childList:true,characterData:true});
      reads.a=reads.b=0;
      useStore.setState({openMessage:'Loading these extensions'});flush();await wait();
      otherChanges+=progressIsolation.takeRecords().length;progressIsolation.disconnect();
      const actualProgress=previewProgress();
      check(actualProgress==='Loading these extensions','owning startup status must display the latest progress: '+JSON.stringify({actualProgress,reads}));
      check(otherChanges===0&&otherPanes.every(node=>node.isConnected&&!node.textContent.includes('Loading these extensions')),'startup progress must not replace or change another pane DOM: '+JSON.stringify({otherChanges}));
      check(reads.a===0&&reads.b===0,'progress-only updates must not reread either transcript body: '+JSON.stringify(reads));
      failSlashRead=true;
      publish('a',9,3);
      await until(()=>useStore.getState().noticeHistory.some(n=>n.message.includes('Fixture command lookup failed')),'real command lookup failures must still be reported');
      dispose();
      Object.defineProperty(translations,'Toggle sidebar',{configurable:true,writable:true,value:toggleLabel});
      `,
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "new panes render immediately and only the first submit starts an SDK session",
  () =>
    runUiFixture(
      "lazy-chat-panes",
      `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    const {startOpeningChat}=await import(${fixtureImport(new URL("./rpc.ts", import.meta.url))});
    const {createPane,focusPane}=await import(${fixtureImport(new URL("./pane-state.ts", import.meta.url))});
    const {PaneWorkspace}=await import(${fixtureImport(new URL("./PaneWorkspace.tsx", import.meta.url))});
    const {WindowTitlebar}=await import(${fixtureImport(new URL("./WindowTitlebar.tsx", import.meta.url))});
    const {Composer}=await import(${fixtureImport(new URL("./Composer.tsx", import.meta.url))});
    const {drafts}=await import(${fixtureImport(new URL("./draft-store.ts", import.meta.url))});
    const {ChatLayout}=await import(${fixtureImport(new URL("./ChatLayout.tsx", import.meta.url))});
    const {openingDraftKey,queueOpeningSelection}=await import(${fixtureImport(new URL("./opening-sends.ts", import.meta.url))});
    const {selectStartingChats}=await import(${fixtureImport(new URL("./ui-selectors.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const calls=[],prompts=[],selections=[];
    const model={provider:'test',id:'default',name:'Default model'};
    const alternate={provider:'test',id:'alternate',name:'Alternate model'};
    window.__requests={
      runtimeState:async()=>({hostId:'lazy',sessions:[],pendingUI:[],drafts:[],statuses:[]}),
      heartbeatUI:async()=>({connected:true}),
      openSession:params=>new Promise((resolve,reject)=>calls.push({params,resolve,reject})),
      getOpenState:async()=>({state:'failed',message:'Fixture startup failure'}),
      listSessions:async()=>[],listSlashCommands:async()=>[],
      getRecovery:async()=>({hostId:'lazy',sendIntents:[],retainedDrafts:[]}),
      setModel:async params=>{selections.push(params.id);return {model:params.id==='alternate'?alternate:model,effort:'off',effortLevels:[]};},
      syncDraft:async params=>({applied:true,draft:{...params.content,revision:params.expectedRevision+1}}),
      prompt:async params=>{prompts.push(params);return {disposition:'started'};},
    };
    useStore.setState(s=>({initialized:true,page:'chat',active:undefined,
      activePane:1,paneTree:{type:'pane',id:1},panes:{1:{}},pendingOpens:{},snapshots:{},
      bootstrap:{...s.bootstrap,generalCwd:'fixture',models:[model,alternate]},
      settings:{...s.settings,language:'en'},
    }));flush();
    const renderChat=props=><ChatLayout composer={<Composer snapshot={props.snapshot}/>}>{null}</ChatLayout>;
    function Workspace(){const active=useStore(s=>s.active&&s.snapshots[s.active]);return <PaneWorkspace snapshot={active()||undefined} renderChat={renderChat}>{null}</PaneWorkspace>;}
    const root=document.getElementById('root');
    render(()=><><Workspace/><WindowTitlebar maximized={false} onAction={()=>{}} onSplit={createPane}/></>,root);flush();
    const pane=id=>document.querySelector('[data-pane-id="'+id+'"]');
    const closeButton=id=>pane(id).querySelector('.pane-close');
    check(pane(1).querySelector('.pane-new-chat'),'a single pane must offer a new-chat control');
    pane(1).querySelector('.pane-new-chat').click();flush();
    check(pane(1).querySelector('textarea')&&pane(1).textContent.includes('What shall we build?'),'new chat must render synchronously');
    const firstId=useStore.getState().panes[1].openId;
    const firstKey=openingDraftKey(useStore.getState().pendingOpens[firstId]);
    const editorA=pane(1).querySelector('textarea');
    const bar=document.querySelector('.window-titlebar');
    const barBounds=bar.getBoundingClientRect();
    window.dispatchEvent(new MouseEvent('mousemove',{clientX:barBounds.left+10,clientY:2}));
    await until(()=>bar.getBoundingClientRect().height===34,'Zen bar must reveal its split buttons');
    const [columns,rows]=bar.querySelectorAll('.window-pane-controls button');
    check(bar.querySelectorAll('button').length===5&&!bar.textContent.includes('Close pane'),'Zen bar must contain no pane-close control');
    check(!closeButton(1),'a single pane must not render a close control');
    const minimize=bar.querySelector('.window-controls:not(.window-pane-controls) button');
    const columnsRect=columns.getBoundingClientRect(),rowsRect=rows.getBoundingClientRect(),minimizeRect=minimize.getBoundingClientRect();
    check(columnsRect.right<rowsRect.left&&minimizeRect.left-rowsRect.right===12,'split buttons must sit left of minimize with a separate 12px gap');
    for(const button of [columns,rows,minimize]){
      const rect=button.getBoundingClientRect(),icon=button.querySelector('svg').getBoundingClientRect();
      check(rect.top===minimizeRect.top&&rect.height===minimizeRect.height,'split controls must align vertically with window controls');
      check(Math.abs((icon.left+icon.right)-(rect.left+rect.right))<1&&Math.abs((icon.top+icon.bottom)-(rect.top+rect.bottom))<1,'each control icon must be centered');
    }
    rows.click();flush();
    const secondId=useStore.getState().panes[2].openId;
    const secondKey=openingDraftKey(useStore.getState().pendingOpens[secondId]);
    check(firstId!==secondId&&firstKey!==secondKey,'same-project panes need independent draft identities');
    const editorB=pane(2).querySelector('textarea');
    check(editorB&&pane(1).querySelector('textarea')===editorA,'split must synchronously render the default page and retain the old editor');
    check(!document.querySelector('[aria-busy="true"]')&&!document.body.textContent.includes('Opening chat'),'local drafts must not claim to be loading');
    check(calls.length===0&&Object.keys(useStore.getState().snapshots).length===0&&selectStartingChats(useStore.getState(),'fixture','New chat').length===0,'opening and splitting must create no SDK calls or sidebar chats');
    const setText=(editor,text)=>{
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(editor,text);
      editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:text}));
    };
    editorA.focus();setText(editorA,'draft one');await wait();
    editorA.setSelectionRange(2,5);
    editorB.focus();setText(editorB,'draft two');await wait();
    queueOpeningSelection(secondId,{model:alternate,effort:'off',effortLevels:[]});flush();
    check(pane(2).textContent.includes('Alternate model')&&!pane(1).textContent.includes('Alternate model'),'model choice must belong to its pane');
    focusPane(1);flush();focusPane(2);flush();
    check(pane(1).querySelector('textarea')===editorA&&pane(2).querySelector('textarea')===editorB&&editorA.value==='draft one'&&editorB.value==='draft two','local editors and drafts survive focus changes');
    columns.click();flush();
    const third=useStore.getState().activePane;
    check(pane(third).querySelector('textarea')&&calls.length===0,'repeated splits must not wait for SDK startup');
    check(useStore.getState().paneTree.axis==='rows'&&useStore.getState().paneTree.children[1].axis==='columns','Zen buttons must split the focused pane along their own axes');
    for(const id of [1,2,third]){
      const button=closeButton(id),rect=button.getBoundingClientRect(),bounds=pane(id).getBoundingClientRect();
      check(!button.disabled&&Math.abs(bounds.right-rect.right-12)<1&&Math.abs(rect.top-bounds.top-36)<1,'each pane must retain its own top-right close control, separate from the text-only winbar');
      const newChat=pane(id).querySelector('.pane-new-chat'),newRect=newChat.getBoundingClientRect();
      check(newChat.querySelector('.lucide-square-pen'),'new chat must reuse the sidebar SquarePen icon');
      check(newRect.top===rect.top&&newRect.height===rect.height&&rect.left-newRect.right===4,'new chat must align immediately left of close without shifting it');
      check(document.elementFromPoint((newRect.left+newRect.right)/2,(newRect.top+newRect.bottom)/2)?.closest('.pane-new-chat')===newChat,'new-chat controls must remain clickable below the Zen bar');
      check(pane(id).querySelector('.pane-winbar-title').textContent==='New chat','unsent panes must also show a winbar');
      check(document.elementFromPoint((rect.left+rect.right)/2,(rect.top+rect.bottom)/2)?.closest('.pane-close')===button,'Zen bar must not cover pane-close controls');
    }
    focusPane(2);flush();editorB.focus();await wait();
    let stoleFocus=false;const stopTracking=useStore.subscribe(s=>{if(s.activePane!==2)stoleFocus=true;});
    {
      const button=closeButton(third);
      button.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
      button.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));
      button.click();
      flush();
    }
    stopTracking();
    check(!pane(third)&&pane(1).querySelector('textarea')===editorA&&pane(2).querySelector('textarea')===editorB,'each close button must remove its own pane, not the active pane');
    check(!stoleFocus&&document.activeElement===editorB,'closing an inactive pane must not steal editor focus even temporarily');
    check(calls.length===0,'closing an unsent pane must not start a session');
    pane(2).querySelector('form').requestSubmit();
    await until(()=>calls.length===1,'first submit must start one SDK open');
    startOpeningChat(secondId);
    check(calls.length===1,'duplicate startup must be ignored');
    setText(editorB,'newer typing');await wait();
    calls[0].reject(Error('startup failed'));
    await until(()=>useStore.getState().panes[2].openId!==secondId,'startup failure must restore the local editor');
    check(editorB===pane(2).querySelector('textarea')&&editorB.value==='draft two\\n\\nnewer typing','failure must preserve editor DOM and restore the unsent message before newer text');
    pane(2).querySelector('form').requestSubmit();
    await until(()=>calls.length===2,'explicit retry must start a fresh SDK open');
    check(calls[1].params.openId!==calls[0].params.openId,'retry must use a new SDK mutation identity');
    setText(editorB,'keep after send');await wait();
    editorA.focus();await wait();
    const snapshot={address:{hostId:'lazy',sessionId:'created',epoch:1},snapshotSeq:1,
      info:{id:'created',cwd:'fixture',title:'Created chat',modified:1},model:alternate,effort:'off',effortLevels:[],
      transcript:{history:{revision:'created'},records:[],tools:{},current:null,running:false,liveToEntry:{}},
    };
    calls[1].resolve(snapshot);
    await until(()=>prompts.length===1&&pane(2).querySelector('textarea')?.value==='keep after send','the first message and newer typing must transfer to the background session');
    check(prompts[0].text==='draft two\\n\\nnewer typing'&&selections.at(-1)==='alternate','captured message must follow its selected model');
    check(useStore.getState().activePane===1&&useStore.getState().active===undefined,'background startup must not steal focus: '+JSON.stringify({activePane:useStore.getState().activePane,active:useStore.getState().active,openId:useStore.getState().openId,firstId}));
    check(pane(1).querySelector('textarea')===editorA&&editorA.value==='draft one','another pane startup must not change the unsent editor');
    check(useStore.getState().panes[2].sessionId==='created','only the submitted pane is promoted to a real chat');
    useStore.setState(s=>({snapshots:{...s.snapshots,created:{...s.snapshots.created,transcript:{...s.snapshots.created.transcript,running:true}}}}));flush();
    const retained=useStore.getState().snapshots.created;
    useStore.setState(s=>({bootstrap:{...s.bootstrap,generalCwd:'another-project'}}));flush();
    pane(2).querySelector('.pane-new-chat').click();flush();await wait();
    const replacement=useStore.getState().panes[2].openId;
    check(useStore.getState().activePane===2&&useStore.getState().pendingOpens[replacement]?.cwd==='fixture','new chat must target its own pane and project even when inactive');
    check(pane(2).querySelector('textarea')?.value===''&&calls.length===2,'new chat must render an empty local editor without starting an SDK session');
    check(useStore.getState().snapshots.created===retained&&retained.transcript.running&&drafts.read(snapshot.address).content.text==='keep after send','new chat must retain the original running session and draft');
    check(pane(1).querySelector('textarea')===editorA&&editorA.value==='draft one','new chat must leave other panes and drafts unchanged');
    focusPane(2);flush();closeButton(2).click();flush();
    check(!pane(2)&&useStore.getState().activePane===1&&!closeButton(1),'closing a session pane must focus the remaining pane and remove its final close button');
    check(useStore.getState().snapshots.created===retained&&retained.transcript.running&&drafts.read(snapshot.address).content.text==='keep after send','closing a pane must retain its running session and draft');
    check(pane(1).querySelector('textarea')===editorA&&editorA.value==='draft one','closing another pane must preserve the remaining draft DOM');
    check(!useStore.getState().notices.some(notice=>notice.message.includes('Unmocked RPC')),'all production RPC paths must be covered');
    await wait();
  `,
      { realRpc: true },
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "focus ring follows rounded corners; collapsed sidebar toggle lives in the Zen bar",
  () =>
    runUiFixture(
      "thread-focus-ring",
      `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {App}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root');
    window.__requests={listSlashCommands:async()=>[]};
    const a={address:{hostId:'ring',sessionId:'a',epoch:1},snapshotSeq:1,
      info:{id:'a',cwd:'fixture',title:'Chat a',modified:1},effort:'off',effortLevels:[],
      transcript:{history:{revision:'a'},records:[],tools:{},current:null,running:false,liveToEntry:{}}};
    useStore.setState(s=>({
      initialized:true,page:'chat',active:'a',activePane:1,paneTree:{type:'pane',id:1},
      panes:{1:{sessionId:'a'}},snapshots:{a},addresses:{a:a.address},sessions:{},
      bootstrap:{...s.bootstrap,generalCwd:'fixture'},settings:{...s.settings,language:'en'},
    }));flush();
    render(()=><App/>,root);flush();
    await until(()=>document.querySelector('.thread-scroll'),'the conversation must mount');
    await wait();
    const thread=document.querySelector('.thread-scroll'),clip=document.querySelector('.main-clip');
    const t=thread.getBoundingClientRect(),c=clip.getBoundingClientRect();
    check(Math.abs(t.bottom-c.bottom)<1&&Math.abs(t.left-c.left)<1&&Math.abs(t.right-c.right)<1,'the conversation must reach the clipped corners');
    const radius=parseFloat(getComputedStyle(clip).borderBottomLeftRadius);
    // A point on the clip's corner curve, inside the 2px ring band.
    const d=(radius-1)*Math.SQRT1_2,corners=[[t.left+radius-d,t.bottom-radius+d],[t.right-radius+d,t.bottom-radius+d]];
    const before=await capturePixels();
    thread.focus();await wait();
    check(thread.matches(':focus-visible'),'keyboard-style focus must show the ring');
    const after=await capturePixels();
    const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    const toggle=()=>document.querySelector('[aria-controls="app-sidebar"]');
    thread.blur();toggle().click();flush();await pause(350);
    const bar=document.querySelector('.window-titlebar');
    check(bar.contains(toggle())&&!document.querySelector('.sidebar-toggle'),'a collapsed sidebar must move its toggle into the Zen bar');
    check(getComputedStyle(toggle()).visibility==='hidden','the collapsed toggle must stay hidden with the Zen bar');
    window.dispatchEvent(new MouseEvent('mousemove',{clientX:bar.getBoundingClientRect().left+100,clientY:2}));
    await until(()=>bar.getBoundingClientRect().height===34,'the Zen bar must reveal');await pause(350);
    const button=toggle().getBoundingClientRect(),minimize=bar.querySelector('[aria-label="Minimize"]').getBoundingClientRect();
    check(Math.abs(button.left-bar.getBoundingClientRect().left)<1&&button.top===minimize.top&&button.height===minimize.height,'the toggle must sit at the left end of the Zen bar, aligned with window controls');
    check(document.elementFromPoint((button.left+button.right)/2,(button.top+button.bottom)/2)?.closest('[aria-controls="app-sidebar"]')===toggle(),'the revealed toggle must be clickable');
    window.dispatchEvent(new Event('blur'));await pause(350);
    const winbar=document.querySelector('.pane-winbar').getBoundingClientRect();
    check(document.elementFromPoint(winbar.left+4,(winbar.top+winbar.bottom)/2)?.closest('.pane-winbar'),'with the Zen bar closed, nothing may cover the start of the pane winbar');
    window.dispatchEvent(new MouseEvent('mousemove',{clientX:bar.getBoundingClientRect().left+100,clientY:2}));
    await until(()=>bar.getBoundingClientRect().height===34,'the Zen bar must reveal again');
    toggle().click();flush();await wait();
    check(document.querySelector('.sidebar-toggle')===toggle()&&!bar.contains(toggle()),'reopening must return the toggle to the sidebar');
    // Leave the collapsed, revealed state for the fixture's final screenshot.
    toggle().click();flush();
    window.dispatchEvent(new MouseEvent('mousemove',{clientX:bar.getBoundingClientRect().left+100,clientY:2}));await pause(350);
    for(const [x,y] of corners)
      check(JSON.stringify(before(x,y))!==JSON.stringify(after(x,y)),'the ring must stay visible along the rounded corner at '+x+','+y);
  `,
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "sidebar pages cover the panes without rebuilding them",
  () =>
    runUiFixture(
      "page-switch-panes",
      `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {App}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {openChat}=await import(${fixtureImport(new URL("./rpc.ts", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root');
    window.__requests={listSlashCommands:async()=>[],statistics:async()=>new Promise(()=>{}),listInstalled:async()=>new Promise(()=>{}),searchPackages:async()=>new Promise(()=>{})};
    const snapshot=id=>({address:{hostId:'pages',sessionId:id,epoch:1},snapshotSeq:1,
      info:{id,cwd:'fixture',title:'Chat '+id,modified:1},effort:'off',effortLevels:[],
      transcript:{history:{revision:id},records:Array.from({length:60},(_,i)=>({id:id+i,entryId:id+i,parentId:null,branchId:id,order:i,kind:'message',
        message:{role:'user',content:'Question '+i+' '+'words '.repeat(30),timestamp:i}})),tools:{},current:null,running:false,liveToEntry:{}}});
    const a=snapshot('a'),b=snapshot('b');
    useStore.setState(s=>({
      initialized:true,page:'chat',active:'a',activePane:1,
      paneTree:{type:'split',axis:'columns',weights:[0.5,0.5],children:[{type:'pane',id:1},{type:'pane',id:2}]},
      panes:{1:{sessionId:'a'},2:{sessionId:'b'}},snapshots:{a,b},addresses:{a:a.address,b:b.address},sessions:{},
      bootstrap:{...s.bootstrap,generalCwd:'fixture'},settings:{...s.settings,language:'en'},
    }));flush();
    const dispose=render(()=><App/>,root);flush();
    const pane=id=>document.querySelector('[data-pane-id="'+id+'"]');
    await until(()=>pane(1)?.querySelector('textarea')&&pane(2)?.querySelector('textarea'),'both chats must mount');
    await wait();
    const editors=[1,2].map(id=>pane(id).querySelector('textarea')),threads=[1,2].map(id=>pane(id).querySelector('.thread-scroll'));
    threads[0].scrollTop=200;threads[1].scrollTop=500;await wait();
    const tops=threads.map(t=>t.scrollTop);
    check(tops[0]>0&&tops[1]>tops[0],'fixture histories must scroll');
    editors[0].focus();
    const pages=[['Settings','.settings-page'],['Providers: Not connected','.content-page'],['Extensions','.content-page'],['Statistics','.content-page']];
    const openPage=label=>{document.querySelector('.sidebar-footer button[aria-label="'+label+'"]').click();flush();};
    const backToChat=()=>{document.querySelector('.content-page .back-button').click();flush();};
    for(const [page,selector] of pages){
      openPage(page);await wait();
      const shown=document.querySelector(selector);
      check(shown,page+': the page must render');
      const r=shown.getBoundingClientRect();
      check(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.closest(selector)===shown,page+': the page must receive pointer input above the chats');
      const layer=pane(1).closest('.main-layer');
      check(layer.inert&&getComputedStyle(layer).visibility==='hidden',page+': covered chats must be hidden and inert');
      check(document.activeElement!==editors[0],page+': a covered composer must not keep focus');
      check(editors.every(e=>e.isConnected)&&threads.every(t=>t.isConnected),page+': opening a page must not unmount the chats');
      backToChat();await wait();
      check([1,2].every(id=>pane(id).querySelector('textarea')===editors[id-1]&&pane(id).querySelector('.thread-scroll')===threads[id-1]),page+': returning must reuse the same chat DOM');
      check(threads.every((t,i)=>Math.abs(t.scrollTop-tops[i])<=1),page+': returning must keep each scroll position');
      check(!pane(1).closest('.main-layer').inert&&getComputedStyle(pane(1).closest('.main-layer')).visibility==='visible',page+': returning must reveal the chats');
    }
    await openChat('work-project');
    await until(()=>pane(1).querySelector('textarea')&&pane(1).querySelector('textarea')!==editors[0],'new project editor must mount');
    const draft=pane(1).querySelector('textarea');
    const openId=useStore.getState().panes[1].openId;
    draft.focus();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(draft,'unfinished message');
    draft.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:'unfinished message'}));
    await wait();
    const checkDraft=()=>{
      check(useStore.getState().page==='chat','returning must reveal the chat');
      check(pane(1).querySelector('textarea')===draft&&draft.value==='unfinished message','returning must keep the same unsent editor and draft text');
      check(useStore.getState().panes[1].openId===openId&&pane(1).querySelector('.pane-winbar-project').textContent==='work-project','returning must keep the selected project');
      check(pane(2).querySelector('textarea')===editors[1],'returning must keep the other pane');
    };
    for(const [label] of pages){
      openPage(label);await wait();
      check(draft.isConnected,'covering a local draft must not unmount it');
      backToChat();await wait();
      checkDraft();
    }
    openPage('Settings');
    history.back();
    await until(()=>useStore.getState().page==='chat','history back must return to chat');
    await wait();checkDraft();
    history.forward();
    await until(()=>useStore.getState().page==='settings','history forward must reopen settings');
    await wait();
    history.back();
    await until(()=>useStore.getState().page==='chat','history back must return to the same chat again');
    await wait();checkDraft();
    dispose();
  `,
      { realRpc: true },
    ),
  60_000,
);
