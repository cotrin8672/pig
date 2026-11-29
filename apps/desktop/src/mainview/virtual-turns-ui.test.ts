import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "variable-height virtual turns keep native drag selection across unmounted screens",
  () =>
    runUiFixture(
      "virtual-turns-selection",
      `
  const {render}=await import("@solidjs/web");
  const {createSignal,createMemo,For,onCleanup,flush}=await import("solid-js");
  const {VirtualTurns}=await import(${fixtureImport(new URL("./VirtualTurns.tsx", import.meta.url))});
  const {createVirtualizer}=await import(${fixtureImport(new URL("./virtualizer.ts", import.meta.url))});
  await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
  ${fixtureHelpers}
  const observedRows=new WeakSet(),observe=ResizeObserver.prototype.observe;
  ResizeObserver.prototype.observe=function(element,...options){
    if(element.matches('[data-turn-key]'))observedRows.add(element);
    return Reflect.apply(observe,this,[element,...options]);
  };
  const thread={current:null};
  const makeRow=index=>({key:String(index),index});
  const rows=Array.from({length:1000},(_,i)=>makeRow(i));
  const rowsByKey=new Map(rows.map(row=>[row.key,row]));
  const state={follow:false};
  function TurnRow(props){
    return <div ref={props.onBuild} data-row={props.row.index} style={{height:(32+(props.row.index%3)*4)+'px',"user-select":"text"}}><span>row-{props.row.index}-日本語</span></div>;
  }
  function Thread(props){
    let element;
    onCleanup(()=>{if(thread.current===element)thread.current=null;});
    return <div ref={node=>{element=node;thread.current=node;}} style={props.style}>{props.children}</div>;
  }
  let setPhase,setSelectionRuns,setHistoryRows,setHistoryTarget;
  const disposeRoot=render(()=>{
    const [phase,updatePhase]=createSignal('empty');
    const [selectionRuns,updateSelectionRuns]=createSignal([]);
    const [historyRows,updateHistoryRows]=createSignal(rows);
    const [historyTarget,updateHistoryTarget]=createSignal(undefined);
    const historyByKey=createMemo(()=>new Map(historyRows().map(row=>[row.key,row])));
    setPhase=updatePhase;setSelectionRuns=updateSelectionRuns;
    setHistoryRows=updateHistoryRows;setHistoryTarget=updateHistoryTarget;
    return <For each={[phase()]}>{mode=>
      mode==='selection'
        ? <For each={selectionRuns()} keyed={run=>run.key}>{run=>
            <Thread style={{height:'240px',overflow:"auto","user-select":"text"}}>
              {run().virtual
                ? <VirtualTurns thread={thread} keys={rows.map(row=>row.key)}
                    renderRow={props=><TurnRow row={rowsByKey.get(props.rowKey)} onBuild={()=>run().built.add(Number(props.rowKey))}/>}
                    target={String(run().from)}/>
                : <For each={rows} keyed={row=>row.key}>{row=><TurnRow row={row()}/>}</For>}
            </Thread>
          }</For>
        : mode==='history'
          ? <Thread style={{height:'240px',overflow:"auto"}}>
              <VirtualTurns thread={thread} keys={historyRows().map(row=>row.key)}
                renderRow={props=><TurnRow row={historyByKey().get(props.rowKey)}/>}
                target={historyTarget()} follow={state}/>
            </Thread>
          : <div/>
    }</For>;
  },document.getElementById('root'));
  flush();
  const input=async(type,x,y,extra)=>{window.__fixtureInput={method:"Input.dispatchMouseEvent",params:{type,x,y,...extra}};await until(()=>!window.__fixtureInput,"mouse input");};
  for(const dir of [1,-1]){
    const from=dir>0?40:120,to=dir>0?120:40;
    let expected;
    for(const virtual of [false,true]){
      window.__fixtureMetrics={stage:'selection',dir,virtual,from,to};
      const built=new Set();
      setSelectionRuns([{key:String(virtual)+dir,virtual,from,built}]);
      setPhase('selection');flush();
      const row=i=>thread.current.querySelector('[data-row="'+i+'"]');
      await until(()=>row(from),"search must mount drag origin");
      row(from).scrollIntoView({block:"center"});await wait();
      if(virtual)check(observedRows.has(row(from).closest('[data-turn-key]')),'mounted virtual rows must be registered for native measurement');
      if(virtual)check(built.size<80 && thread.current.querySelectorAll("[data-row]").length<40,"both constructed rows and mounted DOM must be bounded");
      const point=(i,end)=>{const element=row(i);check(element,'selection target must remain mounted: '+JSON.stringify({i,from,to,dir,virtual,top:thread.current.scrollTop,rows:[...thread.current.querySelectorAll('[data-row]')].map(row=>row.dataset.row)}));const r=element.firstChild.getBoundingClientRect();return [end?r.right-1:r.left+1,r.top+r.height/2];};
      let [x,y]=point(from,dir<0);
      await input("mousePressed",x,y,{button:"left",buttons:1,clickCount:1});
      await input("mouseMoved",x+dir*10,y,{button:"left",buttons:1});
      for(let n=0;n<100;n++){
        const box=thread.current.getBoundingClientRect();
        const end=row(to)?.getBoundingClientRect();
        if(end&&end.top>=box.top&&end.bottom<=box.bottom)break;
        await input("mouseWheel",80,box.top+100,{deltaX:0,deltaY:dir*110,buttons:1});await wait();
        await input("mouseMoved",80,box.top+100,{button:"left",buttons:1});
      }
      [x,y]=point(to,dir>0);await input("mouseMoved",x,y,{button:"left",buttons:1});
      await input("mouseReleased",x,y,{button:"left",buttons:0,clickCount:1});await wait();
      const text=getSelection().toString();
      check((text.match(/row-/g)??[]).length===81,"selection must contain all 81 turns");
      if(!virtual)expected=text;else check(text===expected,"selection must match full DOM exactly");
      if(virtual){
        thread.current.scrollTop=thread.current.scrollHeight;
        await until(()=>thread.current.querySelector('[data-row="990"]')||thread.current.querySelector('[data-row="999"]'),"distant viewport must mount");
        check(getSelection().toString()===expected && thread.current.querySelectorAll("[data-row]").length<125,"distant viewport must not mount the gap or lose selection");
      }
      getSelection().removeAllRanges();await wait();
      if(virtual)await until(()=>thread.current.querySelectorAll("[data-row]").length<40,"release selected rows");
    }
  }
  const showHistory=(entries,target)=>{
    window.__fixtureMetrics={stage:'history',entries:entries.length,target};
    setHistoryRows(entries);setHistoryTarget(target);setPhase('history');flush();
  };
  showHistory(rows,"500");await until(()=>thread.current.querySelector('[data-row="500"]'),"history search");await wait();
  const y=()=>thread.current.querySelector('[data-row="500"]').getBoundingClientRect().top;
  showHistory(rows,undefined);
  const box=thread.current.getBoundingClientRect(),beforeWheel=thread.current.scrollTop,beforeY=y();
  await input("mouseWheel",80,box.top+100,{deltaX:0,deltaY:36});await wait();
  check(Math.abs(y()-beforeY+36)<=2,"native wheel reader displacement: "+[beforeY,y(),beforeWheel,thread.current.scrollTop]);
  const original=y(),older=[...Array.from({length:50},(_,i)=>makeRow(i-50)),...rows];
  showHistory(older,undefined);await wait();check(Math.abs(y()-original)<=2,"first prepend reader drift "+(y()-original));
  const above=[...thread.current.querySelectorAll('[data-row]')].find(r=>r.getBoundingClientRect().bottom<=thread.current.getBoundingClientRect().top);
  check(above,"overscan must include a row above the reader");above.style.height="180px";await wait();await wait();
  check(Math.abs(y()-original)<=2,"late resize reader drift "+(y()-original));
  await wait();const savedKey=state.reading.key;
  const position=()=>thread.current.querySelector('[data-turn-key="'+savedKey+'"]').getBoundingClientRect().top;
  const savedY=position();setPhase('empty');flush();showHistory(older,undefined);
  await until(()=>thread.current.querySelector('[data-turn-key="'+savedKey+'"]'),"restore saved turn");await wait();
  check(Math.abs(position()-savedY)<=2,"return to chat drift "+(position()-savedY));
  disposeRoot();

  // Force a real browser clamp before the queued sizer commits.
  const measuredKeys=Array.from({length:50},(_,i)=>String(i));
  let measured,setMeasuredKeys;
  const disposeMeasured=render(()=>{
    const [entries,updateEntries]=createSignal(measuredKeys);
    const [element,bindElement]=createSignal(null);
    setMeasuredKeys=updateEntries;
    measured=createVirtualizer(()=>{
      const keys=entries(),node=element();
      return {count:keys.length,getScrollElement:()=>node,getItemKey:index=>keys[index],
        estimateSize:()=>40,anchorTo:'end',followOnAppend:false};
    });
    return <div data-measured-scroll="true" ref={bindElement}
      style={{height:'100px',width:'240px',overflow:'auto','overflow-anchor':'none'}}>
      <div style={{height:measured.totalSize()+'px'}}/>
    </div>;
  },document.getElementById('root'));flush();
  await until(()=>measured.list.scrollElement?.clientHeight>0,'measurement fixture must attach to a real scroll element');
  await wait();
  const scroller=measured.list.scrollElement;
  scroller.scrollTop=scroller.scrollHeight-scroller.clientHeight-8;
  scroller.dispatchEvent(new Event('scroll'));flush();
  const measuredBefore=scroller.scrollTop,oldMax=scroller.scrollHeight-scroller.clientHeight;
  const reading=measured.list.getVirtualItemForOffset(measuredBefore);
  const readingOffset=measuredBefore-reading.start,optionsBefore=measured.list.options;
  const sizeBefore=measured.totalSize();
  check(oldMax-measuredBefore===8,'measurement fixture must be off-bottom but close enough to force clamping');
  measured.list.resizeItem(0,200);
  check(scroller.scrollTop===oldMax&&scroller.scrollHeight===sizeBefore,
    'above-reader growth must genuinely clamp against the pre-commit browser scroll range');
  flush();
  check(measured.list.options===optionsBefore,'measurement-only recovery must not rely on an options change');
  check(measured.totalSize()===sizeBefore+160&&Math.abs(scroller.scrollTop-measuredBefore-160)<=1,
    'measurement-only sizer commit must retry the clamped anchor write');
  const afterMeasure=measured.list.getVirtualItemForOffset(scroller.scrollTop);
  check(afterMeasure.key===reading.key&&Math.abs(scroller.scrollTop-afterMeasure.start-readingOffset)<=1,
    'measurement-only retry must retain the reading key and within-row offset');
  scroller.dispatchEvent(new Event('scroll'));flush();
  const prependTop=scroller.scrollTop,prependMax=scroller.scrollHeight-scroller.clientHeight;
  check(prependTop+1200>prependMax,'prepend anchor must exceed the old browser scroll range');
  setMeasuredKeys([...Array.from({length:30},(_,i)=>'older-'+i),...measuredKeys]);flush();
  check(measured.totalSize()===sizeBefore+160+1200&&Math.abs(scroller.scrollTop-prependTop-1200)<=1,
    'prepend anchor must apply after the enlarged sizer commits, not clamp against the old sizer');
  const afterPrepend=measured.list.getVirtualItemForOffset(scroller.scrollTop);
  check(afterPrepend.key===reading.key&&Math.abs(scroller.scrollTop-afterPrepend.start-readingOffset)<=1,
    'prepend must preserve the same reading key and within-row offset');
  disposeMeasured();
  ResizeObserver.prototype.observe=observe;
`,
    ),
  125000,
);
