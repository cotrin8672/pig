import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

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
