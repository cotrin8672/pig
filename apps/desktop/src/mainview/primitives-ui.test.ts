import { test } from "bun:test";
import {
  fixtureHelpers,
  fixtureImport,
  runUiFixture,
} from "../../scripts/ui-fixture";

const local = (path: string) => fixtureImport(new URL(path, import.meta.url));

test(
  "standalone components render with design tokens and no screen stylesheet",
  () =>
    runUiFixture(
      "primitives-isolated",
      `
    const {render}=await import("@solidjs/web");
    const {For,flush}=await import("solid-js");
    await import(${local("../../scripts/fixtures/primitive-theme.css")});
    const {Chip}=await import(${local("./primitives/Chip.tsx")});
    const {CountBadge}=await import(${local("./CountBadge.tsx")});
    const {IndicatorDot}=await import(${local("./IndicatorDot.tsx")});
    const {Keycap}=await import(${local("./primitives/Keycap.tsx")});
    const {Button}=await import(${local("./primitives/Button.tsx")});
    const {IconButton}=await import(${local("./primitives/IconButton.tsx")});
    const {Spinner}=await import(${local("./primitives/Spinner.tsx")});
    const {Switch}=await import(${local("./primitives/Switch.tsx")});
    const {Checkbox}=await import(${local("./primitives/Checkbox.tsx")});
    const {Select}=await import(${local("./primitives/Select.tsx")});
    const {TextField}=await import(${local("./primitives/TextField.tsx")});
    const {FileIcon}=await import(${local("./primitives/FileIcon.tsx")});
    const {ProviderIcon}=await import(${local("./ProviderIcon.tsx")});
    const {SegmentedControl}=await import(${local("./primitives/SegmentedControl.tsx")});
    const {SearchField}=await import(${local("./primitives/SearchField.tsx")});
    const {SettingsCard}=await import(${local("./patterns/SettingsCard.tsx")});
    const {SettingsRow}=await import(${local("./patterns/SettingsRow.tsx")});
    const picks=[];
    ${fixtureHelpers}
    const root=document.getElementById('root');
    const disposeRoot=render(()=><>
      <div id="badges"><For each={[0,1,99,100]}>{n=><CountBadge count={n}/>}</For></div>
      <div id="chips"><For each={['metadata','tag','accent-tag']}>{v=><Chip variant={v}>Tag</Chip>}</For></div>
      <div id="dots"><For each={['running','waiting','completed','failed','unread']}>{s=><IndicatorDot state={s}/>}</For></div>
      <div id="connection-dots"><IndicatorDot state="connected"/><IndicatorDot state="offline"/></div>
      <Keycap>Enter</Keycap>
      <Button variant="primary">保存</Button><Button disabled>取消</Button>
      <IconButton aria-label="閉じる">×</IconButton><Spinner size={17}/>
      <label id="toggle"><Switch/>画像</label><Checkbox id="partial" mixed aria-label="会話"/>
      <TextField aria-label="検索" defaultValue="テスト"/>
      <SegmentedControl aria-label="表示" value="a" onChange={v=>picks.push(v)} options={[{value:'a',label:'A'},{value:'b',label:'B'},{value:'c',label:'C',disabled:true}]}/>
      <SearchField id="search" aria-label="絞り込み" value="x" onInput={()=>{}} onClear={()=>picks.push('clear')} clearLabel="消去"/>
      <SearchField id="empty-search" aria-label="空" value="" onInput={()=>{}} onClear={()=>{}} clearLabel="消去"/>
      <div style={{display:"flex","flex-direction":"column",height:"80px"}}>
        <SearchField id="column-search" aria-label="一覧を検索"/>
        <SearchField id="column-inline-search" variant="inline" aria-label="候補を検索"/>
        <div id="search-scroll" style={{"min-height":0,overflow:"auto"}}><div style={{height:"800px"}}/></div>
      </div>
      <SettingsCard id="card"><SettingsRow label="一" setting="one"><span>A</span></SettingsRow><SettingsRow label="二"><span>B</span></SettingsRow></SettingsCard><Select aria-label="言語" value="ja"><option>en</option><option>ja</option></Select>
      <div id="providers"><For each={['google-vertex','google-vertex-regional','google','unknown']}>{id=><ProviderIcon provider={id} size={16}/>}</For></div>
      <div id="files"><For each={['main.TSX','notes.md','LICENSE']}>{name=><FileIcon name={name} size={28}/>}</For></div>
    </>,root);
    try {
    flush();
    await wait();
    const faces=id=>Array.from(document.getElementById(id).children);
    const filled=s=>s.backgroundColor!=='rgba(0, 0, 0, 0)';
    const badges=faces('badges');
    check(badges.map(b=>b.textContent).join(',')==='1,99,99+','zero hidden and counts capped');
    for(const b of badges){
      const s=getComputedStyle(b);
      check(filled(s)&&s.color!==s.backgroundColor&&parseFloat(s.borderRadius)>=b.offsetHeight/2,'badge has contrasting text on a pill');
      check(b.offsetWidth>=14&&b.offsetHeight===13,'badge retains its face around the number');
    }
    const chips=faces('chips').map(el=>getComputedStyle(el));
    check(chips.every(s=>filled(s)&&parseFloat(s.borderRadius)>0&&parseFloat(s.paddingLeft)>0),'all chip variants have a padded surface');
    check(chips[1].color!==chips[2].color,'accent tag is distinct');
    const dots=faces('dots').map(el=>getComputedStyle(el));
    check(dots.every(s=>s.width==='6px'&&s.height==='6px'&&filled(s)),'every dot has a visible face');
    check(new Set(dots.map(s=>s.backgroundColor)).size===dots.length,'distinct state colors including unread');
    const [connected,offline]=faces('connection-dots').map(el=>getComputedStyle(el));
    check([connected,offline].every(s=>s.width==='6px'&&s.height==='6px'&&filled(s)&&s.boxShadow!=='none'&&s.animationName==='none'),'connection dots have a static outlined face without screen CSS');
    check(connected.backgroundColor===dots[2].backgroundColor&&connected.backgroundColor!==offline.backgroundColor,'connected uses success color and offline is distinct');
    const key=getComputedStyle(document.querySelector('kbd'));
    const track=document.querySelector('.model-switch'),off=getComputedStyle(track).backgroundColor;
    document.querySelector('#toggle').click();await wait();
    // Compare settled colors; a just-started transition can still paint the old one.
    for(const animation of track.getAnimations({subtree:true}))animation.finish();
    check(track.offsetWidth===26&&document.querySelector('#toggle input').checked&&off!==getComputedStyle(track).backgroundColor,'label toggles a visible switch');
    check(document.querySelector('#partial').indeterminate && document.querySelector('#partial').offsetWidth<30,'partial checkbox stays compact');
    check(filled(getComputedStyle(document.querySelector('select')))&&document.querySelector('select').value==='ja','select surface and value');
    check(parseFloat(getComputedStyle(document.querySelector('input[aria-label="検索"]')).borderTopWidth)===1,'text field has its own border');
    check(filled(key)&&parseFloat(key.borderBottomWidth)>=2,'keycap has a face and lower edge');
    const [primary,secondary,icon]=document.querySelectorAll('button');
    check(primary.type==='button' && filled(getComputedStyle(primary)) && getComputedStyle(primary).backgroundColor!==getComputedStyle(secondary).backgroundColor && secondary.disabled,'button emphasis and disabled state');
    check(icon.offsetWidth===32 && icon.offsetHeight===32,'square icon target');
    const segments=[...document.querySelectorAll('.segmented-control button')];
    const highlight=getComputedStyle(segments[0].parentElement,'::before');
    check(segments[0].getAttribute('aria-pressed')==='true' && filled(highlight) && Math.abs(parseFloat(highlight.left)-segments[0].offsetLeft)<1 && Math.abs(parseFloat(highlight.width)-segments[0].offsetWidth)<1 && !filled(getComputedStyle(segments[1])),'selected segment is raised by the sliding highlight');
    segments[0].click();segments[1].click();segments[2].click();
    check(picks.join(',')==='b' && segments[2].disabled,'only a new, enabled segment reports a change');
    const field=document.querySelector('#search').closest('.ui-search-field');
    check(filled(getComputedStyle(field)) && !filled(getComputedStyle(field.querySelector('input'))) && field.querySelector('svg').getAttribute('aria-hidden')==='true','search field draws one surface around a borderless input');
    check(document.querySelector('#column-search').closest('.ui-search-field').offsetHeight===34 && document.querySelector('#column-inline-search').closest('.ui-search-field').offsetHeight===32,'both search variants retain their height above overflowing lists');
    const searchScroll=document.querySelector('#search-scroll');
    check(searchScroll.clientHeight>0 && searchScroll.scrollHeight>searchScroll.clientHeight,'the list scrolls instead of squeezing the search fields');
    field.querySelector('button[aria-label="消去"]').click();
    check(picks.at(-1)==='clear' && !document.querySelector('#empty-search').closest('.ui-search-field').querySelector('button'),'clear button only while there is text');
    const sel=document.querySelector('.ui-select');
    check(sel.querySelector('svg') && getComputedStyle(sel.querySelector('select')).appearance!=='auto','select draws its own chevron');
    const card=document.querySelector('#card'),rows=card.querySelectorAll('.settings-row');
    check(filled(getComputedStyle(card)) && getComputedStyle(card).opacity==='1' && rows[0].dataset.setting==='one' && parseFloat(getComputedStyle(rows[1]).borderTopWidth)===1,'settings card is a translucent surface with separated rows');
    const spinner=document.querySelector('svg.spinner');
    check(getComputedStyle(spinner).width==='17px' && spinner.getAttribute('aria-hidden')==='true','inline spinner layout size and semantics independent of its rotation');
    const [vertex,regional,google,fallback]=faces('providers');
    check(vertex.innerHTML===regional.innerHTML && vertex.innerHTML!==google.innerHTML,'prefer the longest matching provider prefix');
    check(fallback.matches('svg.provider-fallback-icon') && getComputedStyle(fallback).flexShrink==='0','unknown provider has a standalone fallback');
    const files=faces('files');
    check(files.every(el=>el.matches('svg[aria-hidden="true"]')&&el.getBoundingClientRect().width===28) && new Set(files.map(el=>el.innerHTML)).size===3,'code, text and unknown attachments remain distinct');
    } finally {
      disposeRoot();
    }
    `,
    ),
  60_000,
);
