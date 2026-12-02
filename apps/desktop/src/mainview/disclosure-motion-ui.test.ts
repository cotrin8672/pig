import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "sidebar usage folds in 120ms without moving the footer or discarding rows mid-motion",
  () =>
    runUiFixture(
      "usage-collapse-motion",
      `
      const {render}=await import("@solidjs/web");
      const {flush}=await import("solid-js");
      const {ProviderUsageView}=await import(${fixtureImport(new URL("./ProviderUsageView.tsx", import.meta.url))});
      const {usageFixtures,usageFixtureTime}=await import(${fixtureImport(new URL("../stories/providers/usage-fixtures.ts", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      const dispose=render(()=><aside class="sidebar" style={{height:'520px'}}>
        <div style={{flex:1}}/>
        <ProviderUsageView entries={usageFixtures} now={usageFixtureTime}/>
        <footer style={{height:'32px','flex-shrink':0}}>Footer</footer>
      </aside>,document.getElementById('root'));flush();
      const toggle=document.querySelector('.provider-usage-toggle');
      const collapse=document.getElementById(toggle.getAttribute('aria-controls'));
      const list=()=>collapse.querySelector('.provider-usage-list');
      const height=()=>collapse.getBoundingClientRect().height;
      const animation=()=>collapse.getAnimations().find(a=>a.transitionProperty==='grid-template-rows');
      const footer=document.querySelector('footer'),footerBox=JSON.stringify(footer.getBoundingClientRect());
      const full=height(),rows=list().children.length;
      for(const phase of ['closed','open']){
        toggle.click();flush();
        await until(()=>animation(),'usage starts '+phase+' motion');
        const motion=animation();
        check(motion.effect.getTiming().duration===120,'usage shares the 120ms collapse token');
        motion.pause();motion.currentTime=60;await wait();
        check(height()>0&&height()<full,'usage height is between its open and closed sizes');
        check(list().children.length===rows,'rows stay mounted during the motion');
        check(collapse.inert===(phase==='closed'),'closing rows cannot receive input');
        check(JSON.stringify(footer.getBoundingClientRect())===footerBox,'usage does not move the footer');
        motion.finish();
        await until(()=>collapse.dataset.motion===phase,'usage settles '+phase);
        check(phase==='closed'?!list()&&height()===0:list()&&height()===full,'rows release only after closing and restore on opening');
      }
      const retained=list();
      toggle.click();flush();await until(()=>animation(),'start interruptible close');
      animation().pause();animation().currentTime=20;await wait();
      toggle.click();flush();
      await until(()=>collapse.dataset.motion==='open','reopen completes');
      check(list()===retained&&!collapse.inert,'reopening keeps the same list and restores input');
      toggle.click();flush();await until(()=>collapse.dataset.motion==='closed','close before reducing motion');
      window.__fixtureInput={method:'Emulation.setEmulatedMedia',params:{features:[{name:'prefers-reduced-motion',value:'reduce'}]}};
      await until(()=>!window.__fixtureInput,'enable reduced motion');
      toggle.click();flush();
      check(collapse.dataset.motion==='open'&&list()&&!animation(),'reduced-motion opening is immediate');
      check(!toggle.querySelector('svg').getAnimations().length,'reduced motion stops the disclosure arrow');
      toggle.click();flush();
      check(collapse.dataset.motion==='closed'&&!list()&&!animation(),'reduced-motion closing releases rows immediately');
      dispose();
      `,
    ),
  120_000,
);

test(
  "chat disclosures grow and shrink, keeping the body until the motion ends",
  () =>
    runUiFixture(
      "disclosure-motion",
      `
      const {render}=await import("@solidjs/web");
      const {flush}=await import("solid-js");
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      const {ToolRow}=await import(${fixtureImport(new URL("./ToolBlock.tsx", import.meta.url))});
      const {LazyDetails}=await import(${fixtureImport(new URL("./patterns/LazyDetails.tsx", import.meta.url))});
      const {SubagentRenderer}=await import(${fixtureImport(new URL("./AgentToolRenderers.tsx", import.meta.url))});
      const results=['a','b'].map(agent=>({agent,task:'t',exitCode:0,finalOutput:agent+'\\n'.repeat(5)+'end'}));
      ${fixtureHelpers}
      const dispose=render(()=><div class="transcript">
        <ToolRow icon={<i/>} verb="Read" target="a.ts" state={{status:"done"}} status="done">
          <div class="tool-body" style={{height:'200px'}}>body</div>
        </ToolRow>
        <LazyDetails class="lazy" summary="More">{()=><p style={{height:'120px',margin:0}}>lazy</p>}</LazyDetails>
        <SubagentRenderer DefaultRenderer={()=>null} data={{call:{id:'s',name:'subagent',arguments:{tasks:[]}},live:false,
          state:{status:'done',result:{content:[{type:'text',text:''}],details:{results}}}}}/>
      </div>,document.getElementById('root'));flush();
      for(const [selector,body,full] of [['.tool-row','.tool-body',200],['.lazy','p',120]]){
        const details=document.querySelector(selector),summary=details.querySelector('summary');
        const closed=details.getBoundingClientRect().height;
        summary.click();
        await until(()=>details.hasAttribute('data-moving'),selector+' opening clips while it moves');
        const mid=details.getBoundingClientRect().height;
        check(mid<closed+full,selector+' opens gradually, not in one frame: '+mid);
        await until(()=>!details.hasAttribute('data-moving'),selector+' opening settles');
        check(details.getBoundingClientRect().height>=closed+full,selector+' ends fully open');
        summary.click();
        await until(()=>details.hasAttribute('data-moving'),selector+' closing clips while it moves');
        check(details.querySelector(body),selector+' keeps its body while closing');
        await until(()=>!details.hasAttribute('data-moving'),selector+' closing settles');
        flush();
        check(!details.querySelector(body)&&details.getBoundingClientRect().height===closed,selector+' unmounts its body once closed');
      }
      const [first,second]=document.querySelectorAll('.agent-lanes > li');
      const lane=li=>li.querySelector('.ui-collapse'),height=li=>lane(li).getBoundingClientRect().height;
      first.querySelector('button').click();flush();
      await until(()=>lane(first).dataset.motion==='opening'&&height(first)>0&&height(first)<first.querySelector('pre')?.offsetHeight,'agent output grows');
      await until(()=>lane(first).dataset.motion==='open','agent output settles');
      second.querySelector('button').click();flush();
      check(lane(first).dataset.motion==='closing'&&first.querySelector('pre'),'opening another lane closes the first with its output kept');
      await until(()=>lane(first).dataset.motion==='closed'&&!first.querySelector('pre')&&lane(second).dataset.motion==='open','one lane stays open');
      dispose();
      `,
    ),
  120_000,
);
