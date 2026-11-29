import { test } from "bun:test";
import { existsSync } from "node:fs";
import {
  fixtureEdge,
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "render reuse safety: live merge selection controls, cached Markdown, URLs and renderer changes",
  () =>
    runUiFixture(
      "render-reuse",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,createMemo,flush,Show,For}=await import("solid-js");
    const {BuiltinMarkdown,Markdown}=await import(${fixtureImport(new URL("./MessageContent.tsx", import.meta.url))});
    const {prepareMarkdown}=await import(${fixtureImport(new URL("./markdown-processing.ts", import.meta.url))});
    const {highlightCode}=await import(${fixtureImport(new URL("./syntax-highlighting.ts", import.meta.url))});
    const {installChatRenderers}=await import(${fixtureImport(new URL("./chat-renderer-registry.ts", import.meta.url))});
    const {normalizeMath}=await import(${fixtureImport(new URL("../shared/math.ts", import.meta.url))});
    const {useStore}=await import(${fixtureImport(new URL("./store.ts", import.meta.url))});
    const {Chat}=await import(${fixtureImport(new URL("./App.tsx", import.meta.url))});
    const {NativeMarkdownTree}=await import(${fixtureImport(new URL("./NativeMarkdownTree.tsx", import.meta.url))});
    await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
    ${fixtureHelpers}
    const root=document.getElementById('root'), metrics=window.__fixtureMetrics={};
    useStore.setState(s=>({settings:{...s.settings,language:'en'}}));
    const select=(element,start,end)=>{
      const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),node=walker.nextNode();
      check(node&&node.length>=end,'selection target must exist');
      const range=document.createRange();range.setStart(node,start);range.setEnd(node,end);
      getSelection().removeAllRanges();getSelection().addRange(range);return range.cloneRange();
    };
    const lines=['stable selected text','second line'];
    function Output(props) {
      const text=createMemo(()=>props.append?[...lines,'new output']:lines);
      return <pre class="tool-diff"><Show when={props.compact} fallback={
        <For each={text()}>{(line,i)=><><span class="add">{line}</span>{i()<text().length-1?'\\n':''}</>}</For>
      }><span class="add">{text().join('\\n')}</span></Show></pre>;
    }
    const [outputMode,setOutputMode]=createSignal<string>();
    const [append,setAppend]=createSignal(false);
    const [builtinData,setBuiltinData]=createSignal<{text:string}>();
    const [markdownText,setMarkdownText]=createSignal<string>();
    const [chatSnapshot,setChatSnapshot]=createSignal();
    const [hastTree,setHastTree]=createSignal();
    const cloneComponents={code:props=><code>{props.children}</code>};
    const dispose=render(()=><>
      <Show when={outputMode()} keyed>{mode=><Output compact={mode==='true'} append={append()}/>}</Show>
      <Show when={builtinData()}>{data=><BuiltinMarkdown data={data()} DefaultRenderer={()=>null}/>}</Show>
      <Show when={markdownText()!==undefined}><Markdown text={markdownText()??''}/></Show>
      <Show when={chatSnapshot()}>{snapshot=><Chat snapshot={snapshot()}/>}</Show>
      <Show when={hastTree()}>{tree=><section data-hast-clone="true"><NativeMarkdownTree tree={tree()} components={cloneComponents}/></section>}</Show>
    </>,root);
    for(const compact of [false,true]) {
      setAppend(false);setOutputMode(String(compact));flush();await wait();
      const body=document.querySelector('pre'),mark=select(body,7,15),quote=getSelection().toString();
      check(quote==='selected','selection control must cover the intended text');
      const before=mark.getBoundingClientRect();
      setAppend(true);flush();await wait();
      check(body.textContent===[...lines,'new output'].join('\\n'),'candidate must retain full bytes and line order');
      const preserved=getSelection().toString()===quote&&mark.toString()===quote;
      if(!compact) {
        check(preserved,'existing line nodes must preserve selection and annotation ranges');
        check(Math.abs(mark.getBoundingClientRect().top-before.top)<.5,'unchanged selected lines must not move');
      }
      // Diagnostic negative control, not a proposed production optimization.
      metrics[compact?'naiveLiveMergePreservedRange':'existingLinesPreservedRange']=preserved;
      getSelection().removeAllRanges();
    }
    setOutputMode(undefined);flush();await wait();
    const code='const selected = 7;\\n';
    const text='## Stable heading\\n\\n| a | b |\\n| - | - |\\n| one | two |\\n\\n'+Array.from({length:100},(_,i)=>'$x_'+i+'^2$').join('\\n\\n')+'\\n\\n~~~ts\\n'+code+'~~~\\n\\n[safe](https://example.test) [unsafe](javascript:alert%281%29)';
    const parsed=await prepareMarkdown(normalizeMath(text));
    check(parsed?.tree,'native worker must return parsed Markdown');
    await highlightCode(code,'ts');
    let visits=0,children=parsed.tree.children;
    Object.defineProperty(parsed.tree,'children',{configurable:true,get(){visits++;return children;},set(value){children=value;}});
    setBuiltinData({text});flush();
    const codeNode=document.querySelector('pre code'),table=document.querySelector('table'),math=document.querySelector('.katex');
    check(codeNode&&table&&math,'cached rendering must retain code, tables and math');
    const mark=select(codeNode,0,5),quote=getSelection().toString(),html=document.querySelector('#root').innerHTML;
    visits=0;await wait();metrics.cachedSettlementTreeReads=visits;
    visits=0;const repeatedAt=performance.now();setBuiltinData({text});flush();metrics.sameTreeParentRenderMs=performance.now()-repeatedAt;await wait();metrics.sameTreeParentReads=visits;
    check(metrics.sameTreeParentReads===0,'an identical parsed tree must not repeat Markdown post-processing');
    check(document.querySelector('pre code')===codeNode&&document.querySelector('table')===table&&document.querySelector('.katex')===math,'same-tree reuse must retain independent DOM and stateful components');
    check(mark.toString()===quote&&getSelection().toString()===quote,'same-tree reuse must retain selection and annotation ranges');
    check(document.querySelector('#root').innerHTML===html,'same-tree reuse must retain exact rendered markup');
    check([...document.querySelectorAll('a')].every(a=>!a.getAttribute('href')?.startsWith('javascript:')),'URL safety must not be bypassed by cached trees');
    getSelection().removeAllRanges();
    const imageText=text+'\\n\\n![fixture](#fixture-image)';
    await prepareMarkdown(normalizeMath(imageText));
    setBuiltinData({text:imageText});flush();await wait();
    document.querySelector('.image-preview').click();
    await until(()=>document.querySelector('.image-viewer')?.open,'cached image gallery must still open');
    const viewer=document.querySelector('.image-viewer');setBuiltinData({text:imageText});flush();await wait();
    check(document.querySelector('.image-viewer')===viewer&&viewer.open,'same-tree reuse must retain image viewer state');
    const openLabel=document.querySelector('.image-preview').getAttribute('aria-label');
    useStore.setState(s=>({settings:{...s.settings,language:'ja'}}));await wait();
    check(document.querySelector('.image-preview').getAttribute('aria-label')!==openLabel&&document.querySelector('.image-viewer')===viewer,'child locale subscriptions and viewer state must survive parent memoization');
    viewer.dispatchEvent(new Event('cancel',{cancelable:true}));await wait();
    check(!document.querySelector('.image-viewer'),'image viewer must still close independently');
    installChatRenderers([{id:'reuse-image',kind:'image',component:props=><span data-reuse-image="true"><props.DefaultRenderer/></span>}]);
    await until(()=>document.querySelector('[data-reuse-image] .image-preview'),'nested renderer subscriptions must update even when the Markdown tree is memoized');
    installChatRenderers([]);await until(()=>!document.querySelector('[data-reuse-image]')&&document.querySelector('.image-preview'),'nested renderer removal must restore its builtin');
    setBuiltinData(undefined);setMarkdownText(text);flush();await wait();
    installChatRenderers([{id:'reuse-test',kind:'markdown',component:props=><section data-reuse-custom="true"><props.DefaultRenderer/></section>}]);
    await until(()=>document.querySelector('[data-reuse-custom] .katex'),'renderer installation must still apply to cached Markdown');
    installChatRenderers([]);await until(()=>!document.querySelector('[data-reuse-custom]')&&document.querySelector('.katex'),'renderer removal must restore the builtin');
    setMarkdownText(text.replace('Stable heading','Changed heading'));flush();
    await until(()=>document.querySelector('h2')?.textContent==='Changed heading','changed input must not display the cached old tree');

    setMarkdownText(undefined);
    const originalTree={type:'root',children:[
      {type:'element',tagName:'p',properties:{},children:[{type:'text',value:'stable selected text'}]},
      {type:'element',tagName:'pre',properties:{},children:[{type:'element',tagName:'code',properties:{},children:[{type:'text',value:'const stable = 1;'}]}]},
      {type:'element',tagName:'p',properties:{},children:[{type:'text',value:'before'}]},
    ]};
    setHastTree(originalTree);flush();await wait();
    const cloneOwner=root.querySelector('[data-hast-clone]');
    const cloneParagraph=cloneOwner.querySelector('p'),cloneText=cloneParagraph.firstChild;
    const cloneCode=cloneOwner.querySelector('code'),cloneCodeText=cloneCode.firstChild;
    const cloneRange=select(cloneParagraph,7,15),cloneSelection=getSelection();
    cloneSelection.setBaseAndExtent(cloneRange.endContainer,cloneRange.endOffset,cloneRange.startContainer,cloneRange.startOffset);
    for(let i=0;i<3;i++){
      const next=structuredClone(originalTree);next.children[2].children[0].value='after '+i;
      setHastTree(next);flush();await wait();
      check(cloneOwner.querySelector('p')===cloneParagraph&&cloneParagraph.firstChild===cloneText&&
        cloneOwner.querySelector('code')===cloneCode&&cloneCode.firstChild===cloneCodeText,
        'cloned HAST updates retain paragraph/code owners and their unchanged Text nodes');
      check(cloneRange.startContainer===cloneText&&cloneRange.endContainer===cloneText&&cloneRange.toString()==='selected'&&
        cloneSelection.toString()==='selected'&&cloneSelection.anchorNode===cloneText&&cloneSelection.anchorOffset===15&&
        cloneSelection.focusNode===cloneText&&cloneSelection.focusOffset===7,
        'cloned HAST updates retain Range endpoints and backward native selection');
      check(cloneOwner.lastElementChild.textContent==='after '+i,'cloned HAST still publishes changed text');
    }
    cloneSelection.removeAllRanges();setHastTree(undefined);flush();
    window.__requests={...window.__requests,listSlashCommands:async()=>[]};
    const toolLog='stable selected text\\n'+'unchanged output 日本語\\n'.repeat(20);
    const toolCall={type:'toolCall',id:'reuse-read',name:'read',arguments:{path:'fixture'}};
    const liveRecord={id:'tool-live',parentId:null,branchId:'reuse-tool',order:0,kind:'message',
      message:{role:'assistant',content:[toolCall],api:'openai-responses',provider:'fixture',model:'fixture',
        timestamp:1,stopReason:'stop',
        usage:{input:0,output:0,cacheRead:0,cacheWrite:0,totalTokens:0,
          cost:{input:0,output:0,cacheRead:0,cacheWrite:0,total:0}}}};
    const liveSnapshot={address:{hostId:'reuse-tool',sessionId:'reuse-tool',epoch:1},snapshotSeq:1,
      info:{id:'reuse-tool',cwd:'fixture',title:'Tool retention',modified:1},effort:'off',effortLevels:[],
      transcript:{history:{revision:'reuse-tool'},records:[liveRecord],running:true,current:'tool-live',liveToEntry:{},
        tools:{'reuse-read':{status:'done',result:{content:[{type:'text',text:toolLog}]}}}}};
    setChatSnapshot(liveSnapshot);flush();
    await until(()=>document.querySelector('[data-record-id="tool-live"] .tool-row summary'),'live tool disclosure must mount');
    const liveTurn=document.querySelector('[data-record-id="tool-live"]');
    const toolDetails=liveTurn.querySelector('.tool-row');
    check(!toolDetails.open,'read output must start closed so this tests a user override');
    toolDetails.querySelector('summary').click();
    await until(()=>toolDetails.open&&toolDetails.querySelector('.tool-output pre'),'live tool output must open');
    await wait();
    const toolBody=toolDetails.querySelector('.tool-output pre');
    const toolMark=select(toolBody,7,15),toolQuote=getSelection().toString();
    const toolNode=toolMark.startContainer,toolEnd=toolMark.endContainer;
    const toolSelection=getSelection(),toolAnchor=toolSelection.anchorNode,toolFocus=toolSelection.focusNode;
    const toolAnchorOffset=toolSelection.anchorOffset,toolFocusOffset=toolSelection.focusOffset;
    check(toolQuote==='selected'&&toolBody.textContent===toolLog,'live tool selection must cover real complete output');
    setChatSnapshot({...liveSnapshot,snapshotSeq:2,transcript:{...liveSnapshot.transcript,
      records:[{...liveRecord,id:'tool-entry',entryId:'tool-entry'}],current:'tool-entry',
      liveToEntry:{'tool-live':'tool-entry'}}});flush();await wait();
    check(document.querySelector('[data-record-id="tool-entry"]')===liveTurn&&
      liveTurn.querySelector('.tool-row')===toolDetails&&toolDetails.open&&
      toolDetails.querySelector('.tool-output pre')===toolBody&&toolBody.isConnected,
      'live-to-entry persistence must retain the opened disclosure and exact output DOM');
    check(toolMark.startContainer===toolNode&&toolMark.endContainer===toolEnd&&
      toolMark.toString()===toolQuote&&toolSelection.toString()===toolQuote&&
      toolSelection.anchorNode===toolAnchor&&toolSelection.anchorOffset===toolAnchorOffset&&
      toolSelection.focusNode===toolFocus&&toolSelection.focusOffset===toolFocusOffset,
      'live-to-entry persistence must retain native Text/Range identities and selection endpoints');
    metrics.openToolPersistence={domRetained:true,selectionRetained:true};
    toolSelection.removeAllRanges();
    console.info('Render reuse safety',JSON.stringify(metrics));
    dispose();
  `,
    ),
  60_000,
);
