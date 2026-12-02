import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { fauxAssistantMessage } from "@earendil-works/pi-ai";
import tailwindcss from "@tailwindcss/vite";
import { build as buildStyles } from "vite";
import { renderWorkerFixturePlugin } from "../../scripts/render-worker-fixture";
import { solidBunPlugin } from "../../scripts/solid-jsx";
import { syntaxFixture } from "../../scripts/syntax-fixture";
import { titlebarChatFixture } from "../../scripts/titlebar-chat-fixture";
import {
  fixtureBrowser,
  removeFixtureDirectory,
} from "../../scripts/ui-browser";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";
import markdownReferenceFixture from "./fixtures/browser-markdown-reference.json";

const edge =
  process.env.PIG_UI_BROWSER ??
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "settings keep the header and category navigation outside the scrolling content",
  () =>
    runUiFixture(
      "settings-scroll",
      `
      const {render}=await import("@solidjs/web");
      const {flush}=await import("solid-js");
      const {Settings}=await import(${fixtureImport(new URL("./Settings.tsx", import.meta.url))});
      const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      window.__requests={listFontFamilies:async()=>[],getPiData:async()=>({agentDir:'fixture',sessionDir:'fixture/sessions',modelsFile:'fixture/models.json',authState:'ok'})};
      useStore.setState(s=>({settingsCategory:'keyboard',settings:{...s.settings,language:'ja'}}));flush();
      const root=document.getElementById('root');
      const dispose=render(()=><Settings/>,root);
      window.__fixtureDispose=()=>{dispose();flush();};
      for(const [width,height] of [[1040,700],[360,600],[1040,300]])for(const scale of [1,1.25]){
        root.style.width=width+'px';root.style.height=height+'px';
        document.documentElement.style.setProperty('--font-scale',String(scale));
        useStore.setState({settingsCategory:'keyboard'});flush();await wait();
        const page=root.querySelector('.settings-page'),content=root.querySelector('.settings-content');
        const nav=root.querySelector('.settings-nav'),header=root.querySelector('.content-page-header');
        const navTop=nav.getBoundingClientRect().top,headerTop=header.getBoundingClientRect().top;
        const fixed=()=>page.scrollTop===0&&nav.getBoundingClientRect().top===navTop&&header.getBoundingClientRect().top===headerTop;
        check(page.scrollHeight<=page.clientHeight+1&&page.scrollWidth<=page.clientWidth+1,'settings fit the window without outer scrolling');
        check(content.clientHeight>0&&content.scrollHeight>content.clientHeight,'long settings scroll inside the content');
        const wheelArea=content.getBoundingClientRect();
        window.__fixtureInput={method:'Input.dispatchMouseEvent',params:{type:'mouseWheel',x:wheelArea.left+wheelArea.width/2,y:wheelArea.top+wheelArea.height/2,deltaX:0,deltaY:100}};
        await until(()=>!window.__fixtureInput,'wheel input is delivered');
        await until(()=>content.scrollTop>0,'wheel input scrolls the settings content');
        check(fixed(),'wheel input leaves the header and categories in place');
        content.scrollTop=content.scrollHeight;await wait();
        check(content.scrollTop>0&&fixed(),'scrolling the content does not move the header or categories');
        const last=content.querySelector('.settings-row:last-child');
        check(last.getBoundingClientRect().bottom<=content.getBoundingClientRect().bottom+1,'the final shortcut is reachable');
        await capturePixels();
        root.querySelector('#settings-category-general').click();flush();await wait();
        check(content.scrollTop===0&&fixed(),'changing categories starts at the top without moving navigation');
        root.querySelector('#settings-category-keyboard').click();flush();await wait();
        const target=content.querySelector('.settings-row:last-child');
        useStore.setState({settingsFocus:target.dataset.setting});flush();
        await until(()=>target.classList.contains('search-target'),'search reveals a shortcut below the fold');
        const box=target.getBoundingClientRect(),area=content.getBoundingClientRect();
        check(content.scrollTop>0&&box.top>=area.top-1&&box.bottom<=area.bottom+1&&fixed(),'search scrolls only the content to its target');
        const first=root.querySelector('#settings-category-general');
        first.focus();
        first.dispatchEvent(new KeyboardEvent('keydown',{key:'End',bubbles:true,cancelable:true}));flush();await wait();
        const selected=nav.querySelector('[aria-current="page"]'),selectedBox=selected.getBoundingClientRect(),navBox=nav.getBoundingClientRect();
        check(document.activeElement===selected&&selectedBox.left>=navBox.left-1&&selectedBox.right<=navBox.right+1&&selectedBox.top>=navBox.top-1&&selectedBox.bottom<=navBox.bottom+1,'keyboard navigation reveals the last category in narrow or short windows');
        check(fixed(),'keyboard navigation does not scroll the page');
      }
      `,
      { viewport: { width: 1100, height: 800 } },
    ),
  120_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "ChatRenderer tool stories show the shipped examples and states at narrow widths",
  () => {
    const imports = [
      "ApplyPatchRenderer",
      "AskUserRenderer",
      "CodexAgentRenderer",
      "PiLensRenderer",
      "SchedulePromptRenderer",
      "SubagentRenderer",
      "ToolBlock",
      "ToolGroup",
    ].map((name) =>
      fixtureImport(
        new URL(
          `../stories/chat-renderer/${name}.stories.tsx`,
          import.meta.url,
        ),
      ),
    );
    return runUiFixture(
      "chat-renderer-tool-stories",
      `
      const {render}=await import("@solidjs/web");
      const {createSignal,For,Show,flush}=await import("solid-js");
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      const modules=[${imports.map((path) => `await import(${path})`).join(",")}];
      ${fixtureHelpers}
      const host=document.getElementById('root');
      const [scene,setScene]=createSignal({kind:'empty',props:{storyIndex:-1}});
      window.__fixtureDispose=render(()=>
        <For each={modules}>{(storyModule,index)=>
          <Show when={scene().kind==='tool-story'&&scene().props.storyIndex===index()}>
            <storyModule.States.render/>
          </Show>
        }</For>,host);
      for(const [storyIndex,{States}] of modules.entries()){
        for(const width of [760,320]){
          host.style.width=width+'px';
          setScene({kind:'tool-story',props:{storyIndex}});flush();
          await wait();
          const label=States.name+'/'+width;
          const page=host.querySelector('.ds-specimen');
          check(page?.querySelector('header small')?.textContent==='ChatRenderer',label+': renderer specimen');
          check(page?.querySelector('h1')?.textContent===States.name,label+': component name');
          const example=page.querySelector('.ds-specimen-stage');
          const variants=page.querySelector('.ds-specimen-variants');
          const tool='.tool-row';
          check(example?.querySelector(tool)&&variants,label+': shipped example and state section');
          check(example.getBoundingClientRect().bottom<=variants.getBoundingClientRect().top,label+': example precedes the states');
          const cases=[...variants.querySelectorAll(':scope > figure')];
          check(cases.length>0&&cases.every(item=>item.querySelector(tool)&&item.querySelector('figcaption')?.textContent.trim()),label+': each state renders a labelled tool');
          check(host.scrollWidth<=host.clientWidth+1,label+': no page overflow');
        }
      }
      await capturePixels();
      `,
      { viewport: { width: 900, height: 800 } },
    );
  },
  120_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "compaction renders in the real chat, supports renderer overrides and respects reduced motion",
  () =>
    runUiFixture(
      "compaction",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,Show,flush}=await import("solid-js");
    const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    const {installChatRenderers}=await import(${fixtureImport(new URL("./chat-renderer-registry.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    useStore.setState(s=>({settings:{...s.settings,language:'ja'}}));flush();
    window.__requests={listSlashCommands:async()=>[]};
    const root=document.getElementById('root');
    const base={address:{hostId:'ui',sessionId:'compaction',epoch:1},snapshotSeq:1,info:{id:'compaction',cwd:'fixture',title:'Compaction',modified:1},effort:'off',effortLevels:[],ready:true,modelCatalog:[]};
    const user={id:'question',entryId:'question',parentId:null,branchId:'branch',order:0,kind:'message',message:{role:'user',content:'続きをお願いします',timestamp:1}};
    const transcript={records:[user],tools:{},history:{revision:'branch'},current:null,running:true,liveToEntry:{}};
    const [scene,setScene]=createSignal({kind:'empty',props:{snapshot:undefined}});
    window.__fixtureDispose=render(()=>
      <Show when={scene().kind==='chat'}>
        <div class="chat-shell" style={{height:'100vh'}}><Chat snapshot={scene().props.snapshot}/></div>
      </Show>,root);
    const showChat=async changes=>{
      setScene({kind:'chat',props:{snapshot:{...base,transcript:{...transcript,...changes}}}});
      flush();await wait();
    };
    for(const width of [760,320]){
      document.getElementById('root').style.width=width+'px';
      for(const running of [true,false]){
        await showChat({running,compaction:{reason:running?'threshold':'manual'}});
        const card=document.querySelector('.compaction-card[data-active]');
        check(card?.textContent.includes('コンテキストを圧縮中…'),'manual and automatic compaction must be visible');
        check(document.querySelector('.message.user .user-bubble')?.textContent.includes('続きをお願いします'),'the sent message must remain visible during compaction');
        check(!document.querySelector('.running'),'normal working text must not duplicate compaction');
        const css=getComputedStyle(card),alpha=Number(css.backgroundColor.match(/[\\d.]+(?=\\)$)/)?.[0]);
        check(css.opacity==='1'&&alpha>0&&alpha<1,'card must use a translucent background without whole-card opacity');
        check(card.scrollWidth===card.clientWidth,'narrow cards must not overflow');
        const icon=card.querySelector('svg'),heading=card.querySelector('strong');
        check(getComputedStyle(icon).flexShrink==='0'&&getComputedStyle(icon).width==='16px','icon stays aligned at narrow widths');
        check(getComputedStyle(icon).animationName==='transcript-notice-spin','only the active icon animates');
        check(getComputedStyle(heading).opacity==='1','text stays fully visible');
        await capturePixels();
      }
    }
    await showChat({});
    check(!document.querySelector('.compaction-card')&&document.querySelector('.running'),'normal work returns after compaction ends');
    const saved={id:'saved-compaction',entryId:'saved-compaction',parentId:'question',branchId:'branch',order:1,kind:'session-entry',entryType:'compaction',data:{summary:'## 引き継ぎ\\n\\n次にテストを実行する。',tokensBefore:42000}};
    await showChat({running:false,records:[user,saved]});
    const card=document.querySelector('.compaction-card');
    check(card?.textContent.includes('コンテキストを圧縮しました')&&card.textContent.includes('42,000'),'saved compaction must show completion and tokens before compaction');
    check(document.querySelectorAll('.message.user').length===1,'compaction must not remove or duplicate the sent message');
    check(!card.querySelector('.prose')&&!card.querySelector('details').open,'summary must be lazy and collapsed');
    card.querySelector('summary').click();
    await until(()=>card.querySelector('.prose')?.textContent.includes('次にテストを実行する。'),'summary must expand');
    check(card.querySelectorAll('svg').length===1&&!card.querySelector('svg').getAnimations().length,'completed card must not animate');
    const answer={...user,id:'answer',entryId:'answer',order:1,message:${JSON.stringify(fauxAssistantMessage("続きの応答"))}};
    await showChat({running:false,records:[user,answer,{...saved,order:2}]});
    check(document.querySelector('.compaction-card')&&!document.querySelector('.work-toggle'),'compaction alone must not turn a plain answer into folded work');
    const workAnswer={...answer,message:{...answer.message,content:[{type:'thinking',thinking:'Preparing an answer'},...answer.message.content]}};
    await showChat({running:false,records:[user,workAnswer,{...saved,order:2}]});
    check(document.querySelector('.compaction-card'),'compaction must remain outside folded work');
    document.getElementById('root').style.width='760px';
    await capturePixels();
    function CustomCompaction(props){
      return <div data-custom-compaction={props.data.active?'active':'saved'}><props.DefaultRenderer/></div>;
    }
    installChatRenderers([{id:'custom-compaction',kind:'compaction',component:CustomCompaction}]);flush();
    await showChat({compaction:{reason:'overflow'}});
    check(document.querySelector('[data-custom-compaction="active"] .compaction-card[data-active]'),'active compaction must use the shared renderer contract');
    await showChat({running:false,records:[user,saved]});
    check(document.querySelector('[data-custom-compaction="saved"] .compaction-card'),'saved compaction must use the same renderer contract');
    installChatRenderers([{id:'broken-compaction',kind:'compaction',component:()=>{throw Error('broken compaction renderer')}}]);flush();
    await wait();
    check(document.querySelector('.compaction-card')?.textContent.includes('コンテキストを圧縮しました'),'broken custom renderer must retain built-in compaction');
    installChatRenderers([]);flush();
    useStore.setState(s=>({settings:{...s.settings,language:'en'}}));flush();
    await showChat({compaction:{reason:'manual'}});
    check(document.querySelector('.compaction-card')?.textContent.includes('Compacting context…'),'compaction must follow the app language');
    window.__fixtureInput={method:'Emulation.setEmulatedMedia',params:{features:[{name:'prefers-reduced-motion',value:'reduce'}]}};
    await until(()=>!window.__fixtureInput,'emulate reduced motion');
    check(matchMedia('(prefers-reduced-motion: reduce)').matches&&getComputedStyle(document.querySelector('.compaction-heading svg')).animationName==='none','reduced motion must disable the active animation');
    await showChat({running:false,records:[user,saved]});
    document.querySelector('.compaction-card summary').click();await wait();
    `,
      { viewport: { width: 900, height: 800 } },
    ),
  60_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "running status keeps its turn spinner, translated label and extension overrides in Edge",
  () =>
    runUiFixture(
      "running-status",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,Show,flush}=await import("solid-js");
    const {RunningIndicator}=await import(${fixtureImport(new URL("./RunningIndicator.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root');
    useStore.setState(s=>({settings:{...s.settings,language:'ja'}}));flush();
    const [scene,setScene]=createSignal({kind:'empty',props:{}});
    window.__fixtureDispose=render(()=>
      <Show when={scene().kind==='running'}>
        <RunningIndicator turnKey="session/turn-1" symbol={scene().props.symbol} message={scene().props.message}/>
      </Show>,root);
    const showRunning=(props={})=>{setScene({kind:'running',props});flush();};
    showRunning();
    await wait();
    const line=document.querySelector('p.running[role="status"]');
    const spinner=()=>line.querySelector('[data-turn-spinner]');
    const label=()=>{
      const copy=line.cloneNode(true);
      copy.querySelectorAll('[aria-hidden="true"]').forEach(el=>el.remove());
      return copy.textContent.trim();
    };
    const initial=spinner();
    const variant=initial?.dataset.turnSpinner;
    const sameSpinner=()=>spinner()===initial && spinner()?.dataset.turnSpinner===variant;
    check(variant && initial.getAttribute('aria-hidden')==='true' && label()==='処理中…','decorative spinner with a localized status');
    const centerY=el=>{const r=el.getBoundingClientRect();return r.top+r.height/2;};
    check(Math.abs(centerY(initial)-centerY(line.lastElementChild))<1,'spinner and Japanese label share a vertical center');
    await new Promise(resolve=>setTimeout(resolve,2900));
    check(sameSpinner() && label()==='処理中…','turn spinner and default label stay stable while waiting');
    useStore.setState(s=>({settings:{...s.settings,language:'en'}}));flush();
    check(label()==='Working…' && sameSpinner(),'language change updates only the translated label');
    showRunning({message:'Shipping it'});
    check(label()==='Shipping it' && sameSpinner(),'extension message keeps the turn spinner');
    showRunning({symbol:'🐖',message:'Shipping it'});
    check(!spinner() && line.textContent.includes('🐖') && line.textContent.includes('Shipping it'),'extension symbol replaces the spinner');
    showRunning();
    window.__fixtureInput={method:'Emulation.setEmulatedMedia',params:{features:[{name:'prefers-reduced-motion',value:'reduce'}]}};
    await until(()=>!window.__fixtureInput && matchMedia('(prefers-reduced-motion: reduce)').matches,'emulate reduced motion');
    check(line.getAnimations({subtree:true}).every(a=>a.playState!=='running'),'reduced motion stops spinner animations');
    check(label()==='Working…','reduced motion retains the status label');
    setScene({kind:'empty',props:{}});flush();
  `,
    ),
  60_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "sidebar selection keeps the layout stable and older chats expand five at a time",
  () =>
    runUiFixture(
      "sidebar-selection",
      `
    const {render}=await import("@solidjs/web");
    const {flush}=await import("solid-js");
    const {SidebarSessions}=await import(${fixtureImport(new URL("./SidebarSessions.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const sessions=cwd=>Array.from({length:18},(_,index)=>({id:cwd+index,cwd,title:cwd+' chat '+index,modified:100-index}));
    useStore.setState(s=>({
      page:'chat',active:undefined,pendingOpens:{},snapshots:{},pendingUI:[],
      sessions:{general:sessions('general'),many:sessions('many'),next:sessions('next').slice(0,1)},
      bootstrap:{...s.bootstrap,generalCwd:'general',projects:['many','next'],desktop:{sessions:{many16:{pinned:true},many17:{pinned:true}}}},
      settings:{...s.settings,language:'en'},
    }));flush();
    const root=document.getElementById('root');
    window.__fixtureDispose=render(()=><aside class="sidebar" style={{width:'260px',height:'100vh'}}><SidebarSessions/></aside>,root);flush();
    await wait();
    const general=document.querySelector('.sidebar-section');
    check(!document.querySelector('.sidebar [title]'),'sidebar controls and project paths must not render native tooltips');
    const project=document.querySelectorAll('.project')[0];
    const following=document.querySelectorAll('.project')[1];
    const newChatButtons=[general.querySelector('.sidebar-section-heading button'),...document.querySelectorAll('.project-actions > button:first-child')];
    check(newChatButtons.length===3 && newChatButtons.every(button=>!button.hasAttribute('title') && button.getAttribute('aria-label')),'sidebar new chat buttons must keep accessible labels without native tooltips');
    const measure=()=>({general:general.querySelectorAll('.thread-row').length,project:project.querySelectorAll('.thread-row').length,height:project.getBoundingClientRect().height,nextTop:following.getBoundingClientRect().top});
    const baseline=measure();
    check(baseline.general===5&&baseline.project===7,'initial recent slots must exclude pinned rows');
    for(const active of ['many0','many4','many8','many16','general0','general11','many15']){
      useStore.setState({active});flush();await wait();
      check(JSON.stringify(measure())===JSON.stringify(baseline),'selection must not change row counts, list height or following project position: '+active);
      if(active)check(document.querySelector('.thread[aria-current="page"]'),'selected old and pinned chats must stay visible: '+active);
    }
    const more=project.querySelector('.more-chats');
    for(const count of [10,15,16]){
      check(more.getAttribute('aria-label')==='Show older chats','keep offering older chats until the last batch');
      more.click();await wait();
      const titles=[...project.querySelectorAll('.thread-title')].map(row=>row.textContent);
      const expected=[16,17,...Array.from({length:count-1},(_,i)=>i),15].map(i=>'many chat '+i);
      check(JSON.stringify(titles)===JSON.stringify(expected),'show older chats in order without duplicating the selected chat: '+count);
      check(general.querySelectorAll('.thread-row').length===5,'expansion must only affect the clicked list');
    }
    check(more.getAttribute('aria-label')==='Show fewer chats','offer collapse when no older chats remain');
    more.click();await wait();
    check(JSON.stringify(measure())===JSON.stringify(baseline),'collapsing must restore the fixed recent slots');
    const toggle=project.querySelector('.project-toggle'),settle=()=>new Promise(r=>setTimeout(r,300));
    toggle.click();await wait();
    const closing=measure();
    check(closing.project===7&&closing.height<baseline.height&&closing.nextTop<baseline.nextTop,'closing slides later projects up while rows stay mounted');
    await settle();
    check(measure().project===0&&project.querySelector('.sidebar-collapse').inert,'closed project unmounts its rows and is inert');
    toggle.click();await wait();
    const opening=measure();
    check(opening.project===7&&opening.nextTop<baseline.nextTop,'opening grows the list instead of jumping');
    await settle();
    check(JSON.stringify(measure())===JSON.stringify(baseline),'reopened project restores its height');
    const trigger=project.querySelector('.thread-more:not(:disabled)'),menu=document.getElementById(trigger.getAttribute('popovertarget'));
    trigger.click();await wait();
    check(menu.matches(':popover-open')&&getComputedStyle(menu).transform!=='none','menu opens with a scale from the trigger');
    await settle();
    check(getComputedStyle(menu).opacity==='1'&&getComputedStyle(menu).transform==='none','menu settles at full size');
    menu.hidePopover();await wait();
    check(getComputedStyle(menu).display!=='none'&&getComputedStyle(menu).pointerEvents==='none','closing menu fades without taking input');
    await settle();
    check(getComputedStyle(menu).display==='none','closed menu leaves the page');
  `,
    ),
  60_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "titlebar in Edge: snapped top edge and synchronized 120ms animation",
  async () => {
    await runUiFixture(
      "titlebar",
      `
      const {render}=await import("@solidjs/web");
      const {createSignal,Show,flush}=await import("solid-js");
      const {WindowTitlebar}=await import(${fixtureImport(new URL("./WindowTitlebar.tsx", import.meta.url))});
      const {MainViewport}=await import(${fixtureImport(new URL("./MainViewport.tsx", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const root=document.getElementById('root');
      const [scene,setScene]=createSignal({kind:'empty',props:{collapsed:false}});
      window.__fixtureDispose=render(()=>
        <Show when={scene().kind==='titlebar'}>
          <div class={'app-shell'+(scene().props.collapsed?' sidebar-collapsed':'')}>
            <aside class="sidebar"/>
            <MainViewport><div id="page">Content</div></MainViewport>
            <WindowTitlebar maximized={false} onAction={()=>{}}/>
          </div>
        </Show>,root);
      for(const collapsed of [false,true]){
        setScene({kind:'titlebar',props:{collapsed}});flush();
        await pause(350);
        const bar=document.querySelector('.window-titlebar'),clip=document.querySelector('.main-clip'),content=bar.firstElementChild,page=document.querySelector('#page');
        check(getComputedStyle(bar).transitionDuration.split(',')[0]==='0.12s','band animation must take 120ms');
        check(getComputedStyle(clip).transitionDuration==='0.12s','clipping animation must match the band');
        const before=page.getBoundingClientRect();
        const x=bar.getBoundingClientRect().left+100;
        window.dispatchEvent(new MouseEvent('mousemove',{clientX:x,clientY:2}));
        await pause(350);
        for(const y of [-1,0,-8,-24]){
          window.dispatchEvent(new MouseEvent('mousemove',{clientX:x,clientY:y}));
          document.documentElement.dispatchEvent(new MouseEvent('mouseleave',{clientX:x,clientY:y}));
          await pause(350);
          check(bar.dataset.expanded==='true' && bar.getBoundingClientRect().height===34,'top-edge mouseleave must not collapse the band');
        }
        window.dispatchEvent(new Event('blur'));
        await pause(75);
        const fading=getComputedStyle(content);
        check(fading.visibility==='visible' && Number(fading.opacity)>0 && Number(fading.opacity)<1,'closing content must fade rather than disappear');
        await pause(350);
        check(bar.getBoundingClientRect().height===0 && getComputedStyle(content).visibility==='hidden','band must finish closing');
        window.dispatchEvent(new MouseEvent('mousemove',{clientX:x,clientY:2}));await pause(350);
        document.documentElement.dispatchEvent(new MouseEvent('mouseleave',{clientX:x,clientY:-25}));await pause(700);
        check(bar.dataset.expanded==='false' && bar.getBoundingClientRect().height===0,'leaving beyond top tolerance must still close');
        const after=page.getBoundingClientRect();
        check(before.y===after.y && before.height===after.height,'animation must not shift or resize the page');
      }
      setScene({kind:'empty',props:{collapsed:false}});flush();
      `,
    );
    await runUiFixture(
      "titlebar-chat",
      `
      const {render}=await import("@solidjs/web");
      const {createSignal,Show,flush}=await import("solid-js");
      const {WindowTitlebar}=await import(${fixtureImport(new URL("./WindowTitlebar.tsx", import.meta.url))});
      const {MainViewport}=await import(${fixtureImport(new URL("./MainViewport.tsx", import.meta.url))});
      const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      const root=document.getElementById('root'),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const metrics=window.__fixtureMetrics={};
      const base={address:{hostId:'ui',sessionId:'chat',epoch:1},snapshotSeq:1,info:{id:'chat',cwd:'fixture',title:'Fixture',modified:1},effort:'off',effortLevels:[],ready:false};
      const transcript=records=>({records,tools:{},history:{revision:'branch'},current:null,running:false,liveToEntry:{}});
      const user=i=>({id:'r'+i,parentId:null,branchId:'branch',order:i,kind:'message',message:{role:'user',content:'Question '+i+' '+(i===5?'needle-search ':'')+'wrapping words '.repeat(20),timestamp:i}});
      const [scene,setScene]=createSignal({kind:'empty',props:{collapsed:false,snapshot:undefined}});
      window.__fixtureDispose=render(()=>
        <Show when={scene().kind==='titlebar-chat'}>
          <div class={'app-shell'+(scene().props.collapsed?' sidebar-collapsed':'')}>
            <aside class="sidebar"/>
            <MainViewport><Chat snapshot={scene().props.snapshot}/></MainViewport>
            <WindowTitlebar maximized={false} onAction={()=>{}}/>
          </div>
        </Show>,root);
      const showTitlebarChat=collapsed=>{
        setScene({kind:'titlebar-chat',props:{collapsed,snapshot:{...base,transcript:transcript(Array.from({length:40},(_,i)=>user(i)))}}});
      };
      ${titlebarChatFixture}
      check(metrics.titlebarClipping.length===6,'all sidebar/reader-position combinations must run');
      setScene({kind:'empty',props:{collapsed:false,snapshot:undefined}});flush();
      `,
      { viewport: { width: 1100, height: 800 } },
    );
  },
  60_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "composer attachments open the shared image viewer without modifying the draft or layout",
  () =>
    runUiFixture(
      "composer-image-preview",
      `
      const {render}=await import("@solidjs/web");
      const {createSignal,Show,flush}=await import("solid-js");
      const {Composer}=await import(${fixtureImport(new URL("./Composer.tsx", import.meta.url))});
      const {drafts}=await import(${fixtureImport(new URL("./draft-store.ts", import.meta.url))});
      const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      const root=document.getElementById('root');
      useStore.setState(s=>({settings:{...s.settings,language:'en'}}));flush();
      window.__requests={listSlashCommands:async()=>[],syncDraft:async()=>({})};
      const address={hostId:'images',sessionId:'images',epoch:1};
      const snapshot={address,snapshotSeq:1,info:{id:'images',cwd:'fixture',title:'Fixture',modified:1},effort:'off',effortLevels:[],ready:true,modelCatalog:[],transcript:{records:[],tools:{},history:{revision:'branch'},current:null,running:false,liveToEntry:{}}};
      const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
      const context=canvas.getContext('2d');
      const images=['red','blue'].map((color,index)=>{context.fillStyle=color;context.fillRect(0,0,160,90);return {id:'image-'+index,image:{type:'image',mimeType:'image/png',data:canvas.toDataURL('image/png').split(',')[1]}};});
      drafts.edit(address,content=>({...content,text:'Keep this draft',images}));flush();
      const [scene,setScene]=createSignal({kind:'composer',props:{snapshot}});
      window.__fixtureDispose=render(()=>
        <Show when={scene().kind==='composer'}>
          <div class="chat-shell" style={{height:'350px'}}><Composer snapshot={scene().props.snapshot}/></div>
        </Show>,root);flush();await wait();
      const click=async element=>{check(element,'missing click target');element.click();await wait();};
      let submissions=0;document.querySelector('form.composer').addEventListener('submit',()=>submissions++);
      const bounds=()=>JSON.stringify(['form.composer','.composer-attachment'].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return [r.x,r.y,r.width,r.height];}));
      const before=bounds();
      const previews=[...document.querySelectorAll('.composer-attachment .image-preview')];
      check(previews.length===2 && previews.every(preview=>preview.tagName==='BUTTON' && preview.type==='button' && preview.getAttribute('aria-label').startsWith('Open image')),'each attachment must have an accessible non-submit preview button');
      check(previews.every(preview=>preview.getBoundingClientRect().width===72 && preview.getBoundingClientRect().height===72),'preview hit areas must fill the existing 72px attachment slots');
      const attachedDraft=drafts.read(address);
      await click(previews[1]);
      let viewer=document.querySelector('.image-viewer');
      check(viewer?.open && !document.querySelector('form.composer .image-viewer'),'composer previews must use the shared top-layer viewer outside the form');
      check(viewer.querySelector('.image-viewer-zoom img').src===previews[1].querySelector('img').src && viewer.querySelector('output').textContent==='2 / 2','the clicked attachment must be the initial image');
      await click(viewer.querySelector('[aria-label="Previous image"]'));
      check(viewer.querySelector('.image-viewer-zoom img').src===previews[0].querySelector('img').src,'the viewer must navigate between attachments');
      await click(viewer.querySelector('.image-viewer-zoom'));
      check(viewer.querySelector('.image-viewer-zoom').getAttribute('aria-pressed')==='true','composer previews must support actual-size zoom');
      viewer.dispatchEvent(new Event('cancel',{cancelable:true}));await wait();
      check(!document.querySelector('.image-viewer') && document.activeElement===previews[1],'Escape must close the viewer and restore focus to the clicked thumbnail');
      check(bounds()===before && drafts.read(address)===attachedDraft && submissions===0,'previewing must not move the composer, modify or submit the draft');
      await click(document.querySelector('.composer-attachment-remove'));
      check(!document.querySelector('.image-viewer') && drafts.read(address).content.images.length===1,'removing an image must not open its preview');
      await click(document.querySelector('.composer-attachment .image-preview'));
      viewer=document.querySelector('.image-viewer');
      check(viewer?.open && !viewer.querySelector('.image-viewer-footer'),'the remaining attachment must open as a single image');
      await click(viewer.querySelector('[aria-label="Close image viewer"]'));
      check(!document.querySelector('.image-viewer') && drafts.read(address).content.text==='Keep this draft' && submissions===0,'closing the viewer must preserve the draft');
      setScene({kind:'empty',props:{snapshot:undefined}});flush();
      `,
    ),
  60_000,
);

test.skipIf(!existsSync(edge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "transcript in Edge: native scrolling, scrollbar geometry, history, attachments and streaming",
  async () => {
    if (!existsSync(edge))
      throw new Error(
        "Required UI browser is missing; set PIG_UI_BROWSER to Edge/Chromium.",
      );
    // Vite's root must be the long path: CI's tmpdir() is an 8.3 short name.
    const dir = await realpath(
      await mkdtemp(join(tmpdir(), "piris-transcript-ui-")),
    );
    let passed = false;
    try {
      const source = (name: string) =>
        JSON.stringify(fileURLToPath(new URL(name, import.meta.url)));
      const markdownSamples = [
        [
          "| A | B |",
          "| - | - |",
          "| 1 | 2 |",
          "",
          "[go][ref]",
          "",
          "[ref]: https://example.com",
          "",
          "\u0060\u0060\u0060ts",
          "const x=1",
          "\u0060\u0060\u0060",
          "",
          "$x^2$",
        ].join("\n"),
        "A &amp; B &copy; &NotEqualTilde;",
        "$x^2$\n\n$$ x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a} $$",
        "$\\notARealCommand{x}$",
        "<script>alert(1)</script>\n\n[bad](javascript:alert) [chat](pi://session/opaque-session-id)",
      ];
      if (markdownSamples.length !== 5)
        throw new Error("Expected all five original Markdown samples");
      const markdownReference = markdownReferenceFixture.html;
      if (
        !Array.isArray(markdownReference) ||
        markdownReference.length !== 5 ||
        markdownReference.some((html) => typeof html !== "string")
      )
        throw new Error(
          "Expected five independent browser Markdown HTML results",
        );
      const entry = join(dir, "fixture.tsx");
      await Bun.write(
        entry,
        `
      import {render} from "@solidjs/web";
      import {createEffect,createMemo,createSignal,For,Match,Show,Switch,flush} from "solid-js";
      import {Chat} from ${source("./App.tsx")};
      import {Composer} from ${source("./Composer.tsx")};
      import {ModelPicker} from ${source("./ModelPicker.tsx")};
      import {SessionList} from ${source("./SessionList.tsx")};
      import {Settings} from ${source("./Settings.tsx")};
      import {ProviderUsageView} from ${source("./ProviderUsageView.tsx")};
      import {usageFixtures,usageFixtureTime} from ${source("../stories/providers/usage-fixtures.ts")};
      import {defaultModelPreference} from ${source("./ui-mutations.ts")};
      import {accountSourceKey,accountModelKey} from ${source("../shared/account-models.ts")};
      import {OpeningComposer} from ${source("./ChatOpening.tsx")};
      import {MessageQueue} from ${source("./MessageQueue.tsx")};
      import {AnnotationPopover} from ${source("./AnnotationPopover.tsx")};
      import {AnnotationDrafts} from ${source("./AnnotationCards.tsx")};
      import {TooltipLayer} from ${source("./Tooltip.tsx")};
      import {rememberAnnotationRange} from ${source("./annotation-highlights.ts")};
      import {drafts} from ${source("./draft-store.ts")};
      import {addressKey,newerSnapshot} from ${source("./chat-snapshot.ts")};
      import {contentBase,encodeContentAppend} from ${source("../shared/content-append.ts")};
      import {expandSnapshotDelta} from ${source("../shared/snapshot-delta.ts")};
      import {ToolBlock,ToolGroup,ThinkingBlock} from ${source("./ToolBlock.tsx")};
      import {DisclosureScope} from ${source("./patterns/LazyDetails.tsx")};
      import {Markdown,BuiltinMarkdown} from ${source("./MessageContent.tsx")};
      import {CodeText,TerminalOutput} from ${source("./HighlightedCode.tsx")};
      import {SyntaxRangesContext} from ${source("./SyntaxText.tsx")};
      import {sizeEditor} from ${source("./ComposerEditor.tsx")};
      import {highlightCode} from ${source("./syntax-highlighting.ts")};
      import {prepareMarkdown} from ${source("./markdown-processing.ts")};
      import {syntaxWorker} from ${source("./syntax-worker-client.ts")};
      import {markdownWorker} from ${source("./markdown-worker-client.ts")};
      import {installChatRenderers} from ${source("./chat-renderer-registry.ts")};
      import {useStore} from ${source("./store.ts")};
      async function runTranscriptFixture(){
      ${syntaxFixture}
      const wait=()=>new Promise(resolve=>{const timer=setTimeout(resolve,100);requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve();}));});
      const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      const check=(value,message)=>{if(!value) throw new Error(message);};
      const comparableDOM=element=>{
        const children=[];
        for(const node of element.childNodes){
          if(node.nodeType===Node.COMMENT_NODE&&['','!$'].includes(node.nodeValue))continue;
          if(node.nodeType===Node.TEXT_NODE){
            if(!node.data||(['TABLE','THEAD','TBODY','TFOOT','TR'].includes(element.tagName)&&!node.data.trim()))continue;
            if(typeof children.at(-1)==='string')children[children.length-1]+=node.data;
            else children.push(node.data);
          }else if(node.nodeType===Node.ELEMENT_NODE)children.push(comparableDOM(node));
          else children.push([node.nodeType,node.nodeValue]);
        }
        // Official Lucide icons emit their meaningless React list keys on SVG children (accepted).
        return [element.localName,element.namespaceURI,[...element.attributes].filter(attribute=>attribute.name!=='_hk'&&!(attribute.name==='xmlns'&&attribute.value===element.namespaceURI)&&!(attribute.name==='key'&&element.namespaceURI==='http://www.w3.org/2000/svg'&&element.closest('svg.lucide')))
          .map(attribute=>[attribute.name,attribute.name==='style'?element.style.cssText:attribute.value]).sort(),children];
      };
      const until=async(predicate,message)=>{const end=performance.now()+3000;while(!predicate()){check(performance.now()<end,message);await wait();}};
      const markdownSamples=${JSON.stringify(markdownSamples)};
      const markdownReference=${JSON.stringify(markdownReference)};
      check(markdownSamples.length===5&&markdownReference.length===5,"all five independent Markdown samples must be supplied");
      const [scene,setScene]=createSignal({kind:"empty",props:{}});
      function TranscriptScene(){
        return <Switch>
          <Match when={scene().kind==="usage"}>
            <div style={{width:scene().props.width+"px"}}><ProviderUsageView entries={scene().props.entries} now={scene().props.now} display={scene().props.display}/></div>
          </Match>
          <Match when={scene().kind==="stored-chat"}>
            <Show when={scene().props.viewKey} keyed>{viewKey=><StoredChat id={scene().props.id}/>}</Show>
          </Match>
          <Match when={scene().kind==="session-list"}>
            <SessionList cwd={scene().props.cwd}/>
          </Match>
          <Match when={scene().kind==="markdown-table"}>
            <article class={scene().props.assistant?"message assistant":"message"} style={{width:scene().props.width+"px"}}>
              <div class="prose table-fixture"><Markdown text={scene().props.text}/></div>
            </article>
          </Match>
          <Match when={scene().kind==="markdown"}>
            <Markdown text={scene().props.text} streaming={scene().props.streaming}/>
          </Match>
          <Match when={scene().kind==="markdown-stability"}>
            <article class="message"><div class="prose markdown-stability" style={{width:"800px"}}><Markdown text={scene().props.text}/></div></article>
          </Match>
          <Match when={scene().kind==="scoped-tool"}>
            <DisclosureScope id={scene().props.scopeId} values={scene().props.values} reveal={scene().props.reveal}>
              <ToolBlock call={scene().props.tool.call} state={scene().props.tool.state} live={scene().props.tool.live} card={scene().props.tool.card}/>
            </DisclosureScope>
          </Match>
          <Match when={scene().kind==="terminal"}>
            <div class="tool-body"><pre class="tool-term-output"><TerminalOutput text={scene().props.text}/></pre></div>
          </Match>
          <Match when={scene().kind==="thinking"}>
            <ThinkingBlock text={scene().props.text} label={scene().props.label} active={scene().props.active}/>
          </Match>
          <Match when={scene().kind==="tool"}>
            <ToolBlock call={scene().props.call} state={scene().props.state} live={scene().props.live} card={scene().props.card}/>
          </Match>
          <Match when={scene().kind==="code"}>
            <CodeText text={scene().props.text} language={scene().props.language}/>
          </Match>
          <Match when={scene().kind==="highlight-direct"}>
            <pre><CodeText text={scene().props.text} language="ts"/></pre>
          </Match>
          <Match when={scene().kind==="highlight-markdown"}>
            <Markdown text={'~~~ts\\n'+scene().props.text+'\\n~~~'}/>
          </Match>
          <Match when={scene().kind==="highlight-write"}>
            <ToolBlock call={{id:"stream-write",name:"write",arguments:{path:"stream.ts",content:scene().props.text}}} live/>
          </Match>
          <Match when={scene().kind==="highlight-edit"}>
            <ToolBlock call={{id:"stream-edit",name:"edit",arguments:{path:"stream.ts"}}} state={{status:"done",result:{details:{diff:scene().props.text}}}} live={false}/>
          </Match>
          <Match when={scene().kind==="highlight-ansi"}>
            <ToolBlock call={{id:"stream-ansi",name:"bash",arguments:{command:"echo stream"}}} state={{status:"running",result:{content:[{type:"text",text:scene().props.text}]}}} live/>
          </Match>
          <Match when={scene().kind==="tool-group"}>
            <ToolGroup calls={scene().props.calls} tools={scene().props.tools} live={scene().props.live}/>
          </Match>
          <Match when={scene().kind==="scoped-group"}>
            <DisclosureScope id={scene().props.scopeId}>
              <ToolGroup calls={scene().props.calls} tools={scene().props.tools} live={scene().props.live}/>
            </DisclosureScope>
          </Match>
          <Match when={scene().kind==="composer-shell"}>
            <div class="chat-shell" style={{height:scene().props.height+"px"}}><Composer snapshot={scene().props.snapshot}/></div>
          </Match>
          <Match when={scene().kind==="composer"}>
            <Composer snapshot={scene().props.snapshot}/>
          </Match>
          <Match when={scene().kind==="opening-composer"}>
            <OpeningComposer preview={scene().props.preview}/>
          </Match>
          <Match when={scene().kind==="queue"}>
            <div style={{width:"340px"}}>
              <MessageQueue items={scene().props.items} steering={scene().props.steering}
                onEdit={id=>{if(scene().props.recordActions)queueActions.push("edit:"+id);}}
                onDelete={id=>{if(scene().props.recordActions)queueActions.push("delete:"+id);}}/>
            </div>
          </Match>
          <Match when={scene().kind==="model-picker"}>
            <div class={scene().props.layout==="narrow"?"pane-view":"chat-shell"} style={scene().props.layout==="narrow"
              ? {position:"absolute",overflow:"hidden",left:"200px",top:"0px",width:"330px",height:"500px"}
              : {height:"500px"}}>
              <div style={scene().props.layout==="narrow"
                ? {position:"absolute",right:"60px",bottom:"20px"}
                : {"margin-top":"auto","align-self":"flex-end"}}>
                <ModelPicker selection={scene().props.selection} onSelect={()=>{}}/>
              </div>
            </div>
          </Match>
          <Match when={scene().kind==="settings"}><Settings/></Match>
          <Match when={scene().kind==="annotation-editor"}><AnnotationFixture/></Match>
          <Match when={scene().kind==="annotation-drafts"}>
            <div class="composer" style={{width:"260px"}}><AnnotationDrafts annotations={scene().props.annotations} onRemove={()=>{}}/><textarea/></div>
          </Match>
          <Match when={scene().kind==="annotation-targets"}>
            <article class="message assistant">
              <div class="before-label"><Markdown text="Response content"/></div>
              <ThinkingBlock text="Reasoning content" label="Thinking" active={false}/>
              <ThinkingBlock text="" label="Thinking" active/>
              <ToolBlock call={{id:"annotation-shell",name:"bash",arguments:{command:"echo fixture"}}} state={{status:"done",result:{content:[{type:"text",text:"Execution result"}]}}} live={false}/>
              <ToolBlock call={scene().props.call} state={{status:"done"}} live={false}/>
              <ToolGroup calls={[scene().props.call]} tools={{}} live={false}/>
              <div class="after-label"><Markdown text="More response content"/></div>
              <div class="response-footer"><strong>Finished</strong><time>12:00</time></div>
              <button type="button">Show work</button>
            </article>
            <AnnotationPopover onAdd={()=>{}}/>
          </Match>
          <Match when={scene().kind==="tool-annotations"}>
            <Show when={String(scene().props.grouped)} keyed>{groupKey=><ToolAnnotationFixture grouped={scene().props.grouped}/>}</Show>
          </Match>
          <Match when={scene().kind==="card-swatches"}>
            <div><For each={scene().props.classes}>{name=><div class={name}>Card text</div>}</For></div>
          </Match>
          <Match when={scene().kind==="preview-contract"}>
            <Show when={scene().props.viewKey} keyed>{viewKey=>
              <article class="message assistant" style={{width:scene().props.width+"px"}}>
                <ToolBlock call={{id:"contract-shell",name:"bash",arguments:{command:"echo fixture"}}} state={{status:"done",result:{content:[{type:"text",text:scene().props.output}]}}} live={false}/>
                <ToolBlock call={{id:"contract-edit",name:"edit",arguments:{path:"file.ts"}}} state={{status:"done",result:{details:{diff:scene().props.output}}}} live={false}/>
              </article>
            }</Show>
          </Match>
          <Match when={scene().kind==="more-chats"}>
            <Show when={scene().props.viewKey} keyed>{viewKey=>
              <div class="project-threads" style={{width:scene().props.width+"px"}}><SessionList cwd={scene().props.cwd}/></div>
            }</Show>
          </Match>
          <Match when={scene().kind==="sidebar-footer"}>
            <aside class="sidebar" style={{height:"180px"}}><div class="project-list"/><div class="sidebar-footer"><button class="sidebar-icon">A</button><button class="sidebar-icon">B</button></div></aside>
          </Match>
          <Match when={scene().kind==="scrollbar-audit"}>
            <div class="scrollbar-audit" style={{width:scene().props.width+"px"}} innerHTML={scene().props.html}/>
          </Match>
          <Match when={scene().kind==="blank"}><div/></Match>
        </Switch>;
      }
      function EmptyRenderer(){return null;}
      const testHostDisposers=new Set();
      const disposeRoot=render(()=><TranscriptScene/>,document.getElementById("root"));
      window.__fixtureDispose=()=>{
        for(const dispose of testHostDisposers)dispose();
        testHostDisposers.clear();
        disposeRoot();flush();
      };
      const showScene=async(kind,props={})=>{
        setScene({kind,props});flush();await wait();
        check(!document.querySelector('#root [title]'),'chat UI must not render native title tooltips');
      };
      const metrics=window.__transcriptMetrics={wheels:[],loaded:[],stageTimes:[]};
      let currentStage='setup',stageStarted=performance.now();
      Object.defineProperty(metrics,'stage',{enumerable:true,get:()=>currentStage,set:next=>{
        metrics.stageTimes.push({stage:currentStage,ms:performance.now()-stageStarted});
        currentStage=next;stageStarted=performance.now();
      }});
      const click=async element=>{check(element,"missing click target");element.click();await wait();};
      const button=(parent,text)=>[...parent.querySelectorAll("button")].find(b=>b.textContent===text);
      const visible=element=>!!element?.checkVisibility({visibilityProperty:true});
      // Only CDP supplies wheel input; the fixture never assigns scrollTop to simulate it.
      async function wheel(element,deltaY){
        const rect=element.getBoundingClientRect();
        check(visible(element) && rect.height>0,"wheel target must be visible");
        const before=element.scrollTop;
        const expected=Math.max(0,Math.min(element.scrollHeight-element.clientHeight,before+deltaY));
        check(Math.abs(expected-before)>2,"wheel needs room to scroll");
        const row=element.matches(".thread-scroll")?[...element.querySelectorAll("[data-record-id]")].find(row=>row.getBoundingClientRect().bottom>rect.top+24):undefined;
        const rowTop=row?.getBoundingClientRect().top;
        let received;
        element.addEventListener("wheel",event=>{received=event;},{once:true,passive:true});
        const x=rect.left+(element.matches(".thread-scroll")?12:rect.width/2),y=(Math.max(0,rect.top)+Math.min(rect.bottom,innerHeight))/2;
        const hit=document.elementFromPoint(x,y);
        check(element.contains(hit),"wheel input must hit its scroll container: "+JSON.stringify({target:element.className,hit:hit?.outerHTML.slice(0,400),rect,x,y}));
        window.__transcriptWheel={type:"mouseMoved",x,y,buttons:0};
        await until(()=>!window.__transcriptWheel,"CDP did not move to the wheel target");
        window.__transcriptWheel={type:"mouseWheel",x,y,deltaX:0,deltaY};
        await until(()=>!window.__transcriptWheel,"CDP did not dispatch wheel input");
        await until(()=>Math.abs(element.scrollTop-before)>2,"native wheel did not move the scroll container: "+JSON.stringify({target:element.className,before,expected,rect,x,y,received:!!received}));
        let previous=element.scrollTop,stable=0;
        for(let frame=0;frame<120 && stable<4;frame++){await wait();const top=element.scrollTop;stable=Math.abs(top-previous)<0.5?stable+1:0;previous=top;}
        const after=element.scrollTop;
        const measurement={target:element.className,deltaY,before,after,expected,trusted:received?.isTrusted};
        metrics.wheels.push(measurement);
        check(stable===4 && received?.isTrusted && !received.defaultPrevented,"wheel must settle through the browser default action: "+JSON.stringify(measurement));
        check(Math.abs(after-expected)<=2,"wheel distance must match native scrolling: "+JSON.stringify(measurement));
        if(row) check(row.isConnected && Math.abs(row.getBoundingClientRect().top-rowTop+after-before)<=2,"record geometry must move with the native scroll position");
      }
      // Production usage dock: sidebar width, 8px framed bars, display preference, stale data and scrolling.
      for(const width of [240,210]){
        await showScene("usage",{width,entries:usageFixtures,now:usageFixtureTime});
        const card=document.querySelector('.provider-usage-card');
        const rows=[...card.querySelectorAll('.provider-usage-row')];
        check(card.getBoundingClientRect().width===width,'usage dock must follow available sidebar width');
        check(rows.every(row=>row.getBoundingClientRect().height>=22),'usage rows must remain compact');
        check([...card.querySelectorAll('.usage-meter')].every(b=>b.getBoundingClientRect().height===8),'usage bars must be 8px tall');
        check([...card.querySelectorAll('.provider-usage-percent')].every(p=>p.textContent.endsWith('%')&&Number.isFinite(parseFloat(p.textContent))),'usage rows must show only the bar and its percentage');
        check(!card.querySelector('.provider-usage-reset'),'usage reset time must stay out of the row text');
        check(!card.textContent.includes('NaN'),'unknown reset/duration must not be invented');
        await showScene("usage",{width,entries:usageFixtures,now:usageFixtureTime,display:"used"});
        check([...document.querySelectorAll('.provider-usage-row')].some(r=>r.getAttribute('aria-label').includes('88%')),'usage preference must change the reported percentage');
        const lots=Array.from({length:30},(_,i)=>({...usageFixtures[0],key:'usage-'+i,label:'Account '+i}));
        await showScene("usage",{width,entries:lots,now:usageFixtureTime});
        const list=document.querySelector('.provider-usage-list');
        check(list.scrollHeight>list.clientHeight,'many accounts must scroll inside the usage dock');
        list.scrollTop=list.scrollHeight;await wait();
        const last=list.lastElementChild.getBoundingClientRect();
        check(last.bottom<=list.getBoundingClientRect().bottom+1,'last usage account must be reachable');
      }
      const base={address:{hostId:"ui",sessionId:"chat",epoch:1},snapshotSeq:1,info:{id:"chat",cwd:"fixture",title:"Fixture",modified:1},effort:"off",effortLevels:[],ready:false};
      const record=(id,order,message)=>({id,parentId:null,branchId:"branch",order,kind:"message",message});
      const transcript=records=>({records,tools:{},history:{revision:"branch"},current:null,running:false,liveToEntry:{}});
      const user=i=>record("r"+i,i,{role:"user",content:"Question "+i+" "+(i===5?"needle-search ":"")+"wrapping words ".repeat(20),timestamp:i});
      const assistant=(id,order,content)=>record(id,order,{role:"assistant",content,api:"openai-responses",provider:"fixture",model:"fixture",usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}},stopReason:"stop",timestamp:order});
      function StoredChat(props){const snapshot=useStore(state=>state.snapshots[props.id]);return <Chat snapshot={snapshot()}/>;}
      const show=async snapshot=>{
        useStore.setState(state=>({snapshots:{...state.snapshots,[snapshot.info.id]:snapshot},settings:{...state.settings,language:"en"}}));flush();
        await showScene("stored-chat",{id:snapshot.info.id,viewKey:snapshot.info.id+":"+snapshot.address.epoch});
      };
      let snapshot;
      const beforeStatus=useStore.getState();
      const statusSnapshot={...base,ready:true,transcript:{...transcript([]),running:true}};
      useStore.setState({settings:{...beforeStatus.settings,language:'en'},sessions:{fixture:[base.info]},snapshots:{chat:statusSnapshot},pendingUI:[],pendingOpens:{},bootstrap:{...beforeStatus.bootstrap,desktop:{sessions:{}}}});flush();
      await showScene("session-list",{cwd:"fixture"});
      const statusRow=document.querySelector('.thread');
      const statusBounds=statusRow.getBoundingClientRect();
      check(!!statusRow.querySelector('.session-dot.running'),'running chat must start with a working dot');
      const checkFailedDot=()=>{
        const dot=statusRow.querySelector('.session-dot.failed');
        check(dot,'snapshot failure must replace the running dot');
        dot.style.color='var(--ds-error)';
        const style=getComputedStyle(dot);
        check(style.backgroundColor===style.color && style.animationName==='none','failed dot must use the error color without the running animation');
        check(dot.getAttribute('aria-label')==='Failed','failed dot must not claim to be unread');
        const bounds=statusRow.getBoundingClientRect();
        check(bounds.x===statusBounds.x && bounds.y===statusBounds.y && bounds.width===statusBounds.width && bounds.height===statusBounds.height,'failure must not move or resize the chat row');
      };
      useStore.setState({snapshots:{chat:{...statusSnapshot,failure:'WebSocket closed 1012'}}});flush();await wait();checkFailedDot();
      useStore.setState({snapshots:{chat:{...statusSnapshot,failure:'WebSocket closed 1012',transcript:transcript([])}},bootstrap:{...beforeStatus.bootstrap,desktop:{sessions:{chat:{completion:{id:'failed',outcome:'error'},readCompletionId:'failed'}}}}});flush();await wait();checkFailedDot();
      useStore.setState({snapshots:{chat:statusSnapshot}});flush();await wait();
      check(!!statusRow.querySelector('.session-dot.running'),'restarting the chat must restore the working dot');
      await showScene("empty");useStore.setState(beforeStatus,true);flush();
      // Real-chat titlebar geometry/retention checks run unchanged in the
      // dedicated titlebar fixture above, rather than consuming this deadline.
      metrics.stage="response-errors";
      const providerError='429 {"type":"error","error":{"type":"rate_limit_error","message":"Please try again later."},"request_id":"req_ui_error"}';
      const failedRecord=assistant("failed",1,[]);
      failedRecord.message.stopReason="error";failedRecord.message.errorMessage=providerError;
      await show({...base,failure:providerError,transcript:transcript([user(0),failedRecord])});
      const errorCard=document.querySelector(".response-error");
      check(document.querySelectorAll(".response-error").length===1,"model failure must not be duplicated as a session failure");
      check(errorCard.getAttribute("role")==="alert" && errorCard.textContent.includes("rate limit reached"),"model failure must explain why the response stopped");
      check(!errorCard.querySelector("pre") && !errorCard.textContent.includes("req_ui_error"),"raw provider JSON must be collapsed by default");
      await click(errorCard.querySelector("summary"));
      check(errorCard.querySelector("pre").textContent===providerError,"expanded error details must preserve the original error");
      await show({...base,failure:"Unexpected runtime failure",transcript:transcript([])});
      check(document.querySelectorAll(".response-error").length===1 && document.querySelector(".response-error").textContent.includes("an error occurred"),"standalone runtime failures must use the same renderer");
      metrics.responseSpacing=[];
      for(const changed of [false,true]){
        const firstAnswer=assistant("spacing-first",1,[{type:"text",text:"Previous response"}]);
        firstAnswer.message.provider="anthropic";firstAnswer.message.model="claude-opus-5-5";firstAnswer.message.usage.totalTokens=483000;
        const nextAnswer=assistant("spacing-next",3,[{type:"text",text:"Next response"}]);
        nextAnswer.message.provider=firstAnswer.message.provider;nextAnswer.message.model=firstAnswer.message.model;
        if(changed){nextAnswer.message.provider="openai-codex";nextAnswer.message.model="gpt-6.1-sol";}
        await show({...base,transcript:transcript([user(0),firstAnswer,user(2),nextAnswer])});
        const spacingThread=document.querySelector(".thread-scroll");
        for(const width of [900,360]){
          spacingThread.style.width=width+"px";await wait();
          const turn=document.querySelector('[data-record-id="spacing-first"]');
          const footer=turn.querySelector(".response-footer"),meta=footer.querySelector(".response-summary"),actions=footer.querySelector(".response-actions");
          const next=document.querySelector('[data-record-id="r2"]');
          const boundary=next.querySelector(changed?".model-divider":".user-bubble");
          if(changed){
            const labels=[...boundary.querySelectorAll('.model-divider-model')];
            check(labels.length===2&&labels.every(label=>label.querySelector('svg')),'model divider keeps both provider icons');
            check(labels[0].innerText.trim()==='claude-opus-5-5'&&labels[1].innerText.trim()==='gpt-6.1-sol','model divider shows model IDs without redundant provider prefixes');
            check(labels[0].getAttribute('aria-description')==='anthropic/claude-opus-5-5'&&labels[1].getAttribute('aria-description')==='openai-codex/gpt-6.1-sol','full model identities remain accessible without native tooltips');
          }
          const metaRect=meta.getBoundingClientRect(),actionsRect=actions.getBoundingClientRect();
          check(actionsRect.top>=metaRect.top-1 && actionsRect.bottom<=metaRect.bottom+3 && actionsRect.left>=metaRect.right-1,"response actions must share the summary row, not reserve a hidden row or overlap the summary");
          const gap=boundary.getBoundingClientRect().top-footer.getBoundingClientRect().bottom;
          check(Math.abs(gap-28)<=1,"response spacing must be a single 28px gap, including before a model divider: "+gap);
          if(changed) check(Math.abs(next.querySelector(".user-bubble").getBoundingClientRect().top-boundary.getBoundingClientRect().bottom-1.5*parseFloat(getComputedStyle(document.documentElement).fontSize))<=1,"model divider must retain its normal bottom spacing");
          const before=next.getBoundingClientRect().top,footerHeight=footer.getBoundingClientRect().height;
          // Measure focus styling, not the browser's native reveal of an offscreen button.
          actions.querySelector("button:not(:disabled)").focus({preventScroll:true});await wait();
          check(getComputedStyle(actions.querySelector("time")).opacity==="1" && next.getBoundingClientRect().top===before && footer.getBoundingClientRect().height===footerHeight,"revealing response actions must not shift the following turn: "+JSON.stringify({changed,width,before,after:next.getBoundingClientRect().top,footerHeight,afterHeight:footer.getBoundingClientRect().height,top:spacingThread.scrollTop,scrollHeight:spacingThread.scrollHeight,clientHeight:spacingThread.clientHeight}));
          document.activeElement.blur();
          metrics.responseSpacing.push({changed,width,gap,footerHeight});
        }
        spacingThread.style.removeProperty("width");
        if(changed){window.__scrollbarCapture=true;await until(()=>typeof window.__scrollbarCapture==="string","missing response spacing screenshot");window.__responseSpacingScreenshot=window.__scrollbarCapture;delete window.__scrollbarCapture;}
      }
      metrics.stage="markdown-tables";
      metrics.markdownTables=[];
      const tableText=[
        'Pushed commits to origin/main:',
        '',
        '| commit | 内容 |',
        '| --- | --- |',
        '| \u00601f80947\u0060 | \u0060common/\u0060 に SIMD を切り出し + ワークスペース化 (root \u0060Project.toml\u0060 / \u0060Manifest.toml\u0060 / \u0060README.md\u0060、SingleLLE・PhCR を \u0060using common\u0060 に) |',
        '| \u00604073682\u0060 | PhCR の基礎部分のみ: \u0060solve_cw.jl\u0060, \u0060solve_cw_mi.jl\u0060, \u0060main_cw_mi.jl\u0060, \u0060plot_cw_mi.jl\u0060, \u0060README.md\u0060 |',
        '| \u0060471770b\u0060 | \u0060DualPumpLLE/\u0060 |',
        '| \u00609606039\u0060 | \u0060SegmentedPhCR/\u0060 |',
      ].join('\\n');
      const tableScale=document.documentElement.style.getPropertyValue('--font-scale');
      for(const width of [280,740])for(const scale of [1,1.25]){
        document.documentElement.style.setProperty('--font-scale',String(scale));
        await showScene("markdown-table",{width,text:tableText,assistant:true});
        await until(()=>document.querySelector('.markdown-table-scroll td code'),'Markdown table must finish rendering');
        const host=document.querySelector('.table-fixture'),scroller=host.querySelector('.markdown-table-scroll'),table=scroller.querySelector('table');
        check(host.scrollWidth<=width && scroller.getBoundingClientRect().width<=width,'tables must not widen the conversation');
        check(scroller.scrollWidth<=scroller.clientWidth+1,'ordinary two-column tables must fit even in portrait layouts');
        for(const node of table.querySelectorAll('th,td code')){
          const range=document.createRange();range.selectNodeContents(node);
          const tops=[...range.getClientRects()].map(rect=>Math.round(rect.top));
          check(new Set(tops).size===1,'short headers and identifiers must stay on one line: '+node.textContent);
        }
        const cell=table.querySelector('td'),style=getComputedStyle(cell),header=getComputedStyle(table.querySelector('th'));
        check(style.borderRightWidth==='1px' && style.borderBottomWidth==='1px' && !['transparent','rgba(0, 0, 0, 0)'].includes(style.borderBottomColor),'row and column separators must be visible, not transparent default borders');
        check(header.backgroundColor!=='rgba(0, 0, 0, 0)' && getComputedStyle(table.rows[2]).backgroundColor!=='rgba(0, 0, 0, 0)','headers and alternate rows need translucent contrast');
        check(getComputedStyle(cell).verticalAlign==='top','wrapped descriptions must align with their identifier');
        if(width===280) check(table.rows[1].cells[1].getBoundingClientRect().height>2*parseFloat(style.lineHeight),'descriptions must wrap naturally instead of forcing horizontal scrolling');
        if(scale===1){window.__scrollbarCapture=true;await until(()=>typeof window.__scrollbarCapture==='string','missing table screenshot');window[width===280?'__portraitTableScreenshot':'__wideTableScreenshot']=window.__scrollbarCapture;delete window.__scrollbarCapture;}
        metrics.markdownTables.push({width,scale,height:table.getBoundingClientRect().height});
      }
      const wideTable=['| commit | path | result |','| --- | --- | --- |','| '+String.fromCharCode(96)+'a'.repeat(80)+String.fromCharCode(96)+' | src/output.ts | Last column |'].join('\\n');
      await showScene("markdown-table",{width:280,text:wideTable,assistant:false});
      await until(()=>document.querySelector('.markdown-table-scroll td')?.textContent==='a'.repeat(80),'wide table must finish rendering');
      const wideScroller=document.querySelector('.markdown-table-scroll');
      check(wideScroller.scrollWidth>wideScroller.clientWidth && document.querySelector('.table-fixture').scrollWidth<=280,'unbreakable wide tables must scroll inside their own frame');
      wideScroller.scrollLeft=wideScroller.scrollWidth;await wait();
      check(wideScroller.querySelector('tr:last-child td:last-child').getBoundingClientRect().right<=wideScroller.getBoundingClientRect().right,'last table column must remain reachable');
      if(tableScale)document.documentElement.style.setProperty('--font-scale',tableScale);else document.documentElement.style.removeProperty('--font-scale');
      await showScene("markdown",{text:'~~~javascript\\nconst fixed = 1;\\n~~~\\n\\nBefore'});
      await until(()=>document.querySelector("code"),"initial Markdown must finish through its worker");
      const streamingCode=document.querySelector(".syntax-token")?.closest("code")??document.querySelector("code");
      await showScene("markdown",{text:'~~~javascript\\nconst fixed = 1;\\n~~~\\n\\nAfter'});
      check(streamingCode===document.querySelector("code"),"streaming Markdown must preserve unchanged code DOM, not remount its highlighter");
      // Check the pending commit itself, before the worker can conceal a layout flash.
      metrics.retainedMarkdown=[];
      for(const initial of [
        '## **Stable** heading',
        '## Streaming list\\n\\n- **Stable** item',
        '## Streaming nested list\\n\\n- Parent\\n  - **Stable** item',
        '> **Stable** quote'
      ]){
        await showScene("markdown-stability",{text:initial});
        await until(()=>!document.querySelector('.markdown-pending-source'),"initial Markdown must finish before measuring pending geometry");
        const host=document.querySelector('.markdown-stability'),stable=host.querySelector('strong')??host.querySelector('h2');
        const height=host.getBoundingClientRect().height;
        const range=document.createRange();range.selectNodeContents(stable);
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        const selected=selection.toString();
        let latest;
        for(const suffix of [' appended',' appended again',' appended again finally']){
          latest=initial+suffix;
          setScene({kind:"markdown-stability",props:{text:latest}});flush();
          check(stable.isConnected && (host.querySelector('strong')??host.querySelector('h2'))===stable && selection.toString()===selected,'pending Markdown must keep formatted DOM and selection, including after paragraph separators: '+JSON.stringify({initial,suffix,connected:stable.isConnected,same:(host.querySelector('strong')??host.querySelector('h2'))===stable,selected,actual:selection.toString(),html:host.innerHTML}));
          check(!host.querySelector('.markdown-pending-source') && host.textContent.includes(suffix),'pending Markdown must append the latest text within its existing block');
          check(Math.abs(host.getBoundingClientRect().height-height)<0.01,'pending heading/list/quote text must not jump onto a temporary extra line');
        }
        selection.removeAllRanges();
        await prepareMarkdown(latest);await wait();
        check(host.textContent.includes('appended again finally'),'older worker results must not restore stale Markdown');
        check(Math.abs(host.getBoundingClientRect().height-height)<0.01 && stable.isConnected,'worker completion must retain Markdown geometry and unchanged formatting');
        metrics.retainedMarkdown.push({initial,height});
      }
      // Replay IPC clones: immutable saved tools must not rerender on every token.
      let toolRenders=0;
      function MeasuredTool(props){
        const data=createMemo(()=>[props.data.call,props.data.state,props.data.live,props.data.card],{
          equals:(previous,next)=>previous?.length===next.length&&previous.every((value,index)=>value===next[index]),
        });
        createEffect(data,()=>{toolRenders++;});
        return <props.DefaultRenderer/>;
      }
      installChatRenderers([{id:"perf-tools",kind:"tool",component:MeasuredTool}]);flush();
      const perfRecords=[user(0)],perfTools={};
      for(let i=0;i<40;i++){
        const call={type:"toolCall",id:"perf-call-"+i,name:i%2?"read":"bash",arguments:i%2?{path:"fixture.ts"}:{command:"echo fixture"}};
        const turn=assistant("perf-step-"+i,perfRecords.length,[call]);turn.entryId=turn.id;perfRecords.push(turn);
        const result=record("perf-result-"+i,perfRecords.length,{role:"toolResult",toolCallId:call.id,toolName:call.name,content:[{type:"text",text:"output line\\n".repeat(i===0?20:8)}],isError:false,timestamp:i});result.entryId=result.id;perfRecords.push(result);
        perfTools[call.id]={status:"done",result:{content:result.message.content}};
      }
      perfRecords.push(assistant("perf-live",perfRecords.length,[{type:"text",text:"Live ".repeat(50)}]));
      let perfSnapshot={...base,transcript:{...transcript(perfRecords),tools:perfTools,running:true,current:"perf-live"}};
      // The streaming answer folds the work; expand it to observe saved tools.
      await show(perfSnapshot);document.querySelector('.work-toggle')?.click();await pause(150);toolRenders=0;
      {
        const savedOutput=document.querySelector('.tool-term-output');
        check(savedOutput,'saved tool output must be expanded');
        savedOutput.scrollTop=24;
        const savedTop=savedOutput.scrollTop,savedRange=document.createRange();savedRange.selectNodeContents(savedOutput);
        const savedSelection=window.getSelection();savedSelection.removeAllRanges();savedSelection.addRange(savedRange);
        const selectedOutput=savedSelection.toString();
        check(savedTop>0 && selectedOutput===savedOutput.textContent,'saved output fixture must scroll and be completely selectable');
        const perfStarted=performance.now();
        for(let i=0;i<6;i++){
          const incoming=structuredClone(perfSnapshot);incoming.snapshotSeq++;
          incoming.transcript.records.at(-1).message.content[0].text+=" token";
          if(i>=3){
            const appended=assistant('perf-appended-'+i,incoming.transcript.records.length-1,[{type:'text',text:'Next saved step '+i}]);appended.entryId=appended.id;
            incoming.transcript.records.splice(-1,0,appended);
            incoming.transcript.records.forEach((record,index)=>{record.branchId=appended.id;record.order=index;});
          }
          const live=incoming.transcript.records.find(record=>record.id==="perf-live");
          const previousLive=perfSnapshot.transcript.records.find(record=>record.id==="perf-live");
          const encoded=encodeContentAppend(live.message.content,contentBase(previousLive.message.content));
          check(encoded,'streaming replay must use text appends, not full live bodies');
          const wire=structuredClone(incoming);
          wire.transcript.records.find(record=>record.id==="perf-live").message.content=encoded.content;
          const expanded=expandSnapshotDelta({type:"snapshotDelta",snapshot:wire,appends:{baseSeq:perfSnapshot.snapshotSeq,records:{"perf-live":encoded.appends},tools:{}}},perfSnapshot);
          check(expanded && expanded.transcript.records.find(record=>record.id==="perf-live").message.content[0].text===live.message.content[0].text,'browser append expansion must reproduce every source character');
          perfSnapshot=newerSnapshot(perfSnapshot,expanded);await show(perfSnapshot);
          check(toolRenders===0,'streaming and history appends must not rerender unchanged tools');
          check(savedOutput.isConnected && savedOutput===document.querySelector('.tool-term-output') && savedOutput.closest('details').open,'history append must preserve expanded tool DOM');
          check(savedOutput.scrollTop===savedTop && savedSelection.toString()===selectedOutput,'history append must preserve tool scrolling and native selection/copy text');
          check(perfSnapshot.transcript.records[1].branchId===incoming.transcript.records[1].branchId,'payload sharing must not suppress current branch metadata');
        }
        metrics.streamingReplay={savedTools:40,updates:6,unchangedToolRenders:toolRenders,historyAppends:3,ms:performance.now()-perfStarted};
        check(toolRenders===0,"IPC clones must not rerender unchanged saved tools: "+JSON.stringify(metrics.streamingReplay));
        savedSelection.removeAllRanges();
      }
      const groupedCalls=perfRecords.filter(record=>record.message?.role==="assistant").flatMap(record=>record.message.content).filter(block=>block.type==="toolCall" && block.name==="read");
      const groupedTurn=assistant("perf-group",1,groupedCalls);groupedTurn.entryId=groupedTurn.id;
      perfSnapshot={...perfSnapshot,transcript:{...perfSnapshot.transcript,records:[user(0),groupedTurn,...perfRecords.filter(record=>record.message?.role==="toolResult" && groupedCalls.some(call=>call.id===record.message.toolCallId)),perfRecords.at(-1)]}};
      await show(perfSnapshot);await click(document.querySelector(".work-toggle"));await click(document.querySelector(".tool-group > summary"));toolRenders=0;
      const groupClone=structuredClone(perfSnapshot);groupClone.snapshotSeq++;
      perfSnapshot=newerSnapshot(perfSnapshot,groupClone);await show(perfSnapshot);
      check(toolRenders===0,"an expanded exploration group must ignore unrelated cloned updates");
      const changedTool=structuredClone(perfSnapshot);changedTool.snapshotSeq++;changedTool.transcript.tools[groupedCalls[0].id].status="error";
      perfSnapshot=newerSnapshot(perfSnapshot,changedTool);await show(perfSnapshot);
      check(toolRenders===1 && document.querySelector(".tool-group-body .tool-row.error"),"group memoization must still update exactly the changed tool");
      metrics.streamingReplay.groupChangedToolRenders=toolRenders;
      installChatRenderers([]);flush();
      for(const count of [50,1000]){
        snapshot={...base,transcript:transcript(Array.from({length:count},(_,i)=>user(i)))};
        const started=performance.now();await show(snapshot);
        const mounted=document.querySelectorAll("[data-record-id]");
        metrics.loaded.push({count,mounted:mounted.length,ms:performance.now()-started});
        check(mounted.length===count && [...mounted].every(visible),"all loaded conversation rows must remain rendered");
        check(!document.querySelector(".text-range"),"loaded rows must not have presentation paging");
      }
      const sizingEditor=document.querySelector("textarea"),sizingText=sizingEditor.value;
      metrics.editorSizing=[];
      for(const lines of [1,20]){
        const timings=[];
        for(let i=0;i<12;i++){
          sizingEditor.value=("wrapped editor words ".repeat(8)+"\\n").repeat(lines)+i;
          const start=performance.now();sizeEditor(sizingEditor);timings.push(performance.now()-start);
        }
        timings.sort((a,b)=>a-b);
        metrics.editorSizing.push({loadedRows:1000,lines,p95Ms:timings[Math.floor(timings.length*0.95)],meanMs:timings.reduce((sum,value)=>sum+value,0)/timings.length});
      }
      sizingEditor.value=sizingText;sizeEditor(sizingEditor);await wait();
      metrics.workerInput=[];
      async function workerInputProbe(kind,start,worker){
        const host=document.createElement("div");host.className="chat-shell";host.style.cssText="position:fixed;left:0;top:0;width:700px;height:300px;z-index:10000";document.body.append(host);
        const probe={...base,address:{...base.address,sessionId:"worker-probe-"+kind},info:{...base.info,id:"worker-probe-"+kind}};
        let disposeProbe,timer;
        const releaseProbe=()=>{clearInterval(timer);disposeProbe?.();disposeProbe=undefined;host.remove();};
        testHostDisposers.add(releaseProbe);
        try{
          disposeProbe=render(()=><OpeningComposer preview={probe}/>,host);flush();await wait();
          const editor=host.querySelector("textarea");editor.focus({preventScroll:true});
          let finished=false,received=false,receivedBeforeCompletion=false,trusted=false,ticks=0;
          const posted=worker.stats().posted;
          const task=start().finally(()=>{finished=true;});
          await until(()=>worker.stats().posted>posted,"the real "+kind+" worker must start its task: "+JSON.stringify({stats:worker.stats(),errors:window.__fixtureWorkerErrors}));
          timer=setInterval(()=>ticks++,5);const begin=performance.now();
          editor.addEventListener("input",event=>{received=true;receivedBeforeCompletion=!finished;trusted=event.isTrusted;},{once:true});
          window.__transcriptInput={text:"worker probe"};
          await until(()=>received,"trusted input must be delivered while "+kind+" runs");const inputMs=performance.now()-begin;await task;
          check(receivedBeforeCompletion && trusted && ticks>0 && !worker.stats().failed,"input/heartbeat must run before the heavy worker completes: "+kind);
          metrics.workerInput.push({kind,inputBeforeCompletion:receivedBeforeCompletion,trusted,inputMs,ticks,worker:worker.stats()});
        }finally{testHostDisposers.delete(releaseProbe);releaseProbe();drafts.discard(probe.address,true);flush();await wait();}
      }
      await workerInputProbe("syntax",()=>highlightCode("export const value = <span data-test='fixture'>content</span>;\\n".repeat(1000),"tsx"),syntaxWorker);
      await workerInputProbe("markdown",()=>prepareMarkdown("$$ x^2 + y^2 = z^2 $$\\n\\n".repeat(250)),markdownWorker);
      let thread=document.querySelector(".thread-scroll");
      check(getComputedStyle(thread).overflowY==="auto" && getComputedStyle(thread).overflowAnchor==="auto","the real stylesheet must allow browser scrolling and anchoring");
      const bubble=document.querySelector(".user-bubble");
      check(getComputedStyle(bubble).whiteSpace==="pre-wrap" && parseFloat(getComputedStyle(bubble).borderRadius)>0,"user bubbles must retain their original formatting");
      const writes=[];
      const scrollTop=Object.getOwnPropertyDescriptor(Element.prototype,"scrollTop");
      Object.defineProperty(thread,"scrollTop",{configurable:true,get(){return scrollTop.get.call(this);},set(value){writes.push(value);scrollTop.set.call(this,value);}});
      check(!document.querySelector(".thread-scroll-to-bottom"),"jump button must be absent at the bottom");
      const threadHeight=thread.clientHeight,composerTop=document.querySelector(".composer-dock").getBoundingClientRect().top;
      await wheel(thread,-420);await wheel(thread,160);await wheel(thread,-200);await wheel(thread,120);
      const jump=document.querySelector(".thread-scroll-to-bottom");
      check(visible(jump) && jump.getAttribute("aria-label")==="Scroll to bottom" && !jump.hasAttribute("title"),"reading earlier messages must show an accessible jump button without a native tooltip");
      const jumpRect=jump.getBoundingClientRect(),shellRect=document.querySelector(".chat-shell").getBoundingClientRect();
      check(jumpRect.bottom<=composerTop && jumpRect.top>=shellRect.top && Math.abs(jumpRect.left+jumpRect.width/2-shellRect.left-shellRect.width/2)<=1,"jump button must float above the composer at the center of the chat");
      check(thread.clientHeight===threadHeight && document.querySelector(".composer-dock").getBoundingClientRect().top===composerTop,"showing the jump button must not shift the conversation or composer: "+JSON.stringify({threadHeight,afterHeight:thread.clientHeight,composerTop,afterTop:document.querySelector(".composer-dock").getBoundingClientRect().top,editor:document.querySelector("textarea").value,editorHeight:document.querySelector("textarea").getBoundingClientRect().height}));
      const jumpCanvas=document.createElement("canvas");jumpCanvas.width=jumpCanvas.height=1;
      const jumpContext=jumpCanvas.getContext("2d");jumpContext.fillStyle=getComputedStyle(jump).backgroundColor;jumpContext.fillRect(0,0,1,1);
      const jumpAlpha=jumpContext.getImageData(0,0,1,1).data[3];
      check(jumpAlpha>0 && jumpAlpha<255 && getComputedStyle(jump).opacity==="1","jump button must use a translucent surface without dimming its icon");
      window.__scrollbarCapture=true;await until(()=>typeof window.__scrollbarCapture==="string","missing jump button screenshot");window.__jumpButtonScreenshot=window.__scrollbarCapture;delete window.__scrollbarCapture;
      check(writes.length===0,"wheel input must not cause application scroll corrections");
      const reader=[...thread.querySelectorAll("[data-record-id]")].find(row=>row.getBoundingClientRect().top>=thread.getBoundingClientRect().top+24);
      const selected=reader.querySelector(".user-bubble");
      const selection=window.getSelection();const selectionRange=document.createRange();selectionRange.selectNodeContents(selected);selection.removeAllRanges();selection.addRange(selectionRange);
      const readingTop=thread.scrollTop,readingOffset=reader.getBoundingClientRect().top,readingHeight=thread.scrollHeight;
      snapshot={...snapshot,transcript:{...snapshot.transcript,records:[...snapshot.transcript.records,assistant("live",1000,[{type:"text",text:"Streaming starts"}])],current:"live",running:true}};await show(snapshot);
      snapshot={...snapshot,transcript:{...snapshot.transcript,records:[...snapshot.transcript.records.slice(0,-1),assistant("live",1000,[{type:"text",text:"**Streaming paragraph**\\n\\n".repeat(80)}])]}};await show(snapshot);await pause(150);await wait();
      await until(()=>document.querySelector('[data-record-id="live"] strong')?.textContent==="Streaming paragraph","rich streamed formatting must complete while reading earlier content");
      metrics.readingDrift=Math.abs(thread.scrollTop-readingTop);
      check(thread.scrollHeight>readingHeight+1000 && document.querySelector('[data-record-id="live"] .prose').textContent.includes("Streaming paragraph"),"streaming must actually grow the transcript below the reader");
      check(metrics.readingDrift<=2 && Math.abs(reader.getBoundingClientRect().top-readingOffset)<=2,"background append and streaming must leave the reader in place");
      check(selected.isConnected && selection.toString()===selected.textContent,"background updates must retain selected text and its DOM");selection.removeAllRanges();
      const first=thread.querySelector("[data-record-id]");first.style.minHeight=(first.getBoundingClientRect().height+128)+"px";await wait();await pause(100);
      metrics.nativeAnchorDrift=Math.abs(reader.getBoundingClientRect().top-readingOffset);
      check(metrics.nativeAnchorDrift<=2,"browser anchoring must handle late content growth above the reader");
      thread.style.width="700px";await wait();await pause(100);
      check(writes.length===0,"background content and resize observers must not write scrollTop while reading");
      await wheel(thread,-180);await wheel(thread,100);
      metrics.readerScrollWrites=writes.length;
      check(writes.length===0,"scrolling after layout changes must remain native");
      check(!document.querySelector(".transcript-search") && !document.querySelector('input[type="search"]'),"loaded-message search must not appear in a conversation");
      check(visible(document.querySelector(".thread-scroll-to-bottom")),"streaming and resizing must keep the jump button available while reading");
      const savedReadingTop=thread.scrollTop;
      await show({...base,address:{...base.address,sessionId:"short"},info:{...base.info,id:"short"},transcript:transcript([user(0)])});
      check(!document.querySelector(".thread-scroll-to-bottom"),"short conversations must not show a jump button");
      await show(snapshot);thread=document.querySelector(".thread-scroll");
      check(Math.abs(thread.scrollTop-savedReadingTop)<=2 && visible(document.querySelector(".thread-scroll-to-bottom")),"returning to an earlier reading position must restore the jump button");
      document.querySelector(".thread-scroll-to-bottom").focus();
      check(document.activeElement.matches(".thread-scroll-to-bottom"),"jump button must be keyboard focusable");
      await click(document.activeElement);
      check(thread.scrollHeight-thread.clientHeight-thread.scrollTop<=1 && !document.querySelector(".thread-scroll-to-bottom"),"clicking jump must reach the bottom and remove the button");
      snapshot={...snapshot,transcript:{...snapshot.transcript,records:[...snapshot.transcript.records,assistant("after-jump",1001,[{type:"text",text:"**New response after jump**\\n\\n".repeat(30)}])]}};await show(snapshot);
      await until(()=>document.querySelector('[data-record-id="after-jump"] strong')?.textContent==="New response after jump","rich formatting must complete after jumping to the bottom");
      await wait();
      check(thread.scrollHeight-thread.clientHeight-thread.scrollTop<=1 && !document.querySelector(".thread-scroll-to-bottom"),"jumping must resume automatic following through asynchronous formatting");
      metrics.asyncMarkdownFollowing=true;
      await wheel(thread,-200);
      check(visible(document.querySelector(".thread-scroll-to-bottom")),"scrolling away again must show the jump button");
      await wheel(thread,thread.scrollHeight);
      check(!document.querySelector(".thread-scroll-to-bottom"),"manually reaching the bottom must hide the jump button");
      const imageCanvas=document.createElement("canvas");imageCanvas.width=1000;imageCanvas.height=80;
      window.__requests={...window.__requests,attachmentPreview:async()=>imageCanvas.toDataURL("image/png")};
      const imagePath="C:/Users/me/attachments/"+"a".repeat(64)+".png";
      snapshot={...base,address:{...base.address,sessionId:"images"},info:{...base.info,id:"images"},transcript:transcript([record("image-user",0,{role:"user",content:"Attached image\\n\\n"+imagePath,timestamp:0})])};
      await show(snapshot);
      await until(()=>document.querySelector(".sent-attachments img")?.complete,"sent image must load");
      const image=document.querySelector(".sent-attachments .image-set");
      const imageBubble=document.querySelector(".user-bubble");
      check(Math.abs(image.getBoundingClientRect().right-imageBubble.getBoundingClientRect().right)<=2,"sent image must align with the right edge of its user bubble");
      check(image.getBoundingClientRect().bottom<=imageBubble.getBoundingClientRect().top,"sent image must remain above its user bubble");
      const preview=image.querySelector(".image-preview");
      await click(preview);
      let viewer=document.querySelector(".image-viewer");
      check(viewer?.open,"image preview must open a modal viewer");
      check(getComputedStyle(viewer).backgroundColor==="rgba(0, 0, 0, 0)","viewer surface must not hide the translucent backdrop");
      const backdropCanvas=document.createElement("canvas");backdropCanvas.width=backdropCanvas.height=1;
      const backdropContext=backdropCanvas.getContext("2d");backdropContext.fillStyle=getComputedStyle(viewer,"::backdrop").backgroundColor;backdropContext.fillRect(0,0,1,1);
      const backdropAlpha=backdropContext.getImageData(0,0,1,1).data[3];
      check(backdropAlpha>0 && backdropAlpha<255,"viewer backdrop must be translucent, not invisible or opaque");
      const zoom=viewer.querySelector(".image-viewer-zoom");
      await click(zoom.querySelector("img"));
      check(viewer.open && zoom.getAttribute("aria-pressed")==="true","clicking the image must zoom without closing");
      await click(zoom);
      check(viewer.open && zoom.getAttribute("aria-pressed")==="false","clicking the zoom control must fit the image without closing");
      for(const selector of [".image-viewer-viewport",".image-viewer-body",".image-viewer-header strong",".image-viewer"]){
        await click(document.querySelector(selector));
        check(!document.querySelector(".image-viewer"),"clicking outside the image must close the viewer: "+selector);
        check(document.activeElement===preview,"closing the viewer must restore focus to its preview");
        await click(preview);
      }
      viewer=document.querySelector(".image-viewer");
      viewer.dispatchEvent(new Event("cancel",{cancelable:true}));await wait();
      check(!document.querySelector(".image-viewer"),"Escape must still close the viewer");
      const historyRequests=[];
      let replyHistory;
      const historyGate=new Promise(resolve=>{replyHistory=resolve;});
      window.__getSessionHistory=async request=>{historyRequests.push(request);return historyGate;};
      snapshot={...base,address:{...base.address,sessionId:"history"},info:{...base.info,id:"history"},transcript:{...transcript(Array.from({length:150},(_,i)=>user(i+100))),history:{revision:"branch",before:"r100"}}};
      await show(snapshot);thread=document.querySelector(".thread-scroll");await wheel(thread,-thread.scrollHeight);await pause(100);
      await until(()=>historyRequests.length===1,'scrolling near the top must automatically request history');
      check(!document.querySelector('[data-record-id="r0"]')&&!button(document,"Load earlier messages"),'pending history must not require a load button');
      const historyReader=document.querySelector('[data-record-id="r100"]'),historyOffset=historyReader.getBoundingClientRect().top;
      replyHistory(transcript(Array.from({length:100},(_,i)=>user(i))));
      await until(()=>document.querySelectorAll("[data-record-id]").length===250,"automatic paging must prepend its returned rows");
      check(document.querySelector('[data-record-id="r100"]')===historyReader&&Math.abs(historyReader.getBoundingClientRect().top-historyOffset)<=2,'automatic history prepend must preserve the reader and its DOM');
      check(JSON.stringify(historyRequests)==='[{"hostId":"ui","sessionId":"history","epoch":1,"revision":"branch","before":"r100"}]',"history must use the active session and cursor");
      check(document.querySelector('[data-record-id="r0"]') && document.querySelector('[data-record-id="r249"]') && !button(document,"Load earlier messages") && !document.querySelector(".text-range"),"all fetched history must be available without another presentation page");
      metrics.historyRows=document.querySelectorAll("[data-record-id]").length;
      const values={};
      const diff=Array.from({length:10000},(_,i)=>"+"+i+" changed").join("\\n");
      const edit={scopeId:"edit",values,tool:{call:{id:"edit",name:"edit",arguments:{path:"file.ts"}},state:{status:"done",result:{details:{diff}}},live:false}};
      await showScene("scoped-tool",edit);
      check(document.querySelector("details").open && visible(document.querySelector(".tool-diff")),"edits must start expanded");
      metrics.diffSpans=document.querySelectorAll(".tool-diff > span").length;
      check(metrics.diffSpans===10000 && visible(document.querySelector(".tool-diff")) && !document.querySelector(".text-range"),"expanded diff must show every line in the original scrollable preview");
      const checkPreviewRows=element=>{
        const originalSize=parseFloat(getComputedStyle(element).fontSize);
        for(const scale of [1,1.25]){
          element.style.fontSize=originalSize*scale+"px";
          const style=getComputedStyle(element),padding=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom),border=parseFloat(style.borderTopWidth)+parseFloat(style.borderBottomWidth);
          const expected=8*parseFloat(style.lineHeight)+padding+border+parseFloat(style.getPropertyValue("--scrollbar-size"));
          check(Math.abs(parseFloat(style.maxHeight)-expected)<1,"file and shell previews must cap at eight lines plus padding and scrollbar space, at any font size");
        }
        element.style.removeProperty("font-size");
      };
      checkPreviewRows(document.querySelector(".tool-diff"));
      await wheel(document.querySelector(".tool-diff"),320);
      const diffTop=document.querySelector(".tool-diff").scrollTop;
      await click(document.querySelector("summary"));
      await until(()=>!document.querySelector(".tool-diff"),"the diff's closing motion must finish");
      check(!document.querySelector(".tool-diff"),"closing an unannotated diff must release its body");
      await click(document.querySelector("summary"));
      check(document.querySelector(".tool-diff").scrollTop===diffTop,"reopening a diff must restore its internal scroll position");
      await click(document.querySelector("summary"));
      await showScene("blank");await showScene("scoped-tool",edit);
      check(!visible(document.querySelector(".tool-diff")),"closing a diff must survive navigation");
      await click(document.querySelector("summary"));
      check(document.querySelector(".tool-diff").scrollTop===diffTop,"diff scroll coordinates must survive navigation without retaining its DOM");
      const plainLog=Array.from({length:10000},(_,i)=>"complete log line "+i).join("\\n");
      await showScene("terminal",{text:plainLog});
      const compactLog=document.querySelector(".tool-term-output");
      checkPreviewRows(compactLog);
      check(compactLog.scrollHeight>compactLog.clientHeight,"the production terminal owner must provide an inner scrollbar");
      check(compactLog.textContent===plainLog && compactLog.querySelectorAll("span").length===1,"large plain logs must retain every byte with compact native text DOM");
      const logRange=document.createRange();logRange.selectNodeContents(compactLog);getSelection().removeAllRanges();getSelection().addRange(logRange);
      check(getSelection().toString()===plainLog,"compacted terminal text must remain completely selectable/copyable");getSelection().removeAllRanges();
      compactLog.scrollTop=compactLog.scrollHeight;await wait();check(compactLog.scrollTop>0 && compactLog.textContent.endsWith("complete log line 9999"),"the last compacted log line must remain reachable");
      const logWalker=document.createTreeWalker(compactLog,NodeFilter.SHOW_TEXT);let logTail;
      while(logWalker.nextNode())logTail=logWalker.currentNode;
      const lastLogLine="complete log line 9999",tailRange=document.createRange();
      tailRange.setStart(logTail,logTail.data.length-lastLogLine.length);tailRange.setEnd(logTail,logTail.data.length);
      const tailBox=tailRange.getBoundingClientRect(),logBox=compactLog.getBoundingClientRect();
      check(tailRange.toString()===lastLogLine&&tailBox.top>=logBox.top+compactLog.clientTop&&tailBox.bottom<=logBox.top+compactLog.clientTop+compactLog.clientHeight&&tailBox.top>=0&&tailBox.bottom<=innerHeight,"the complete final log line must be visibly reachable inside the scroller and viewport");
      metrics.compactTerminal={lines:10000,spans:compactLog.querySelectorAll("span").length};
      await showScene("thinking",{text:"# actual thinking",label:"Thinking",active:false});
      check(document.querySelector("details").open && document.getElementById("root").textContent.includes("actual thinking"),"thinking content must remain visible while formatting");
      await until(()=>visible(document.querySelector("h1")),"thinking formatting must finish through its worker");
      check(document.querySelector("details").open && visible(document.querySelector("h1")),"thinking must start expanded with formatted content");
      await click(document.querySelector("summary"));
      await until(()=>!visible(document.querySelector("h1")),"the thinking block's closing motion must finish");
      check(!visible(document.querySelector("h1")),"thinking must still close manually");
      const output=Array.from({length:600},(_,i)=>"line "+i+" "+"original output ".repeat(4)+"end").join("\\n");
      await showScene("tool",{call:{id:"shell",name:"bash",arguments:{command:"echo fixture"}},state:{status:"done",result:{content:[{type:"text",text:output}]}},live:false});
      check(document.querySelector("details.tool-row.done .tool-verb") && !document.querySelector(".tool-peek") && !document.querySelector(".tool-term-time"),"completed shell must use the shared tool row with no time without a reported run time");
      check(document.querySelector("details.tool-row").open,"bash must start expanded");
      const shell=document.querySelector(".tool-body > .tool-term-output");
      check(shell.textContent===output && visible(shell) && !document.querySelector(".text-range"),"expanded shell must retain the complete output in its scrollable preview");
      checkPreviewRows(shell);
      await wheel(shell,240);
      const shellTop=shell.scrollTop;
      await click(document.querySelector(".tool-row > summary"));
      await until(()=>!document.querySelector(".tool-term-output"),"the shell's closing motion must finish");
      check(!document.querySelector(".tool-term-output"),"closing a shell must release its complete body");
      await click(document.querySelector(".tool-row > summary"));
      check(document.querySelector(".tool-term-output").textContent===output,"reopening a shell must restore its complete output");
      check(document.querySelector(".tool-term-output").scrollTop===shellTop,"reopening a shell must restore its internal scroll position");
      await showScene("tool",{call:{id:"timed",name:"bash",arguments:{command:"pnpm test"}},state:{status:"done",result:{content:[{type:"text",text:"ok"}],structuredContent:{exit_code:0,wall_time_seconds:2.1}}},live:false});
      check(document.querySelector(".tool-meta .tool-term-time")?.textContent==="2.1s","completed shell must show the run time the SDK reported");
      await showScene("tool",{call:{id:"failed",name:"bash",arguments:{command:"false"}},state:{status:"error",result:{content:[{type:"text",text:"boom\\nCommand exited with code 3"}]}},live:false});
      check(document.querySelector(".tool-row.error .tool-failed") && !document.querySelector(".tool-term-caret"),"failed shell must show the shared failure label without a caret");
      await showScene("tool",{call:{id:"live",name:"bash",arguments:{command:"sleep 9"}},state:{status:"running",result:{content:[{type:"text",text:"step 1"}]}},live:true});
      const liveOutput=document.querySelector(".tool-row.running .tool-term-output"),caret=liveOutput?.querySelector(".tool-term-caret");
      check(caret && liveOutput.textContent==="step 1","running shell must retain a block caret after the log");
      const reducedMotion=matchMedia("(prefers-reduced-motion: reduce)").matches;
      const animation=getComputedStyle(caret).animationName;
      check(animation===(reducedMotion?"none":"tool-term-caret"),"running caret animation must respect reduced motion: "+JSON.stringify({reducedMotion,animation}));
      // Output publications and live-to-saved commits must preserve the running caret.
      metrics.shellStatusContinuity=[];
      for(const name of ['bash','powershell']){
        const call={type:'toolCall',id:'status-'+name,name,arguments:{command:'echo progress'}};
        const liveId='live:'+call.id,savedId='saved:'+call.id;
        let statusSnapshot={...base,address:{...base.address,sessionId:call.id},info:{...base.info,id:call.id},transcript:{...transcript([assistant(liveId,1,[call])]),current:liveId,running:true,tools:{[call.id]:{status:'running'}}}};
        await show(statusSnapshot);
        const term=document.querySelector('details.tool-row');
        if(!term.open)await click(term.querySelector('summary'));
        const caret=term.querySelector('.tool-term-caret');
        const animations=[caret].map(node=>node.getAnimations({subtree:true})[0]);
        await Promise.all(animations.filter(Boolean).map(animation=>animation.ready));
        const starts=animations.map(animation=>animation?.startTime);
        for(let i=0;i<8;i++){
          const incoming=structuredClone(statusSnapshot);incoming.snapshotSeq++;
          if(i===4){
            incoming.transcript.records[0].id=savedId;incoming.transcript.records[0].entryId=savedId;
            incoming.transcript.liveToEntry[liveId]=savedId;incoming.transcript.current=null;
          }
          incoming.transcript.tools[call.id].result={content:[{type:'text',text:'progress '+i+'\\n'+'log line\\n'.repeat(i)}]};
          statusSnapshot=newerSnapshot(statusSnapshot,incoming);await show(statusSnapshot);await pause(40);
          check(caret===term.querySelector('.tool-term-caret') && term.isConnected,'output updates and live-to-saved commits must preserve the shell caret DOM');
          check(term.closest('[data-record-id]').dataset.recordId===(i<4?liveId:savedId),'preserving native identity must still publish the canonical saved record ID');
          for(const [index,node] of [caret].entries()){
            const current=node.getAnimations({subtree:true})[0];
            check(reducedMotion?!current:current===animations[index] && current.startTime===starts[index],'output updates must not restart shell status animations');
          }
          check(term.querySelector('.tool-term-output').textContent.startsWith('progress '+i),'status continuity must not suppress new output');
        }
        metrics.shellStatusContinuity.push({name,updates:8,committed:true});
      }
      const wideOutput=Array.from({length:80},(_,i)=>i+" "+"wide output ".repeat(150)).join("\\n");
      await showScene("scoped-tool",{scopeId:"multi-scroll",reveal:1,tool:{call:{id:"multi-scroll",name:"extension",arguments:{}},state:{status:"done"},live:false,card:{title:"Scroll positions",body:[{type:"code",text:wideOutput},{type:"code",text:wideOutput}]}}});
      let scrollPreviews=document.querySelectorAll(".tool-code");
      scrollPreviews[0].scrollTop=90;scrollPreviews[0].scrollLeft=120;
      scrollPreviews[1].scrollTop=180;scrollPreviews[1].scrollLeft=240;await wait();
      const previewPositions=[...scrollPreviews].map(pre=>({top:pre.scrollTop,left:pre.scrollLeft}));
      check(previewPositions.every(pos=>pos.top>0 && pos.left>0),"multi-output fixture must scroll both axes");
      await click(document.querySelector("summary"));
      await until(()=>!document.querySelector(".tool-code"),"the card's closing motion must finish");
      check(!document.querySelector(".tool-code"),"closed card bodies must still be released");
      await click(document.querySelector("summary"));
      scrollPreviews=document.querySelectorAll(".tool-code");
      check(JSON.stringify([...scrollPreviews].map(pre=>({top:pre.scrollTop,left:pre.scrollLeft})))===JSON.stringify(previewPositions),"each output must restore its own vertical and horizontal coordinates");
      const syntaxCode='const message = "<script>literal</script>";\\nconst count = 42;';
      await showScene("tool",{call:{id:"syntax-write",name:"write",arguments:{path:"file.ts",content:syntaxCode}},state:{status:"done"},live:false});
      check(document.querySelector("details").open && visible(document.querySelector(".tool-code")),"writes must start expanded");
      checkPreviewRows(document.querySelector(".tool-code"));
      await until(()=>document.querySelector(".tool-code .syntax-source")&&syntaxReady(),"file writes must eventually highlight");
      check(document.querySelector(".tool-code").textContent===syntaxCode && !document.querySelector(".tool-code script"),"syntax tokens must preserve literal copied code, never HTML");
      const syntaxDiff='-1 /*\\n-2 old comment\\n-3 */\\n+1 const count = 42;\\n 4 const same = true;';
      await showScene("tool",{call:{id:"syntax-edit",name:"edit",arguments:{path:"file.ts"}},state:{status:"done",result:{details:{diff:syntaxDiff}}},live:false});
      await until(()=>document.querySelector(".tool-diff .add .syntax-source") && document.querySelector(".tool-diff .del .syntax-source")&&syntaxReady(),"both sides of edits must highlight");
      const syntaxLines=[...document.querySelectorAll(".tool-diff > span")];
      check(document.querySelector(".tool-diff").textContent===syntaxDiff && syntaxLines.length===5,"diff prefixes, line breaks and code must remain copyable");
      check(Math.abs(syntaxLines[1].getBoundingClientRect().top-syntaxLines[0].getBoundingClientRect().top-parseFloat(getComputedStyle(syntaxLines[0]).lineHeight))<2,"diff token spans must not add blank display lines");
      check(getComputedStyle(document.querySelector(".tool-diff .add")).backgroundColor!=="rgba(0, 0, 0, 0)","syntax colors must retain the addition background");
      const ansiOutput='\\u001b[1;32mPASS\\ncontinued\\u001b[0m plain\\n\\u001b]8;;https://example.com\\u0007link\\u001b]8;;\\u0007';
      await showScene("tool",{call:{id:"syntax-ansi",name:"bash",arguments:{command:"echo fixture"}},state:{status:"done",result:{content:[{type:"text",text:ansiOutput}]}},live:false});
      await until(()=>document.querySelector(".tool-term-output .syntax-token"),"shell ANSI output must eventually use colored tokens");
      check(document.querySelector(".tool-term-output").textContent==='PASS\\ncontinued plain\\nlink' && !document.querySelector(".tool-term-output a"),"ANSI controls must not leak into shell text or create links");
      await showScene("code",{text:"old source",language:"python"});
      await showScene("code",{text:"print(42)",language:"python"});
      await until(()=>syntaxReady(),"a changed source must eventually highlight");
      check(document.getElementById("root").textContent==="print(42)","an older asynchronous highlight must not overwrite new source");
      await showScene("code",{text:"plain replacement",language:"unknown"});
      check(document.getElementById("root").textContent==="plain replacement" && syntaxPainted(document.getElementById("root"),0,17).every(value=>!value),"changing to an unsupported language must immediately discard old tokens");
      // Inspect the synchronous commit, before asynchronous tokenization can hide a flash.
      async function verifyRetainedHighlight(kind,selector,initial,plain=text=>text){
        await showScene(kind,{text:initial});
        await until(()=>{const part=document.querySelector(selector+" .syntax-token,"+selector+" .syntax-text");return part&&syntaxPainted(part,0,1).every(Boolean)&&syntaxPainted(part,0,1).length;},"streaming fixture must initially highlight");
        const host=document.querySelector(selector),token=host.querySelector(".syntax-token,.syntax-text"),color=syntaxStyle(token.firstChild,0).color;
        const range=document.createRange();range.selectNodeContents(token);
        const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
        const selected=selection.toString();
        let latest;
        for(const suffix of [" = 78431;"," = 78432;"," = 78433;"]){
          latest=initial+suffix;
          setScene({kind,props:{text:latest}});flush();
          check(document.querySelector(selector)===host && host.querySelector(".syntax-token,.syntax-text")===token && syntaxStyle(token.firstChild,0).color===color,"pending highlighting must preserve unchanged colored DOM: "+selector);
          check(host.textContent===plain(latest),"pending highlighting must show only the latest source: "+selector);
          check(selection.toString()===selected && token.isConnected,"streaming must retain selection in unchanged tokens: "+selector);
          check(syntaxPainted(host,host.textContent.length-suffix.length,host.textContent.length).every(value=>!value),"new text must remain plain until its matching tokens arrive: "+selector);
        }
        selection.removeAllRanges();
        await until(()=>{const painted=syntaxPainted(host,host.textContent.lastIndexOf(" = 78433;"),host.textContent.length);return painted.length&&painted.every(Boolean);},"latest streaming source must eventually highlight: "+selector);
        check(host.textContent===plain(latest),"stale async results must never restore old source: "+selector);
      }
      await verifyRetainedHighlight("highlight-direct","pre","const stableDirect = 1;\\nconst growingDirect");
      await verifyRetainedHighlight("highlight-markdown","pre code","const stableMarkdown = 1;\\nconst growingMarkdown",text=>text+"\\n");
      await verifyRetainedHighlight("highlight-write",".tool-code","const stableWrite = 1;\\nconst growingWrite");
      await verifyRetainedHighlight("highlight-edit",".tool-diff","-1 const oldDiff = 1;\\n+1 const stableDiff = 1;\\n+2 const growingDiff");
      await verifyRetainedHighlight("highlight-ansi",".tool-term-output","\\u001b[32mStable ANSI\\ngrowing ANSI",text=>text.replace("\\u001b[32m",""));
      metrics.syntaxHighlighting=true;
      metrics.retainedHighlighting=true;
      const calls=Array.from({length:500},(_,i)=>({id:"call"+i,name:"read",arguments:{path:"file"+i}}));
      await showScene("tool-group",{calls,tools:{},live:false});
      check(!document.querySelector(".tool-group-body"),"collapsed exploration groups must not mount child tools");
      await click(document.querySelector("summary"));
      metrics.groupCalls=document.querySelectorAll(".tool-group-body > details").length;
      check(metrics.groupCalls===500 && !document.querySelector(".text-range") && document.querySelector('.tool-target[aria-description="file499"]'),"expanded exploration group must keep every original tool row without paging or wrappers");
      await click(document.querySelector('.tool-group-body > details > summary'));
      check(document.querySelector('.tool-group-body > details').open,"child tool must open");
      await click(document.querySelector('.tool-group > summary'));
      await until(()=>!document.querySelector('.tool-group-body'),"the group's closing motion must finish");
      check(!document.querySelector('.tool-group-body'),"closing a group must unmount its child tools");
      await click(document.querySelector('.tool-group > summary'));
      check(document.querySelector('.tool-group-body > details').open,"reopening a group must preserve child expansion");
      await showScene("tool-group",{calls:calls.slice(0,2),tools:{},live:false});
      check(document.querySelectorAll(".tool-group-body > details").length===2,"a reconciled shorter group must show all remaining calls");
      const nestedCall={id:"nested-scroll",name:"read",arguments:{path:"file.txt"}};
      await showScene("scoped-group",{scopeId:"nested-scroll",calls:[nestedCall],tools:{[nestedCall.id]:{status:"done",result:{content:[{type:"text",text:wideOutput}]}}},live:false});
      await click(document.querySelector(".tool-group > summary"));
      await click(document.querySelector(".tool-group-body > details > summary"));
      const nestedPreview=document.querySelector(".tool-body pre");nestedPreview.scrollTop=180;nestedPreview.scrollLeft=240;await wait();
      const nestedPosition={top:nestedPreview.scrollTop,left:nestedPreview.scrollLeft};
      await click(document.querySelector(".tool-group > summary"));
      await until(()=>!document.querySelector(".tool-group-body"),"the group's closing motion must finish");
      check(!nestedPreview.isConnected && !document.querySelector(".tool-group-body"),"closed unannotated groups must release their child DOM");
      await click(document.querySelector(".tool-group > summary"));
      const restoredPreview=document.querySelector(".tool-body pre");
      check(restoredPreview.scrollTop===nestedPosition.top && restoredPreview.scrollLeft===nestedPosition.left,"parent group collapse must not discard child output coordinates");
      metrics.toolScrollRestored={shell:shellTop,diff:diffTop,multiple:previewPositions,nested:nestedPosition};
      let parses=0;
      function MeasuredMarkdown(props){
        createEffect(createMemo(()=>props.data.text),()=>{parses++;});
        return <props.DefaultRenderer/>;
      }
      installChatRenderers([{id:"counter",kind:"markdown",component:MeasuredMarkdown}]);flush();
      await showScene("markdown",{text:"start",streaming:true});
      const before=parses;
      for(let i=0;i<100;i++){setScene({kind:"markdown",props:{text:"# token "+i,streaming:true}});flush();}
      check(parses===before,"streaming updates must not reparse unchanged samples");
      await pause(130);
      await until(()=>document.querySelector("h1")?.textContent==="token 99","the sampled latest Markdown must finish without an extra user action");
      check(parses===before+1 && document.querySelector("h1")?.textContent==="token 99","streaming must publish the latest sample once per interval");
      const final=markdownSamples[0];
      await showScene("markdown",{text:final});
      await until(()=>document.querySelector("pre code.language-ts .syntax-token"),"Markdown code fences must eventually highlight");
      const complete=document.getElementById("root").innerHTML;
      const comparison=document.createElement("div");document.body.append(comparison);
      let disposeComparison;
      const releaseComparison=()=>{disposeComparison?.();disposeComparison=undefined;comparison.remove();};
      testHostDisposers.add(releaseComparison);
      disposeComparison=render(()=><SyntaxRangesContext value={()=>false}><BuiltinMarkdown data={{text:final}} DefaultRenderer={EmptyRenderer}/></SyntaxRangesContext>,comparison);
      flush();
      check(complete===comparison.innerHTML && document.querySelector("table td")?.textContent==="1" && document.querySelector('a[href="https://example.com"]') && document.querySelector("pre code.language-ts") && document.querySelector(".katex"),"final Markdown must preserve ordinary tables, references, code and math");
      await pause(130);check(document.getElementById("root").innerHTML===complete,"old streaming samples must not overwrite final Markdown");
      metrics.streamParses=parses-before;
      disposeComparison();disposeComparison=undefined;
      for(const [index,text] of markdownSamples.entries()){
        await showScene("markdown",{text});await until(()=>!document.querySelector("#root .markdown-pending-source"),"worker Markdown must complete before independent DOM comparison");
        comparison.innerHTML=markdownReference[index];
        await until(()=>{
          const actual=JSON.stringify(comparableDOM(document.getElementById("root")).at(-1)),expected=JSON.stringify(comparableDOM(comparison).at(-1));
          if(actual===expected){delete metrics.markdownMismatch;return true;}
          let at=0;while(at<actual.length&&actual[at]===expected[at])at++;
          metrics.markdownMismatch={index,at,actual:actual.slice(Math.max(0,at-100),at+500),expected:expected.slice(Math.max(0,at-100),at+500)};
          return false;
        },"worker content, structure, attributes and styles must match the fixed Markdown/GFM/KaTeX output");
      }
      metrics.markdownDomParity=5;testHostDisposers.delete(releaseComparison);releaseComparison();installChatRenderers([]);flush();
      await showScene("markdown",{text:"# Large\\n\\n"+"wrapping words ".repeat(10000)+"\\n\\n**End marker**"});
      check(document.getElementById("root").textContent.includes("End marker"),"a pending large parse must still expose the complete latest text");
      await until(()=>document.querySelector("h1")?.textContent==="Large" && document.querySelector("strong")?.textContent==="End marker","the worker must finish the original large Markdown appearance without another action");
      check(!button(document,"Render full Markdown") && !document.querySelector(".text-range"),"large messages must not require paging or a render-full action");
      const workRecords=[user(0)];const tools={};
      for(let i=0;i<150;i++){const call={id:"t"+i,name:"bash",arguments:{command:"echo "+i}};const text="Tool-marker-"+i+"-end";workRecords.push(assistant("a"+i,1+2*i,[{type:"toolCall",...call}]));workRecords.push(record("result"+i,2+2*i,{role:"toolResult",toolCallId:call.id,toolName:"bash",content:[{type:"text",text}],isError:false,timestamp:i}));tools[call.id]={status:"done",result:{content:[{type:"text",text}]}};}
      workRecords.push(assistant("final",301,[{type:"text",text:"Final answer"}]));
      snapshot={...base,address:{...base.address,sessionId:"work"},info:{...base.info,id:"work"},transcript:{...transcript(workRecords),tools}};await show(snapshot);
      check(document.querySelector(".work-toggle")?.getAttribute("aria-expanded")==="false" && document.querySelector('[data-record-id="final"]').textContent.includes("Final answer"),"finished work must stay folded above the final answer");
      await click(document.querySelector(".work-toggle"));
      check(document.querySelectorAll(".tool-term-output").length===150 && !document.querySelector(".text-range"),"unfolded work must contain every tool record");
      for(const grouped of [true,false]){
        metrics.stage="nested-"+grouped;
        const nestedCalls=Array.from({length:150},(_,i)=>({id:"nested"+i,name:grouped?"read":"bash",arguments:grouped?{path:"file"+i}:{command:"echo "+i}}));
        const nestedTools={};
        const nestedResults=nestedCalls.map((call,i)=>{const text=i===125?"Single-marker-125-end\\n"+output:"small result "+i;nestedTools[call.id]={status:"done",result:{content:[{type:"text",text}]}};return record("nested-result"+i,2+i,{role:"toolResult",toolCallId:call.id,toolName:call.name,content:[{type:"text",text}],isError:false,timestamp:i});});
        const id=grouped?"single-grouped":"single-ungrouped";
        snapshot={...base,address:{...base.address,sessionId:id},info:{...base.info,id},transcript:{...transcript([user(0),assistant("single",1,nestedCalls.map(call=>({type:"toolCall",...call}))),...nestedResults,assistant("single-final",152,[{type:"text",text:"Nested final"}])]),tools:nestedTools}};await show(snapshot);
        await click(document.querySelector(".work-toggle"));
        if(grouped) await click(document.querySelector(".tool-group > summary"));
        const focused=document.querySelector('details[data-tool-call-id="nested125"]');
        if(grouped) await click(focused.querySelector("summary"));
        focused.scrollIntoView({block:"center"});await wait();
        check(document.querySelectorAll("details[data-tool-call-id]").length===150 && !document.querySelector(".text-range"),"nested tools must all be available without content paging");
        check(focused.open && (grouped?focused.closest(".tool-group").open:!focused.closest(".tool-group")),"manual expansion must preserve exploration grouping and separate shell rows");
        check(focused.querySelector("pre").textContent.includes("line 599"),"manual expansion must expose complete output beyond the old text range");
        const readingThread=document.querySelector(".thread-scroll");const top=readingThread.scrollTop;
        metrics.stage="nested-wheel-"+grouped;
        await wheel(focused.querySelector(grouped?".tool-body pre":".tool-term-output"),120);
        check(Math.abs(readingThread.scrollTop-top)<=2,"wheel over a scrollable tool preview must scroll the preview alone");
      }
      const type=async(input,value)=>{Object.getOwnPropertyDescriptor(input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value").set.call(input,value);input.dispatchEvent(new Event("input",{bubbles:true}));await wait();};
      const deferred=()=>Promise.withResolvers();
      metrics.stage="completion";
      const completions=[];window.__sendCount=0;
      window.__requests={listSlashCommands:()=>[{name:"hello",category:"extension"},{name:"other",category:"extension"}],completeSlashArguments:params=>{const read=deferred();completions.push({...params,read});return read.promise;}};
      const composerSnapshot={...base,ready:true,address:{hostId:"completion",sessionId:"completion",epoch:1},info:{...base.info,id:"completion"},transcript:transcript([])};
      drafts.edit(composerSnapshot.address,content=>({...content,text:"/hello a"}));
      await showScene("composer-shell",{height:300,snapshot:composerSnapshot});
      const editor=document.querySelector("textarea");editor.setSelectionRange(editor.value.length,editor.value.length);editor.focus();document.dispatchEvent(new Event("selectionchange"));await until(()=>completions.some(read=>read.argumentPrefix==="a"),"initial completion did not start");
      completions.find(read=>read.argumentPrefix==="a").read.resolve([{label:"alpha",value:"alpha"}]);await until(()=>document.querySelector(".slash-options"),"missing initial suggestions");
      const popup=document.querySelector(".slash-options");await type(editor,"/hello ab");await until(()=>completions.some(read=>read.argumentPrefix==="ab"),"updated completion did not start");
      check(document.querySelector(".slash-options")===popup && popup.getAttribute("aria-busy")==="true" && popup.querySelector('[aria-disabled="true"]'),"completion must retain its popup but disable stale choices");
      const enter=new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true});editor.dispatchEvent(enter);await click(popup.querySelector('[role="option"]'));
      check(enter.defaultPrevented && editor.value==="/hello ab" && window.__sendCount===0,"pending stale choices must neither insert old arguments nor send the command");
      await type(editor,"/hello abc");await until(()=>completions.some(read=>read.argumentPrefix==="abc"),"latest completion did not start");
      completions.find(read=>read.argumentPrefix==="abc").read.resolve([{label:"current",value:"abcd"}]);await until(()=>popup.textContent.includes("current"),"latest completion did not publish");
      completions.find(read=>read.argumentPrefix==="ab").read.resolve([{label:"stale",value:"old"}]);await wait();check(!popup.textContent.includes("stale"),"late completions must not replace the current query");
      await click(popup.querySelector('[role="option"]'));check(editor.value==="/hello abcd","confirmed current suggestion must still work: "+JSON.stringify({value:editor.value,start:editor.selectionStart,end:editor.selectionEnd,queries:completions.map(read=>read.argumentPrefix),popup:popup.textContent,busy:popup.getAttribute("aria-busy")}));
      await type(editor,"/other a");await wait();check(!document.querySelector(".slash-options"),"another command must not inherit the previous command's suggestions");
      await showScene("blank");
      metrics.stage="composer-keys";
      window.__sendModes=[];
      drafts.edit(composerSnapshot.address,content=>({...content,text:"message"}));
      await showScene("composer-shell",{height:350,snapshot:{...composerSnapshot,modelCatalog:[{provider:"fixture",id:"fixture",name:"Fixture",input:["text"]}]}});
      let keyEditor=document.querySelector("textarea");keyEditor.focus();
      const press=async(key,modifiers={})=>{const event=new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true,...modifiers});keyEditor.dispatchEvent(event);await wait();return event;};
      await press("Enter");check(window.__sendModes.length===0 && keyEditor.value.includes("\\n"),"Enter must insert a newline, never send");
      await press("Enter",{shiftKey:true});
      check(JSON.stringify(window.__sendModes)==='["steer"]',"idle Shift+Enter must send immediately without entering the queue");
      await showScene("composer-shell",{height:350,snapshot:{...composerSnapshot,transcript:{...composerSnapshot.transcript,running:true},modelCatalog:[{provider:"fixture",id:"fixture",name:"Fixture",input:["text"]}]}});
      keyEditor=document.querySelector("textarea");keyEditor.focus();
      await press("Enter",{shiftKey:true});await press("Enter",{ctrlKey:true});
      check(JSON.stringify(window.__sendModes)==='["steer","followUp","steer"]',"while responding Shift+Enter must queue and Ctrl+Enter must steer");
      await press("Enter",{isComposing:true});await press("Enter",{keyCode:229});await press("Enter",{ctrlKey:true,repeat:true});
      check(window.__sendModes.length===3,"IME confirmation and key-repeat must never send messages");
      const altEnter=await press("Enter",{altKey:true});check(!altEnter.defaultPrevented && window.__sendModes.length===3,"Alt+Enter must have no app shortcut binding");
      await type(keyEditor,"message");keyEditor.setSelectionRange(3,3);await press("Enter");
      check(keyEditor.value==="mes\\nsage" && keyEditor.selectionStart===4,"Enter must insert at the caret without sending");
      useStore.setState(state=>({settings:{...state.settings,keybindings:{"composer.steer":"Ctrl+S","composer.newline":"Ctrl+J"}}}));flush();await wait();
      await press("j",{ctrlKey:true});check(window.__sendModes.length===3,"custom newline must not send");
      await press("s",{ctrlKey:true});check(window.__sendModes.length===4 && window.__sendModes[3]==="steer","custom steering binding must work in the real composer");
      check(!document.querySelector(".composer-dock kbd"),"the composer must not display shortcut instructions");
      useStore.setState(state=>({settings:{...state.settings,keybindings:{}}}));flush();
      metrics.stage="opening-composer-keys";
      const previousOpening=useStore.getState();
      for(const running of [false,true]){
        const target={cwd:"fixture",id:"completion"};
        useStore.setState({openId:"key-test",openingTarget:target,pendingOpens:{"key-test":target}});flush();
        drafts.edit(composerSnapshot.address,content=>({...content,text:"opening message"}));
        await showScene("opening-composer",{preview:{...composerSnapshot,transcript:{...composerSnapshot.transcript,running}}});
        keyEditor=document.querySelector("textarea");keyEditor.focus();await press("Enter",{shiftKey:true});
        const send=useStore.getState().pendingOpens["key-test"].queued[0];
        check(send.delivery===(running?"followUp":"steer"),"opening composer must queue only while responding");
        check(!!document.querySelector(".message-queue")===running,"idle opening sends must not flash a queue row");
      }
      useStore.setState({openId:previousOpening.openId,openingTarget:previousOpening.openingTarget,pendingOpens:previousOpening.pendingOpens,newChatDrafts:previousOpening.newChatDrafts});flush();
      metrics.stage="composer-no-footer";
      const showComposer=async modelCatalog=>showScene("composer-shell",{height:350,snapshot:{...composerSnapshot,modelCatalog}});
      const catalog=[{provider:"fixture",id:"fixture",name:"Fixture",input:["text"]}];
      await showComposer(catalog);
      await type(document.querySelector("textarea"),"initial draft");
      const dock=document.querySelector(".composer-dock"),composer=document.querySelector("form.composer"),composerRect=composer.getBoundingClientRect(),dockHeight=dock.getBoundingClientRect().height;
      const checkComposer=()=>{
        check(dock.lastElementChild===composer && !dock.querySelector(".belowEditor"),"nothing may render below the composer form");
        const form=composer.getBoundingClientRect(),box=dock.getBoundingClientRect(),tray=dock.querySelector('.composer-tray-panel')?.getBoundingClientRect().height??0;
        check(Math.abs(form.top-composerRect.top)<.1 && Math.abs(form.height-composerRect.height)<.1 && Math.abs(box.height-dockHeight-tray)<.1,"status changes must preserve the editor; only an opened tray may grow above it: "+JSON.stringify({form,baseline:composerRect,dockHeight,actualDockHeight:box.height,tray}));
      };
      for(const state of ["sending","checking","unknown","rejected","accepted"]){
        window.__sendState={state,message:"Send status must not appear below the editor"};await showComposer(catalog);checkComposer();
        check(!dock.textContent.includes(window.__sendState.message),"send status must not render in the composer");
      }
      window.__sendState=undefined;
      useStore.setState({extensionStatuses:{[addressKey(composerSnapshot.address)]:{statuses:[],widgets:[{key:"footer",placement:"belowEditor",lines:["Extension footer must not render"]}]}}});flush();
      await showComposer([]);checkComposer();
      check(!dock.textContent.includes("Extension footer") && !dock.textContent.includes("Choose an enabled model") && composer.querySelector('[aria-label="Send"]').disabled,"no-model state and extension footers must not add a message row");
      metrics.stage="composer-session-indicators";
      const pickerRect=()=>JSON.stringify(composer.querySelector(".composer-pickers").getBoundingClientRect());
      useStore.setState({extensionStatuses:{}});flush();await wait();
      const bareRect=pickerRect();check(!composer.querySelector(".session-indicators"),"no extension state must render no indicators");
      useStore.setState({extensionStatuses:{[addressKey(composerSnapshot.address)]:{statuses:[{key:"lint",text:"2 warnings"}],widgets:[{key:"plan",placement:"aboveEditor",lines:["step one","step two"]}]}}});flush();await wait();
      checkComposer();
      const indicators=[...composer.querySelectorAll(".session-indicator")],indicatorPanel=()=>dock.querySelector(".session-indicator-panel"),settleTray=()=>new Promise(resolve=>setTimeout(resolve,450));
      check(indicators.length===2 && pickerRect()===bareRect,"status/widget counters must sit in the toolbar without moving the pickers");
      check(!dock.textContent.includes("step one") && !dock.textContent.includes("2 warnings"),"indicator contents stay unrendered until opened");
      await click(indicators[1]);await settleTray();
      const indicatorRect=indicatorPanel().getBoundingClientRect(),formRect=composer.getBoundingClientRect();
      check(indicatorPanel().textContent.includes("step two") && indicators[1].getAttribute("aria-expanded")==="true" && pickerRect()===bareRect,"the widget counter must open the composer tray without moving the pickers");
      check(Math.abs(indicatorRect.left-formRect.left-18)<1 && Math.abs(formRect.right-indicatorRect.right-18)<1 && Math.abs(indicatorRect.bottom-formRect.top)<1 && indicatorRect.top>=0,"the tray must rest on the composer's top edge, 18px inside it");
      checkComposer();
      await click(indicators[0]);await settleTray();
      check(dock.querySelectorAll(".session-indicator-panel").length===1 && indicatorPanel().textContent.includes("2 warnings") && !indicatorPanel().textContent.includes("step two"),"switching counters must show one section");
      await click(indicators[0]);await settleTray();
      check(!indicatorPanel() && indicators[0].getAttribute("aria-expanded")==="false","the open counter must close its section");
      useStore.setState({extensionStatuses:{}});flush();await wait();checkComposer();
      window.__requests.syncDraft=async()=>{throw new Error("Composer mirror fixture failure");};
      await type(document.querySelector("textarea"),"unsaved draft");
      await until(()=>useStore.getState().noticeHistory.some(notice=>notice.message.includes("Composer mirror fixture failure")),"mirror errors must reach the existing notification UI");
      checkComposer();check(document.querySelector("textarea").value==="unsaved draft" && !dock.textContent.includes("Composer mirror fixture failure"),"mirror failure must preserve the draft without inserting a message");
      delete window.__requests.syncDraft;
      metrics.composerNoFooter=true;
      metrics.stage="composer-attachments";
      const pasteFiles=files=>{
        const data=new DataTransfer();for(const file of files)data.items.add(file);
        document.querySelector("textarea").dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
      };
      const clearAttachments=async()=>{drafts.edit(composerSnapshot.address,content=>({...content,images:[],files:[]}));flush();await wait();};
      const attachmentPaint=document.createElement("canvas").getContext("2d");
      const attachmentBounds=()=>{
        const item=document.querySelector(".composer-attachment"),row=document.querySelector(".composer-attachments"),form=document.querySelector("form.composer");
        check(item && row && getComputedStyle(item).position==="relative","attachment must stay in normal flow, never use the page loading overlay");
        if(item.matches(".file,.pending")){
          const style=getComputedStyle(item);
          attachmentPaint.clearRect(0,0,1,1);attachmentPaint.fillStyle=style.backgroundColor;attachmentPaint.fillRect(0,0,1,1);
          const alpha=attachmentPaint.getImageData(0,0,1,1).data[3];
          check(item.dataset.uiSurface==="card" && alpha>0 && alpha<255 && style.opacity==="1","file and pending attachment cards must have a translucent background without fading their contents");
        }
        const a=item.getBoundingClientRect(),r=row.getBoundingClientRect(),f=form.getBoundingClientRect();
        const style=getComputedStyle(form),inset=parseFloat(style.paddingLeft)+parseFloat(style.borderLeftWidth)+12;
        check(Math.abs(a.left-r.left-12)<=1 && Math.abs(a.top-r.top-4)<=1 && Math.abs(a.left-f.left-inset)<=1,"pending attachments must start in the composer's top-left attachment slot: "+JSON.stringify({item:a.toJSON(),row:r.toJSON(),form:f.toJSON(),inset}));
        return {x:a.left,y:a.top,width:a.width,height:a.height};
      };
      const assertSameBounds=before=>{
        const after=attachmentBounds();
        check(Object.keys(before).every(key=>Math.abs(before[key]-after[key])<=1),"attachment must keep its slot and dimensions after loading: "+JSON.stringify({before,after}));
      };
      await showComposer(catalog);await clearAttachments();
      const storedFile=deferred();window.__requests.storeAttachment=()=>storedFile.promise;
      pasteFiles([new File(["fixture"],"fixture.txt",{type:"text/plain"})]);
      await until(()=>document.querySelector('.composer-attachment[aria-busy="true"]'),"file placeholder must render");
      const fileBounds=attachmentBounds();storedFile.resolve("C:/fixture.txt");
      await until(()=>document.querySelector(".composer-attachment:not([aria-busy])"),"stored file must replace its placeholder");assertSameBounds(fileBounds);
      await clearAttachments();delete window.__requests.storeAttachment;
      const NativeFileReader=window.FileReader,pendingImageReads=[];
      window.FileReader=class extends NativeFileReader {readAsDataURL(file){pendingImageReads.push(()=>super.readAsDataURL(file));}};
      const pngBytes=Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII="),char=>char.charCodeAt(0));
      pasteFiles([new File([pngBytes],"fixture.png",{type:"image/png"})]);
      await until(()=>document.querySelector('.composer-attachment[aria-busy="true"]'),"image placeholder must render");
      const imageBounds=attachmentBounds();pendingImageReads.shift()();
      await until(()=>document.querySelector(".composer-attachment img")?.complete,"loaded image must render");assertSameBounds(imageBounds);
      window.FileReader=NativeFileReader;await clearAttachments();
      const clipboardProbe=deferred();window.__requests.readClipboardImage=()=>clipboardProbe.promise;
      const beforeProbe=document.querySelector("form.composer").getBoundingClientRect();
      pasteFiles([]);await wait();
      check(!document.querySelector(".composer-attachments"),"unknown native clipboard data must not flash a loading attachment");
      clipboardProbe.resolve(null);
      await until(()=>useStore.getState().noticeHistory.some(notice=>notice.message.includes("No image could be read from the clipboard")),"empty native image reads must notify instead of silently disappearing");
      const afterProbe=document.querySelector("form.composer").getBoundingClientRect();
      check(!document.querySelector(".composer-attachments") && !document.querySelector(".composer-hint") && beforeProbe.top===afterProbe.top && beforeProbe.height===afterProbe.height,"unsuccessful clipboard probes must not flash or resize the composer");
      const clipboardImage=deferred();window.__requests.readClipboardImage=()=>clipboardImage.promise;
      pasteFiles([]);await wait();check(!document.querySelector(".composer-attachments"),"native probes must stay invisible until image data arrives");
      clipboardImage.resolve(btoa(String.fromCharCode(...pngBytes)));
      await until(()=>document.querySelector(".composer-attachment img"),"native PNG clipboard data must attach successfully");attachmentBounds();
      await clearAttachments();delete window.__requests.readClipboardImage;
      metrics.composerAttachments=true;
      const queueActions=[];
      const queueContent={text:"A quiet follow-up",pastes:[],images:[]};
      await showScene("queue",{items:[{id:"one",content:queueContent},{id:"two",content:{...queueContent,text:"Another message"}}],recordActions:true});
      check(document.querySelectorAll(".message-queue li").length===2 && document.querySelector(".message-queue").scrollWidth<=340,"queue rows must fit a narrow composer without horizontal overflow");
      await click(document.querySelector('.message-queue button[aria-label="Edit queued message in composer"]'));
      await click(document.querySelector('.message-queue button[aria-label="Delete queued message"]'));
      check(JSON.stringify(queueActions)==='["edit:one","delete:one"]',"queue edit/delete controls must target the correct message");
      await showScene("queue",{steering:[{id:"s",content:{...queueContent,text:"Steer now"}}],items:[{id:"one",content:queueContent}],recordActions:false});
      {const rows=document.querySelectorAll(".message-queue li");check(rows.length===2&&rows[0].classList.contains("message-queue-steer")&&!rows[0].querySelector("button")&&rows[1].hasAttribute("data-group-start")&&rows[1].querySelector(".ui-divider[data-dashed]")&&!rows[0].querySelector(".ui-divider")&&rows[0].getBoundingClientRect().height===rows[1].getBoundingClientRect().height,"steering must lead the same tray as read-only rows of the queue's height");}
      metrics.composerKeys=true;await showScene("blank");
      metrics.stage="model-picker-height";
      const originalBootstrap=useStore.getState().bootstrap;
      const pickerProvider={id:"openai-codex",name:"OpenAI Codex",configured:true,accounts:[{id:"work",provider:"openai-codex",label:"Work",configured:true},{id:"old",provider:"openai-codex",label:"Signed out",configured:false}]};
      const pickerModels=Array.from({length:12},(_,i)=>({provider:pickerProvider.id,id:"model-"+i,name:"Model "+i,effortLevels:["low","high"],effectiveDefaultEffort:"low"}));
      const pickerBootstrap={...originalBootstrap,providers:[pickerProvider],models:pickerModels,disabledModels:[],defaultModel:null,accountCatalogs:{[accountSourceKey(pickerProvider.id)]:pickerModels.slice(0,3),[accountSourceKey(pickerProvider.id,"work")]:pickerModels,[accountSourceKey(pickerProvider.id,"old")]:[]},desktop:{...originalBootstrap.desktop,recentModels:pickerModels.slice(0,5).map(model=>accountModelKey(model,"work"))}};
      const pickerSelection={model:pickerModels[0],effort:"low",effortLevels:["low","high"]};
      const beforeNewChat=useStore.getState();
      let catalogReads=0;
      const largeCatalog=Array.from({length:1000},(_,i)=>Object.defineProperty({...pickerModels[0],id:"large-"+i,name:"Large model "+i},"provider",{enumerable:true,get(){catalogReads++;return pickerProvider.id;}}));
      useStore.setState({bootstrap:{...pickerBootstrap,providers:[{...pickerProvider,accounts:undefined}],models:largeCatalog,accountCatalogs:undefined},openingTarget:{cwd:"perf-new-chat",selection:pickerSelection}});flush();
      const newChatStarted=performance.now();await showScene("opening-composer");
      check(!document.querySelector(".model-picker summary").hasAttribute("title") && !!document.querySelector(".model-picker summary").getAttribute("aria-label"),"model triggers must keep an accessible label without a native tooltip");
      check(!document.querySelector(".model-option"),"a new composer must not mount a thousand hidden model options");
      const newChatMountMs=performance.now()-newChatStarted;
      const newEditor=document.querySelector("textarea");newEditor.focus();catalogReads=0;
      for(let i=1;i<=12;i++)await type(newEditor,"typing input".slice(0,i));
      check(newEditor.value==="typing input" && catalogReads===0,"typing in a new chat must not recompute the model catalog: "+catalogReads);
      metrics.newChatInput={catalogModels:1000,catalogReadsDuringTyping:catalogReads,hiddenModelOptions:document.querySelectorAll(".model-option").length,mountMs:newChatMountMs};
      const readyInputSnapshot={...base,address:{...base.address,sessionId:"perf-ready-input"},info:{...base.info,id:"perf-ready-input"},ready:true,model:pickerModels[0],modelCatalog:largeCatalog,transcript:transcript([])};
      await showScene("composer",{snapshot:readyInputSnapshot});catalogReads=0;
      check(!document.querySelector(".model-picker summary").hasAttribute("title") && !!document.querySelector(".model-picker summary").getAttribute("aria-label"),"ready composer model triggers must keep an accessible label without a native tooltip");
      const readyEditor=document.querySelector("textarea");readyEditor.focus();
      for(let i=1;i<=12;i++)await type(readyEditor,"typing ready".slice(0,i));
      check(readyEditor.value==="typing ready" && catalogReads===0,"typing in a ready composer must not refilter its model catalog: "+catalogReads);
      metrics.newChatInput.readyCatalogReadsDuringTyping=catalogReads;
      for(let token=0;token<100;token++){
        await showScene("composer",{snapshot:{...readyInputSnapshot,snapshotSeq:token+2,transcript:{...readyInputSnapshot.transcript,running:true,records:[assistant("live",1000,[{type:"text",text:"Streaming "+token}])]}}});
      }
      check(catalogReads===0,"closed model pickers must not scan catalogs during 100 snapshot updates: "+catalogReads);
      check(document.querySelector("textarea")===readyEditor && readyEditor.value==="typing ready","streaming must preserve the editor and draft");
      metrics.newChatInput.closedStreamingCatalogReads=catalogReads;
      await click(document.querySelector(".model-picker summary"));
      const streamingSearch=document.querySelector(".model-search input");
      await type(streamingSearch,"Large model 9");
      check(document.querySelector(".model-option"),"open streaming picker must have searchable results");
      check(document.querySelectorAll(".model-option").length<80,"long search results must mount only the viewport");
      catalogReads=0;
      for(let token=0;token<100;token++){
        await showScene("composer",{snapshot:{...readyInputSnapshot,snapshotSeq:token+102,address:{...readyInputSnapshot.address},model:{...readyInputSnapshot.model},effortLevels:[...readyInputSnapshot.effortLevels],contextUsage:{tokens:token,contextWindow:1000,percent:token/10},transcript:{...readyInputSnapshot.transcript,running:true,records:[assistant("live",1000,[{type:"text",text:"Streaming "+token}])]}}});
      }
      check(catalogReads===0,"an open picker must not rescan its catalog during 100 body/context updates: "+catalogReads);
      check(document.querySelector(".model-search input")===streamingSearch && streamingSearch.value==="Large model 9" && document.activeElement===streamingSearch,"streaming must preserve open picker search, focus and DOM");
      metrics.newChatInput.openStreamingCatalogReads=catalogReads;
      streamingSearch.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",bubbles:true}));
      await until(()=>document.querySelector('.model-option[data-highlighted="true"]')?.getAttribute("data-model-index")==="110","keyboard wrap must reveal the last of 111 matching models");
      await click(document.querySelector(".model-picker summary"));
      await showScene("blank");
      useStore.setState({bootstrap:pickerBootstrap,openingTarget:beforeNewChat.openingTarget,newChatDrafts:beforeNewChat.newChatDrafts});flush();
      await showScene("model-picker",{layout:"dock",selection:pickerSelection});
      check(!document.querySelector(".model-panel") && !document.querySelector(".model-option"),"closed model pickers must not mount hidden model lists on a new chat");
      await click(document.querySelector(".model-picker summary"));
      check(document.activeElement===document.querySelector(".model-search input"),"lazily mounted model search must receive focus");
      const panel=document.querySelector(".model-panel"),browser=document.querySelector(".model-browser"),reasoning=document.querySelector(".model-reasoning");
      await until(()=>panel.getAnimations().every(animation=>animation.playState!=="running"),"model picker entry settles before measuring its fixed size");
      const panelRect=panel.getBoundingClientRect(),browserHeight=browser.getBoundingClientRect().height,reasoningTop=reasoning.getBoundingClientRect().top;
      const checkPickerHeight=()=>{
        const rect=panel.getBoundingClientRect();
        check(rect.height===panelRect.height && rect.top===panelRect.top && browser.getBoundingClientRect().height===browserHeight && reasoning.getBoundingClientRect().top===reasoningTop,"model counts and account/search states must not resize or shift the picker or effort slider");
      };
      check(document.querySelectorAll(".model-option").length===5,"recent fixture must have five models");
      const effortRange=document.querySelector(".effort-range"),effortWidth=document.querySelector(".effort-slider").getBoundingClientRect().width;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(effortRange,"1");effortRange.dispatchEvent(new Event("input",{bubbles:true}));await wait();
      check(document.querySelector(".effort-value [data-active]").textContent==="High" && document.querySelector(".effort-slider").getBoundingClientRect().width===effortWidth,"effort labels of different length must not resize the slider");
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(effortRange,"0");effortRange.dispatchEvent(new Event("input",{bubbles:true}));await wait();
      window.__scrollbarCapture=true;await until(()=>typeof window.__scrollbarCapture==="string","missing model picker screenshot");window.__modelPickerScreenshot=window.__scrollbarCapture;delete window.__scrollbarCapture;
      const sourceButton=text=>[...document.querySelectorAll(".model-source-rail button")].find(button=>button.textContent.includes(text));
      await click(sourceButton("OpenAI Codex"));checkPickerHeight();
      check(document.querySelectorAll(".model-option").length===3,"default account fixture must have three models");
      await click(sourceButton("Work"));checkPickerHeight();
      const modelResults=document.querySelector(".model-results");
      check(modelResults.scrollHeight>modelResults.clientHeight,"long model lists must scroll inside the fixed browser");
      await wheel(modelResults,modelResults.scrollHeight);checkPickerHeight();
      check(modelResults.querySelector('[data-model-index="11"]').getBoundingClientRect().bottom<=modelResults.getBoundingClientRect().bottom,"the last model must remain reachable");
      await type(document.querySelector(".model-search input"),"no-such-model");checkPickerHeight();
      check(document.querySelector(".picker-empty") && !document.querySelector(".model-option"),"empty search must keep the fixed browser");
      await type(document.querySelector(".model-search input"),"Model 0");checkPickerHeight();
      await click(sourceButton("Signed out"));checkPickerHeight();
      check(document.querySelector(".model-account-action"),"signed-out account must show its action inside the fixed browser");
      const extraAccounts=Array.from({length:15},(_,i)=>({id:"extra-"+i,provider:pickerProvider.id,label:"Extra "+i,configured:false}));
      useStore.setState({bootstrap:{...pickerBootstrap,providers:[{...pickerProvider,accounts:[...pickerProvider.accounts,...extraAccounts]}]}});flush();await wait();checkPickerHeight();
      const sourceRail=document.querySelector(".model-source-rail");
      check(sourceRail.scrollHeight>sourceRail.clientHeight,"many accounts must scroll instead of stretching the picker");
      await wheel(sourceRail,sourceRail.scrollHeight);checkPickerHeight();
      check(sourceButton("Extra 14").getBoundingClientRect().bottom<=sourceRail.getBoundingClientRect().bottom,"the last account must remain reachable");
      metrics.modelPickerFixedHeight=panelRect.height;
      await click(document.querySelector(".model-picker summary"));
      useStore.setState({bootstrap:pickerBootstrap});flush();
      await showScene("model-picker",{layout:"narrow",selection:pickerSelection});
      await click(document.querySelector(".model-picker summary"));await wait();
      await until(()=>document.querySelector(".model-panel").getAnimations().every(animation=>animation.playState!=="running"),"narrow model picker entry settles");
      const narrowPanel=document.querySelector(".model-panel").getBoundingClientRect(),narrowPane=document.querySelector(".pane-view").getBoundingClientRect();
      check(narrowPanel.left>=narrowPane.left && narrowPanel.right<=narrowPane.right,"a narrow pane must not clip the model picker: "+narrowPanel.left+"/"+narrowPane.left);
      const railButton=document.querySelector(".model-source-rail button");
      check(railButton.getBoundingClientRect().width<=28 && getComputedStyle(railButton.querySelector(":scope > span")).display==="none" && railButton.getAttribute("aria-label"),"narrow pickers must collapse the account rail to labelled icons");
      const narrowName=document.querySelector(".model-option-name");
      check(narrowName.getBoundingClientRect().width>=80,"narrow pickers must leave room for model names");
      await showScene("blank");
      metrics.stage="default-model-settings";
      useStore.setState({bootstrap:pickerBootstrap});flush();
      const defaultCalls=[];
      window.__requests.setDefaultModel=async({model})=>{defaultCalls.push(model);return model;};
      await showScene("settings");
      const defaultSelect=document.querySelector(".utility-model-select select"),defaultLabel=document.querySelector(".utility-model-select label");
      check(visible(defaultSelect) && defaultLabel.textContent==="Default model" && defaultLabel.htmlFor===defaultSelect.id,"General settings must visibly expose the default model selector with an associated label");
      check(defaultSelect.options.length===4 && defaultSelect.selectedOptions[0].textContent==="Automatic","default settings must offer Automatic and enabled default-account models");
      const chooseDefault=async value=>{defaultSelect.value=value;defaultSelect.dispatchEvent(new Event("change",{bubbles:true}));await defaultModelPreference.flush("default");await wait();};
      await chooseDefault(JSON.stringify([pickerProvider.id,"model-1"]));
      check(defaultCalls.length===1 && defaultCalls[0].id==="model-1" && useStore.getState().bootstrap.defaultModel.id==="model-1","choosing the default in Settings must immediately save the provider/model");
      window.__requests.setDefaultModel=async()=>{throw new Error("Default model save failed");};
      await chooseDefault(JSON.stringify([pickerProvider.id,"model-2"]));
      check(defaultSelect.value===JSON.stringify([pickerProvider.id,"model-1"]) && useStore.getState().notices.some(notice=>notice.message.includes("Default model save failed")),"failed default saves must roll back the visible selection and use notifications");
      window.__requests.setDefaultModel=async({model})=>{defaultCalls.push(model);return model;};
      await chooseDefault("");
      check(defaultCalls.at(-1)===null && useStore.getState().bootstrap.defaultModel===null,"Automatic must clear the saved default from Settings");
      useStore.setState(state=>({settings:{...state.settings,language:"ja"}}));flush();await wait();
      check(document.querySelector(".utility-model-select label").textContent==="デフォルトモデル","default selection must also be discoverable in Japanese settings");
      window.__scrollbarCapture=true;await until(()=>typeof window.__scrollbarCapture==="string","missing default model settings screenshot");window.__defaultModelScreenshot=window.__scrollbarCapture;delete window.__scrollbarCapture;
      delete window.__requests.setDefaultModel;
      useStore.setState({bootstrap:originalBootstrap});flush();
      metrics.defaultModelSettings=true;
      metrics.stage="annotations";
      useStore.setState(state=>({settings:{...state.settings,language:"ja"}}));flush();
      function AnnotationFixture(){
        const [items,setItems]=createSignal([]);
        return <TooltipLayer><article class="message assistant"><p>Repeated passage</p><p>Repeated passage</p></article>
          <AnnotationPopover onAdd={(annotation,range)=>{const id=crypto.randomUUID();rememberAnnotationRange(id,range);setItems(items=>[...items,{id,...annotation}]);}}/>
          <AnnotationDrafts annotations={items()} onRemove={id=>setItems(items=>items.filter(item=>item.id!==id))}/></TooltipLayer>;
      }
      await showScene("annotation-editor");
      const paragraphs=document.querySelectorAll("article.message.assistant p");
      const pointer=(element,event)=>element.dispatchEvent(new PointerEvent(event,{bubbles:true,button:0,pointerId:1}));
      const selectPassage=async index=>{
        pointer(paragraphs[index],"pointerdown");await wait();
        check(!document.querySelector(".annotation-popover"),"starting a new drag must hide the previous bubble");
        const range=document.createRange();range.selectNodeContents(paragraphs[1-index]);
        getSelection().removeAllRanges();getSelection().addRange(range);await wait();
        check(!document.querySelector(".annotation-popover"),"selection changes during dragging must not show the bubble");
        range.selectNodeContents(paragraphs[index]);
        getSelection().removeAllRanges();getSelection().addRange(range);await wait();
        check(!document.querySelector(".annotation-popover"),"extending the drag must not show the bubble");
        pointer(document.body,"pointerup");
        await until(()=>document.querySelector(".annotation-popover > button"),"releasing the pointer must show annotation trigger");
      };
      const keyboardRange=document.createRange();keyboardRange.selectNodeContents(paragraphs[0]);
      getSelection().removeAllRanges();getSelection().addRange(keyboardRange);
      await until(()=>document.querySelector(".annotation-popover > button"),"non-pointer selections must still show the bubble");
      pointer(paragraphs[0],"pointerdown");pointer(paragraphs[0],"pointercancel");await wait();
      check(!document.querySelector(".annotation-popover"),"canceling a drag must leave the bubble hidden");
      await selectPassage(0);
      await selectPassage(1);
      check(document.querySelector(".annotation-popover > button").textContent==="注釈をつける","annotation trigger must have the requested label");
      const annotationTrigger=document.querySelector(".annotation-popover > button");
      pointer(annotationTrigger,"pointerdown");pointer(annotationTrigger,"pointerup");
      await click(annotationTrigger);
      check(!!document.querySelector(".annotation-popover textarea"),"pressing the bubble must keep it available for editing");
      check(!CSS.highlights.has("pig-annotation-saved"),"editing alone must not leave a saved annotation mark");
      await type(document.querySelector(".annotation-popover textarea"),"Second occurrence only");
      await click(document.querySelector('.annotation-popover button[type="submit"]'));
      await until(()=>CSS.highlights.has("pig-annotation-saved"),"adding a comment must leave a source highlight");
      const savedRange=[...CSS.highlights.get("pig-annotation-saved")][0];
      check(savedRange.toString()==="Repeated passage" && paragraphs[1].contains(savedRange.startContainer),"the mark must use the exact selected occurrence, not the first matching text");
      check(getComputedStyle(paragraphs[1],"::highlight(pig-annotation-saved)").backgroundColor!==getComputedStyle(paragraphs[1],"::selection").backgroundColor,"annotation markers must differ from selection blue");
      const firstChip=document.querySelector(".composer-annotation");
      check(firstChip.textContent==="Repeated passage","the draft chip must show only the quote, not the comment");
      firstChip.dispatchEvent(new MouseEvent("mouseenter"));
      firstChip.dispatchEvent(new PointerEvent("pointerenter",{pointerType:"mouse"}));
      check(CSS.highlights.get("pig-annotation-active")?.has(savedRange),"hovering a chip must emphasize its source");
      await until(()=>document.querySelector(".ui-tooltip:popover-open"),"hovering a chip must open the shared tooltip");
      const quoteTip=document.querySelector(".ui-tooltip:popover-open");
      check(quoteTip.textContent.includes("Repeated passage")&&quoteTip.textContent.includes("Second occurrence only"),"the tooltip must preview the quote and its comment");
      firstChip.dispatchEvent(new MouseEvent("mouseleave"));
      firstChip.dispatchEvent(new PointerEvent("pointerleave",{pointerType:"mouse"}));
      await until(()=>!document.querySelector(".ui-tooltip:popover-open"),"leaving the chip must dismiss the tooltip");
      check(!CSS.highlights.has("pig-annotation-active"),"leaving a chip must soften its source");
      getSelection().removeAllRanges();
      const sourceRect=savedRange.getClientRects()[0];
      paragraphs[1].dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:sourceRect.left+2,clientY:sourceRect.top+2}));
      check(document.activeElement===firstChip && CSS.highlights.has("pig-annotation-active"),"clicking marked text must focus the corresponding chip and emphasize its source");
      await selectPassage(0);
      await click(document.querySelector(".annotation-popover > button"));
      await click(document.querySelector('.annotation-popover button[type="submit"]'));
      check(CSS.highlights.get("pig-annotation-saved")?.size===2,"multiple annotations must retain independent source marks");
      await click(document.querySelector(".annotation-remove"));
      check(CSS.highlights.get("pig-annotation-saved")?.size===1 && !CSS.highlights.has("pig-annotation-active"),"removing a card must clear only its mark and active state");
      await showScene("blank");
      check(!CSS.highlights.has("pig-annotation-saved") && !CSS.highlights.has("pig-annotation-active"),"leaving the draft must clean up all source marks");
      const manyQuotes=Array.from({length:12},(_,i)=>({id:String(i),quote:"Long selection ".repeat(8)+i}));
      await showScene("annotation-drafts",{annotations:manyQuotes});
      const chips=document.querySelector(".composer-annotations");
      const chipBox=chips.querySelector("li").getBoundingClientRect();
      check(chips.children.length===12&&chips.scrollHeight>chips.clientHeight&&chips.scrollWidth===chips.clientWidth,"many quotes must scroll inside the composer without overflowing horizontally");
      check(chips.clientHeight===Math.round(chipBox.height*2+12),"the quote list must reserve at most two rows");
      chips.lastElementChild.focus();
      await wait();
      check(chips.scrollTop>0&&chips.lastElementChild.getBoundingClientRect().bottom<=chips.getBoundingClientRect().bottom,"keyboard focus must reveal quotes below the fold");
      useStore.setState(state=>({settings:{...state.settings,language:"en"}}));flush();
      metrics.annotations=true;
      metrics.stage="annotation-targets";
      const annotationCall={id:"annotation-target",name:"read",arguments:{path:"fixture.txt"}};
      await showScene("annotation-targets",{call:annotationCall});
      const selectAnnotationTarget=async selector=>{
        const element=document.querySelector(selector),range=document.createRange();
        check(element,"missing annotation target: "+selector);range.selectNodeContents(element);
        getSelection().removeAllRanges();getSelection().addRange(range);await wait();
      };
      for(const selector of [".before-label p",".thinking-body p",".tool-term-output",".tool-row:not(.tool-group) .tool-target"]){
        await selectAnnotationTarget(selector);
        check(document.querySelector(".annotation-popover > button"),"response and execution content must remain annotatable: "+selector);
      }
      for(const selector of [".thinking > summary",".thinking.active",".tool-verb",".tool-meta",".tool-group > summary .tool-target",".response-footer strong",".response-footer time","article > button"]){
        await selectAnnotationTarget(selector);
        check(!document.querySelector(".annotation-popover"),"UI labels must not offer annotation: "+selector);
      }
      const mixedRange=document.createRange();mixedRange.setStartBefore(document.querySelector(".before-label"));mixedRange.setEndAfter(document.querySelector(".after-label"));
      getSelection().removeAllRanges();getSelection().addRange(mixedRange);await wait();
      check(!document.querySelector(".annotation-popover"),"content endpoints must not allow UI labels in the middle of a quote");
      getSelection().removeAllRanges();
      metrics.annotationTargets=true;
      metrics.stage="tool-annotations";
      function ToolAnnotationFixture(props){
        const [items,setItems]=createSignal([]);
        const call=createMemo(()=>({id:"annotated-tool",name:props.grouped?"read":"bash",arguments:props.grouped?{path:"file.txt"}:{command:"echo repeated"}}));
        const state={status:"done",result:{content:[{type:"text",text:"Repeated tool passage\\nRepeated tool passage"}]}};
        return <><article class="message assistant">{props.grouped?<ToolGroup calls={[call()]} tools={{[call().id]:state}} live={false}/>:<ToolBlock call={call()} state={state} live={false}/>}</article>
          <AnnotationPopover onAdd={(annotation,range)=>{const id=crypto.randomUUID();rememberAnnotationRange(id,range);setItems(items=>[...items,{id,...annotation}]);}}/>
          <AnnotationDrafts annotations={items()} onRemove={id=>setItems(items=>items.filter(item=>item.id!==id))}/></>;
      }
      for(const grouped of [false,true]){
        await showScene("tool-annotations",{grouped});
        if(grouped){await click(document.querySelector(".tool-group > summary"));await click(document.querySelector(".tool-group-body > details > summary"));}
        const source=document.querySelector(grouped?".tool-body pre":".tool-term-output");
        const walker=document.createTreeWalker(source,NodeFilter.SHOW_TEXT);let selectedText;
        for(let node=walker.nextNode();node;node=walker.nextNode()) if(node.textContent.includes("Repeated tool passage"))selectedText=node;
        const range=document.createRange(),quote="Repeated tool passage",offset=selectedText.textContent.lastIndexOf(quote);
        range.setStart(selectedText,offset);range.setEnd(selectedText,offset+quote.length);
        getSelection().removeAllRanges();getSelection().addRange(range);
        await until(()=>document.querySelector(".annotation-popover > button"),"tool text selection must offer annotation");
        await click(document.querySelector(".annotation-popover > button"));
        await click(document.querySelector('.annotation-popover button[type="submit"]'));
        const marked=[...CSS.highlights.get("pig-annotation-saved")][0];
        check(marked.toString()===quote && marked.startContainer===selectedText,"annotation must mark the exact repeated occurrence in tool output");
        const firstText=document.createTreeWalker(source,NodeFilter.SHOW_TEXT).nextNode();
        const firstRange=document.createRange(),firstOffset=firstText.textContent.indexOf(quote);
        firstRange.setStart(firstText,firstOffset);firstRange.setEnd(firstText,firstOffset+quote.length);
        getSelection().removeAllRanges();getSelection().addRange(firstRange);
        await until(()=>document.querySelector(".annotation-popover > button"),"another tool annotation must remain available");
        await click(document.querySelector(".annotation-popover > button"));await click(document.querySelector('.annotation-popover button[type="submit"]'));
        check(CSS.highlights.get("pig-annotation-saved")?.size===2,"tool annotations must keep independent exact source ranges");
        const tool=document.querySelector('details[data-tool-call-id="annotated-tool"]');
        await click(tool.querySelector("summary"));
        check(!tool.open && source.isConnected && marked.toString()===quote,"an annotated body must keep its exact source range while closed");
        if(grouped){await click(document.querySelector(".tool-group > summary"));check(source.isConnected && marked.toString()===quote,"closing an ancestor group must protect annotated child ranges");await click(document.querySelector(".tool-group > summary"));}
        await click(tool.querySelector("summary"));
        const chip=document.querySelector(".composer-annotation");chip.dispatchEvent(new MouseEvent("mouseenter"));
        check(visible(source) && CSS.highlights.get("pig-annotation-active")?.has(marked),"reopened tool annotations must still highlight the original source");
        chip.dispatchEvent(new MouseEvent("mouseleave"));getSelection().removeAllRanges();
        const rect=marked.getClientRects()[0];source.dispatchEvent(new MouseEvent("click",{bubbles:true,clientX:rect.left+2,clientY:rect.top+2}));
        check(document.activeElement===chip && CSS.highlights.has("pig-annotation-active"),"reopened source clicks must still focus their annotation chip");
        await click(tool.querySelector("summary"));
        if(grouped)await click(document.querySelector(".tool-group > summary"));
        await click(document.querySelector(".annotation-remove"));
        check(source.isConnected && CSS.highlights.get("pig-annotation-saved")?.size===1,"removing one annotation must not discard another annotation's protected body");
        await click(document.querySelector(".annotation-remove"));
        await until(()=>!source.isConnected,"removing the last annotation must release the closed protected body");
        check(!CSS.highlights.has("pig-annotation-saved") && !CSS.highlights.has("pig-annotation-active"),"last annotation removal must clear all highlights");
        if(grouped){
          await until(()=>!document.querySelector(".tool-group-body"),"the unprotected parent group's closing motion must finish");
          check(!document.querySelector(".tool-group-body"),"annotation removal must also release the closed parent group");
        }
      }
      metrics.toolAnnotationsPreserved=true;
      metrics.stage="ui-design-contracts";
      const cardClasses=["settings-card","market-card","installed-card","annotation-card","composer-tray-panel","response-error","provider-usage-card"];
      await showScene("card-swatches",{classes:cardClasses});
      await until(()=>document.getAnimations().every(animation=>animation.playState!=="running"||!Number.isFinite(animation.effect.getComputedTiming().endTime)),"card entrance motion must settle before checking permanent opacity");
      const swatch=document.createElement("canvas");swatch.width=swatch.height=1;const paint=swatch.getContext("2d");
      for(const name of cardClasses){
        const style=getComputedStyle(document.querySelector("."+name));paint.clearRect(0,0,1,1);paint.fillStyle=style.backgroundColor;paint.fillRect(0,0,1,1);
        const alpha=paint.getImageData(0,0,1,1).data[3];
        check(alpha>0 && alpha<255,"normal Card background must be translucent: "+name);
        check(style.opacity==="1","Card text/icons must not fade with the background: "+name);
      }
      const contractOutput=Array.from({length:40},()=>"wide output ".repeat(80)).join("\\n");
      const oldFontScale=document.documentElement.style.getPropertyValue("--font-scale");
      for(const width of [280,760])for(const scale of [1,1.25]){
        document.documentElement.style.setProperty("--font-scale",String(scale));
        await showScene("preview-contract",{viewKey:width+":"+scale,width,output:contractOutput});
        const frame=document.querySelector(".tool-term-output").getBoundingClientRect(),diffRect=document.querySelector(".tool-diff").getBoundingClientRect();
        check(Math.abs(frame.left-diffRect.left)<=1 && Math.abs(frame.right-diffRect.right)<=1,"terminal and file frames must align at narrow/wide widths and changed font sizes");
        checkPreviewRows(document.querySelector(".tool-term-output"));checkPreviewRows(document.querySelector(".tool-diff"));
      }
      if(oldFontScale)document.documentElement.style.setProperty("--font-scale",oldFontScale);else document.documentElement.style.removeProperty("--font-scale");
      const beforeMoreChats=useStore.getState();
      const moreChatsCwd="centered-more-chats-fixture";
      useStore.setState({sessions:{...beforeMoreChats.sessions,[moreChatsCwd]:Array.from({length:8},(_,i)=>({id:"centered-chat-"+i,cwd:moreChatsCwd,title:"Chat "+i,modified:8-i}))}});flush();
      for(const width of [180,240])for(const scale of [1,1.25]){
        document.documentElement.style.setProperty("--font-scale",String(scale));
        await showScene("more-chats",{viewKey:width+":"+scale,width,cwd:moreChatsCwd});
        const toggle=document.querySelector(".more-chats");
        const checkCentered=()=>{
          const bounds=toggle.getBoundingClientRect(),icon=toggle.querySelector("svg").getBoundingClientRect();
          check(Math.abs((icon.left+icon.right-bounds.left-bounds.right)/2)<=0.5,"chat list toggle icon must be horizontally centered in its hit target");
          check(Math.abs((icon.top+icon.bottom-bounds.top-bounds.bottom)/2)<=0.5,"chat list toggle icon must be vertically centered in its hit target");
        };
        check(toggle.getAttribute("aria-expanded")==="false","chat list must start collapsed");checkCentered();
        const height=toggle.getBoundingClientRect().height;
        await click(toggle);
        check(toggle.getAttribute("aria-expanded")==="true","chat list must expand");checkCentered();
        const shownRows=[...document.querySelectorAll(".thread-row")];
        check(shownRows.length===8&&shownRows.slice(5).every(row=>row.getAnimations().length===1)&&shownRows.slice(0,5).every(row=>!row.getAnimations().length),"only rows revealed by the toggle grow in");
        check(toggle.getBoundingClientRect().height===height,"toggle height must not change on expansion");
        await click(toggle);checkCentered();
      }
      await showScene("empty");
      useStore.setState(beforeMoreChats,true);flush();
      if(oldFontScale)document.documentElement.style.setProperty("--font-scale",oldFontScale);else document.documentElement.style.removeProperty("--font-scale");
      metrics.moreChatsCentered=true;
      await showScene("sidebar-footer");
      const sidebar=document.querySelector(".sidebar").getBoundingClientRect(),footer=document.querySelector(".sidebar-footer").getBoundingClientRect(),list=document.querySelector(".project-list").getBoundingClientRect();
      check(Math.abs(footer.top-list.bottom-(sidebar.bottom-footer.bottom))<=1 && footer.top-list.bottom>=12,"sidebar icons need equal top/bottom breathing room");
      metrics.uiDesignContracts={translucentCards:cardClasses.length,alignedPreviewVariants:4,terminalRingInset:1,sidebarSpacing:true};
      metrics.stage="scrollbar-geometry";
      // Paint real native scrollbars: computed styles alone cannot detect the
      // bottom-right corner's contribution or a thumb clipped by an ancestor.
      const scrollbarStyle=document.createElement("style");
      scrollbarStyle.textContent='::-webkit-scrollbar-thumb{background-color:rgb(255,0,255)!important}.scrollbar-audit{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;padding:12px}.scrollbar-audit section{min-width:0}.scrollbar-audit .audit-scroller{position:relative;inset:auto;width:100%;height:100px;min-height:0;max-height:100px;max-width:none;margin:0;flex:none}.scrollbar-audit main{display:block;height:auto;margin:0;box-shadow:none}.scrollbar-audit dialog{display:block}.scrollbar-audit .slash-options{position:relative;bottom:auto}.scrollbar-audit .composer{padding:10px 12px}.scrollbar-audit label{display:block;font-size:11px}.scrollbar-audit .audit-scroller[data-axis="x"]{overflow-x:auto;overflow-y:hidden}.scrollbar-audit .audit-scroller[data-axis="y"]{overflow-x:hidden;overflow-y:auto}';
      document.head.append(scrollbarStyle);
      const cases=[
        ["shell-both",'<div class="tool-body"><pre class="tool-term-output audit-scroller"></pre></div>'],
        ["shell-horizontal",'<div class="tool-body"><pre class="tool-term-output audit-scroller" data-axis="x"></pre></div>'],
        ["shell-vertical",'<div class="tool-body"><pre class="tool-term-output audit-scroller" data-axis="y"></pre></div>'],
        ["horizontal-stable-gutter",'<pre class="audit-scroller" data-axis="x" style="scrollbar-gutter:stable;white-space:pre"></pre>'],
        ["edit",'<div class="tool-body"><pre class="tool-diff audit-scroller"></pre></div>'],
        ["grep",'<div class="tool-body"><pre class="tool-code tool-grep-output audit-scroller"></pre></div>'],
        ["markdown",'<div class="prose"><pre class="audit-scroller"></pre></div>'],
        ["markdown-table",'<div class="prose"><div class="markdown-table-scroll audit-scroller" data-axis="x"></div></div>'],
        ["read",'<div class="tool-body"><div class="message-content literal"><pre class="audit-scroller"></pre></div></div>'],
        ["sidebar",'<div class="project-list audit-scroller"></div>'],
        ["conversation",'<main><div class="chat-shell"><div class="thread-scroll audit-scroller" data-axis="y"></div></div></main>'],
        ["content-page",'<main><div class="content-page audit-scroller" data-axis="y"></div></main>'],
        ["provider-groups",'<div class="provider-groups audit-scroller"></div>'],
        ["provider-usage",'<div class="provider-usage-card"><ul class="provider-usage-list audit-scroller" data-axis="y"></ul></div>'],
        ["provider-detail",'<div class="provider-detail audit-scroller"></div>'],
        ["provider-utility",'<div class="provider-utility-panel audit-scroller"></div>'],
        ["provider-filters",'<fieldset class="provider-filters audit-scroller" data-axis="x"></fieldset>'],
        ["settings-nav",'<nav class="settings-nav audit-scroller" data-axis="x"></nav>'],
        ["settings-nav-vertical",'<nav class="settings-nav audit-scroller" data-axis="y"></nav>'],
        ["settings-content",'<section class="settings-content audit-scroller" data-axis="y"></section>'],
        ["slash-options",'<div class="slash-options audit-scroller"></div>'],
        ["models",'<div class="picker-panel model-panel" style="position:static;width:100%"><div class="model-results audit-scroller"></div></div>'],
        ["fonts",'<div class="font-picker-panel" style="padding:6px"><div class="font-picker-list audit-scroller"></div></div>'],
        ["notification-history",'<div class="notification-panel" style="position:static;width:100%"><div class="notification-history audit-scroller"></div></div>'],
        ["oauth",'<dialog class="dialog-frame audit-scroller" open></dialog>'],
        ["sdk-dialog",'<dialog class="sdk-request audit-scroller" open></dialog>'],
        ["session-task",'<div class="session-task-output"><pre class="audit-scroller"></pre></div>'],
        ["session-document",'<div class="session-document audit-scroller"></div>'],
        ["composer-editor",'<form class="composer"><textarea class="audit-scroller" data-axis="y"></textarea></form>'],
        ["user-editor",'<div class="user-bubble"><form class="user-edit"><textarea class="audit-scroller" data-axis="y"></textarea></form></div>'],
        ["annotation-editor",'<div class="annotation-popover" style="position:static"><form style="width:100%"><textarea class="audit-scroller" data-axis="y"></textarea></form></div>'],
        ["image-thumbnails",'<div class="image-thumbnails audit-scroller"></div>'],
        ["image-viewer-thumbs",'<div class="image-viewer-thumbs audit-scroller"></div>'],
        ["image-viewport",'<div class="image-viewer-viewport audit-scroller"></div>'],
        ["extension-dialogs",'<div class="extension-dialogs audit-scroller"></div>'],
        ["toasts",'<div class="notifications audit-scroller"></div>'],
        ["custom-record",'<div class="custom-record"><pre class="audit-scroller"></pre></div>'],
      ];
      const screenshot=async()=>{
        window.__scrollbarCapture=true;
        await until(()=>typeof window.__scrollbarCapture==="string","missing native scrollbar screenshot");
        const image=new Image();image.src="data:image/png;base64,"+window.__scrollbarCapture;await image.decode();
        const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;const context=canvas.getContext("2d");context.drawImage(image,0,0);
        delete window.__scrollbarCapture;
        return context.getImageData(0,0,image.width,image.height);
      };
      function thumb(image,element,axis){
        const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
        const left=Math.round(rect.left+parseFloat(style.borderLeftWidth)),right=Math.round(rect.right-parseFloat(style.borderRightWidth));
        const top=Math.round(rect.top+parseFloat(style.borderTopWidth)),bottom=Math.round(rect.bottom-parseFloat(style.borderBottomWidth));
        const start=axis==="x"?left:top,end=axis==="x"?right:bottom,points=[];
        for(let p=start;p<end;p++){
          const x=axis==="x"?p:right-4,y=axis==="x"?bottom-4:p,index=(y*image.width+x)*4;
          if(image.data[index]>180 && image.data[index+1]<60 && image.data[index+2]>180)points.push(p);
        }
        check(points.length>4,"native thumb must be visible and unclipped: "+element.dataset.name+"/"+axis);
        return {leading:points[0]-start,trailing:end-1-points.at(-1),length:points.length};
      }
      metrics.scrollbars=[];
      for(const width of [960,720])for(let batch=0;batch<cases.length;batch+=9){
        await showScene("scrollbar-audit",{width,html:cases.slice(batch,batch+9).map(([name,html])=>'<section><label>'+name+'</label>'+html+'</section>').join("")});
        const scrollers=[...document.querySelectorAll(".audit-scroller")];
        scrollers.forEach((element,index)=>{
          element.dataset.name=cases[batch+index][0];
          check(getComputedStyle(element).scrollbarWidth==="auto","native thin scrollbars must not bypass track insets: "+element.dataset.name);
          const text=("scrollbar fixture ".repeat(30)+"\\n").repeat(40);
          if(element.tagName==="TEXTAREA")element.value=text;else if(element.tagName==="PRE")element.textContent=text;else{const child=document.createElement("div");child.style.cssText="flex:none;width:1800px;height:600px";child.textContent="Scroll content";element.append(child);}
          element.scrollTop=0;element.scrollLeft=0;
        });
        await wait();
        const before=await screenshot();
        const starts=scrollers.map(element=>({x:element.scrollWidth>element.clientWidth && getComputedStyle(element).overflowX!=="hidden"?thumb(before,element,"x"):null,y:element.scrollHeight>element.clientHeight && getComputedStyle(element).overflowY!=="hidden"?thumb(before,element,"y"):null}));
        scrollers.forEach(element=>{element.scrollTop=1e6;element.scrollLeft=1e6;});await wait();
        const after=await screenshot();
        scrollers.forEach((element,index)=>{
          const axes=[];
          for(const axis of ["x","y"]){
            const start=starts[index][axis];if(!start)continue;
            const end=thumb(after,element,axis),inset=parseFloat(getComputedStyle(element).getPropertyValue("--scrollbar-inset"));
            check(Math.abs(start.leading-end.trailing)<=1,"native track must have equal end insets: "+JSON.stringify({name:element.dataset.name,width,axis,start,end}));
            check(start.leading>=inset && end.trailing>=inset,"thumb must clear rounded corners: "+element.dataset.name+"/"+axis);
            check(Math.abs(start.length-end.length)<=1,"thumb must not be clipped at either extreme: "+element.dataset.name+"/"+axis);
            check((axis==="x"?element.scrollLeft:element.scrollTop)>0,"all content must remain reachable: "+element.dataset.name+"/"+axis);
            axes.push(axis);
          }
          check(axes.length>0,"fixture must exercise a native scrollbar: "+element.dataset.name);
          metrics.scrollbars.push({name:element.dataset.name,width,axes});
        });
      }
      scrollbarStyle.remove();
      if(window.__renderError)throw Error(window.__renderError);
      window.__transcriptReport={ok:true,metrics};
      }
      void runTranscriptFixture().catch(error=>window.__transcriptFail(error));
    `,
      );
      const cssFiles = new Set([
        fileURLToPath(new URL("./styles.css", import.meta.url)),
        fileURLToPath(import.meta.resolve("katex/dist/katex.min.css")),
      ]);
      const built = await Bun.build({
        entrypoints: [entry],
        target: "browser",
        format: "esm",
        minify: true,
        define: { "process.env.NODE_ENV": '"production"' },
        loader: { ".svg": "text" },
        plugins: [
          solidBunPlugin(),
          await renderWorkerFixturePlugin(),
          {
            name: "isolated-host",
            setup(build) {
              build.onLoad({ filter: /\.css$/ }, ({ path }) => {
                cssFiles.add(path);
                return { loader: "js", contents: "" };
              });
              build.onLoad({ filter: /[\\/]rpc\.ts$/ }, () => ({
                loader: "ts",
                contents: `
          const noop=()=>{};export const rpc={request:new Proxy({},{get:(_,method)=>async params=>{
            if(window.__requests?.[method])return window.__requests[method](params);
            if(method==="getSessionHistory")return window.__getSessionHistory(params);
            if(method==="listFontFamilies")return [];
            if(method==="syncDraft")return {applied:true,draft:{...params.content,revision:params.expectedRevision+1}};
            return {};
          }}),send:new Proxy({},{get:()=>noop})};
          const sendListeners=new Set();let sendTick=0,sendState;
          Object.defineProperty(window,"__sendState",{configurable:true,get:()=>sendState,set:value=>{
            sendState=value;sendTick++;
            for(const notify of [...sendListeners])notify();
          }});
          export const sends={subscribe:notify=>{sendListeners.add(notify);return()=>sendListeners.delete(notify);},getTick:()=>sendTick,read:()=>sendState,optimistic:()=>[],pendingSteering:()=>[],queued:()=>[],retained:()=>[],send:async(_address,_content,_attachments,delivery)=>{window.__sendCount=(window.__sendCount??0)+1;window.__sendModes?.push(delivery);}};
          export const ensureSessionRuntime=()=>Promise.resolve();
          export const updateAppearance=noop,updateSettings=noop,updateUiPreferences=noop,refreshSessions=noop,refresh=()=>window.__refresh?.()??Promise.resolve(),requestSelection=(_address,request)=>request(),connectRuntime=noop,initRuntimeConnection=noop,cancelOpening=noop,openChat=noop,openRemoteDraft=noop,startOpeningChat=noop,showPendingOpen=noop,openChatLink=noop,forkChat=noop,regenerate=noop,initSessionLinks=noop,initSessionReadTracking=noop,reconnectRuntime=noop;
        `,
              }));
            },
          },
        ],
      });
      expect(built.success, built.logs.map(String).join("\n")).toBe(true);
      const script = await built.outputs[0].text();
      await Bun.write(join(dir, "fixture.js"), script);
      const cssEntry = join(dir, "styles.css");
      await Bun.write(
        cssEntry,
        [...cssFiles]
          .map(
            (path) => `@import ${JSON.stringify(path.replaceAll("\\", "/"))};`,
          )
          .join("\n"),
      );
      const styles = await buildStyles({
        configFile: false,
        root: dir,
        logLevel: "silent",
        plugins: [tailwindcss()],
        build: {
          write: false,
          assetsInlineLimit: Number.POSITIVE_INFINITY,
          rollupOptions: { input: cssEntry },
        },
      });
      if (Array.isArray(styles) || !("output" in styles))
        throw new Error("Expected one stylesheet build");
      const css = styles.output.find(
        (asset) => asset.type === "asset" && asset.fileName.endsWith(".css"),
      );
      if (css?.type !== "asset")
        throw new Error("Missing production stylesheet");
      await Bun.write(join(dir, "fixture.css"), css.source);
      const html = join(dir, "index.html");
      const errorBootstrap = `
      (()=>{
        const fail=error=>{
          window.__renderError??=String(error?.stack??error);
          window.__transcriptReport={ok:false,error:String(error),stack:error?.stack,metrics:window.__transcriptMetrics};
        };
        window.__transcriptFail=fail;
        window.addEventListener("error",event=>{
          if(event instanceof ErrorEvent||event.target instanceof HTMLScriptElement)
            fail(event.error??event.message??"Fixture script error");
        },true);
        window.addEventListener("unhandledrejection",event=>fail(event.reason));
      })();
      `;
      await Bun.write(
        html,
        `<!doctype html><meta charset="utf-8"><script>${errorBootstrap}</script><link rel="stylesheet" href="fixture.css"><div id="root"></div><script type="module" src="fixture.js"></script>`,
      );
      const browser = await fixtureBrowser(
        edge,
        dir,
        pathToFileURL(html).href,
        {
          width: 1100,
          height: 800,
        },
      );
      const { command } = browser;
      try {
        type Report = { ok: boolean; metrics: { wheels: unknown[] } };
        type Evaluation = {
          result: {
            value: {
              wheel?: Record<string, unknown>;
              input?: { text: string };
              capture?: boolean;
              report?: Report;
            };
          };
          exceptionDetails?: unknown;
        };
        let report: Report | undefined;
        const deadline = Date.now() + 100_000;
        while (!report) {
          if (Date.now() > deadline) {
            const debug = await command("Runtime.evaluate", {
              expression:
                "({ready:document.readyState,metrics:window.__transcriptMetrics,text:document.body.innerText.slice(-500)})",
              returnByValue: true,
            });
            throw new Error(`UI fixture timed out: ${JSON.stringify(debug)}`);
          }
          let result: Evaluation;
          try {
            result = await command<Evaluation>("Runtime.evaluate", {
              expression:
                "({wheel:window.__transcriptWheel,input:window.__transcriptInput,capture:window.__scrollbarCapture===true,report:window.__transcriptReport})",
              returnByValue: true,
            });
          } catch (error) {
            // A new target may still be replacing its initial about:blank document.
            if (
              error instanceof Error &&
              error.message === "Execution context was destroyed."
            )
              continue;
            throw error;
          }
          expect(
            result.exceptionDetails,
            JSON.stringify(result),
          ).toBeUndefined();
          const state = result.result.value;
          if (state.wheel) {
            await command("Input.dispatchMouseEvent", state.wheel);
            await command("Runtime.evaluate", {
              expression: "delete window.__transcriptWheel",
            });
          }
          if (state.input) {
            await command("Input.insertText", state.input);
            await command("Runtime.evaluate", {
              expression: "delete window.__transcriptInput",
            });
          }
          if (state.capture) {
            const captureStarted = performance.now();
            const screenshot = await command<{ data: string }>(
              "Page.captureScreenshot",
              { format: "png" },
            );
            await command("Runtime.evaluate", {
              expression: `window.__scrollbarCapture=${JSON.stringify(screenshot.data)}`,
            });
            if (process.env.PIG_UI_PROFILE)
              console.info(
                "Scrollbar capture",
                JSON.stringify({
                  ms: performance.now() - captureStarted,
                  bytes: screenshot.data.length,
                }),
              );
          }
          report = state.report;
          if (!report) await Bun.sleep(25);
        }
        if (process.env.PIG_UI_SCREENSHOT) {
          const screenshot = await command<{ data: string }>(
            "Page.captureScreenshot",
            { format: "png" },
          );
          await Bun.write(
            process.env.PIG_UI_SCREENSHOT,
            Buffer.from(screenshot.data, "base64"),
          );
        }
        for (const [variable, filename] of [
          ["__portraitTableScreenshot", "pig-markdown-table-portrait.png"],
          ["__wideTableScreenshot", "pig-markdown-table-wide.png"],
          ["__responseSpacingScreenshot", "pig-response-spacing.png"],
          ["__jumpButtonScreenshot", "pig-scroll-to-bottom.png"],
          ["__modelPickerScreenshot", "pig-model-picker.png"],
          ["__defaultModelScreenshot", "pig-default-model-settings.png"],
        ]) {
          const screenshot = await command<{ result: { value?: string } }>(
            "Runtime.evaluate",
            { expression: `window.${variable}`, returnByValue: true },
          );
          if (screenshot.result.value)
            await Bun.write(
              join(tmpdir(), filename),
              Buffer.from(screenshot.result.value, "base64"),
            );
        }
        expect(report.ok, JSON.stringify(report)).toBe(true);
        expect(report.metrics.wheels.length).toBeGreaterThanOrEqual(10);
        console.info(
          "Native transcript Edge regression",
          JSON.stringify(report.metrics),
        );
        passed = true;
      } finally {
        try {
          await browser.evaluate("window.__fixtureDispose?.()");
        } finally {
          await browser.close();
        }
      }
    } finally {
      if (passed) await removeFixtureDirectory(dir);
      else console.error("Failed Edge fixture retained at", dir);
    }
  },
  150_000,
);
