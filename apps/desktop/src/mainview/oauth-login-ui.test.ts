import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

const local = (path: string) => fixtureImport(new URL(path, import.meta.url));

test(
  "sign-in keeps prompt focus and sends replies through its non-modal frame",
  () =>
    runUiFixture(
      "oauth-dialog",
      `
    const {render}=await import("@solidjs/web");
    const {For,Show,flush}=await import("solid-js");
    const {OAuthLoginDialog}=await import(${local("./OAuthLoginDialog.tsx")});
    const {useStore}=await import(${local("./store.ts")});
    await import(${local("./styles.css")});
    ${fixtureHelpers}
    const sent=[];
    window.__messages={
      resolveLogin:reply=>sent.push(['answer',reply]),
      cancelLogin:reply=>sent.push(['cancel',reply]),
    };
    const root=document.getElementById('root');
    function Login() {
      const login=useStore(s=>s.login);
      return <Show when={login()}>{current=><For each={[current()]} keyed={state=>state.loginId}>{state=><OAuthLoginDialog login={state()}/>}</For>}</Show>;
    }
    const base={loginId:'preview',method:'oauth',provider:'openai-codex'};
    const setLogin=state=>{useStore.setState({login:{...base,...state}});flush();};
    render(()=><div class="app-shell"><aside class="sidebar"><Login/></aside></div>,root);
    flush();
    setLogin({prompt:{type:'select',message:'Sign-in method',options:[{id:'profile',label:'Example profile'}]}});
    await until(()=>document.querySelector('dialog.dialog-frame[open]'),'sign-in opens');
    const dialog=document.querySelector('dialog');
    const option=dialog.querySelector('.oauth-option');
    check(!dialog.matches(':modal')&&dialog.getAttribute('aria-modal')==='false','sign-in remains non-modal');
    check(!root.contains(dialog),'the shared frame escapes the sidebar stacking context');
    check(document.activeElement===option,'sign-in focuses the first choice');
    option.click();flush();
    await until(()=>!dialog.querySelector('.oauth-option'),'resolved prompt disappears');
    check(sent.length===1&&sent[0][0]==='answer'&&sent[0][1].value==='profile'&&sent[0][1].loginId===base.loginId,'one answer carries the selected value and login ID');
    setLogin({prompt:{type:'manual_code',message:'Verification code'}});
    await until(()=>dialog.querySelector('input')===document.activeElement,'sign-in focuses the next prompt in the same dialog');
    const input=document.activeElement;
    const escape=isComposing=>{input.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',isComposing,bubbles:true,cancelable:true}));flush();};
    escape(true);await wait();
    check(dialog.open&&sent.length===1,'IME Escape does not cancel authentication');
    escape(false);
    await until(()=>!document.querySelector('dialog[open]'),'Escape dismisses sign-in');
    check(sent.length===2&&sent[1][0]==='cancel'&&sent[1][1].loginId===base.loginId,'only the current login is cancelled');
    setLogin({error:'Could not sign in'});
    await until(()=>document.querySelector('dialog[open] .error-alert[role=alert]'),'sign-in announces its failure');
    check(!document.querySelector('dialog[open] [role=status]'),'error replaces the waiting status');
    `,
      { realRpc: true, viewport: { width: 390, height: 844 } },
    ),
  60_000,
);

test(
  "sheets stay above dividers and centered outside transformed sidebars",
  () =>
    runUiFixture(
      "sheet-stacking",
      `
    const {render}=await import("@solidjs/web");
    const {createSignal,flush}=await import("solid-js");
    const {Sheet}=await import(${local("./patterns/Sheet.tsx")});
    const {MainViewport}=await import(${local("./MainViewport.tsx")});
    await import(${local("./styles.css")});
    await import(${local("./panes.css")});
    ${fixtureHelpers}
    const [open,setOpen]=createSignal(false);
    const root=document.getElementById('root');
    const dispose=render(()=><div class="app-shell sidebar-collapsed" data-peek="">
      <aside class="sidebar">
        <button id="opener" onClick={()=>setOpen(true)}>Projectを追加</button>
        <Sheet open={open()} wide title="PCから追加" onClose={()=>setOpen(false)}
          footer={<button class="primary" onClick={()=>setOpen(false)}>選択を保存</button>}>
          <input aria-label="Project"/>
        </Sheet>
      </aside>
      <MainViewport><div class="pane-workspace">
        <hr class="pane-preview-divider" data-axis="columns" style={{left:'50%',top:'0%',height:'100%'}}/>
      </div></MainViewport>
      <hr class="sidebar-resizer"/>
    </div>,root);flush();
    const opener=document.getElementById('opener');
    opener.focus();opener.click();flush();
    const dialog=document.querySelector('dialog');
    await until(()=>dialog.open&&document.activeElement===dialog.querySelector('input'),'sheet opens and focuses input');
    await until(()=>dialog.getAnimations().every(a=>a.playState!=='running'),'entry animation settles');
    check(!dialog.matches(':modal')&&!root.contains(dialog),'sheet is non-modal and outside its transformed caller');
    const rect=dialog.getBoundingClientRect();
    check(Math.abs((rect.left+rect.right)/2-innerWidth/2)<1&&Math.abs((rect.top+rect.bottom)/2-innerHeight/2)<1,'sheet is centered in the viewport, not the sidebar');
    for(const divider of document.querySelectorAll('.sidebar-resizer,.pane-preview-divider')){
      const r=divider.getBoundingClientRect(),x=(r.left+r.right)/2,y=(rect.top+rect.bottom)/2;
      check(x>rect.left&&x<rect.right&&y>r.top&&y<r.bottom,'divider overlaps the sheet in the fixture: '+JSON.stringify({divider:divider.className,r,rect}));
      check(dialog.contains(document.elementFromPoint(x,y)),'sheet paints and receives input above '+divider.className);
    }
    dialog.querySelector('input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));flush();
    await until(()=>!dialog.open&&document.activeElement===opener,'Escape closes the sheet and restores focus');
    opener.click();flush();
    await until(()=>dialog.open,'sheet reopens');
    dialog.querySelector('.primary').click();flush();
    await until(()=>!dialog.open,'footer remains interactive');
    dispose();flush();
    check(!document.querySelector('dialog'),'unmount removes the portaled frame');
    `,
      { viewport: { width: 800, height: 600 } },
    ),
  60_000,
);
