import { test } from "bun:test";
import { syntaxFixture } from "../../scripts/syntax-fixture";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "long answers still format the latest text if the Markdown worker fails",
  () =>
    runUiFixture(
      "answer-worker-fallback",
      `
  const {render}=await import("@solidjs/web");
  const {createSignal,flush}=await import("solid-js");
  const {AnswerMarkdown}=await import(${fixtureImport(new URL("./MessageContent.tsx", import.meta.url))});
  const {markdownWorker}=await import(${fixtureImport(new URL("./markdown-worker-client.ts", import.meta.url))});
  ${fixtureHelpers}
  const gate=Promise.withResolvers();let attempts=0;
  markdownWorker.run=()=>{attempts++;return gate.promise;};
  const prefix='Long answer '.repeat(420);
  const [text,setText]=createSignal(prefix+'**before**');
  const root=document.getElementById('root');
  const dispose=render(()=><AnswerMarkdown text={text()}/>,root);
  await until(()=>attempts===1,'long blocks should prefer the worker');
  setText(prefix+'**after**');flush();
  gate.reject(new Error('worker unavailable'));
  await until(()=>root.querySelector('strong')?.textContent==='after','failed worker must not leave stale or literal Markdown');
  check(root.textContent.includes(prefix.trim())&&attempts===1,'keep the whole answer without retrying a broken worker');
  dispose();
  `,
    ),
  60_000,
);

test(
  "assistant answers typeset single-dollar and LaTeX inline math",
  () =>
    runUiFixture(
      "answer-inline-math",
      `
  const {render}=await import("@solidjs/web");
  const {createSignal,flush}=await import("solid-js");
  const {AnswerMarkdown}=await import(${fixtureImport(new URL("./MessageContent.tsx", import.meta.url))});
  await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
  await import(${fixtureImport(import.meta.resolve("katex/dist/katex.min.css"))});
  ${fixtureHelpers}
  const root=document.getElementById('root');
  const [live,setLive]=createSignal(true);
  const text=${JSON.stringify(
    "**FW と BW を独立な $2\\times\n2$ ブロック**、各 \\(m\\) について。\n\n" +
      "入力例: `$x$`、金額: \\$5 と \\$10。",
  )};
  const dispose=render(()=><div class="prose"><AnswerMarkdown text={text} streaming={live()}/></div>,root);
  for (const streaming of [true,false]) {
    setLive(streaming);flush();
    await until(()=>document.querySelectorAll('.katex').length===2,'both inline math delimiters render');
    const inline=document.querySelector('strong .katex');
    check(inline?.querySelector('annotation')?.textContent==='2\\\\times\\n2','the line break within the formula is accepted');
    check(inline.querySelector('.katex-html').getBoundingClientRect().width>0,'the formula is visibly laid out');
    check(document.querySelector('code')?.textContent==='$x$','math in code remains literal');
    check(document.querySelector('.prose').textContent.includes('$5 と $10'),'escaped currency remains literal');
  }
  dispose();
  `,
    ),
  60_000,
);

test(
  "code headers, Mermaid, GitHub alerts and footnotes render in Markdown",
  () =>
    runUiFixture(
      "markdown-blocks",
      `
  const {render}=await import("@solidjs/web");
  const {createSignal,flush,Show}=await import("solid-js");
  const {Markdown}=await import(${fixtureImport(new URL("./MessageContent.tsx", import.meta.url))});
  await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
  ${fixtureHelpers}
  const root=document.getElementById('root'),metrics=window.__fixtureMetrics={};
  const [source,setSource]=createSignal<string>(),[streaming,setStreaming]=createSignal(false);
  const copied=[];
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{copied.push(text)}}});
  const longtasks=[];
  new PerformanceObserver(list=>{for(const entry of list.getEntries())longtasks.push(entry.duration)}).observe({type:'longtask'});
  const fence='\u0060\u0060\u0060';
  const flow='graph TD\\n  A[Start <img src=x onerror=alert(1)>] --> B{Check}\\n  B -->|yes| C[Done]\\n  click A "javascript:alert(1)"';
  const text=[
    fence+'ts','const answer = 42;',fence,'',
    fence+'mermaid',flow,fence,'',
    fence+'mermaid','pie title Pets','  "Dogs" : 3','  "Cats" : 2',fence,'',
    '> [!WARNING]','> Back up first.','',
    '> plain quote','',
    'See note[^1].','','[^1]: The footnote.',
  ].join('\\n');
  const dispose=render(()=><Show when={source()!==undefined}><div class="prose"><Markdown text={source()??''} streaming={streaming()}/></div></Show>,root);

  // Streaming: an open mermaid fence stays code; it renders once the fence closes.
  const open='Intro\\n\\n'+fence+'mermaid\\n'+flow;
  setSource(open);setStreaming(true);flush();
  await until(()=>document.querySelector('.markdown-code .markdown-code-language')?.textContent==='mermaid','open fence shows a labelled code block');
  await new Promise(resolve=>setTimeout(resolve,400));
  check(!document.querySelector('.markdown-mermaid'),'an unclosed fence must not render a partial diagram');
  const started=performance.now();longtasks.length=0;
  setSource(open+'\\n'+fence+'\\n\\nAfter');flush();
  await until(()=>document.querySelector('.markdown-mermaid')?.shadowRoot?.querySelector('svg'),'closed fence renders while streaming');
  metrics.workerDiagramMs=Math.round(performance.now()-started);
  metrics.workerLongestTaskMs=Math.round(Math.max(0,...longtasks));
  setStreaming(false);flush();await wait();
  setSource(undefined);flush();

  setSource(text);flush();
  await until(()=>document.querySelectorAll('.markdown-mermaid').length===2&&[...document.querySelectorAll('.markdown-mermaid')].every(host=>host.shadowRoot?.querySelector('svg')),'worker and official Mermaid diagrams render');
  const [beautiful,official]=document.querySelectorAll('.markdown-mermaid');
  for(const host of [beautiful,official]){
    const shadow=host.shadowRoot;
    check(!shadow.querySelector('script')&&![...shadow.querySelectorAll('*')].some(el=>[...el.attributes].some(a=>/^on/i.test(a.name)||(/href$/i.test(a.name)&&!a.value.startsWith('#')))),'diagram SVG must be inert');
    check(!shadow.innerHTML.includes('@import'),'diagram must not fetch fonts');
    const svg=shadow.querySelector('svg').getBoundingClientRect();
    check(svg.width>20&&svg.height>20&&svg.width<=host.getBoundingClientRect().width+.5,'diagram is laid out within the message width');
  }
  check(!document.querySelector('.prose style'),'diagram styles stay inside the shadow root');
  check(beautiful.shadowRoot.textContent.includes('Check'),'flowchart labels render');
  check(official.shadowRoot.textContent.includes('Dogs'),'unsupported types fall back to official Mermaid');

  const blocks=[...document.querySelectorAll('.markdown-code')];
  check(blocks.length===3,'every fence has one code frame');
  const ts=blocks[0];
  check(ts.querySelector('.markdown-code-language').textContent==='ts'&&ts.querySelector('pre > code.language-ts'),'language label above the unchanged pre/code');
  const header=ts.querySelector('.markdown-code-header').getBoundingClientRect(),pre=ts.querySelector('pre').getBoundingClientRect();
  check(Math.abs(header.left-pre.left)<.5&&Math.abs(header.right-pre.right)<.5&&header.bottom<=pre.top+.5,'header spans the code frame above the code');
  check(getComputedStyle(ts.querySelector('pre')).backgroundColor==='rgba(0, 0, 0, 0)','pre does not stack a second background');
  ts.querySelector('.markdown-code-copy').click();
  await until(()=>copied.length===1,'copy button copies');
  check(copied[0]==='const answer = 42;','copies the exact code without the fence newline');
  blocks[1].querySelector('.markdown-code-copy').click();
  await until(()=>copied.length===2,'diagram copy');
  check(copied[1]===flow,'diagram copy returns the Mermaid source');

  const alert=document.querySelector('blockquote.markdown-alert[data-alert="warning"]');
  check(alert&&alert.querySelector('.markdown-alert-title svg')&&!alert.textContent.includes('[!WARNING]')&&alert.textContent.includes('Back up first.'),'GitHub alert renders a title and drops its marker');
  const color=getComputedStyle(alert).borderLeftColor;
  check(color!==getComputedStyle(document.querySelectorAll('blockquote')[1]).borderLeftColor,'alerts use a state color');
  check(!document.querySelectorAll('blockquote')[1].classList.contains('markdown-alert'),'plain quotes stay plain');

  const scrolled=[];const original=Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView=function(){scrolled.push(this)};
  try{
    document.querySelector('sup a').click();
    check(scrolled[0]?.id==='user-content-fn-1'&&document.querySelector('.prose').contains(scrolled[0]),'footnote reference jumps within the message');
    document.querySelector('[data-footnote-backref]').click();
    check(scrolled[1]?.id==='user-content-fnref-1','footnote backref jumps back');
  }finally{Element.prototype.scrollIntoView=original;}
  metrics.diagrams=2;
  dispose();
  `,
      { viewport: { width: 900, height: 900 } },
    ),
  60_000,
);

test(
  "Markdown highlights Julia, Kotlin, Java and Rust fences in the syntax worker",
  () =>
    runUiFixture(
      "markdown-syntax-languages",
      `
  const {render}=await import("@solidjs/web");
  const {Markdown}=await import(${fixtureImport(new URL("./MessageContent.tsx", import.meta.url))});
  const {syntaxWorker}=await import(${fixtureImport(new URL("./syntax-worker-client.ts", import.meta.url))});
  await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
  ${fixtureHelpers}
  ${syntaxFixture}
  const root=document.getElementById('root');
  const samples=Object.entries({
    julia:'const answer = 42',
    kotlin:'val answer = 42',
    java:'int answer = 42;',
    rust:'let answer = 42;',
  });
  const text=samples.map(([lang, body])=>['~~~'+lang,body,'~~~'].join('\\n')).join('\\n\\n');
  const dispose=render(()=><div class="prose"><Markdown text={text}/></div>,root);
  const colorAt=(element,offset)=>{
    const leaves=document.createTreeWalker(element,NodeFilter.SHOW_TEXT);
    for(let leaf=leaves.nextNode();leaf;leaf=leaves.nextNode()){
      if(offset<leaf.length)return syntaxStyle(leaf,offset).color;
      offset-=leaf.length;
    }
  };
  for(const [lang,body] of samples) await until(()=>{
    const code=document.querySelector('pre > code.language-'+lang);
    return code?.textContent===body+'\\n' &&
      colorAt(code,0)!==colorAt(code,body.indexOf('42'));
  },lang+' must preserve the source and paint keywords and numbers in distinct colors');
  check(syntaxWorker.stats().completed===samples.length&&!syntaxWorker.stats().failed,'all fences must be tokenized by the worker');
  dispose();
  `,
    ),
  60_000,
);

test(
  "Markdown images and file links use the originating pane's folder",
  () =>
    runUiFixture(
      "markdown-file-links",
      `
  const {render}=await import("@solidjs/web");
  const {flush}=await import("solid-js");
  const {fauxAssistantMessage}=await import(${fixtureImport(import.meta.resolve("@earendil-works/pi-ai"))});
  const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
  const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
  const {TooltipLayer}=await import(${fixtureImport(new URL("./Tooltip.tsx", import.meta.url))});
  await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
  ${fixtureHelpers}
  const reveals=[], external=[], htmlOpens=[], images=[];
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/VuoAAAAASUVORK5CYII=';
  window.__messages={revealPath:params=>reveals.push(params),openExternal:params=>external.push(params),openProjectHtml:params=>htmlOpens.push(params)};
  window.__requests={
    listSlashCommands:async()=>[],
    projectImagePreview:async params=>{images.push(params);return params.href.endsWith('missing.png')?null:png;},
  };
  const relative='docs/replise-inline-performance-request.md';
  const absolute='C:/shared/report.md';
  const fileUri='file:///C:/shared/notes%20final.md#L42';
  const plot='SegmentedPhCR/dispersion_split_G11.75.png';
  const report='output/report.html#plot';
  const code='\\u0060';
  const markdown=[
    '['+code+relative+code+']('+relative+')',
    '['+code+absolute+code+']('+absolute+')',
    '[File URL]('+fileUri+')',
    '[Website](https://example.com/docs)',
    '[Unsafe](javascript:alert)',
    '[HTML report]('+report+')',
    code+'output/図 100%.html'+code+' and '+code+'output/result.csv'+code,
    '![Project plot]('+plot+') ![Missing plot](output/missing.png)',
    '![Local URL](file:///C:/shared/plot.png) ![Unsupported SVG](out/plot.svg)',
  ].join('\\n\\n');
  const snapshot=(id,cwd,epoch)=>({
    address:{hostId:'file-links',sessionId:id,epoch},snapshotSeq:1,
    info:{id,cwd,title:id,modified:1},effort:'off',effortLevels:[],
    transcript:{records:[{id:'result',parentId:null,branchId:'root',order:0,kind:'message',
      message:fauxAssistantMessage(markdown)}],tools:{},running:false,current:null,liveToEntry:{}},
  });
  const left=snapshot('left','C:/left',1),right=snapshot('right','C:/right',2);
  useStore.setState({hostId:'file-links',active:'right',addresses:{left:left.address,right:right.address},snapshots:{left,right}});flush();
  const root=document.getElementById('root');
  const dispose=render(()=><TooltipLayer><div style={{display:'grid','grid-template-columns':'minmax(0,1fr) minmax(0,1fr)'}}><div id="left"><Chat snapshot={left}/></div><div id="right"><Chat snapshot={right}/></div></div></TooltipLayer>,root);flush();
  await until(()=>document.querySelectorAll('.prose a').length===16,'both chats contain all links');
  const links=id=>document.querySelectorAll('#'+id+' .prose a');
  check(!document.querySelector('.prose a a'),'a linked Windows path in code must not create a nested link');
  const hover=async(link,label,action)=>{
    link.dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
    await until(()=>document.querySelector('[role=tooltip] .tooltip-label')?.textContent===label,'link hover shows its target: '+label);
    const tip=document.querySelector('[role=tooltip]');
    check(tip.classList.contains('ui-tooltip')&&tip.textContent.includes(action),'link hover uses the shared tooltip with the click action');
    link.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse',relatedTarget:document.body}));
    await until(()=>!document.querySelector('[role=tooltip]'),'link tooltip closes');
  };
  await hover(links('left')[0],'replise-inline-performance-request.md','Explorer');
  await hover(links('left')[3],'example.com','browser');
  await hover(links('left')[5],'report.html','browser');
  for (const index of [0,1,2,3,4]) links('left')[index].click();
  links('right')[0].click();
  for (const index of [5,6,7]) links('left')[index].click();
  check(JSON.stringify(reveals)===JSON.stringify([
    {href:relative,cwd:'C:/left'},{href:absolute,cwd:'C:/left'},
    {href:fileUri,cwd:'C:/left'},{href:relative,cwd:'C:/right'},
    {href:'output/result.csv',cwd:'C:/left'},
  ]),'clicks send only local link destinations with the originating cwd: '+JSON.stringify(reveals));
  check(JSON.stringify(htmlOpens)===JSON.stringify([
    {href:report,cwd:'C:/left'},{href:'output/%E5%9B%B3%20100%25.html',cwd:'C:/left'},
  ]),'only HTML clicks ask the host to open the browser');
  check(external.length===1&&external[0].url==='https://example.com/docs','web and unsafe URLs do not enter the native reveal path');
  for (const id of ['left','right'])
    await until(()=>document.querySelector('#'+id+' img[alt="Project plot"]')?.naturalWidth===1,'plot renders in '+id);
  check(['left','right'].every(id=>images.some(({href,cwd})=>href===plot&&cwd==='C:/'+id)),'image paths use their pane, not the focused pane');
  check(images.some(({href})=>href==='file:///C:/shared/plot.png')&&!images.some(({href})=>href.endsWith('.svg')),'local URLs stay in the host path and SVG is not requested');
  check(!document.querySelector('img[alt="Missing plot"]')&&document.body.textContent.includes('Missing plot'),'unavailable images show alt text, not a broken image');
  document.querySelector('#left img[alt="Project plot"]').closest('button').click();
  await until(()=>document.querySelector('.image-viewer[open] img')?.naturalWidth===1,'local plot opens in the common viewer');
  dispose();
  `,
      { realRpc: true },
    ),
  60_000,
);
