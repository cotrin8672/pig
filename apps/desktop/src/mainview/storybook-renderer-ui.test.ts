import { test } from "bun:test";
import { fixtureHelpers, runUiFixture } from "../../scripts/ui-fixture";

test(
  "native Storybook preserves owners on args/globals updates and reports boundary errors",
  () =>
    runUiFixture(
      "storybook-renderer",
      `
    const {renderToCanvas,mount,applyDecorators}=await import("storybook-solidjs-vite/renderer/solid-next");
    const {createSignal,onCleanup,flush}=await import("solid-js");
    ${fixtureHelpers}
    let mounts=0,disposals=0,mainCalls=0;
    const errors=[];
    const explode=()=>{throw new Error('storybook-native-boundary');};
    function Counter(props){
      mounts++;onCleanup(()=>disposals++);
      const [count,setCount]=createSignal(0);
      return <div>
        <span id="story-label">{props.args.fail?explode():props.args.label}</span>
        <span id="story-global">{props.globals.language}</span>
        <input id="story-input" value="retained text"/>
        <button id="story-count" onClick={()=>setCount(value=>value+1)}>{count()}</button>
      </div>;
    }
    const originalStoryFn=()=>null;
    const unboundStoryFn=context=><Counter args={context.args} globals={context.globals}/>;
    const context=(label,language,overrides={})=>({
      forceRemount:false,
      storyContext:{id:'native-owner',args:{label,fail:false},globals:{language},originalStoryFn},
      unboundStoryFn,showMain:()=>mainCalls++,showException:error=>errors.push(error),
      ...overrides,
    });
    const canvas=document.getElementById('root');
    const present=async options=>{
      const storyContext={...options.storyContext,parameters:{},canvasElement:canvas,forceRemount:options.forceRemount};
      const decorated=applyDecorators(options.unboundStoryFn,[]);
      let cleanup;
      storyContext.renderToCanvas=async()=>{
        cleanup=await renderToCanvas({
          ...options,id:storyContext.id,storyContext,storyFn:()=>decorated(storyContext),
        },canvas);
        flush();
      };
      await mount(storyContext)();
      flush();
      return cleanup;
    };
    const initial=context('first','ja');
    const firstCleanup=await present(initial);
    check(mounts===1&&disposals===0,'one native canvas owner');
    const input=document.querySelector('#story-input');
    const button=document.querySelector('#story-count');
    input.focus();input.setSelectionRange(2,7);
    button.click();flush();
    check(button.textContent==='1','local native signal updates');
    await present(context('second','en'));
    check(document.querySelector('#story-input')===input,'args retain DOM identity');
    check(document.querySelector('#story-count')===button&&button.textContent==='1','args retain local signal');
    check(mounts===1&&disposals===0,'args do not remount');
    check(document.activeElement===input&&input.selectionStart===2&&input.selectionEnd===7,'args retain focus and selection');
    check(document.querySelector('#story-label').textContent==='second','args update native props');
    check(document.querySelector('#story-global').textContent==='en','globals update native props');
    const secondCleanup=await present(context('remounted','en',{forceRemount:true}));
    check(mounts===2&&disposals===1,'forceRemount replaces owner once');
    check(document.querySelector('#story-input')!==input&&document.querySelector('#story-count').textContent==='0','forceRemount resets native DOM and state');
    firstCleanup();check(disposals===1,'stale canvas cleanup cannot dispose replacement');
    secondCleanup();secondCleanup();
    check(disposals===2&&!canvas.firstChild,'canvas cleanup is idempotent');
    const beforeErrorMain=mainCalls;
    const failed=context('failed','ja');
    failed.storyContext.args.fail=true;
    const failedCleanup=await present(failed);
    check(errors.length===1&&errors[0].message==='storybook-native-boundary','Errored fallback reports the real story error once');
    check(mainCalls===beforeErrorMain,'failed story does not report showMain');
    const recoveredCleanup=await present(context('recovered','ja',{forceRemount:true}));
    check(document.querySelector('#story-label').textContent==='recovered','explicit remount recovers after an error');
    failedCleanup();
    check(document.querySelector('#story-label').textContent==='recovered','failed-owner cleanup cannot remove recovered story');
    recoveredCleanup();check(!canvas.firstChild,'recovered owner is disposed');
  `,
    ),
  30_000,
);
