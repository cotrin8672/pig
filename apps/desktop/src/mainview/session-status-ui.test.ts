import { test } from "bun:test";
import { existsSync } from "node:fs";
import {
  fixtureEdge,
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

const local = (path: string) => fixtureImport(new URL(path, import.meta.url));

test(
  "session action ownership preserves unchanged forms and resets only guarded envelopes",
  () =>
    runUiFixture(
      "session-action-owners",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,flush}=await import("solid-js");
    const {SessionPanel}=await import(${local("./SessionPanel.tsx")});
    await import(${local("./styles.css")});
    ${fixtureHelpers}
    const source={label:'Fixture',scope:{kind:'session',id:'session'},freshness:'live'};
    const action=label=>({id:label,label,command:'apply',input:{},confirmation:'Confirm change',fields:[{name:'note',label:'Note'}]});
    const initial={generation:'g1',commands:[{adapterId:'fixture',id:'apply',title:'Apply',busy:false}],keymaps:[],diagnostics:[],views:[
      {adapterId:'fixture',revision:1,view:{id:'status',title:'Status',source,kind:'status',tone:'info',text:'Status',actions:[action('Guarded')]}},
      {adapterId:'fixture',revision:1,view:{id:'annotations',title:'Annotations',source,kind:'annotations',threads:[
        {id:'thread',state:'open',target:{resource:{kind:'file',id:'fixture'},resolution:'outdated'},comments:[],actions:[action('Unguarded')]}
      ]}}
    ]};
    let update,calls=0,release;
    const pending=new Promise(resolve=>release=resolve);
    const dispose=render(()=>{
      const [state,setState]=createSignal(initial);update=setState;
      return <SessionPanel state={state()} initialTab="info" onAction={()=>{calls++;return pending;}} onReload={async()=>{}}/>;
    },document.getElementById('root'));flush();await wait();
    const form=label=>document.querySelector('.session-action[aria-label="'+label+'"]');
    const input=label=>form(label).querySelector('input');
    const type=(label,value)=>{const field=input(label);field.value=value;field.dispatchEvent(new InputEvent('input',{bubbles:true}));flush();};
    const submit=label=>form(label).dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true}));
    type('Guarded','kept');type('Unguarded','thread text');submit('Guarded');flush();
    const guarded=input('Guarded'),unguarded=input('Unguarded');
    check(!!form('Guarded').querySelector('.session-confirmation'),'first submission arms confirmation');
    update(state=>({...state,views:state.views.map(envelope=>({...envelope,view:{...envelope.view,title:'Updated title'}}))}));flush();
    check(input('Guarded')===guarded&&guarded.value==='kept'&&!!form('Guarded').querySelector('.session-confirmation'),'same envelope identity retains input and confirmation');
    update(state=>({...state,views:state.views.map(envelope=>({...envelope,revision:2}))}));flush();
    check(input('Guarded')!==guarded&&input('Guarded').value===''&&!form('Guarded').querySelector('.session-confirmation'),'revision change resets only the guarded form');
    check(input('Unguarded')===unguarded&&unguarded.value==='thread text','revision does not add a reset to unguarded thread actions');
    const revisionInput=input('Guarded');
    update(state=>({...state,generation:'g2'}));flush();
    check(input('Guarded')!==revisionInput&&input('Unguarded')===unguarded,'generation reset retains the original boundary scope');
    submit('Guarded');flush();submit('Guarded');submit('Guarded');flush();
    check(calls===1,'synchronous action latch rejects a second submission before signal flush');
    release();await wait();
    check(!form('Guarded').querySelector('button[type="submit"]').disabled,'completion releases the action');
    dispose();
  `,
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "chat and project status dots keep their soft glow in every state",
  () =>
    runUiFixture(
      "session-status-glow",
      `
      const {render}=await import("@solidjs/web");
      const {For,flush}=await import("solid-js");
      await import(${local("./styles.css")});
      const {IndicatorDot}=await import(${local("./IndicatorDot.tsx")});
      ${fixtureHelpers}
      const states=['running','completed','waiting','failed'];
      const disposeRoot=render(()=><aside class="sidebar" style={{width:'260px',padding:'32px',gap:'24px'}}><For each={['session-status-slot','project-activity']}>{slot=><For each={states}>{state=><div style={{display:'flex','align-items':'center',gap:'16px',height:'32px'}}><span class={slot}><IndicatorDot state={state}/></span><span>{slot}: {state}</span></div>}</For>}</For></aside>,document.getElementById('root'));flush();
      await wait();
      const dots=[...document.querySelectorAll('.session-dot')];
      for(const dot of dots){
        const style=getComputedStyle(dot);
        check(style.width==='6px'&&style.height==='6px','status must retain its dimensions');
        check(style.boxShadow!=='none','every status must keep a soft glow');
        if(dot.classList.contains('running')){
          check(style.animationName==='session-dot-breathe','only running status should breathe');
          const animation=dot.getAnimations()[0];
          // Compositor-only: box-shadow keyframes restyle the page every frame while a chat runs.
          const animated=new Set(animation.effect.getKeyframes().flatMap(frame=>Object.keys(frame).filter(key=>!['offset','computedOffset','easing','composite'].includes(key))));
          check([...animated].every(key=>key==='opacity'||key==='transform'),'running dot must animate only compositor properties: '+[...animated]);
          animation.pause();animation.currentTime=0;
        }else{
          check(style.animationName==='none','non-running status must not pulse');
          check(style.backgroundColor===style.color,'glow and core must use the status color');
        }
      }
      await wait();
      const pixel=await capturePixels();
      for(const dot of dots){
        const bounds=dot.getBoundingClientRect();
        const y=bounds.top+bounds.height/2;
        const halo=pixel(bounds.right+2,y),background=pixel(bounds.right+9,y);
        check(halo.slice(0,3).some((value,index)=>Math.abs(value-background[index])>=2),'soft glow must be visible outside the dot: '+dot.className);
      }
      disposeRoot();
      `,
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "composer counters open one section in the composer tray and close when toggled",
  () =>
    runUiFixture(
      "composer-counter-tray",
      `
      const {render}=await import("@solidjs/web");
      const {flush}=await import("solid-js");
      const {SessionIndicators}=await import(${local("./SessionIndicators.tsx")});
      const {SessionPanel}=await import(${local("./SessionPanel.tsx")});
      const {MessageQueue}=await import(${local("./MessageQueue.tsx")});
      const {ComposerTrayScope,ComposerTraySlot}=await import(${local("./ComposerTray.tsx")});
      const {addressKey}=await import(${local("./chat-snapshot.ts")});
      const {useStore}=await import(${local("./store.ts")});
      await import(${local("./styles.css")});
      ${fixtureHelpers}
      const address={hostId:'fixture',sessionId:'counters',epoch:1},key=addressKey(address);
      const statuses=[{key:'lint',text:'Lint warning'}],widgets=[{key:'plan',lines:['Next step']}];
      const pending=Array.from({length:8},(_,i)=>({id:'pending-'+i,content:{text:'Pending message '+i,pastes:[],images:[]}}));
      useStore.setState({extensionStatuses:{[key]:{statuses,widgets}}});
      const disposeRoot=render(()=><div class="composer-dock" style={{right:'auto',width:'428px'}}><ComposerTrayScope>
        <MessageQueue steering={pending.slice(0,2)} items={pending.slice(2)} onEdit={()=>{}} onDelete={()=>{}}/>
        <ComposerTraySlot/>
        <form class="composer">
          <SessionPanel configError="Missing config" onAction={async()=>{}} onReload={async()=>{}}/>
          <SessionIndicators address={address}/>
        </form>
      </ComposerTrayScope></div>,document.getElementById('root'));flush();
      const form=document.querySelector('form'),tray=()=>[...document.querySelectorAll('.composer-tray-panel')];
      const info=form.querySelector('.session-activity button');
      const [status,widget]=form.querySelectorAll('.session-indicators button');
      const aligned=p=>{
        const frame=form.getBoundingClientRect(),box=p.getBoundingClientRect();
        return Math.abs(box.left-frame.left-18)<1&&Math.abs(frame.right-box.right-18)<1&&Math.abs(frame.top-box.bottom)<1;
      };
      const settle=()=>new Promise(resolve=>setTimeout(resolve,450));
      check(!tray().length,'counter contents stay unrendered until a counter is opened');
      await settle();
      const queue=document.querySelector('.message-queue ol'),queueRows=[...queue.children];
      check(queueRows.length===8&&queue.clientHeight>=240&&queue.scrollHeight<=queue.clientHeight,'all steering and queue rows are visible without scrolling');
      check(getComputedStyle(queue).maxHeight==='none'&&getComputedStyle(queue).overflowY==='visible','the queue has no height cap or scroll container');
      check(queueRows.at(-1).getBoundingClientRect().bottom<=queue.closest('.message-queue').getBoundingClientRect().bottom,'the last queued row is inside the full-height tray');
      const heightMotion=p=>p?.getAnimations().find(a=>a.transitionProperty==='height');
      const sampleHeight=async(p,time)=>{
        const animation=heightMotion(p);
        check(animation?.effect.getTiming().duration===120,'counter trays use the sidebar collapse timing');
        animation.pause();animation.currentTime=time;await wait();
        const box=p.getBoundingClientRect(),frame=form.getBoundingClientRect();
        check(box.height>1&&box.height<p.scrollHeight-1,'the tray actually changes height, not just its animation state');
        check(Math.abs(box.bottom-frame.top)<1,'the moving tray stays on the composer edge');
        check(JSON.stringify(frame)===formBounds,'opening and closing do not move the composer');
        animation.finish();await wait();
      };
      let formBounds=JSON.stringify(form.getBoundingClientRect());
      info.click();
      await until(()=>heightMotion(tray()[0]),'the tray starts to rise out of the composer');
      await sampleHeight(tray()[0],60);
      await settle();
      check(tray().length===1&&tray()[0].textContent.includes('Missing config')&&aligned(tray()[0]),'activity opens in the tray on the composer edge');
      widget.click();await settle();
      check(tray().length===1&&tray()[0].textContent.includes('Next step')&&info.getAttribute('aria-expanded')==='false','opening the other group closes activity');
      useStore.setState({extensionStatuses:{[key]:{statuses,widgets:[{key:'plan',lines:Array.from({length:32},(_,i)=>'Step '+i)}]}}});flush();await settle();
      const expanded=tray()[0],expandedStyle=getComputedStyle(expanded);
      check(expandedStyle.maxHeight==='none'&&!['auto','scroll','hidden'].includes(expandedStyle.overflowY),'the chip tray has no height cap or scroll container');
      check(expanded.scrollHeight<=expanded.clientHeight&&expanded.querySelector('pre').getBoundingClientRect().bottom<=expanded.getBoundingClientRect().bottom,'a long widget is fully displayed, not clipped to the old panel limit');
      status.click();await settle();
      check(tray().length===1&&tray()[0].textContent.includes('Lint warning')&&!tray()[0].textContent.includes('Next step'),'switching counters shows one section');
      document.querySelector('.composer-dock').style.width='318px';await wait();
      check(aligned(tray()[0]),'the tray follows a pane-only width change');
      formBounds=JSON.stringify(form.getBoundingClientRect());
      const closing=tray()[0];
      status.click();
      await until(()=>closing.inert&&heightMotion(closing),'the closing tray retains its contents but disables input');
      await sampleHeight(closing,60);
      await until(()=>!tray().length,'the tray unmounts after shrinking');
      check(!tray().length&&status.getAttribute('aria-expanded')==='false','clicking the same counter closes it');
      status.click();await settle();
      const reopened=tray()[0];
      status.click();await until(()=>heightMotion(reopened),'start closing again');
      heightMotion(reopened).pause();heightMotion(reopened).currentTime=30;
      status.click();await settle();
      check(tray()[0]===reopened&&!reopened.inert&&!reopened.hasAttribute('data-closing'),'reopening reverses the exit without stale cleanup');
      reopened.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
      await until(()=>!tray().length,'Escape closes the tray');
      check(document.activeElement===status,'Escape restores the counter focus');
      status.click();await settle();
      useStore.setState({extensionStatuses:{[key]:{statuses:[],widgets}}});flush();
      await until(()=>!tray().length,'removing the active section hides the tray');
      info.click();await settle();
      info.click();await until(()=>heightMotion(tray()[0]),'start an exit before changing motion preference');
      heightMotion(tray()[0]).pause();
      window.__fixtureInput={method:'Emulation.setEmulatedMedia',params:{features:[{name:'prefers-reduced-motion',value:'reduce'}]}};
      await until(()=>!window.__fixtureInput,'enable reduced motion');
      await until(()=>!tray().length,'reducing motion during an exit still releases the tray');
      info.click();
      await until(()=>tray().length===1&&!tray()[0].inert,'reduced-motion open');
      check(!tray()[0].getAnimations().length,'reduced motion skips the opening transition');
      info.click();
      await until(()=>!tray().length,'reduced-motion close releases the tray immediately');
      disposeRoot();
      `,
      { viewport: { width: 680, height: 640 } },
    ),
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "the live agent chip appears before spawn returns and the tray animates current work",
  () =>
    runUiFixture(
      "composer-agent-start",
      `
      const {render}=await import("@solidjs/web");
      const {createSignal,flush}=await import("solid-js");
      const {Composer}=await import(${local("./Composer.tsx")});
      await import(${local("./styles.css")});
      ${fixtureHelpers}
      window.__requests={listSlashCommands:async()=>[]};
      const address={hostId:'ui',sessionId:'agents',epoch:1};
      const base={address,snapshotSeq:1,info:{id:'agents',cwd:'fixture',title:'Agents',modified:1},effort:'off',effortLevels:[],ready:true,modelCatalog:[],transcript:{records:[],tools:{},history:{revision:'branch'},current:null,running:true,liveToEntry:{}}};
      const startedAt=new Date().toISOString();
      const state=(phase,activity)=>phase?{generation:'gen',commands:[],keymaps:[],diagnostics:[],views:[{
        adapterId:'pig:subagents',revision:phase==='queued'?1:2,view:{id:'subagents',kind:'agents',title:'Subagents',
          source:{scope:{kind:'session',id:address.sessionId},label:'pig-subagent',freshness:'live'},
          runs:[{id:'spawn',title:'review',startedAt,state:{phase},activity,detail:'Last reported step'}]}
      }]}:undefined;
      let setPhase,setActivity;
      const disposeRoot=render(()=>{
        const [phase,updatePhase]=createSignal();
        const [activity,updateActivity]=createSignal();
        setPhase=updatePhase;
        setActivity=updateActivity;
        return <div class="chat-shell" style={{height:'80vh',width:'420px','justify-content':'end'}}><Composer snapshot={{...base,sessionUI:state(phase(),activity())}}/></div>;
      },document.getElementById('root'));
      const chip=()=>document.querySelector('.composer-session button[data-tab="tasks"]');
      const layout=()=>['.composer','.composer-pickers','.send-controls'].map(selector=>JSON.stringify(document.querySelector(selector).getBoundingClientRect())).join();
      flush();
      await wait();
      check(!chip(),'no chip before the spawn event');
      const before=layout();
      setPhase('queued');flush();
      const queued=chip();
      check(queued?.textContent==='1'&&queued.dataset.live==='false','one chip must be visible before any tool result');
      check(layout()===before,'the chip must not move the Composer, model picker or send controls');
      const bounds=queued.getBoundingClientRect();
      check(document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)?.closest('button')===queued,'the queued chip is clickable in the toolbar');
      queued.click();
      await until(()=>document.querySelector('.session-panel [data-state="queued"]')?.textContent.includes('review'),'waiting agent is listed by name');
      setPhase('running');flush();
      check(chip()===queued&&queued.dataset.live==='true','spawn confirmation updates the same chip to running');
      const row=document.querySelector('.session-task-row');
      check(row.querySelector('.session-task-line')?.textContent==='Last reported step','runs without current work keep their detail');
      setActivity({id:'think',kind:'thinking'});flush();
      const activity=row.querySelector('.agent-activity');
      check(activity?.querySelector('.thinking.active')&&!row.querySelector('.session-task-line'),'current thinking replaces the plain detail');
      const height=row.getBoundingClientRect().height;
      setActivity({id:'read',kind:'tool',name:'read',arguments:{path:'README.md'}});flush();
      const outgoing=activity.querySelector('.agent-activity-step[data-leaving="true"]');
      const incoming=outgoing?.nextElementSibling;
      check(incoming?.textContent.includes('README.md'),'the tray shows the tool and its target');
      check(getComputedStyle(outgoing).animationName==='agent-step-out'&&getComputedStyle(incoming).animationName==='agent-step-in','the tray uses the same outgoing and incoming motion as the conversation');
      check(row.querySelector('.agent-activity')===activity&&row.getBoundingClientRect().height===height&&layout()===before,'step changes keep the activity cell and surrounding layout in place');
      setPhase('finished');flush();
      check(chip()===queued&&queued.dataset.live==='false','observed completion keeps the run during its grace period');
      check(!row.querySelector('.agent-activity')&&row.querySelector('.session-task-line'),'completion clears stale current work and restores the detail');
      document.querySelector('.session-task-dismiss').click();flush();
      check(!chip(),'dismissal updates the writable visibility state');
      setPhase('running');flush();
      check(chip()?.textContent==='1'&&chip().dataset.live==='true','a genuinely reactivated run clears its previous dismissal');
      await capturePixels();
      disposeRoot();
      `,
    ),
  60_000,
);
