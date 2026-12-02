import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

const local = (path: string) => fixtureImport(new URL(path, import.meta.url));

test(
  "pickers share entry, exit and chevron motion without retaining closed catalogs",
  () =>
    runUiFixture(
      "picker-motion",
      `
      const {render}=await import("@solidjs/web");
      const {flush}=await import("solid-js");
      const {ModelPicker}=await import(${local("./ModelPicker.tsx")});
      const {ChatTargetTray}=await import(${local("./ChatTargetTray.tsx")});
      const {NotificationCenter}=await import(${local("./NotificationCenter.tsx")});
      const {useStore}=await import(${local("./store.ts")});
      await import(${local("./styles.css")});
      ${fixtureHelpers}
      let catalogReads=0;
      const model={provider:'openai',id:'model-0',name:'Model 0',effortLevels:[]};
      const models=Array.from({length:1000},(_,i)=>Object.defineProperty({...model,id:'model-'+i,name:'Model '+i},'provider',{
        enumerable:true,get(){catalogReads++;return model.provider;},
      }));
      useStore.setState(s=>({bootstrap:{...s.bootstrap,providers:[{id:'openai',name:'OpenAI',configured:true}],
        models,accountCatalogs:undefined,disabledModels:[]},noticeHistory:[
        {id:'notice',createdAt:Date.now(),level:'info',message:'Notification',read:false},
      ]}));flush();
      const dispose=render(()=><div style={{display:'flex',height:'520px'}}>
        <aside class="sidebar"><div style={{flex:1}}/><div class="sidebar-footer"><NotificationCenter/></div></aside>
        <div style={{position:'relative',flex:1}}>
          <button id="outside" type="button">Outside</button>
          <div style={{position:'absolute',right:'20px',bottom:'20px'}}><ModelPicker selection={{model,effort:'off',effortLevels:[]}}/></div>
          <div style={{position:'absolute',left:'20px',bottom:'80px',width:'320px'}}>
            <ChatTargetTray pcs={[{id:'local',name:'This PC',local:true,online:true}]}
              projects={{local:[{id:'project',name:'Project'}]}} value={{pc:'local',project:'project'}}
              onChange={()=>{}} onAddProject={()=>{}}/>
          </div>
        </div>
      </div>,document.getElementById('root'));flush();
      const body=details=>details.querySelector('.picker-panel,.notification-panel');
      const opacity=panel=>Number(getComputedStyle(panel).opacity);
      const fade=panel=>panel?.getAnimations().find(animation=>animation.transitionProperty==='opacity');
      const sample=(details,time)=>{
        const animations=details.getAnimations({subtree:true});
        for(const animation of animations){animation.pause();animation.currentTime=time;}
        return animations;
      };
      const finish=async details=>{
        for(const animation of details.getAnimations({subtree:true}))animation.finish();
        await wait();
      };
      const pickers=[...document.querySelectorAll('.model-picker,.chat-target-picker,.notification-center')];
      check(pickers.length===4,'cover model, PC, project and notifications');
      for(const details of pickers){
        const label=details.className,summary=details.querySelector('summary');
        const lazy=!details.matches('.notification-center');
        check(!lazy||!body(details),label+': do not pre-mount candidates');
        summary.click();
        await until(()=>body(details)&&fade(body(details)),label+': entry transition');
        const panel=body(details),chevron=summary.querySelector('.picker-chevron');
        check(fade(panel).effect.getTiming().duration===120,label+': entry uses the shared 120ms timing');
        sample(details,60);await wait();
        check(opacity(panel)>0&&opacity(panel)<1&&panel.getBoundingClientRect().width<panel.offsetWidth,
          label+': entry fades and scales, not an immediate reveal');
        await finish(details);
        check(opacity(panel)===1&&!panel.inert,label+': entry settles and accepts input');
        if(lazy)check(panel.contains(document.activeElement),label+': the search field receives focus on open');
        if(chevron)check(new DOMMatrixReadOnly(getComputedStyle(chevron).transform).a===-1,label+': arrow turns upward');
        if(details.matches('.model-picker')){
          const list=panel.querySelector('.model-results'),before=catalogReads;
          list.scrollTop=640;list.dispatchEvent(new Event('scroll'));flush();await wait();
          check(catalogReads-before<models.length/2,'virtual scrolling must not rebuild the full choices lookup: '+(catalogReads-before));
          list.scrollTop=0;list.dispatchEvent(new Event('scroll'));flush();await wait();
        }
        const options=panel.querySelectorAll('.model-option').length;
        if(details.matches('.model-picker'))check(options>0&&options<80,'large catalogs stay virtualized');
        summary.click();
        await until(()=>!details.open&&panel.inert&&fade(panel),label+': exit transition');
        check(fade(panel).effect.getTiming().duration===120,label+': exit matches the 120ms entry');
        sample(details,60);await wait();
        check(body(details)===panel&&opacity(panel)>0&&opacity(panel)<1,label+': body remains through the exit fade');
        check(details.hasAttribute('data-closing')&&panel.checkVisibility(),label+': native details keeps painting until the exit finishes');
        check(panel.getBoundingClientRect().width<panel.offsetWidth,label+': exit reverses the entry scale');
        check(getComputedStyle(panel).pointerEvents==='none'&&panel.querySelectorAll('.model-option').length===options,
          label+': exit disables input without changing candidates or virtualization');
        if(!lazy)check(getComputedStyle(details.closest('.sidebar')).zIndex==='20','sidebar stays above other content while fading');
        await finish(details);
        await until(()=>lazy?!body(details):!details.hasAttribute('data-closing'),label+': exit releases presence');
        if(chevron)check(getComputedStyle(chevron).transform==='none',label+': arrow returns downward');

        summary.click();await until(()=>details.open&&body(details)&&!body(details).inert,label+': reopen');
        await finish(details);
        const retained=body(details);
        summary.click();await until(()=>!details.open&&retained.inert,label+': start another exit');
        sample(details,20);
        summary.click();await until(()=>details.open&&!retained.inert,label+': interrupt exit');
        await finish(details);
        check(body(details)===retained,label+': stale exit completion must not unmount reopened contents');
        retained.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
        await until(()=>!details.open,label+': Escape closes');
        check(document.activeElement===summary,label+': Escape restores trigger focus');
        await finish(details);
        await until(()=>lazy?!body(details):!details.hasAttribute('data-closing'),label+': Escape finishes cleanup');
      }
      catalogReads=0;
      useStore.setState(s=>({bootstrap:{...s.bootstrap,models:[...models]}}));flush();await wait();
      check(catalogReads===0,'closed pickers do not scan the catalog after having been opened');
      window.__fixtureInput={method:'Emulation.setEmulatedMedia',params:{features:[{name:'prefers-reduced-motion',value:'reduce'}]}};
      await until(()=>!window.__fixtureInput,'enable reduced motion');
      for(const details of pickers){
        details.querySelector('summary').click();
        await until(()=>details.open&&body(details)&&!body(details).inert,'reduced-motion open');
        check(!details.getAnimations({subtree:true}).length,'reduced motion stops entry and chevron motion');
        document.getElementById('outside').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
        document.getElementById('outside').focus();
        await until(()=>!details.open&&!details.hasAttribute('data-closing')
          &&(details.matches('.notification-center')||!body(details)),'reduced-motion exit cleans up immediately');
        check(!details.getAnimations({subtree:true}).length&&document.activeElement.id==='outside',
          'reduced motion stops exit; outside dismissal does not steal focus');
      }
      dispose();
      `,
      { viewport: { width: 900, height: 600 }, development: true },
    ),
  120_000,
);
