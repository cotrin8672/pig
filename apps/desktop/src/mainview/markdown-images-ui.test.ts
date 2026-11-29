import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

test(
  "Markdown images load on their owning PC and keep the shared viewer",
  () =>
    runUiFixture(
      "markdown-local-and-remote-images",
      `
      const {render}=await import("@solidjs/web");
      const {createSignal,flush}=await import("solid-js");
      const {Markdown,AnswerMarkdown}=await import(${fixtureImport(new URL("./MessageContent.tsx", import.meta.url))});
      const {MarkdownCwd,MarkdownImageOrigin}=await import(${fixtureImport(new URL("./MarkdownImage.tsx", import.meta.url))});
      const {installChatRenderers}=await import(${fixtureImport(new URL("./chat-renderer-registry.ts", import.meta.url))});
      await import(${fixtureImport(new URL("./styles.css", import.meta.url))});
      ${fixtureHelpers}
      const canvas=document.createElement('canvas');canvas.width=canvas.height=12;
      const paint=canvas.getContext('2d');paint.fillStyle='red';paint.fillRect(0,0,12,12);
      const data=canvas.toDataURL('image/png'),locals=[],remotes=[];
      let failRemote=false,activeRemote=0,peakRemote=0;
      window.__requests={
        projectImagePreview:async input=>{locals.push(input);return data;},
        remoteWorkspace:async input=>{
          remotes.push(input);peakRemote=Math.max(peakRemote,++activeRemote);
          await wait();activeRemote--;return failRemote?null:data;
        },
      };
      const [href,setHref]=createSignal('C:/owning-project/screens/screenshot.png');
      const [view,setView]=createSignal('view-one');
      installChatRenderers([{id:'image-default',kind:'image',component:props=><section data-test="image"><props.DefaultRenderer/></section>}]);
      const dispose=render(()=>
        <MarkdownCwd value={()=>'C:/owning-project'}>
          <div id="answer"><AnswerMarkdown text={'![local]('+href()+')'}/></div>
          <div id="markdown"><Markdown text="![relative](screens/chart.png)"/></div>
          <MarkdownImageOrigin value={()=>({host:'paired-host',view:view()})}>
            <div id="remote"><AnswerMarkdown text="![remote](C:/Temp/remote.png) ![second](C:/Temp/second.png)"/></div>
          </MarkdownImageOrigin>
        </MarkdownCwd>,document.getElementById('root'));
      flush();
      await until(()=>document.querySelectorAll('button.image-preview img').length===4,'local and remote image previews render');
      for(const image of document.querySelectorAll('.image-preview img')){
        await until(()=>image.complete&&image.naturalWidth===12,'image bytes decode');
        check(image.src===data,'filesystem paths never reach a native img element');
      }
      check(document.querySelectorAll('[data-test="image"] .image-preview').length===4,'resolved local and remote Markdown images use the shared image renderer dispatch');
      const relativeImage=document.querySelector('#markdown .image-preview');
      check(relativeImage.querySelector('img').alt==='relative'&&relativeImage.getAttribute('aria-label').includes('relative'),'a resolved relative image retains its alt text and accessible viewer name');
      check(locals.length===2&&locals.every(input=>input.cwd==='C:/owning-project'),'local images use their originating chat folder');
      check(remotes.length===2&&remotes[0].id==='paired-host'&&remotes[0].query.view==='view-one'&&peakRemote===1,'remote images go through the paired host and view without exhausting its work slots');
      const opener=document.querySelector('#answer .image-preview');
      opener.click();await wait();
      const viewer=document.querySelector('.image-viewer');
      check(viewer&&viewer.open,'Markdown images use the existing viewer');
      viewer.dispatchEvent(new Event('cancel',{cancelable:true}));await wait();
      check(!document.querySelector('.image-viewer'),'the shared viewer closes');
      failRemote=true;setView('view-two');flush();
      await until(()=>document.querySelector('#remote').textContent.includes('Could not read image.'),'remote failures remain visible');
      check(locals.length===2&&remotes.at(-1).query.view==='view-two','remote failure never falls back to local disk');
      setHref('file:///C:/owning-project/screens/screen%20shot.png');flush();
      await until(()=>locals.some(input=>input.href==='file:///C:/owning-project/screens/screen%20shot.png'),'file URLs survive the Markdown pipeline');
      dispose();
      installChatRenderers([]);
    `,
      { realRpc: true },
    ),
  60_000,
);
