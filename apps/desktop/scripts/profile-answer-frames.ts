// Run before/after changing MessageContent, with --two-stage only on the old build.
import { fixtureHelpers, fixtureImport, runUiFixture } from "./ui-fixture";

const twoStage = process.argv.includes("--two-stage");
await runUiFixture(
  "answer-frames",
  `
  await import(${fixtureImport(new URL("../src/mainview/styles.css", import.meta.url))});
  const {render}=await import("@solidjs/web");
  const {createSignal,flush}=await import("solid-js");
  const {AnswerMarkdown}=await import(${fixtureImport(new URL("../src/mainview/MessageContent.tsx", import.meta.url))});
  ${fixtureHelpers}
  check(!matchMedia('(prefers-reduced-motion: reduce)').matches,'probe needs normal motion');
  const root=document.getElementById('root');
  const quote='選んだ文章🍵';
  const [target,setTarget]=createSignal(''),[live,setLive]=createSignal(true);
  const dispose=render(()=><article class="message assistant"><div class="prose"><AnswerMarkdown text={'**'+quote+'**\\n\\n'+target()} streaming={live()}/></div></article>,root);flush();
  const selected=document.querySelector('strong').firstChild;
  const range=document.createRange();range.setStart(selected,0);range.setEnd(selected,selected.length);
  const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
  const history=[];
  const sample=()=>{
    const body=document.querySelector('article').textContent;
    check(selection.anchorNode===selected && selection.focusNode===selected && selection.toString()===quote,'selection lost at '+body.length);
    check(body.startsWith(quote),'missing first paragraph: '+body);
    const text=body.slice(quote.length);
    check(target().startsWith(text) && text.length >= (history.at(-1)??0),'wrong prefix: '+text);
    history.push(text.length);
    return text.length;
  };
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const append=text=>{setTarget(previous=>previous+text);flush();};
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  await wait();
  if (!${twoStage}) {
    append('あ'.repeat(11));
    check(sample()===target().length,'small appends must remain immediate');
    const start=target().length;
    append('い'.repeat(12));
    await until(()=>{const n=sample();return n>start&&n<target().length;},'a medium append must reveal an intermediate prefix');
    await until(()=>sample()===target().length,'the medium append must settle');
  }
  const longStart=target().length;
  const long='日本語の文章を少しずつ表示して、途中の文字も読めるか確かめます。'.repeat(5);
  append(long);
  const partial=new Set();
  const end=performance.now()+2000;
  do {
    await frame();const n=sample();if(n===target().length)break;
    if(n>longStart)partial.add(n-longStart);
    check(performance.now()<end,'append did not settle: '+history);
  } while(true);
  // Uneven sizes and overlapping arrivals, including completion while behind.
  await delay(39);append('次に、');await frame();sample();
  append('直前の追記が流れている間にも新しい情報が届きます。'.repeat(4));
  await delay(21);await frame();sample();append('続報です。');
  await until(()=>sample()===target().length,'overlapping appends did not settle');
  append('ここで回答を完了します。'.repeat(8));
  const before=sample();
  check(before<target().length,'no pending text at stop: '+history);
  setLive(false);flush();
  check(sample()===target().length,'completion not synchronous: '+history);
  await delay(160);await frame();check(sample()===target().length,'stale frame after stop');
  window.__fixtureMetrics={intermediateLengths:[...partial],pendingAtStop:target().length-before,finalLength:target().length,selection:selection.toString()};
  check(${twoStage ? "partial.size===1" : "partial.size>=2"},'unexpected intermediate frames: '+JSON.stringify(window.__fixtureMetrics));
  dispose();
`,
);
