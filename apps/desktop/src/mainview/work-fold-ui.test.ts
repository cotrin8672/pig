import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "a render failure leaves sibling input and reactive updates intact",
  () =>
    runUiFixture(
      "pane-error-isolation",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,flush}=await import("solid-js");
    const {RenderFailureBoundary,firstRenderFailure}=await import(${fixtureImport(new URL("./RenderFailureBoundary.tsx", import.meta.url))});
    ${fixtureHelpers}
    const [broken,fail]=createSignal(false),[tick,setTick]=createSignal(0);
    function Child(){return <span>{broken()?crash():"ready"}</span>}
    function crash(){throw Error("test view failure")}
    const dispose=render(()=><><RenderFailureBoundary><Child/></RenderFailureBoundary><textarea/><output>{tick()}</output></>,document.getElementById("root"));
    flush();const input=document.querySelector("textarea");input.value="draft";
    fail(true);flush();setTick(1);flush();
    check(firstRenderFailure()?.includes("test view failure"),"first cause was recorded");
    check(input.isConnected&&input.value==="draft"&&document.querySelector("output").textContent==="1","sibling remained interactive");
    fail(false);document.querySelector("button").click();flush();
    check(document.querySelector("#root").textContent.includes("ready"),"retry restored the failed view");
    dispose();
  `,
      { nativeCompiler: true },
    ),
  60_000,
);

test(
  "finishing work while reading back keeps virtual chat and unrelated DOM reactive",
  () =>
    runUiFixture(
      "virtual-work-fold",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,flush}=await import("solid-js");
    const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    const {emptyTranscript}=await import(${fixtureImport(new URL("../shared/transcript.ts", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    window.__requests={listSlashCommands:()=>[]};
    const records=[],tools={};
    const add=(id,message)=>records.push({id,entryId:id,parentId:records.at(-1)?.id??null,branchId:"branch",order:records.length,kind:"message",message});
    const assistant=content=>({role:"assistant",content,api:"openai-responses",provider:"fixture",model:"fixture",stopReason:"toolUse",timestamp:1,usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}}});
    add("u",{role:"user",content:"Start",timestamp:0});
    let seq=0;
    const publish=()=>useStore.setState({snapshots:{fold:{address:{hostId:"test",sessionId:"fold",epoch:1},snapshotSeq:++seq,info:{id:"fold",cwd:"fixture",title:"Fold",modified:0},effort:"off",effortLevels:[],transcript:{...emptyTranscript(),history:{revision:"branch"},running:true,current:records.at(-1).id,records:[...records],tools:{...tools}}}}});
    for(let i=0;i<70;i++){
      const call="call-"+i;
      add("a"+i,assistant([{type:"thinking",thinking:"Reasoning step "+i},{type:"toolCall",id:call,name:"bash",arguments:{command:"echo step"}}]));
      tools[call]={status:"done",result:{content:[{type:"text",text:"output"}]}};
    }
    publish();flush();
    const state=useStore(s=>s.snapshots.fold),[tick,setTick]=createSignal(0);
    const dispose=render(()=><div style={{height:"100vh"}}><span id="heartbeat">{tick()}</span><Chat snapshot={state()}/></div>,document.getElementById("root"));
    flush();await wait();
    const thread=document.querySelector(".thread-scroll");
    thread.scrollTop=thread.scrollHeight/2;await wait();
    check(thread.querySelector("[data-virtual-turns]")&&thread.querySelectorAll("[data-turn-key]").length<70,"fixture must have virtual rows mounted");
    add("final",assistant([{type:"text",text:"Final answer"}]));publish();flush();await wait();
    check(thread.querySelector(".work-toggle"),"finished work must fold");
    setTick(1);flush();check(document.querySelector("#heartbeat").textContent==="1","unrelated DOM must still update");
    dispose();
  `,
      { virtualTurns: true, nativeCompiler: true },
    ),
  60_000,
);
