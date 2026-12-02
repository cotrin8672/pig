import { test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  fixtureEdge,
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

const local = (path: string) => fixtureImport(new URL(path, import.meta.url));

type Frames = [string, { state: Record<string, unknown>; png: string }][];
type RaceFrames = [string, unknown][];
const readReference = (name: string) =>
  JSON.parse(
    gunzipSync(
      readFileSync(new URL(`./fixtures/${name}.json.gz`, import.meta.url)),
    ).toString("utf8"),
  );
const raceReference: { clock: number; frames: RaceFrames } = readReference(
  "notification-races-reference",
);

const v = {
  local,
  runtime: `const {render}=await import("@solidjs/web");
         const {createSignal,Show,flush}=await import("solid-js");`,
  classAttribute: "class",
  state: (expression: string) => `useStore.setState(${expression});flush();`,
  drain: "flush();",
  cleanup: "disposeRoot();",
};

const domHelpers = `
    // Ignore compiler markers and ID spelling, not live ARIA links or SVG namespaces.
    const dom=el=>[el.localName,el.namespaceURI,
      [...el.attributes].filter(a=>!['id','aria-labelledby','aria-describedby','xmlns'].includes(a.name))
        .map(a=>[a.name,a.value]).sort(),
      el.children.length?[...el.children].map(dom):el.textContent];
    const stateOf=el=>el&&[el.localName,el.className,el.id,el.getAttribute('aria-label'),el.textContent];
    // Lucide icons moved to the official package (new geometry, classes and keys accepted):
    // compare each icon's presence and its <svg> paint, not its inner shapes.
    const lucide=n=>n[0]==='svg'&&n[2].some(([k,v])=>k==='class'&&/(^| )lucide( |$)/.test(v));
    const iconFree=n=>!Array.isArray(n)||typeof n[0]!=='string'?n:lucide(n)?['lucide-icon']:[n[0],n[1],n[2],Array.isArray(n[3])?n[3].map(iconFree):n[3]];
    const iconShapes=node=>{
      const inside=[];
      const walk=(n,inSvg,inIcon)=>{
        if(!Array.isArray(n)||typeof n[0]!=='string')return;
        const svg=inSvg||n[0]==='svg';
        if(svg)inside.push(inIcon);
        if(Array.isArray(n[3]))for(const c of n[3])walk(c,svg,inIcon||lucide(n));
      };
      walk(node,false,false);
      return inside;
    };
    const comparable=state=>{
      const shapes=state.center&&iconShapes(state.center);
      return {...state,
        ...(state.center&&{center:iconFree(state.center)}),
        ...(state.tip&&{tip:iconFree(state.tip)}),
        ...(state.toasts&&{toasts:iconFree(state.toasts)}),
        ...(state.paint&&{paint:state.paint.filter((_paint,i)=>!shapes[i])})};
    };
    const resolveAria=(el,name)=>document.getElementById(el.getAttribute(name));
`;

test
  .skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)
  .each([
    [800, 660],
    [560, 420],
    [360, 420],
  ])(
  "notification appearance and all 18 interactions remain stable at %dx%d",
  async (width, height) => {
    const run = (expected: Frames) =>
      runUiFixture<Frames>(
        `notification-center-parity-${width}`,
        `
    ${v.runtime}
    const {NotificationCenter:Center}=await import(${v.local("./NotificationCenter.tsx")});
    const {Notifications:Notices}=await import(${v.local("./Notifications.tsx")});
    const {TooltipLayer}=await import(${v.local("./Tooltip.tsx")});
    const {applyThemeTokens}=await import(${v.local("./dynamic-theme.ts")});
    const {sessionLink}=await import(${v.local("../shared/session-links.ts")});
    const {useStore}=await import(${v.local("./store.ts")});
    await import(${v.local("./styles.css")});
    ${fixtureHelpers}
    const input=async(method,params)=>{
      window.__fixtureInput={method,params};
      await until(()=>!window.__fixtureInput,method+' '+params.type);
      await wait();
    };
    const mouse=(type,x,y)=>input('Input.dispatchMouseEvent',type==='mouseMoved'
      ? {type,x,y,buttons:0}:{type,x,y,button:'left',buttons:type==='mousePressed'?1:0,clickCount:1});
    const hover=el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return mouse('mouseMoved',x+width/2,y+height/2);
    };
    const click=async el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      const at=[x+width/2,y+height/2];
      await mouse('mouseMoved',...at);
      await mouse('mousePressed',...at);
      await mouse('mouseReleased',...at);
    };
    const key=async (name,code)=>{
      for(const type of ['keyDown','keyUp'])
        await input('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:code,
          text:type==='keyDown'&&name==='Enter'?'\\r':undefined});
    };
    ${domHelpers}
    const comparePixels=(expected,actual,clip,vectors=[])=>{
      check(expected.width===actual.width&&expected.height===actual.height,'different viewports');
      const before=new Uint32Array(expected.data.buffer),after=new Uint32Array(actual.data.buffer);
      const clips=Array.isArray(clip)?clip:clip?[clip]:[];
      let count=0,historyPixels=0,maxDelta=0,left=actual.width,right=0,top=actual.height,bottom=0;
      for(let i=0;i<after.length;i++){
        if(after[i]===before[i])continue;
        const x=i%actual.width,y=Math.floor(i/actual.width);
        // SVG geometry and paint are compared exactly before raster pixels.
        if(vectors.some(r=>x+1>r.left&&x<r.right&&y+1>r.top&&y<r.bottom))continue;
        count++;
        for(let c=0;c<4;c++)
          maxDelta=Math.max(maxDelta,Math.abs(actual.data[4*i+c]-expected.data[4*i+c]));
        if(clips.some(r=>x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom))historyPixels++;
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      return {count,historyPixels,maxDelta,bounds:[left,top,right,bottom]};
    };
    const samePixels=diff=>!diff.historyPixels&&diff.count<=16&&diff.maxDelta<=3;
    const png=image=>{
      const canvas=document.createElement('canvas');
      canvas.width=image.width;canvas.height=image.height;
      canvas.getContext('2d').putImageData(image,0,0);
      return canvas.toDataURL('image/png');
    };
    const control={width:20,height:1,data:new Uint8ClampedArray(80)};
    const changed=(count,delta)=>({
      ...control,data:control.data.map((value,i)=>i%4===0&&i/4<count?delta:value),
    });
    check(samePixels(comparePixels(control,changed(16,3))),'comparison accepts bounded compositor noise');
    check(!samePixels(comparePixels(control,changed(17,3)))&&!samePixels(comparePixels(control,changed(1,4))),
      'comparison rejects too many pixels and excess channel delta');
    check(!samePixels(comparePixels(control,changed(1,1),{left:0,right:20,top:0,bottom:1})),
      'one changed history pixel must fail');
    const frames=new Map();
    const seenFrames=new Set();
    for(const [name,{state,png}] of ${JSON.stringify(expected)}){
      const image=new Image();image.src=png;await image.decode();
      const canvas=document.createElement('canvas');
      canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
      frames.set(name,{state,image:ctx.getImageData(0,0,image.width,image.height)});
    }
    let exactFrames=0;
    const stableImage=async()=>{
      let previous=await captureImage();
      for(let i=0;i<6;i++){
        await wait();
        const image=await captureImage();
        if(!comparePixels(previous,image).count)return image;
        previous=image;
      }
      throw Error('the compositor did not settle');
    };
    const run=async()=>{
      const createdAt=Date.UTC(2026,4,2,3,4);
      const error={id:'error',level:'error',message:'Import failed',createdAt,read:true};
      const session={id:'chat',cwd:'fixture'};
      const chat={id:'chat-notice',session,level:'success',message:'チャットの応答が完了しました。',createdAt:createdAt+60000,read:false,title:'Saved title'};
      const warning={id:'warning',level:'warning',message:'Provider usage could not refresh.\\nThe previous value is still shown.',createdAt:createdAt+120000,read:false};
      const history=[error,chat,warning];
      const links=[];
      window.__requests={openChatLink:url=>links.push(url)};
      applyThemeTokens(document.documentElement.style,'#809cce');
      ${v.state("s=>({settings:{...s.settings,language:'en'},noticeHistory:history,snapshots:{},notices:[warning]})")}
      // Use a fixed backdrop so Chromium's gradient dithering can't vary between captures.
      const root=document.getElementById('root');
      const disposeRoot=render(()=>
        <TooltipLayer>
          <div ${v.classAttribute}="app-shell" style={{height:'100vh',background:'#202632'}}>
            <aside ${v.classAttribute}="sidebar">
              <div style={{flex:'1'}}/>
              <div ${v.classAttribute}="sidebar-footer">
                <button id="outside" ${v.classAttribute}="sidebar-icon" type="button" aria-label="Outside"/>
                <Center/>
              </div>
            </aside>
            <Notices/>
          </div>
        </TooltipLayer>
      ,root);
      try {
      await document.fonts.ready;
      const details=document.querySelector('.notification-center');
      const bell=details.querySelector('summary');
      const panel=details.querySelector('.notification-panel');
      const list=details.querySelector('.notification-history');
      const outside=document.getElementById('outside');
      const [all,unread]=panel.querySelectorAll('.notification-filters button');
      const [markAll,clear]=panel.querySelectorAll('.notification-heading button');
      const entries=()=>[...list.querySelectorAll('.notification-entry')];
      const tip=()=>document.querySelector('[role="tooltip"]');
      const badge=()=>bell.querySelector('.notification-badge')?.textContent;
      const box=el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [x,y,width,height];
      };
      const frame=async name=>{
        seenFrames.add(name);
        await until(()=>details.open||(!details.hasAttribute('data-closing')&&
          getComputedStyle(details,'::details-content').contentVisibility==='hidden'),name+': native picker exit finishes');
        await wait();
        await until(()=>document.getAnimations().every(animation=>
          animation.playState!=='running'||!Number.isFinite(animation.effect.getComputedTiming().endTime)),
          name+': wait for hover and selection transitions');
        await wait();
        check(resolveAria(panel,'aria-labelledby')===panel.querySelector('strong'),name+': panel has live accessible name');
        check(panel.inert===!details.open,name+': closed panel is inert');
        check(tip()?resolveAria(bell,'aria-describedby')===tip():!bell.hasAttribute('aria-describedby'),
          name+': tooltip description resolves or the attribute is removed');
        const readState=()=>({
          center:dom(details),tip:tip()&&dom(tip()),toasts:dom(document.querySelector('.notifications')),
          focus:stateOf(document.activeElement),links:[...links],scroll:list.scrollTop,
          layout:[box(bell),box(panel),box(list),tip()&&box(tip()),...entries().map(box)],
          paint:[...details.querySelectorAll('svg, svg *')].map(svg=>{
            const css=getComputedStyle(svg);
            return {box:box(svg),color:css.color,opacity:css.opacity,transform:css.transform,fill:css.fill,
              stroke:css.stroke,strokeWidth:css.strokeWidth,strokeLinecap:css.strokeLinecap,strokeLinejoin:css.strokeLinejoin,filter:css.filter,
              shapeRendering:css.shapeRendering};
          }),
          read:useStore.getState().noticeHistory.filter(n=>n.read).map(n=>n.id),
        });
        const state=readState();
        const image=await stableImage();
        const before=JSON.stringify(state),after=JSON.stringify(readState());
        if(before!==after){let i=0;while(before[i]===after[i])i++;
          throw Error(name+': state changed while capturing: '+before.slice(i-55,i+130)+' -> '+after.slice(i-55,i+130));}
        {
          const golden=frames.get(name);
          const goldenState=comparable(golden.state);
          for(const [part,value] of Object.entries(comparable(state))){
            const expected=JSON.stringify(goldenState[part]),actual=JSON.stringify(value);
            if(actual===expected)continue;
            let i=0;
            while(i<expected.length&&expected[i]===actual[i])i++;
            throw Error(name+' '+part+': expected '+expected.slice(Math.max(0,i-45),i+100)
              +' vs '+actual.slice(Math.max(0,i-45),i+100));
          }
          const strict=details.open?[list.getBoundingClientRect()]
            :[...document.querySelectorAll('.toast')].map(el=>el.getBoundingClientRect());
          const difference=comparePixels(golden.image,image,strict,
            [...details.querySelectorAll('svg')].map(svg=>svg.getBoundingClientRect()));
          const {count,historyPixels,maxDelta,bounds}=difference;
          if(!samePixels(difference))
            window.__fixtureFailure={name,difference,expected:png(golden.image),actual:png(image),state};
          // The shared controls vary by a few edge pixels even in React vs. React.
          const heading=panel.querySelector('.notification-heading strong').getBoundingClientRect();
          const headingRasterOnly=!historyPixels&&bounds[0]>=heading.left&&bounds[2]<heading.right&&bounds[1]>=heading.top&&bounds[3]<heading.bottom;
          // Composited keyboard outlines can round a channel by 1; keep the bell itself strict.
          const b=bell.getBoundingClientRect();
          const focusOutlineOnly=bell.matches(':focus-visible')&&maxDelta===1&&count<=64&&!historyPixels&&
            bounds[0]>=b.left-4&&bounds[1]>=b.top-4&&bounds[2]<b.right+4&&bounds[3]<b.bottom+4&&
            !comparePixels(golden.image,image,b,[...details.querySelectorAll('svg')].map(svg=>svg.getBoundingClientRect())).historyPixels;
          check(samePixels(difference)||headingRasterOnly||focusOutlineOnly,name+': '+count+' pixels differ ('+historyPixels+' in history), max channel delta '+maxDelta+' in '+bounds.join(','));
          if(!count)exactFrames++;
        }
      };
      await mouse('mouseMoved',innerWidth-1,1);
      await frame('closed');
      await hover(bell);
      await until(()=>tip()?.matches(':popover-open'),'hover on the bell must open its tooltip');
      await frame('hover tooltip');
      await mouse('mouseMoved',innerWidth-1,1);
      await until(()=>!tip(),'leaving the bell must remove its tooltip');
      outside.focus();
      await key('Tab',9);
      check(document.activeElement===bell,'Tab reaches the bell');
      await key('Enter',13);
      check(details.open,'Enter opens the native picker');
      await key('Tab',9);
      check(document.activeElement===markAll,'Tab reaches the first enabled panel control');
      await until(()=>!tip(),'leaving the bell for a panel control dismisses its tooltip');
      await frame('open and unread');
      await key('Escape',27);
      check(!details.open&&document.activeElement===bell,'Escape closes the panel and refocuses the bell');
      await until(()=>tip()?.matches(':popover-open'),'returning keyboard focus reopens the bell tooltip');
      await frame('escape');
      await click(bell);
      const [warningRow,chatRow]=entries();
      await click(warningRow.querySelector('svg path, svg circle'));
      check(details.open&&badge()==='1'&&entries()[0]===warningRow&&document.activeElement===warningRow,
        'a local read keeps its focused row and the panel open');
      check(!document.querySelector('.toast')&&!links.length,'a local row dismisses its toast but does not navigate');
      await frame('local read');
      ${v.state(`s=>({
        settings:{...s.settings,language:'ja'},
        noticeHistory:[error,{...chat,message:'応答が完了しました。'},{...warning,read:true,level:'info'},
          {...error,id:'new',message:'更新しました。',level:'info',read:false,createdAt:createdAt+180000}],
        snapshots:{chat:{info:{title:'現在のタイトル'}}},
      })`)}
      applyThemeTokens(document.documentElement.style,'#dc91b6');
      check(entries()[1]===warningRow&&entries()[2]===chatRow&&document.activeElement===warningRow,
        'an arrival and replaced data with the same IDs retain row DOM and focus');
      check(badge()==='2','an unread arrival increases the badge');
      await frame('same IDs, new text, icon, locale and theme');
      await click(entries()[0]);
      check(badge()==='1','reading the new arrival keeps only the original unread chat');
      await frame('read new arrival');
      await click(unread);
      check(entries().length===1&&entries()[0]===chatRow,'unread keeps the existing unread row');
      await frame('unread filter');
      await click(chatRow.querySelector('.notification-entry-title'));
      check(!details.open&&document.activeElement===bell&&links.join()===sessionLink('chat'),
        'session row closes, focuses the bell and opens exactly the linked chat');
      await frame('linked chat');
      await click(bell);
      check(unread.getAttribute('aria-pressed')==='true'&&!entries().length,'reopening preserves the unread filter');
      await frame('no unread');
      await click(all);
      await click(outside);
      check(!details.open&&document.activeElement===outside,'outside click closes without taking focus');
      await frame('outside click');
      const toastNotices=[
        {id:'toast-info',level:'info',message:'Update available'},
        {...chat,id:'toast-success'},
        {...warning,id:'toast-warning'},
        {...error,id:'toast-error'},
      ];
      ${v.state("{notices:toastNotices}")}
      await frame('toast levels and chat link');
      const toastLink=document.querySelector('.toast.success .notification-session');
      toastLink.focus();
      ${v.state(`s=>({
        settings:{...s.settings,language:'en'},
        snapshots:{chat:{info:{title:'Renamed while the toast is visible'}}},
      })`)}
      check(document.querySelector('.toast.success .notification-session')===toastLink
        &&document.activeElement===toastLink
        &&toastLink.textContent==='Renamed while the toast is visible',
        'locale and title updates preserve the live toast link and focus');
      await frame('toast locale and live title');
      await click(toastLink);
      check(links.length===2&&links[1]===sessionLink('chat')&&!document.querySelector('.toast.success'),
        'toast link navigates exactly once and dismisses only its toast');
      const retainedToast=document.querySelector('.toast.info');
      const retainedClose=retainedToast.querySelector('button');
      retainedClose.focus();
      ${v.state(`s=>({
        notices:s.notices.map(n=>n.id==='toast-info'?{...n,level:'error',message:'Updated failure'}:n),
      })`)}
      check(retainedToast.isConnected&&document.activeElement===retainedClose
        &&retainedToast.classList.contains('error')&&retainedToast.getAttribute('role')==='alert',
        'same toast ID keeps DOM and focus while updating its message, level and live role');
      await frame('updated toast and focus');
      const readBeforeDismiss=useStore.getState().noticeHistory.filter(n=>n.read).map(n=>n.id).join();
      for(const button of [...document.querySelectorAll('.toast > button')])
        await click(button.querySelector('svg path'));
      check(!document.querySelector('.toast')&&links.length===2,'dismiss icons remove toasts without navigation');
      check(useStore.getState().noticeHistory.filter(n=>n.read).map(n=>n.id).join()===readBeforeDismiss,
        'dismissing a toast does not mark it read');
      await frame('dismissed toasts');
      ${v.state(`{
        noticeHistory:Array.from({length:100},(_,i)=>({...warning,id:'many-'+i,message:'Notification '+i})),
      }`)}
      check(badge()==='99+'&&bell.getAttribute('aria-label').endsWith('(100)'),'visual badge caps but the accessible count does not');
      await click(bell);
      check(list.scrollHeight>list.clientHeight,'long history is scrollable');
      list.scrollTop=list.scrollHeight;
      check(list.scrollTop>0,'the start of the history is reachable');
      await frame('long history and capped badge');
      await click(markAll);
      check(!badge()&&markAll.disabled&&entries().length===100,'mark all reads every entry without removing any');
      await frame('all read');
      await click(clear);
      check(!entries().length&&clear.disabled&&links.length===2,'clear empties history without additional navigation');
      await frame('empty history');
      } finally {
        ${v.cleanup}
      }
    };
    await run();
    check(seenFrames.size===18&&frames.size===18,'all 18 interaction states are recorded or compared');
    check(comparePixels(frames.get('closed').image,frames.get('open and unread').image).count>16,
      'the comparator sees the opened surface');
    check(!window.__renderError,'no uncaught rendering or cleanup error');
    window.__fixtureMetrics={matchingInteractionStates:frames.size,exactFrames};
    window.__fixtureResult=[];
  `,
        {
          viewport: { width, height },
          timezone: "Asia/Tokyo",
        },
      );
    const reference = readReference(`notification-reference-${width}`);
    await run(reference.frames);
  },
  60_000,
);

test.skipIf(!existsSync(fixtureEdge) && !process.env.PIG_REQUIRE_UI_TESTS)(
  "notification panel paints above usage bars and updates for shared reads and pending clears",
  async () => {
    const now = raceReference.clock;
    const run = (expected: RaceFrames) =>
      runUiFixture<RaceFrames>(
        "notification-center-races",
        `
    ${v.runtime}
    const {NotificationCenter}=await import(${v.local("./NotificationCenter.tsx")});
    const {Notifications}=await import(${v.local("./Notifications.tsx")});
    const {ProviderUsageView}=await import(${v.local("./ProviderUsageView.tsx")});
    const {connectNoticeHistory,receiveNoticeHistory,receiveNoticeToast,useStore}=await import(${v.local("./store.ts")});
    const {usageFixtures,usageFixtureTime}=await import(${v.local("../stories/providers/usage-fixtures.ts")});
    await import(${v.local("./styles.css")});
    ${fixtureHelpers}
    ${domHelpers}
    const expectedFrames=new Map(${JSON.stringify(expected)});
    const raceFrames=new Map();
    const sent=[];
    const checkpoint=async name=>{
      ${v.drain}
      await until(()=>document.getAnimations().every(animation=>
        animation.playState!=='running'||!Number.isFinite(animation.effect.getComputedTiming().endTime)),
        name+': the same completed motion phase is compared');
      const details=document.querySelector('.notification-center');
      const panel=details.querySelector('.notification-panel');
      check(resolveAria(panel,'aria-labelledby')===panel.querySelector('strong'),
        name+': panel has live accessible name');
      check(panel.inert===!details.open,name+': closed panel is inert');
      const box=el=>{
        const {x,y,width,height}=el.getBoundingClientRect();
        return [x,y,width,height];
      };
      const state=JSON.parse(JSON.stringify({
        center:dom(details),toasts:dom(document.querySelector('.notifications')),
        focus:stateOf(document.activeElement),
        history:useStore.getState().noticeHistory,
        clearing:useStore.getState().clearingNotices,
        sent,
        layout:[box(details),box(panel),box(details.querySelector('.notification-history')),
          ...[...document.querySelectorAll('.notification-entry, .toast')].map(box)],
      }));
      {
        check(expectedFrames.has(name),name+': missing independent reference checkpoint');
        check(JSON.stringify(comparable(state))===JSON.stringify(comparable(expectedFrames.get(name))),
          name+': independently built notification state differs: '+JSON.stringify({expected:comparable(expectedFrames.get(name)),actual:comparable(state)}));
      }
      raceFrames.set(name,state);
    };
    // Share wall-clock inputs between pages without replacing real timers.
    const readClock=Date.now;
    Date.now=()=>${now};
    ${v.state(`s=>({settings:{...s.settings,language:'en'},
      noticeHistory:[{id:'n1',level:'error',message:'Failed to import 2 chats',createdAt:Date.now(),read:false}]})`)}
    const root=document.getElementById('root');
    const [mounted,setMounted]=createSignal(false);
    const disposeRoot=render(()=><Show when={mounted()}>
    <div ${v.classAttribute}="app-shell" style={{height:'100vh'}}><aside ${v.classAttribute}="sidebar" style={{height:'100%'}}>
      <div style={{flex:'1'}}/>
      <ProviderUsageView entries={usageFixtures} display="remaining" now={usageFixtureTime}/>
      <div ${v.classAttribute}="sidebar-footer"><NotificationCenter/></div>
    </aside><Notifications/></div>
    </Show>,root);const mount=()=>{setMounted(true);flush();};
    try {
    mount();
    await document.fonts.ready;
    await wait();
    document.querySelector('.notification-center').open=true;await wait();
    const panel=document.querySelector('.notification-panel').getBoundingClientRect();
    const covered=[...document.querySelectorAll('.provider-usage-card *')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.width>0&&r.height>0&&r.top>=panel.top&&r.bottom<=panel.bottom&&r.left>=panel.left&&r.right<=panel.right;
    });
    check(covered.length>0,'the fixture must place usage rows under the open panel');
    for(const el of covered){
      const r=el.getBoundingClientRect(),hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);
      check(hit?.closest('.notification-panel'),'usage content must not paint above the notification panel: '+el.className);
    }
    await checkpoint('usage overlap');
    const [initial]=useStore.getState().noticeHistory;
    const snapshot={revision:1,notices:[initial,{...initial,id:'n2',message:'Second notification'}]};
    let pendingClear;
    await connectNoticeHistory(async request=>{
      sent.push(request);
      if(request.type==='clear') return new Promise((resolve,reject)=>{pendingClear={resolve,reject};});
      return snapshot;
    },[]);
    await wait();
    check(document.querySelector('.notification-badge').textContent==='2','both notices should be unread');
    await checkpoint('shared unread history');
    document.querySelector('.notification-entry:last-child').click();
    check(sent.filter(r=>r.type==='read').length===1&&sent.at(-1).ids.join()==='n1','click submits exactly one request for the selected ID');
    await checkpoint('selected read request');
    receiveNoticeHistory({revision:2,notices:[{...initial,read:true},snapshot.notices[1]]});
    await wait();
    check(document.querySelector('.notification-badge').textContent==='1','first read should update the badge');
    const [all,unread]=document.querySelectorAll('.segmented-control.notification-filters button');
    check(all.getAttribute('aria-pressed')==='true'&&unread.textContent==='Unread (1)','all is selected and the unread count is shown');
    await checkpoint('shared read');
    unread.click();await wait();
    const entries=()=>[...document.querySelectorAll('.notification-entry')];
    check(unread.getAttribute('aria-pressed')==='true'&&entries().length===1&&entries()[0].textContent.includes('Second notification'),'unread keeps only the unread entry');
    await checkpoint('unread selection');
    all.click();await wait();
    check(entries().length===2,'all restores the read entry');
    await checkpoint('all selection');
    document.querySelector('button[aria-label="Mark all as read"]').click();
    check(sent.filter(r=>r.type==='read').length===2&&sent.at(-1).ids.join()==='n2','mark all submits exactly the remaining unread IDs once');
    await checkpoint('mark all request');
    receiveNoticeHistory({revision:3,notices:snapshot.notices.map(n=>({...n,read:true}))});
    receiveNoticeHistory(snapshot);
    await wait();
    check(!document.querySelector('.notification-badge'),'another window should clear the badge without reloading');
    check(!document.querySelector('.notification-unread-dot'),'a stale reply must not bring back unread dots');
    await checkpoint('stale reply');

    const newest={...initial,id:'n3',message:'Arrived during clear'};
    const clearButton=document.querySelector('button[aria-label="Clear notifications"]');
    receiveNoticeToast({...initial,id:'transient'});
    await wait();
    check(document.querySelector('.toast'),'an active toast is visible before clearing');
    await checkpoint('toast before clear');
    clearButton.click();
    await wait();
    check(clearButton.disabled && sent.filter(r=>r.type==='clear').length===1,'the pending clear disables the button and submits once');
    check(!document.querySelector('.notification-entry, .toast, .notification-badge'),'clear hides history, toasts and badge before the host replies');
    await checkpoint('pending clear');
    receiveNoticeHistory({revision:4,notices:[...snapshot.notices.map(n=>({...n,read:true})),newest]});
    await wait();
    check(!document.querySelector('.notification-entry, .notification-badge'),'an intervening host update must not flash old history');
    await checkpoint('arrival during clear');
    pendingClear.reject(new Error('Clear failed'));
    await wait();
    check(!clearButton.disabled && document.querySelectorAll('.notification-entry').length===3,'failure restores the latest history');
    check(document.querySelector('.notification-badge').textContent==='1','failure restores the latest unread count');
    check(document.querySelector('.notifications').textContent.includes('Clear failed'),'failure is shown as a toast');
    await checkpoint('clear failure');

    clearButton.click();
    await wait();
    check(sent.filter(r=>r.type==='clear').length===2,'retrying clear submits exactly one more request');
    await checkpoint('clear retry');
    const cleared={revision:5,notices:[]};
    const afterClear={...initial,id:'n4',message:'After clear'};
    receiveNoticeHistory(cleared);
    receiveNoticeHistory({revision:6,notices:[afterClear]});
    receiveNoticeToast(afterClear);
    pendingClear.resolve(cleared);
    await wait();
    check(document.querySelectorAll('.notification-entry').length===1 && document.querySelector('.notification-entry').textContent.includes('After clear'),'a late clear response cannot remove newer history');
    check(document.querySelectorAll('.toast').length===1 && document.querySelector('.toast').textContent.includes('After clear'),'only the new toast remains after success');
    await checkpoint('late clear and new arrival');
    for(let cycle=0;cycle<2;cycle++){
      setMounted(false);flush();
      check(!document.getElementById('root').childElementCount,
        'real remount releases the previous view');
      useStore.setState({notices:[afterClear]});
      mount();
      await wait();
      const details=document.querySelector('.notification-center');
      details.open=true;
      const before=sent.filter(r=>r.type==='read').length;
      document.querySelector('.toast > button svg path').dispatchEvent(new MouseEvent('click',{bubbles:true}));
      await wait();
      check(!document.querySelector('.toast')&&sent.filter(r=>r.type==='read').length===before,
        'remount restores delegated toast dismissal without reading');
      await checkpoint('remount '+cycle+' dismiss');
      document.querySelector('.notification-entry').click();
      check(sent.filter(r=>r.type==='read').length===before+1&&sent.at(-1).ids.join()==='n4',
        'remount keeps exactly one row click handler');
      await checkpoint('remount '+cycle+' read');
    }
    check(JSON.stringify([...raceFrames.keys()])===JSON.stringify([...expectedFrames.keys()]),
        'all independent race checkpoints are compared');
    } finally {
      try {
        ${v.cleanup}
      } finally {
        Date.now=readClock;
      }
    }
    check(!window.__renderError,'remount and disposal do not raise a rendering error');
    window.__fixtureMetrics={matchingRaceStates:raceFrames.size};
    window.__fixtureResult=[...raceFrames];
  `,
        {
          timezone: "Asia/Tokyo",
        },
      );
    await run(raceReference.frames);
  },
  60_000,
);
