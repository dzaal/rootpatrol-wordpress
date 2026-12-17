(function(){'use strict';
const cfg=window.RootPatrolConnect;if(!cfg)return;
const tr=(s)=>cfg.strings&&cfg.strings[s]||s;
let timezone='UTC';
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=String(text);if(cls)n.className=cls;return n;}
function stamp(t){if(!t)return tr('No measurement available');try{return new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone});}catch(e){return new Date(t*1000).toLocaleString();}}
function when(t){if(!t)return tr('No measurement available');try{return new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone,weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return stamp(t);}}
function clock(t){try{return new Date(t*1000).toLocaleTimeString(cfg.locale||undefined,{timeZone:timezone,hour:'2-digit',minute:'2-digit'});}catch(e){return stamp(t);}}
function downCheck(p){return !!(p&&(p.status==='server'||p.status==='down'));}
const RT_MAX=7000,YEAR=365*86400;let svgSeq=0;
const NS='http://www.w3.org/2000/svg';
function mk(tag,attrs,text){const n=document.createElementNS(NS,tag);for(const [k,v]of Object.entries(attrs||{}))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;}
const fx=v=>Number(v).toFixed(1);
// Monotone cubic curve through the points: smooth, but never overshoots a measurement
function curve(pts){const n=pts.length;if(!n)return '';let d='M'+fx(pts[0][0])+','+fx(pts[0][1]);if(n===1)return d;
    const dx=[],m=[],t=[];for(let i=0;i<n-1;i++){dx[i]=pts[i+1][0]-pts[i][0];m[i]=dx[i]?(pts[i+1][1]-pts[i][1])/dx[i]:0;}
    t[0]=m[0];t[n-1]=m[n-2];for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:3*(dx[i-1]+dx[i])/((2*dx[i]+dx[i-1])/m[i-1]+(dx[i]+2*dx[i-1])/m[i]);
    for(let i=0;i<n-1;i++){const h=dx[i]/3;d+='C'+fx(pts[i][0]+h)+','+fx(pts[i][1]+h*t[i])+' '+fx(pts[i+1][0]-h)+','+fx(pts[i+1][1]-h*t[i+1])+' '+fx(pts[i+1][0])+','+fx(pts[i+1][1]);}
    return d;}
// Weighted moving average (1-2-3-2-1) inside one unbroken segment
function soften(seg){return seg.map((p,i)=>{let s=0,w=0;for(let j=-2;j<=2;j++){const q=seg[i+j];if(!q)continue;const k=3-Math.abs(j);s+=q.response_ms*k;w+=k;}return s/w;});}
function ymd(t){try{return new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t*1000));}catch(e){return new Date(t*1000).toISOString().slice(0,10);}}
function axisLabel(t,span){const o=span<=12*3600?{hour:'2-digit',minute:'2-digit'}:span<=2*86400?{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}:span<=90*86400?{day:'numeric',month:'short'}:{month:'short',year:'numeric'};try{return new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone,...o});}catch(e){return '';}}
function code(p){if(p.http_status)return String(p.http_status);return tr(({dns:'DNS',timeout:'Timeout',tls:'TLS'})[p.reason||p.failure_reason]||'No response');}
function speedGradient(defs,y0,y1){const id='rpc-sg'+(++svgSeq),g=mk('linearGradient',{id,gradientUnits:'userSpaceOnUse',x1:0,x2:0,y1:y0,y2:y1});
    for(const [o,c]of [[0,'#007f79'],[300,'#007f79'],[450,'#d18a15'],[1000,'#d18a15'],[1200,'#c23946'],[RT_MAX,'#c23946']])g.append(mk('stop',{offset:o/RT_MAX,'stop-color':c}));defs.append(g);return 'url(#'+id+')';}
function fetchDay(root,day){
    const cache=root._rpcDayCache||(root._rpcDayCache={});
    if(!cache[day])cache[day]=(async()=>{const response=cfg.adapter==='plesk'?await fetch(cfg.ajax+'&day='+encodeURIComponent(day),{method:'GET',credentials:'same-origin',cache:'no-store'}):await fetch(cfg.ajax,{method:'POST',credentials:'same-origin',body:new URLSearchParams({action:'rootpatrol_connect_read',nonce:cfg.nonce,day}),cache:'no-store'});
        const d=await response.json(),s=d&&d.success&&d.data&&d.data.uptime&&d.data.uptime.selected_day;if(!response.ok||!s||s.date!==day)throw new Error('unavailable');return s.points||[];})().catch(e=>{delete cache[day];return [];});
    return cache[day];}
// Screenshots in the incident graph, drawn as small monitors over the top of the plot (response times rarely reach it):
// the outage between the extension lines of the dimension, the recovery just after the website came back.
function monitorLayout(shots,xa,xb,left,right,topY,plotH){
    const list=(shots||[]).filter(s=>s&&(s.kind==='up'||s.kind==='down')),dn=list.find(s=>s.kind==='down'),up=list.find(s=>s.kind==='up');
    if(!dn&&!up)return null;
    // One size for both pictures: as wide as the downtime between the extension lines, at least 120, at most 220 and
    // at most about 60% of the plot height
    const cap=Math.max(90,Math.min(220,(right-left)/2-12,Math.floor((plotH*0.6-22)*16/9+8))),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
    let w=clamp(xb-xa-12,120,cap),dx=0,ux=0;
    const place=()=>{dx=clamp((xa+xb)/2-w/2,left,right-w);if(up){ux=Math.max(xb+10,dn?dx+w+10:xb+10);if(ux+w>right){ux=right-w;if(dn)dx=Math.max(left,Math.min(dx,ux-10-w));}}};
    place();while(dn&&up&&dx+w+10>ux&&w>60){w-=10;place();}
    const items=[];if(dn)items.push({s:dn,x:dx,w});if(up)items.push({s:up,x:ux,w});
    return {items,base:topY+14+Math.round((w-8)*9/16)+22};
}
// One monitor: dark bezel around the picture, a short neck and a low foot; click for the large picture
function drawMonitor(svg,it,base,i){
    const {s,x:mx,w}=it,sw=w-8,sh=Math.round(sw*9/16),h=sh+11,my=base-h-11,cx=mx+w/2,label=shotLabel(s)+' · '+when(s.at);
    const g=mk('g',{class:'rpc-ig-mon is-'+(s.kind==='up'?'up':'down'),tabindex:0,role:'button','aria-label':label});
    g.append(mk('title',{},label+(s.simulated?' · '+tr('Simulation'):'')+' · '+tr('Click for the large picture.')));
    g.append(mk('path',{d:'M'+fx(cx-8)+','+fx(my+h)+'h16l4,7h-24z',class:'rpc-ig-mon-neck'}),mk('rect',{x:fx(cx-w*0.21),y:fx(my+h+7),width:fx(w*0.42),height:4,rx:2,class:'rpc-ig-mon-foot'}));
    g.append(mk('rect',{x:fx(mx),y:fx(my),width:fx(w),height:fx(h),rx:5,class:'rpc-ig-mon-bezel'}));
    if(s.id){const href=shotUrl(s.id,sw*(window.devicePixelRatio||1)>320?'full':'thumb'),im=mk('image',{x:fx(mx+4),y:fx(my+4),width:fx(sw),height:sh,preserveAspectRatio:'xMidYMid slice',href});g.append(im);}
    else{g.append(mk('rect',{x:fx(mx+4),y:fx(my+4),width:fx(sw),height:sh,class:'rpc-ig-mon-err'}));
        const lines=wrapText(s.no_page?tr('No page came back')+': '+shotMeasured(s):tr('The picture could not be taken.'),Math.max(10,Math.floor(sw/6.4)));
        lines.forEach((t,k)=>g.append(mk('text',{x:fx(cx),y:fx(my+4+sh/2+(k-(lines.length-1)/2)*13+4),'text-anchor':'middle',class:'rpc-ig-mon-errtext'},t)));}
    if(s.simulated){const t=tr('Simulation'),tw=t.length*5.6+10;g.append(mk('rect',{x:fx(mx+6),y:fx(my+6),width:fx(tw),height:14,rx:3,class:'rpc-ig-mon-sim'}),mk('text',{x:fx(mx+11),y:fx(my+16.5),class:'rpc-ig-mon-simtext'},t));}
    g.append(mk('circle',{cx:fx(mx+w-7),cy:fx(my+h-5.5),r:1.6,class:'rpc-ig-mon-led'}));
    if(s.kind==='up')svg.append(mk('text',{x:fx(cx),y:fx(my-5),'text-anchor':'middle',class:'rpc-ig-mon-cap'},tr('Recovered')+' · '+clock(s.at)));
    const go=()=>openShots([{i,s}],g);g.addEventListener('click',go);g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();go();}});
    svg.append(g);
}
// Incident graph: response times from 20 minutes before to 20 minutes after the downtime (green), the downtime itself
// red with the HTTP status of every failed check, and a dimension line above it showing how long the downtime is/was.
// The screenshots stand over the top of the plot. The x-axis follows the incident: at most 12 months.
const INC_MARGIN=1200;
function incidentGraph(box,i,points,now,interval){
    const start=i.start,open=!i.end,end=i.end||now,to=open?now:end+INC_MARGIN,from=Math.max(start-INC_MARGIN,to-YEAR),span=Math.max(1,to-from);
    const width=Math.max(320,Math.min(900,box.clientWidth||680)),left=width<500?44:58,right=width-16,dimY=30;
    const x=t=>left+(right-left)*(Math.min(to,Math.max(from,t))-from)/span;
    const height=250,top=50,bottom=height-36,xa=x(start),xb=Math.max(x(end),xa+2),n=++svgSeq,mon=monitorLayout(i.shots,xa,xb,left,right,top,bottom-top);
    const y=v=>bottom-(bottom-top)*Math.min(Math.max(v,0),RT_MAX)/RT_MAX;
    const svg=mk('svg',{viewBox:'0 0 '+width+' '+height,role:mon?'group':'img',class:'rpc-ig-svg','aria-label':tr('Response time around the downtime')});
    const defs=mk('defs');svg.append(defs);
    const cin=mk('clipPath',{id:'rpc-ci'+n}),cout=mk('clipPath',{id:'rpc-co'+n});
    cin.append(mk('rect',{x:xa,y:0,width:xb-xa,height}));cout.append(mk('rect',{x:0,y:0,width:xa,height}),mk('rect',{x:xb,y:0,width:width-xb,height}));defs.append(cin,cout);
    svg.append(mk('rect',{x:left,y:top,width:Math.max(0,xa-left),height:bottom-top,class:'rpc-ig-margin'}),mk('rect',{x:xb,y:top,width:Math.max(0,right-xb),height:bottom-top,class:'rpc-ig-margin'}),mk('rect',{x:xa,y:top,width:xb-xa,height:bottom-top,class:'rpc-ig-down'}));
    for(let v=0;v<=RT_MAX;v+=1000){const yy=y(v);svg.append(mk('line',{x1:left,x2:right,y1:yy,y2:yy,class:'rpc-ig-grid'}),mk('text',{x:left-8,y:yy+4,'text-anchor':'end',class:'rpc-ig-axis'},number(v)));}
    svg.append(mk('text',{x:left-8,y:top-8,'text-anchor':'end',class:'rpc-ig-axis'},'ms'));
    for(let k=0;k<=4;k++){const t=from+span*k/4;svg.append(mk('text',{x:x(t),y:height-12,'text-anchor':k===0?'start':k===4?'end':'middle',class:'rpc-ig-axis'},axisLabel(t,span)));}
    const pts=(points||[]).filter(p=>Number.isFinite(p.at)&&p.at>=from&&p.at<=to).sort((p,q)=>p.at-q.at),gap=Math.max(600,(interval||300)*2.5);
    let segs=[],seg=[],prev=null;for(const p of pts){if(!Number.isFinite(p.response_ms)){if(seg.length)segs.push(seg);seg=[];prev=null;continue;}if(prev&&p.at-prev.at>gap){segs.push(seg);seg=[];}seg.push(p);prev=p;}if(seg.length)segs.push(seg);
    for(const sg of segs){const c=sg.map(p=>[x(p.at),y(p.response_ms)]);if(sg.length>1){const d=curve(c);svg.append(mk('path',{d,class:'rpc-ig-up','clip-path':'url(#rpc-co'+n+')'}),mk('path',{d,class:'rpc-ig-dn','clip-path':'url(#rpc-ci'+n+')'}));}}
    let lastLabel=-1e9;
    for(const p of pts){const bad=downCheck(p)||(p.at>=start&&p.at<=end&&!Number.isFinite(p.response_ms)),cx=x(p.at),cy=Number.isFinite(p.response_ms)?y(p.response_ms):bottom;
        const dot=mk('circle',{cx,cy,r:bad?4:2.2,class:bad?'rpc-ig-bad':'rpc-ig-ok'});dot.append(mk('title',{},clock(p.at)+' · '+status(p.status)+(p.http_status?' · HTTP '+p.http_status:'')+' · '+ms(p.response_ms)));svg.append(dot);
        if(bad&&cx-lastLabel>=30){svg.append(mk('text',{x:Math.min(cx,right),y:Math.max(top+10,cy-8),'text-anchor':cx>right-45?'end':cx<left+45?'start':'middle',class:'rpc-ig-code'},code(p)));lastLabel=cx;}}
    // dimension line: start → end of the downtime, length written above it
    const dim=mk('g',{class:'rpc-ig-dim'}),clipped=start<from;
    dim.append(mk('line',{x1:xa,x2:xa,y1:dimY-8,y2:bottom,class:'rpc-ig-ext'}),mk('line',{x1:xb,x2:xb,y1:dimY-8,y2:bottom,class:'rpc-ig-ext'}),mk('line',{x1:xa,x2:xb,y1:dimY,y2:dimY,class:'rpc-ig-dimline'}));
    if(xb-xa>12){dim.append(mk('path',{d:'M'+fx(xa)+','+dimY+'l6,-3.5v7z',class:'rpc-ig-arrow'}),mk('path',{d:'M'+fx(xb)+','+dimY+'l-6,-3.5v7z',class:'rpc-ig-arrow'}));}
    const label=()=>(open?tr('Ongoing')+' · ':'')+duration((open?Math.max(now,Date.now()/1000):end)-start)+(clipped?' ('+tr('started before this graph')+')':'');
    const lx=Math.min(right-90,Math.max(left+90,(xa+xb)/2)),txt=mk('text',{x:lx,y:dimY-9,'text-anchor':'middle',class:'rpc-ig-dimtext'},label());dim.append(txt);svg.append(dim);
    if(open){const timer=setInterval(()=>{if(!svg.isConnected&&svg.dataset.seen){clearInterval(timer);return;}if(svg.isConnected)svg.dataset.seen='1';txt.textContent=label();},15000);}
    if(mon)for(const it of mon.items)drawMonitor(svg,it,mon.base,i);
    const hover=mk('circle',{r:5,class:'rpc-ig-hover',visibility:'hidden'});svg.append(hover);
    const tip=el('output',null,'rpc-ig-tip');tip.hidden=true;
    svg.addEventListener('pointermove',ev=>{if(!pts.length)return;const r=svg.getBoundingClientRect(),at=from+((ev.clientX-r.left)/r.width*width-left)/(right-left)*span;const p=pts.reduce((a,b)=>Math.abs(a.at-at)<=Math.abs(b.at-at)?a:b);hover.setAttribute('cx',x(p.at));hover.setAttribute('cy',Number.isFinite(p.response_ms)?y(p.response_ms):bottom);hover.setAttribute('visibility','visible');tip.textContent=when(p.at)+' · '+status(p.status)+(p.http_status?' · HTTP '+p.http_status:'')+' · '+ms(p.response_ms);tip.hidden=false;});
    svg.addEventListener('pointerleave',()=>{hover.setAttribute('visibility','hidden');tip.hidden=true;});
    const legend=el('div',null,'rpc-ig-legend');legend.append(el('span',tr('Response time, 20 minutes before and after'),'rpc-ig-key-up'),el('span',tr('Downtime and HTTP status of failed checks'),'rpc-ig-key-down'));
    if(!pts.length)box.append(el('p',tr('No measurements'),'rpc-muted'));
    box.append(svg,tip,legend);
}
// Draws the incident graph with the points at hand, then adds the days it is missing from RootPatrol (at most 4 days)
function incidentView(box,i,now,base,root,withStatus){
    const u=(root&&root._rpcData&&root._rpcData.uptime)||{},start=i.start,end=i.end||now,to=i.end?end+INC_MARGIN:now,from=Math.max(start-INC_MARGIN,to-YEAR);
    const wrap=el('div',null,'rpc-ig');box.append(wrap);
    const draw=pts=>{wrap.replaceChildren();incidentGraph(wrap,i,pts,now,u.interval_seconds);if(withStatus)zoomStatus(wrap,i,pts,now);};
    const known=(base&&base.points)||[];draw(known);
    if(!root||(base&&from>=base.from&&to<=base.to))return;
    let days=[];if(to-from<=4*86400){for(let t=from;t<to;t+=86400)days.push(ymd(t));days.push(ymd(to));}else days=[ymd(from),ymd(start),ymd(end),ymd(to)];
    days=[...new Set(days)].filter(d=>(!u.detail_min_date||d>=u.detail_min_date)&&(!u.detail_max_date||d<=u.detail_max_date));
    if(!days.length)return;
    wrap.classList.add('is-loading');
    Promise.all(days.map(d=>fetchDay(root,d))).then(lists=>{const map=new Map();for(const p of known.concat(...lists))if(Number.isFinite(p.at))map.set(p.at,p);wrap.classList.remove('is-loading');draw([...map.values()]);});
}
function zoomStatus(box,i,points,now){
    const start=i.start,end=i.end||now,during=(points||[]).filter(p=>Number.isFinite(p.at)&&p.at>=start&&p.at<=end);
    box.append(el('p',tr('Status'),'rpc-zoom-caption'));
    if(!during.length){box.append(el('p',tr('No measurements'),'rpc-muted'));return;}
    const ul=el('ul',null,'rpc-zoom-status');
    for(const p of during.slice(0,8)){const li=el('li',null,downCheck(p)?'is-down':'is-up');li.append(el('time',clock(p.at)),el('span',status(p.status)+(p.http_status?' · HTTP '+p.http_status:'')));ul.append(li);}
    box.append(ul);
    if(during.length>8)box.append(el('p','+'+(during.length-8)+' '+tr('checks'),'rpc-muted'));
}
let reportReturn=null,reportEsc=null;
function closeReport(){document.querySelector('.rpc-report-back')?.remove();if(reportEsc){document.removeEventListener('keydown',reportEsc);reportEsc=null;}const back=reportReturn;reportReturn=null;back?.focus?.();}
function openReport(i,btn,now,base,root){
    closeReport();reportReturn=btn||null;
    const end=i.end||0,dur=duration(i.duration_seconds===undefined?(end||now)-i.start:i.duration_seconds);
    const back=el('div',null,'rpc-report-back'),box=el('div',null,'rpc-report-dialog');
    box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','rpc-report-title');box.tabIndex=-1;
    const head=el('div',null,'rpc-report-dialog-head'),h=el('h2',tr('Incident report'));h.id='rpc-report-title';
    const x=el('button','×','rpc-report-x');x.type='button';x.setAttribute('aria-label',tr('Close'));x.addEventListener('click',closeReport);
    head.append(h,x);box.append(head);
    const banner=el('div',null,'rpc-report-banner');
    banner.append(el('p',reason(i),'rpc-report-cause'));
    const kicker=el('p',null,'rpc-report-kicker');
    kicker.append(el('span',end?tr('Recovered'):tr('Ongoing'),end?'rpc-pill-up':'rpc-pill-down'),document.createTextNode(' '),el('strong',dur,'rpc-down-dur'));
    if(i.checks)kicker.append(document.createTextNode(' · '+number(i.checks)+' '+tr('Failed checks')));
    banner.append(kicker);box.append(banner);
    incidentView(box,i,now,base,root,true);
    const ol=el('ol',null,'rpc-timeline'),down=el('li',null,'rpc-tl-down'),up=el('li',null,end?'rpc-tl-up':'rpc-tl-open');
    down.append(el('strong',tr('Started')),el('time',when(i.start)),el('span',reason(i),'rpc-muted'));
    up.append(el('strong',end?tr('Recovered'):tr('Ongoing')),el('time',end?when(end):tr('Ongoing')),el('span',dur,'rpc-muted'));
    ol.append(down,up);box.append(ol);
    back.addEventListener('click',ev=>{if(ev.target===back)closeReport();});back.append(box);document.body.append(back);
    reportEsc=ev=>{if(ev.key==='Escape')closeReport();};document.addEventListener('keydown',reportEsc);x.focus();
}
function row(box,label,value){const r=el('div',null,'rpc-row');r.append(el('span',tr(label)),el('strong',value===null||value===undefined?tr('Unknown'):value));box.append(r);}
function card(root,title){const c=el('section',null,'rpc-card');c.append(el('h2',tr(title)));root.append(c);return c;}
function number(n){return Number(n).toLocaleString(cfg.locale||undefined,{maximumFractionDigits:3});}
function ms(n){return n===null||n===undefined?tr('Unknown'):number(n)+' ms';}
function duration(n){if(n===null||n===undefined)return tr('Unknown');n=Math.max(0,Math.round(n));if(n<60)return n+' '+tr('seconds');if(n<3600)return Math.floor(n/60)+' '+tr('min')+(n%60?' '+n%60+' '+tr('sec'):'');return Math.floor(n/3600)+' '+tr('hours')+' '+Math.floor(n%3600/60)+' '+tr('min');}
function status(s){return tr(({up:'Operational',redirect:'Reachable with redirect',maint:'Maintenance',client:'Reachable, HTTP client error',server:'HTTP server error',down:'Unreachable',unknown:'Unknown'})[s]||'Unknown');}
function reason(i){if(i.http_status)return 'HTTP '+i.http_status;return tr(({dns:'DNS lookup failed',timeout:'Connection timed out',connect:'Connection failed',tls:'TLS connection failed',redirects:'Too many redirects',suspended:'Hosting suspended',error:'Connection failed'})[i.reason||i.failure_reason]||'No HTTP response');}
function table(box,headings,rows){const wrap=el('div',null,'rpc-table-wrap'),t=el('table',null,'rpc-table'),head=el('thead'),trh=el('tr');for(const h of headings){const th=el('th',tr(h));th.scope='col';trh.append(th);}wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',tr('Scrollable data table'));head.append(trh);t.append(head);const body=el('tbody');for(const values of rows){const r=el('tr');values.forEach((v,i)=>{const cell=el('td',v);cell.dataset.label=tr(headings[i]);r.append(cell);});body.append(r);}t.append(body);wrap.append(t);box.append(wrap);}
// ── Incident screenshots (RootPatrol: Settings → Uptime monitor → Screenshots) ──
// Pictures come through this WordPress site (admin-ajax, same nonce and capability as the report), never straight from the server.
function shotUrl(id,size){return cfg.ajax+(cfg.ajax.indexOf('?')<0?'?':'&')+'action=rootpatrol_connect_shot&id='+encodeURIComponent(id)+'&size='+size+'&nonce='+encodeURIComponent(cfg.nonce||'');}
function shotLabel(s){return tr(s.kind==='up'?'Recovered':'Outage');}
function shotMeasured(s){return s.http_status?'HTTP '+s.http_status:reason({reason:s.reason||'error'});}
function wrapText(t,n){const out=[];let line='';for(const w of String(t).split(/\s+/)){if(line&&(line+' '+w).length>n){out.push(line);line=w;}else line=line?line+' '+w:w;}if(line)out.push(line);return out.slice(0,3);}
let shotReturn=null,shotEsc=null;
function closeShots(){document.querySelector('.rpc-shot-back')?.remove();if(shotEsc){document.removeEventListener('keydown',shotEsc,true);shotEsc=null;}const b=shotReturn;shotReturn=null;b?.focus?.();}
// The large picture: click it for the actual size, so error text on the page can be read
function openShots(items,btn){
    if(!items.length)return;closeShots();shotReturn=btn||null;
    const back=el('div',null,'rpc-shot-back'),box=el('div',null,'rpc-shot-dialog');box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-labelledby','rpc-shot-title');box.tabIndex=-1;
    const head=el('div',null,'rpc-report-dialog-head'),h=el('h2',items.length>1?tr('Screenshots'):shotLabel(items[0].s)+' · '+when(items[0].s.at));h.id='rpc-shot-title';
    const x=el('button','×','rpc-report-x');x.type='button';x.setAttribute('aria-label',tr('Close'));x.addEventListener('click',closeShots);head.append(h,x);box.append(head);
    const zoomable=(fig,img)=>{img.tabIndex=0;img.title=tr('Click the picture to see it at actual size.');const z=()=>fig.classList.toggle('is-actual');img.addEventListener('click',z);img.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();z();}});};
    for(const {i,s} of items){
        const sec=el('section',null,'rpc-shot-item is-'+(s.kind==='up'?'up':'down'));
        if(items.length>1)sec.append(el('h3',shotLabel(s)+' · '+when(s.at)));
        if(s.id){const fig=el('figure',null,'rpc-shot-figure'),img=el('img');img.src=shotUrl(s.id,'full');img.alt=shotLabel(s)+' · '+when(s.at);img.width=1280;img.height=720;zoomable(fig,img);fig.append(img);sec.append(fig);}
        else sec.append(el('div',s.no_page?tr('No page came back')+': '+shotMeasured(s):tr('The picture could not be taken.'),'rpc-shot-error'));
        const dl=el('dl',null,'rpc-shot-facts'),fact=(k,v)=>dl.append(el('dt',tr(k)),el('dd',v));
        fact('Measured',shotMeasured(s));fact('Incident started',when(i.start));if(s.kind==='up')fact('Recovered',when(s.at));fact('Captured',s.taken?when(s.taken):'–');
        sec.append(dl);
        if(s.simulated)sec.append(el('p',tr('Simulated: a reproduced error page, not captured during this incident.'),'rpc-shot-sim'));
        if(s.before&&s.before.id){const bf=el('figure',null,'rpc-shot-figure is-before'),img=el('img');img.src=shotUrl(s.before.id,'full');img.alt=tr('Before the outage');img.width=1280;img.height=720;
            bf.append(el('figcaption',tr('Before the outage')+' · '+tr('Captured')+' '+when(s.before.taken)+'. '+tr('This picture was taken before the outage, not during it.')),img);zoomable(bf,img);sec.append(bf);}
        box.append(sec);
    }
    back.addEventListener('click',ev=>{if(ev.target===back)closeShots();});back.append(box);document.body.append(back);
    shotEsc=ev=>{if(ev.key==='Escape'){ev.stopImmediatePropagation();ev.preventDefault();closeShots();}};document.addEventListener('keydown',shotEsc,true);x.focus();
}
// The latest screenshot of the website (outage or recovery) as a tile beside the uptime tiles; it opens at full size
// Newest by the time it was taken, then by the moment it shows (one picture can belong to two incidents), real before simulated
function latestShot(u){let best=null;for(const i of u.incidents||[])for(const s of i.shots||[]){const k=[s.taken||s.at||0,s.at||0,s.simulated?0:1];
    if(!best||k[0]>best.k[0]||k[0]===best.k[0]&&(k[1]>best.k[1]||k[1]===best.k[1]&&k[2]>best.k[2]))best={i,s,k};}return best;}
function shotTile({i,s}){
    const b=el('button',null,'rpc-tile rpc-tile-shot is-'+(s.kind==='up'?'up':'down'));b.type='button';
    b.setAttribute('aria-label',tr('Latest screenshot')+': '+shotLabel(s)+' · '+when(s.at));b.title=tr('Click for the large picture.');
    if(s.id){const im=el('img');im.src=shotUrl(s.id,'full');im.alt='';im.loading='lazy';b.append(im);}
    else b.append(el('span',s.no_page?tr('No page came back')+': '+shotMeasured(s):tr('The picture could not be taken.'),'rpc-tile-shot-err'));
    if(s.simulated)b.append(el('span',tr('Simulation'),'rpc-tile-shot-sim'));
    const cap=el('span',null,'rpc-tile-shot-cap');cap.append(el('span',tr('Latest screenshot'),'rpc-tile-period'),el('strong',shotLabel(s)+' · '+axisLabel(s.at,86400)));b.append(cap);
    b.addEventListener('click',()=>openShots([{i,s}],b));return b;
}
// ── Response-time graph (Uptime Monitor detail): one teal line on a linear axis from 0 s, at least 0–5 s ──
// The top is the highest successful check + 10%, rounded up to a readable value (5, 6, 8, 10, 12, 15, 20 … s).
const NICE_SECONDS=[5,6,8,10,12,15,20,25,30,40,50,60],NICE_MANTISSA=[1,1.2,1.5,2,2.5,3,4,5,6,8];
function niceTop(maxMs){const need=Math.max(5000,(Number(maxMs)||0)*1.1)/1000;for(const v of NICE_SECONDS)if(v>=need-1e-9)return v;for(let p=10;;p*=10)for(const m of NICE_MANTISSA)if(m*p>=need-1e-9)return m*p;}
// A grid step that gives 4 to 6 lines above the zero line
function gridStep(top){for(const st of [0.5,1,1.5,2,2.5,3,4,5,10,15,20,25,30,50,100,150,200,250,300,500,1000]){const n=top/st;if(Math.abs(n-Math.round(n))<1e-9&&n>=4&&n<=6)return st;}return top/5;}
// Failed checks and timeouts are not response times: they go on the availability strip, not on the line or into the scale
function answered(p){return Number.isFinite(p.at)&&Number.isFinite(p.response_ms)&&!downCheck(p);}
function pct3(v){return v===null||v===undefined?'–':Number(v).toLocaleString(cfg.locale||undefined,{minimumFractionDigits:3,maximumFractionDigits:3})+'%';}
function darkBackground(node){for(let n=node;n&&n.nodeType===1;n=n.parentElement){const c=getComputedStyle(n).backgroundColor,m=c&&c.match(/[\d.]+/g);if(!m||m.length<3||(m.length>3&&Number(m[3])===0))continue;const [r,g,b]=m.map(Number);return (0.2126*r+0.7152*g+0.0722*b)/255<0.45;}return false;}
function responseGraph(box,points,opts){
    const all=(points||[]).filter(p=>Number.isFinite(p.at)&&p.at>=opts.from&&p.at<=opts.to).sort((a,b)=>a.at-b.at),ok=all.filter(answered);
    if(!all.length&&!(opts.incidents||[]).length){box.append(el('p',tr('No response-time measurements are available for this period.')));return;}
    const width=Math.max(320,Math.round(box.clientWidth||680)),narrow=width<560,plotH=narrow?180:240;
    const left=narrow?40:52,right=width-14,top=12,bottom=top+plotH,stripY=bottom+18,height=stripY+34;
    const from=opts.from,to=Math.max(from+1,opts.to),span=to-from,x=t=>left+(right-left)*(Math.min(to,Math.max(from,t))-from)/span;
    const topS=niceTop(ok.length?Math.max(...ok.map(p=>p.response_ms)):0),topMs=topS*1000,step=gridStep(topS);
    const y=v=>bottom-plotH*Math.min(Math.max(v,0),topMs)/topMs;
    const svg=mk('svg',{viewBox:'0 0 '+width+' '+height,role:'img',class:'rpc-rt','aria-label':tr('Response time')});
    svg.append(mk('title',{},tr('Response time in seconds. Gaps mean no measurement.')),mk('rect',{x:left,y:top,width:right-left,height:plotH,class:'rpc-rt-bg'}));
    for(let v=0;v<=topS+1e-9;v+=step){const yy=y(v*1000);svg.append(mk('line',{x1:left,x2:right,y1:yy,y2:yy,class:'rpc-rt-grid'}),mk('text',{x:left-8,y:yy+4,'text-anchor':'end',class:'rpc-rt-axis'},number(Math.round(v*10)/10)+' s'));}
    for(let k=0;k<=4;k++){const t=from+span*k/4;let label='';try{label=new Date(t*1000).toLocaleTimeString(cfg.locale||undefined,{timeZone:timezone,hour:'2-digit',minute:'2-digit'});}catch(e){}svg.append(mk('text',{x:x(t),y:height-4,'text-anchor':k===0?'start':k===4?'end':'middle',class:'rpc-rt-axis'},label));}
    // The downtime of each incident: a subtle band behind the line
    for(const i of opts.incidents||[]){const a=Math.max(from,i.start),b=Math.min(to,i.end||opts.now||to);if(b>a)svg.append(mk('rect',{x:x(a),y:top,width:Math.max(2,x(b)-x(a)),height:plotH,class:'rpc-rt-downband'}));}
    // More checks than the width can show: average per interval, and keep each interval's highest check at its real time
    const plotW=right-left,maxPts=Math.max(20,Math.floor(plotW/2)),peaks=new Set(),maxima=new Set();let series=ok.map(p=>({at:p.at,v:p.response_ms})),gap=opts.gap;
    if(ok.length>maxPts){const bucket=span/maxPts,groups=new Map();gap=Math.max(gap,bucket*2.5);
        for(const p of ok){const k=Math.floor((p.at-from)/bucket);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(p);}
        series=[];for(const k of [...groups.keys()].sort((a,b)=>a-b)){const g=groups.get(k),avg=g.reduce((s2,p)=>s2+p.response_ms,0)/g.length,mx=g.reduce((a,b)=>b.response_ms>a.response_ms?b:a);
            series.push({at:g.reduce((s2,p)=>s2+p.at,0)/g.length,v:avg});if(g.length>1){series.push({at:mx.at,v:mx.response_ms});maxima.add(mx);if(mx.response_ms>=avg*1.3)peaks.add(mx);}}
        series.sort((a,b)=>a.at-b.at);
        // A dot only for the highest interval maxima; every maximum stays in the line and is named in the tooltip
        const top=[...peaks].sort((a,b)=>b.response_ms-a.response_ms).slice(0,8);peaks.clear();for(const p of top)peaks.add(p);}
    const downAt=all.filter(downCheck).map(p=>p.at),brk=(a,b)=>{let lo=0,hi=downAt.length;while(lo<hi){const m=(lo+hi)>>1;if(downAt[m]<=a)lo=m+1;else hi=m;}return lo<downAt.length&&downAt[lo]<b;};
    let segs=[],seg=[];for(const sp of series){if(seg.length&&(sp.at-seg[seg.length-1].at>gap||brk(seg[seg.length-1].at,sp.at))){segs.push(seg);seg=[];}seg.push(sp);}if(seg.length)segs.push(seg);
    for(const sg of segs){const c=sg.map(sp=>fx(x(sp.at))+','+fx(y(sp.v))).join(' ');
        if(sg.length>1)svg.append(mk('polygon',{points:fx(x(sg[0].at))+','+bottom+' '+c+' '+fx(x(sg[sg.length-1].at))+','+bottom,class:'rpc-rt-fill'}),mk('polyline',{points:c,class:'rpc-rt-line'}));
        else svg.append(mk('circle',{cx:x(sg[0].at),cy:y(sg[0].v),r:2.5,class:'rpc-rt-dot'}));}
    const tip=el('output',null,'rpc-chart-tip');tip.hidden=true;
    const describe=p=>stamp(p.at)+' · '+(answered(p)?number(p.response_ms)+' ms'+(maxima.has(p)?' · '+tr('highest successful check in this interval'):''):(p.http_status?'HTTP '+p.http_status+' · ':'')+status(p.status));
    for(const p of peaks){const d=mk('circle',{cx:x(p.at),cy:y(p.response_ms),r:3.2,class:'rpc-rt-peak'});d.append(mk('title',{},describe(p)));svg.append(d);}
    // Availability strip on the same time axis: a thin teal line while checks succeed, a dark diamond per failed check, incidents as intervals
    svg.append(mk('line',{x1:left,x2:right,y1:stripY,y2:stripY,class:'rpc-av-base'}));
    let run=null;const runs=[];for(const p of all){if(!downCheck(p)){if(run&&p.at-run.b<=opts.gap)run.b=p.at;else{if(run)runs.push(run);run={a:p.at,b:p.at};}}else{if(run)runs.push(run);run=null;}}if(run)runs.push(run);
    for(const r of runs)svg.append(mk('line',{x1:x(r.a),x2:Math.max(x(r.b),x(r.a)+1.5),y1:stripY,y2:stripY,class:'rpc-av-up'}));
    for(const i of opts.incidents||[]){const a=Math.max(from,i.start),b=Math.min(to,i.end||opts.now||to);if(b<=a)continue;
        const band=mk('rect',{x:x(a),y:stripY-7,width:Math.max(3,x(b)-x(a)),height:14,rx:2,class:'rpc-av-inc',tabindex:'0',role:'button'});
        band.append(mk('title',{},tr('Recorded incident')+': '+reason(i)+' · '+clock(i.start)+(i.end?' – '+clock(i.end):'')+' · '+duration((i.end||opts.now||to)-i.start)));
        const open=ev=>{if(ev.type==='keydown'&&ev.key!=='Enter'&&ev.key!==' ')return;ev.preventDefault();ev.stopPropagation();openReport(i,band,opts.now||to,opts.base||{points:all,from,to},opts.root);};
        band.addEventListener('click',open);band.addEventListener('keydown',open);svg.append(band);}
    for(const p of all.filter(downCheck)){const cx=x(p.at),d=mk('path',{d:'M'+fx(cx)+','+(stripY-5)+'l5,5l-5,5l-5,-5z',class:'rpc-av-fail',tabindex:'0','aria-label':describe(p)});
        d.append(mk('title',{},describe(p)));d.addEventListener('focus',()=>{tip.textContent=describe(p);tip.hidden=false;});d.addEventListener('blur',()=>{tip.hidden=true;});svg.append(d);}
    const hover=mk('circle',{r:4,class:'rpc-rt-hover',visibility:'hidden'});svg.append(hover);
    svg.addEventListener('pointermove',ev=>{if(!all.length)return;const r=svg.getBoundingClientRect(),at=from+((ev.clientX-r.left)/r.width*width-left)/(right-left)*span;
        const p=all.reduce((a,b)=>Math.abs(a.at-at)<=Math.abs(b.at-at)?a:b);hover.setAttribute('cx',x(p.at));hover.setAttribute('cy',answered(p)?y(p.response_ms):stripY);hover.setAttribute('visibility','visible');tip.textContent=describe(p);tip.hidden=false;});
    svg.addEventListener('pointerleave',()=>{hover.setAttribute('visibility','hidden');tip.hidden=true;});
    box.append(svg,tip);
}
function graph(box,points,opts){
    const all=(points||[]).map(p=>opts.valueKey?{...p,response_ms:p[opts.valueKey]}:p).filter(p=>Number.isFinite(p.at));
    const valid=all.filter(p=>Number.isFinite(p.response_ms)),resp=opts.kind!=='downtime';
    if(!valid.length){box.append(el('p',tr(resp?'No response-time measurements are available for this period.':'No downtime observations are available for this period.')));return;}
    const svg=mk('svg'),defs=mk('defs');svg.append(defs);
    const width=Math.max(320,Math.min(960,box.clientWidth-40)),height=opts.height||210;
    svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.setAttribute('role','img');svg.setAttribute('aria-label',tr(opts.title||'Historical response times'));
    svg.append(mk('title',{},tr(resp?'Response time in milliseconds. Gaps mean no response or no measurement.':'Recorded downtime in minutes. Gaps mean no measurement.')));
    const left=width<500?48:64,right=width-22,top=18,bottom=height-40,from=opts.from,to=Math.max(from+1,opts.to),max=resp?RT_MAX:Math.max(1,Math.ceil(Math.max(...valid.map(p=>p.response_ms))));
    const x=t=>left+(right-left)*(t-from)/(to-from),y=v=>bottom-(bottom-top)*Math.min(Math.max(v,0),max)/max,steps=resp?7:4;
    for(let i=0;i<=steps;i++){const v=max*i/steps,yy=y(v);svg.append(mk('line',{x1:left,x2:right,y1:yy,y2:yy,class:'rpc-gridline'}),mk('text',{x:left-10,y:yy+4,'text-anchor':'end',class:'rpc-axis'},number(resp?Math.round(v):Math.round(v*10)/10)));}
    svg.append(mk('text',{x:left,y:12,class:'rpc-axis'},opts.unit||'ms'));
    for(let i=0;i<=4;i++){const t=from+(to-from)*i/4;let label;try{label=new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone,...(opts.daily?{day:'numeric',month:'short'}:{hour:'2-digit',minute:'2-digit'})});}catch(e){label='';}svg.append(mk('text',{x:x(t),y:height-14,'text-anchor':i===0?'start':i===4?'end':'middle',class:'rpc-axis'},label));}
    for(const i of opts.incidents||[]){const a=Math.max(from,i.start),b=Math.min(to,i.end||to);if(b>a){const band=mk('rect',{x:x(a),y:top,width:Math.max(2,x(b)-x(a)),height:bottom-top,class:'rpc-outage-band'});band.append(mk('title',{},tr('Incident report')+': '+reason(i)));band.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();openReport(i,null,opts.now||to,opts.base||{points:all,from,to},opts.root);});svg.append(band);}}
    let segments=[],segment=[],previous=null;
    for(const p of all){if(p.response_ms===null||!Number.isFinite(p.response_ms)){if(segment.length)segments.push(segment);segment=[];previous=null;continue;}
        if(previous&&p.at-previous.at>opts.gap){if(segment.length)segments.push(segment);segment=[];}segment.push(p);previous=p;}
    if(segment.length)segments.push(segment);
    const paint=resp?speedGradient(defs,y(0),y(RT_MAX)):null;
    for(const seg of segments){const vals=resp?soften(seg):seg.map(p=>p.response_ms),c=seg.map((p,k)=>[x(p.at),y(vals[k])]);
        if(seg.length>1){const d=curve(c);svg.append(mk('path',{d:d+'L'+fx(c[c.length-1][0])+','+bottom+'L'+fx(c[0][0])+','+bottom+'Z',class:'rpc-chart-fill',style:paint?'fill:'+paint:''}),mk('path',{d,class:'rpc-chart-line'+(resp?'':' rpc-downtime-line'),style:paint?'stroke:'+paint:''}));}
        else svg.append(mk('circle',{cx:c[0][0],cy:c[0][1],r:2.5,class:'rpc-chart-dot',style:'fill:'+(resp?'#007f79':'#c23946')}));}
    const tip=el('output',null,'rpc-chart-tip');tip.hidden=true;
    function describe(p){return (p.date||stamp(p.at))+' · '+(p.response_ms===null||p.response_ms===undefined?tr('No HTTP response'):(resp?ms(p.response_ms):number(p.response_ms)+' '+tr('min')))+(p.status?' · '+status(p.status):'')+(p.http_status&&downCheck(p)?' · HTTP '+p.http_status:'');}
    if(resp){let lastLabel=-1e9;for(const p of all.filter(downCheck)){const cx=x(p.at),cy=Number.isFinite(p.response_ms)?y(p.response_ms):bottom,dot=mk('circle',{cx,cy,r:4,class:'rpc-down-dot',tabindex:'0','aria-label':describe(p)});dot.append(mk('title',{},describe(p)));dot.addEventListener('focus',()=>{tip.textContent=describe(p);tip.hidden=false;});dot.addEventListener('blur',()=>{tip.hidden=true;});svg.append(dot);if(cx-lastLabel>=28){svg.append(mk('text',{x:cx,y:Math.max(top+10,cy-8),'text-anchor':'middle',class:'rpc-down-code'},code(p)));lastLabel=cx;}}}
    else for(const p of valid.filter(p=>p.response_ms>0)){const dot=mk('circle',{cx:x(p.at),cy:y(p.response_ms),r:3,class:'rpc-chart-dot',style:'fill:#c23946',tabindex:'0','aria-label':describe(p)});dot.append(mk('title',{},describe(p)));svg.append(dot);}
    const hover=mk('circle',{r:4.5,class:'rpc-hover-dot',visibility:'hidden'});svg.append(hover);
    svg.addEventListener('pointermove',ev=>{const r=svg.getBoundingClientRect(),at=from+((ev.clientX-r.left)/r.width*width-left)/(right-left)*(to-from);const p=all.reduce((a,b)=>Math.abs(a.at-at)<=Math.abs(b.at-at)?a:b);hover.setAttribute('cx',x(p.at));hover.setAttribute('cy',Number.isFinite(p.response_ms)?y(p.response_ms):bottom);hover.setAttribute('visibility','visible');tip.textContent=describe(p);tip.hidden=false;});
    svg.addEventListener('pointerleave',()=>{tip.hidden=true;hover.setAttribute('visibility','hidden');});
    box.append(svg,tip);
}
function uptime(root,u,compact,data){
    const panel=el('section',null,'rpc-monitor');root.append(panel);
    if(u.data_state==='no_monitoring_data')panel.append(el('p',tr('No monitoring data has been collected yet. The first measurements will appear automatically.'),'rpc-note'));
    if(u.data_state==='monitoring_disabled')panel.append(el('p',tr('Your hosting provider has disabled access to website monitoring.'),'rpc-warning'));
    const line=el('div',null,'rpc-statusline'),state=el('strong',u.stale?tr('Unknown — measurement is stale'):status(u.status),'rpc-state '+(u.stale?'unknown':['server','down'].includes(u.status)?'down':'up'));
    line.append(state,el('span',(u.http_status?'HTTP '+u.http_status:tr('No HTTP response'))+' · '+ms(u.response_ms)),el('span',tr('Last check')+': '+stamp(u.last_check),'rpc-muted'));panel.append(line);
    const PERIODS=[['24h','24 hours'],['7d','7 days'],['30d','30 days'],['90d','90 days']];
    if(compact){const periods=el('div',null,'rpc-uptime-strip');
    for(const [key,label]of [['24h','24 hours'],['7d','7 days'],['30d','30 days'],['90d','90 days']]){const n=el('span');n.append(el('span',tr(label)+' '),el('strong',u.percentages[key]===null||u.percentages[key]===undefined?'–':number(u.percentages[key])+'%'));const c=u.period_details&&u.period_details[key];if(c){const coverage=key==='24h'?number(c.checks)+' '+tr('checks'):c.days_with_data+'/'+c.calendar_days+' '+tr('days measured');const small=el('small',' '+coverage);n.append(small);}periods.append(n);}panel.append(periods);}
    else{const tilesBox=el('div',null,'rpc-tiles');
        for(const [key,label]of PERIODS){const c=u.period_details&&u.period_details[key],t=el('div',null,'rpc-tile rpc-tile-'+key);
            t.append(el('span',tr(label),'rpc-tile-period'),el('strong',pct3(u.percentages[key]),'rpc-tile-pct'),el('span',c?(key==='24h'?number(c.checks)+' '+tr('checks'):c.days_with_data+'/'+c.calendar_days+' '+tr('days measured')):'\u00a0','rpc-tile-sub'));
            tilesBox.append(t);}
        const last=latestShot(u);if(last){tilesBox.classList.add('has-shot');tilesBox.append(shotTile(last));}
        panel.append(tilesBox);}
    if(compact)return;
    const selected=u.selected_day||null,day=selected?selected.date:'',now=data.generated_at||Math.floor(Date.now()/1000);
    root.dataset.rpcDay=day;
    const days=u.days||[];
    if(days.length){const strip=el('div',null,'rpc-dayblocks');strip.setAttribute('role','list');strip.setAttribute('aria-label',tr('Availability timeline'));const min=u.detail_min_date||'',max=u.detail_max_date||'';
        for(const d of days){const none=!d.checks,failed=!none&&Number(d.failed)>0,sel=d.date===day,b=el('button',null,'rpc-dayblock'+(none?' is-none':failed?' is-down':'')+(sel?' is-sel':''));b.type='button';b.dataset.date=d.date||'';
            const pct=d.uptime_percent===null||d.uptime_percent===undefined?'':number(d.uptime_percent)+'%';const label=(d.date||'')+(none?' · '+tr('No measurements'):pct?' · '+pct:'')+(failed?' · '+tr('failed'):'');
            b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',sel?'true':'false');const inRange=!!(d.date&&(!min||d.date>=min)&&(!max||d.date<=max));
            if(!inRange)b.disabled=true;else b.addEventListener('click',()=>load(root,d.date));strip.append(b);}panel.append(strip);}
    const controls=el('div',null,'rpc-day-controls'),title=el('h2',tr('Response time')),label=el('label',tr('Day'));
    const picker=el('input');picker.type='date';picker.className='rpc-date';picker.min=u.detail_min_date||(u.days&&u.days[0]&&u.days[0].date)||'';picker.max=u.detail_max_date||new Date(now*1000).toISOString().slice(0,10);picker.value=day;label.append(picker);
    const previous=el('button','‹','button rpc-prev'),next=el('button','›','button rpc-next'),reset=el('button',tr('Last 24 hours'),'button rpc-day-reset');
    previous.type=next.type=reset.type='button';previous.setAttribute('aria-label',tr('Previous day'));next.setAttribute('aria-label',tr('Next day'));
    const shift=(delta)=>{const date=new Date((picker.value||picker.max)+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+delta);const value=date.toISOString().slice(0,10);if(value>=picker.min&&value<=picker.max)load(root,value);};
    previous.disabled=day!==''&&day<=picker.min;next.disabled=day!==''&&day>=picker.max;reset.disabled=!day;
    previous.addEventListener('click',()=>shift(-1));next.addEventListener('click',()=>shift(1));reset.addEventListener('click',()=>load(root,''));
    picker.addEventListener('change',()=>{if(picker.checkValidity())load(root,picker.value);else{picker.reportValidity();picker.value=day;}});
    controls.append(title,previous,label,next,reset);panel.append(controls);
    const from=selected?selected.from:now-86400,to=selected?selected.to:now,points=selected?selected.points:(u.points||[]),stats=selected?selected.response:u.response_24h;
    const chart=el('div',null,'rpc-chart');panel.append(chart);
    const base={points,from,to};
    responseGraph(chart,points,{from,to,gap:Math.max(300,u.interval_seconds||300)*2.5,incidents:u.incidents||[],now,base,root});
    const legend=el('div',null,'rpc-chart-legend rpc-rt-legend');for(const [label,cls]of [['Response time','rpc-key-line'],['Available','rpc-key-avail'],['Failed check','rpc-key-fail'],['Recorded incident','rpc-key-inc']])legend.append(el('span',tr(label),cls));panel.append(legend);
    const metrics=el('div',null,'rpc-inline-metrics');for(const [text,value]of [['Average',stats&&stats.average_ms],['Fastest',stats&&stats.minimum_ms],['Slowest',stats&&stats.maximum_ms],['95th percentile',stats&&stats.p95_ms]]){const n=el('span',tr(text)+': ');n.append(el('strong',ms(value)));metrics.append(n);}metrics.append(el('span',number(selected?selected.checks:((u.period_details&&u.period_details['24h']&&u.period_details['24h'].checks)||points.length))+' '+tr('checks')));panel.append(metrics);
    const report=el('section',null,'rpc-incidents'),reportHead=el('div',null,'rpc-report-head');reportHead.append(el('h2',tr('Incident report')),el('span',day||tr('Last 30 days'),'rpc-muted'));report.append(reportHead);root.append(report);
    const cut=selected?from:now-30*86400,end=selected?Math.min(to,now):now,list=(u.incidents||[]).filter(i=>(i.end||now)>cut&&i.start<end);
    let downtime=0;for(const i of list)downtime+=Math.max(0,Math.min(end,i.end||now)-Math.max(cut,i.start));
    const count=el('p',null,'rpc-report-summary');count.append(document.createTextNode(tr('Incidents')+': '+number(list.length)+' · '+tr('Recorded downtime')+': '),el('strong',duration(downtime),'rpc-down-dur'));report.append(count);
    if(list.length){const latest=list.reduce((p,q)=>q.start>p.start?q:p),focus=el('div',null,'rpc-incident-focus');focus.append(el('p',tr('Latest incident')+': '+when(latest.start),'rpc-zoom-caption'));report.append(focus);incidentView(focus,latest,now,base,root,false);}
    if(list.length){const listBox=el('div',null,'rpc-incident-list');for(const i of list){const open=!i.end,b=el('button',null,'rpc-incident'+(open?' is-open':''));b.type='button';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label',tr('Incident report')+': '+reason(i));const mark=el('span',null,'rpc-incident-mark');mark.setAttribute('aria-hidden','true');const main=el('span',null,'rpc-incident-main');main.append(el('span',reason(i),'rpc-incident-title'),el('span',when(i.start)+(i.end?' → '+when(i.end):''),'rpc-incident-when'));const meta=el('span',null,'rpc-incident-meta');meta.append(el('span',open?tr('Ongoing'):tr('Recovered'),'rpc-incident-state'),el('span',duration(i.duration_seconds===undefined?(i.end||now)-i.start:i.duration_seconds),'rpc-incident-dur'));b.append(mark,main,meta);b.addEventListener('click',()=>openReport(i,b,now,base,root));listBox.append(b);}report.append(listBox);}else report.append(el('p',tr('No recorded incidents in this period.'),'rpc-muted'));
    const more=el('details',null,'rpc-monitor-details');more.append(el('summary',tr('Monitor details')));root.append(more);
    row(more,'Check interval',duration(u.interval_seconds));row(more,'Last successful check',stamp(u.last_success));row(more,'Times and daily totals use',timezone);
    row(more,'SSL certificate',u.ssl.available?(stamp(u.ssl.expires_at)+' · '+(u.ssl.days_remaining===undefined?'–':u.ssl.days_remaining)+' '+tr('days remaining')):tr('No cached certificate information'));
    if(u.ssl.stale)more.append(el('p',tr('Certificate information is missing or older than 24 hours.'),'rpc-warning'));
    if(u.ssl.available&&u.ssl.days_remaining<0)more.append(el('p',tr('The cached certificate has expired.'),'rpc-warning'));
    if(u.ssl.hostname_matches===false)more.append(el('p',tr('The cached certificate does not match the website hostname.'),'rpc-warning'));
    more.append(el('p',tr('Availability is based on recorded checks. Missing measurements are never counted as successful checks.'),'rpc-note'),el('p',tr('Incident durations run from the first failed check to the first successful check. Actual downtime can differ between checks.'),'rpc-note'));
    const checks=el('details',null,'rpc-checks');checks.append(el('summary',tr('Recent individual checks')));table(checks,['Checked at','Status','HTTP status','Response time'],points.slice(-50).reverse().map(p=>[stamp(p.at),status(p.status),p.http_status||tr('No HTTP response'),ms(p.response_ms)]));more.append(checks);
}

function reputation(root,r,view){
    const c=card(root,'Website Reputation');
    const labels={clean:'No vendor warnings',infected:'Vendor warnings detected',suspicious:'Suspicious reputation',error:'Reputation check failed',unknown:'Unknown'};
    row(c,'Stored result',r.available?tr(labels[r.status]||'Unknown'):tr('No result available'));c.classList.add('rpc-rep-'+(r.available?r.status:'unknown'));
    row(c,'Last updated',stamp(r.checked_at));
    if(r.stale)c.append(el('p',tr('Reputation information is missing or older than 24 hours.'),'rpc-warning'));
    const metrics=el('div',null,'rpc-inline-metrics');
    for(const [label,key]of [['Malicious','malicious'],['Suspicious','suspicious'],['Undetected','undetected'],['Reporting engines','total']]){const n=el('span',tr(label)+': ');n.append(el('strong',r.available?number(r[key]||0):'–'));metrics.append(n);}c.append(metrics);
    if(view!=='reputation')return;
    c.append(el('p',tr('Undetected means no detection was reported; it is not a guarantee that a website is safe.'),'rpc-note'));
    if((r.total||0)>0){const bar=el('div',null,'rpc-reputation-bar');bar.setAttribute('role','img');bar.setAttribute('aria-label',tr('Reputation engine results'));for(const [key,cls]of [['malicious','danger'],['suspicious','warning'],['undetected','neutral']]){const value=Math.max(0,Number(r[key])||0),segment=el('span',null,'rpc-rep-'+cls);segment.style.flex=String(value);segment.title=tr(key==='malicious'?'Malicious':key==='suspicious'?'Suspicious':'Undetected')+': '+number(value);if(value)bar.append(segment);}c.append(bar);}
    const verdicts={malicious:'Malicious',suspicious:'Suspicious',phishing:'Phishing',malware:'Malware',flagged:'Flagged',not_currently_flagged:'Not currently flagged'};
    const flagged=(r.vendors||[]).filter(v=>v.flagged),others=(r.vendors||[]).filter(v=>!v.flagged);
    if(['infected','suspicious'].includes(r.status)||flagged.length){
        const ask=card(root,'Ask the vendors for a review');ask.classList.add('rpc-vendors-ask');
        ask.append(el('p',tr('Each security vendor keeps its own blocklist and updates it on its own schedule. When the website is clean, ask every vendor below for a review.'),'rpc-note'));
        const safe=u=>typeof u==='string'&&/^(https?:|mailto:)/i.test(u)?u:'';
        for(const v of flagged){
            const box=el('div',null,'rpc-vendor '+(['malicious','malware','phishing'].includes(v.verdict)?'is-bad':'is-warn')),head=el('div',null,'rpc-vendor-head');
            head.append(el('strong',v.name,'rpc-vendor-name'),el('span',tr(verdicts[v.verdict]||'Flagged'),'rpc-vendor-verdict'));
            const state=v.confirmed_at?el('span',tr('Delisting confirmed')+' · '+stamp(v.confirmed_at),'rpc-vendor-ok'):v.review_requested_at?el('span',tr('Review requested')+' · '+stamp(v.review_requested_at),'rpc-vendor-req'):el('span',tr('No review requested yet'),'rpc-muted');
            head.append(state);box.append(head);
            const q=v.review||null,url=q&&safe(q.url);
            if(url){
                const acts=el('div',null,'rpc-vendor-acts'),go=el('a',tr(q.method==='email'?'E-mail the vendor':'Request a review')+' ↗','button button-primary');go.href=url;go.target='_blank';go.rel='noopener noreferrer';acts.append(go);
                const copyValue=q.copy==='text'?q.text:q.copy==='url'?'https://'+(root._rpcData&&root._rpcData.website||'')+'/':'';
                if(copyValue){const c=el('button',tr(q.copy==='text'?'Copy text':'Copy address'),'button');c.type='button';c.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(copyValue);c.textContent=tr('Copied');}catch(e){window.prompt('',copyValue);}});acts.append(c);}
                box.append(acts);
                const tags=[];if(q.captcha)tags.push(tr('The form has a CAPTCHA'));if(q.account)tags.push(tr('The form needs an account'));if(q.alert_id)tags.push(tr('Needs the alert ID from the block page'));
                if(tags.length)box.append(el('p',tags.join(' · '),'rpc-vendor-tags'));
                if(q.advice)box.append(el('p',q.advice,'rpc-vendor-advice'));
            }else box.append(el('p',tr('No form is known for this vendor. Search the vendor\'s website for "false positive".'),'rpc-muted'));
            ask.append(box);
        }
    }
    const vendors=card(root,flagged.length?'Other security vendors':'Security vendors');
    if(others.length)table(vendors,['Vendor','Current result','Review requested','Delisting confirmed'],others.map(v=>[v.name,tr(verdicts[v.verdict]||'Unknown'),v.review_requested_at?stamp(v.review_requested_at):'–',v.confirmed_at?stamp(v.confirmed_at):'–']));
    else vendors.append(el('p',tr('No stored vendor warnings or review requests for this website.')));
    const history=card(root,'Reputation history');
    const events={detected:'First detection',flag:'Vendor warning added',unflag:'Vendor warning removed',review:'Review requested',unreview:'Review request removed',denied:'Review declined'};
    if((r.events||[]).length)table(history,['Date','Event','Vendor'],r.events.map(e=>[stamp(e.at),tr(events[e.type]||'Unknown'),e.vendor||'–']));else history.append(el('p',tr('No recorded reputation changes in the last 90 days.')));
}

const CLEANUP_GROUPS=[['Posts and pages',['revisions','autodrafts','trash_posts']],['Comments',['comments_pending','comments_spam','comments_trash','pingbacks','trackbacks']],['Metadata without its item',['orphan_postmeta','orphan_commentmeta','orphan_usermeta','orphan_termmeta','orphan_relationships']],['Caches',['expired_transients','oembed']],['Duplicate metadata',['dup_postmeta','dup_commentmeta','dup_usermeta','dup_termmeta']]];
const CLEANUP_LABELS={revisions:'Old revisions of posts and pages',autodrafts:'Old auto-drafts',trash_posts:'Posts in the Trash',comments_pending:'Pending comments',comments_spam:'Spam comments',comments_trash:'Comments in the Trash',pingbacks:'Pingbacks',trackbacks:'Trackbacks',orphan_postmeta:'Post meta without its post',orphan_commentmeta:'Comment meta without its comment',orphan_usermeta:'User meta without its user',orphan_termmeta:'Term meta without its term',orphan_relationships:'Orphaned taxonomy relationships',expired_transients:'Expired transients',dup_postmeta:'Duplicate post meta',dup_commentmeta:'Duplicate comment meta',dup_usermeta:'Duplicate user meta',dup_termmeta:'Duplicate term meta',oembed:'oEmbed caches'};
function bytes(n){n=Number(n)||0;if(n<1024)return number(n)+' B';const u=['KB','MB','GB'];let i=-1;do{n/=1024;i++;}while(n>=1024&&i<u.length-1);return number(Math.round(n*10)/10)+' '+u[i];}
function databasePage(root,d,permissions){
    const c=card(root,'Database scan');
    c.append(el('p',tr('RootPatrol scanned this website. This page does not run a scan.'),'rpc-note'));
    row(c,'Stored database scan',d.available?(d.scan_completed?tr('Completed'):tr('Incomplete')):tr('No result available'));
    row(c,'Last checked',stamp(d.checked_at));
    const found=d.findings||{},metrics=el('div',null,'rpc-inline-metrics');
    for(const [key,label]of [['high','High'],['medium','Medium'],['low','Low']]){const n=el('span',tr(label)+': ');n.append(el('strong',d.available?number(found[key]||0):'–'));metrics.append(n);}c.append(metrics);
    const form=el('form',null,'rpc-cleanup');form.addEventListener('submit',ev=>ev.preventDefault());
    form.append(el('h3',tr('Database cleanup')));
    form.append(el('p',tr('Database cleanup is the only action this page can run. It runs through WordPress. This page does not scan the website.'),'rpc-note'));
    form.append(el('p',tr('These choices are the cleanup selection stored by RootPatrol.'),'rpc-note'));
    const allowed=!!(permissions&&permissions.cleanup);
    const byId=Object.fromEntries((d.options||[]).map(o=>[o.id,o]));
    for(const [title,ids] of CLEANUP_GROUPS){const fs=el('fieldset');fs.append(el('legend',tr(title)));
        for(const id of ids){const o=byId[id]||{available:false,selected:false,count:0,bytes:0},label=el('label');const box=el('input');box.type='checkbox';box.name='cleanup';box.value=id;box.checked=!!(o.available&&o.selected);box.disabled=!allowed||!o.available;label.append(box,document.createTextNode(' '+tr(CLEANUP_LABELS[id]||id)+' · '+number(o.count)+' · '+bytes(o.bytes)));fs.append(label);}form.append(fs);}
    const go=el('button',tr('Clean up'),'button rpc-cleanup-go');go.type='button';
    const note=el('p','','rpc-cleanup-note');note.hidden=true;
    go.addEventListener('click',()=>{note.hidden=false;note.textContent=tr('Your hosting provider has not enabled database cleanup for this website.');});
    form.append(go,note);c.append(form);
}
function wordpressScan(root,w){
    const c=card(root,'WordPress scan');
    c.append(el('p',tr(w.available?'RootPatrol compared the WordPress core files. This page does not scan them.':'No stored WordPress scan is available. This page does not scan the website.'),'rpc-note'));
    row(c,'Core file changes',w.available?w.changed:null);row(c,'Missing core files',w.available?w.missing:null);row(c,'Last checked',stamp(w.checked_at));
    const states={changed:'Changed',missing:'Missing',unavailable:'Unknown',unknown:'Unknown'};
    if((w.files||[]).length)table(c,['File','Status'],w.files.map(f=>[f.file,tr(states[f.state]||'Unknown')]));
    else if(w.available)c.append(el('p',tr('No changed or missing core files in the stored WordPress scan.'),'rpc-muted'));
}
const SCANNER_NAMES={native:'Malware File Scanner',clamav:'ClamAV',maldet:'Maldet',heuristic:'Heuristic Malware Detection'};
const SCAN_STATUS={done:'Completed',queued:'Queued',running:'Running',error:'Error',unknown:'Unknown'};
const SEVERITY={high:'High',medium:'Medium',low:'Low',review:'Review',unknown:'Unknown'};
const FINDING_STATUS={open:'Open',approved:'Approved',quarantined:'Quarantined',handled:'Handled'};
const SEV_KEYS=['high','medium','low','review','unknown'];
const ST_KEYS=['open','approved','quarantined','handled'];
const SEV_COLOR={high:'#9d221c',medium:'#c47b00',low:'#007F79',review:'#0B2D4F',unknown:'#8aa0a8'};
const ST_COLOR={open:'#9d221c',approved:'#2f7d3a',quarantined:'#0B2D4F',handled:'#007F79'};
function scannerRank(id){if(id==='clamav')return 100;const i=['native','heuristic','maldet'].indexOf(id);return i<0?50:i;}
function orderScanners(list){return [...(list||[])].sort((a,b)=>scannerRank(a&&a.scanner)-scannerRank(b&&b.scanner)||String(a&&a.scanner).localeCompare(String(b&&b.scanner)));}
function malwareFolder(path){const p=String(path||'').split('/');return p.length>1&&p[0]?p[0]:'';}
function hasFindings(r){return !!(r&&Object.prototype.hasOwnProperty.call(r,'findings')&&Array.isArray(r.findings));}
function findingList(r){return hasFindings(r)?r.findings.filter(f=>f&&typeof f==='object'):[];}
function tally(items,key,keys){const o={};for(const k of keys)o[k]=0;for(const f of items)if(keys.includes(f[key]))o[f[key]]++;return o;}
function donut(parts,center,label){
    const svg=mk('svg',{viewBox:'0 0 160 160',class:'rpc-donut',role:'img','aria-label':label});
    const drawn=parts.filter(p=>p.n>0),total=drawn.reduce((s,p)=>s+p.n,0);
    if(!total)svg.append(mk('circle',{cx:80,cy:80,r:52,fill:'none',stroke:'#d5e3ea','stroke-width':16}));
    else if(drawn.length===1)svg.append(mk('circle',{cx:80,cy:80,r:52,fill:'none',stroke:drawn[0].color,'stroke-width':16}));
    else{let a=-Math.PI/2;for(const p of drawn){const sweep=p.n/total*Math.PI*2;const a1=a+sweep-(drawn.length>1?0.03:0);svg.append(mk('path',{d:arcPath(80,80,52,a,a1),fill:'none',stroke:p.color,'stroke-width':16}));a+=sweep;}}
    svg.append(mk('text',{x:80,y:86,'text-anchor':'middle',class:'rpc-donut-num'},String(center)));
    return svg;
}
function arcPath(cx,cy,r,a0,a1){const x1=cx+r*Math.cos(a0),y1=cy+r*Math.sin(a0),x2=cx+r*Math.cos(a1),y2=cy+r*Math.sin(a1);return 'M'+fx(x1)+','+fx(y1)+' A'+r+','+r+' 0 '+(a1-a0>Math.PI?1:0)+' 1 '+fx(x2)+','+fx(y2);}
function barChart(rows){
    const max=Math.max(1,...rows.map(r=>r.parts.reduce((s,p)=>s+p.n,0)));
    const box=el('div',null,'rpc-bars');
    for(const r of rows){
        const row=el('div',null,'rpc-bar-row'),track=el('span',null,'rpc-bar-track'),sum=r.parts.reduce((s,p)=>s+p.n,0);
        row.append(el('span',r.label,'rpc-bar-name'));
        if(!sum)track.append(el('span',null,'rpc-bar-empty'));
        else for(const p of r.parts){if(!p.n)continue;const seg=el('span',null,'rpc-bar-seg');seg.style.width=(p.n/max*100)+'%';seg.style.background=p.color;if(p.title)seg.title=p.title;track.append(seg);}
        row.append(track,el('span',r.note!=null?r.note:String(sum),'rpc-bar-n'));box.append(row);
    }
    return box;
}
function malLegend(items){const l=el('div',null,'rpc-mal-legend');for(const it of items){if(!it.n)continue;const s=el('span',tr(it.label)+' '+number(it.n),'rpc-mal-key'),sw=el('i');sw.style.background=it.color;s.prepend(sw);l.append(s);}return l;}
function malTile(label,value,hot){const t=el('div',null,'rpc-mal-tile'+(hot?' is-hot':''));t.append(el('span',tr(label)),el('strong',value));return t;}
function malBoard(m,compact){
    const sec=el('section',null,'rpc-mal-board'+(compact?' is-compact':'')),head=el('div',null,'rpc-mal-head');
    head.append(el('h2',tr('Malware Scanner')));
    if(compact&&cfg&&cfg.malwareUrl){const a=el('a',tr('Open malware scanner'),'rpc-mal-link');a.href=cfg.malwareUrl;head.append(a);}
    sec.append(head);
    const scanners=orderScanners(m&&m.scanners);
    if(!m||!m.available||!scanners.length){sec.append(el('p',tr('No stored scan result is available.'),'rpc-note'));return sec;}
    const listed=scanners.filter(hasFindings),findings=listed.flatMap(findingList),open=findings.filter(f=>f.status==='open');
    const sev=tally(open,'severity',SEV_KEYS),st=tally(findings,'status',ST_KEYS);
    const tiles=el('div',null,'rpc-mal-tiles');
    tiles.append(malTile('Open findings',listed.length?number(open.length):tr('Not available'),open.length>0));
    tiles.append(malTile('High',listed.length?number(sev.high):tr('Not available'),sev.high>0));
    tiles.append(malTile('Quarantined',listed.length?number(st.quarantined):tr('Not available'),false));
    tiles.append(malTile('Scanners completed',scanners.filter(r=>r.status==='done').length+' / '+scanners.length,false));
    sec.append(tiles);
    const missing=scanners.length-listed.length;
    if(missing)sec.append(el('p',number(missing)+' '+tr(missing===1?'scan has no file list':'scans have no file list'),'rpc-note'));
    if(listed.length){
        const grid=el('div',null,'rpc-mal-grid'),sevBox=el('div',null,'rpc-mal-chart'),stBox=el('div',null,'rpc-mal-chart');
        sevBox.append(el('h3',tr('By severity')),donut(SEV_KEYS.map(k=>({n:sev[k],color:SEV_COLOR[k]})),number(open.length),tr('Open findings')),malLegend(SEV_KEYS.map(k=>({n:sev[k],label:SEVERITY[k],color:SEV_COLOR[k]}))));
        if(!open.length)sevBox.append(el('p',tr('No open findings'),'rpc-muted'));
        stBox.append(el('h3',tr('By status')),barChart([{label:tr('All'),parts:ST_KEYS.map(k=>({n:st[k],color:ST_COLOR[k],title:tr(FINDING_STATUS[k])}))}]),malLegend(ST_KEYS.map(k=>({n:st[k],label:FINDING_STATUS[k],color:ST_COLOR[k]}))));
        grid.append(sevBox,stBox);sec.append(grid);
        const folders=new Map();
        for(const f of findings){const folder=malwareFolder(f.path),g=folders.get(folder)||{n:0};if(!folders.has(folder)){for(const k of SEV_KEYS)g[k]=0;folders.set(folder,g);}const k=SEV_KEYS.includes(f.severity)?f.severity:'unknown';g[k]++;g.n++;}
        const rows=[...folders.entries()].sort((a,b)=>b[1].n-a[1].n).slice(0,compact?4:8);
        if(rows.length){const fbox=el('div',null,'rpc-mal-chart');fbox.append(el('h3',tr('By folder')),barChart(rows.map(([folder,g])=>({label:folder||tr('Website root'),parts:SEV_KEYS.map(k=>({n:g[k],color:SEV_COLOR[k]})),note:String(g.n)}))));sec.append(fbox);}
    }
    const sbox=el('div',null,'rpc-mal-chart');
    sbox.append(el('h3',tr('Scanner status')),barChart(scanners.map(r=>({label:(SCANNER_NAMES[r.scanner]||r.scanner||tr('Unknown'))+' · '+tr(SCAN_STATUS[r.status]||'Unknown'),parts:hasFindings(r)?ST_KEYS.map(k=>({n:tally(findingList(r),'status',ST_KEYS)[k],color:ST_COLOR[k]})):[],note:hasFindings(r)?String(findingList(r).length):tr('Not available')}))));
    sec.append(sbox);
    return sec;
}
function malwarePage(root,m){
    const scanners=orderScanners(m&&m.scanners);
    for(const r of scanners)malwareScanner(root,r);
    root.append(malBoard(m,false));
}
function malwareScanner(root,r){
    const c=card(root,SCANNER_NAMES[r.scanner]||r.scanner||'Unknown');
    c.classList.add('rpc-scan','rpc-scan-'+(SCAN_STATUS[r.status]?r.status:'unknown'));
    row(c,'Status',tr(SCAN_STATUS[r.status]||'Unknown'));
    row(c,'Stored infected count',Number.isFinite(r.infected)?r.infected:null);
    row(c,'Files scanned',Number.isFinite(r.files)?r.files:null);
    row(c,'Completed',stamp(r.finished));
    if(!Object.prototype.hasOwnProperty.call(r,'findings')){c.append(el('p',tr('The file list is not available for this scan.'),'rpc-note'));return;}
    const findings=Array.isArray(r.findings)?r.findings.filter(f=>f&&typeof f==='object'):[];
    if(r.findings_truncated)c.append(el('p',tr('Showing the first 200 findings.'),'rpc-note'));
    const omitted=Number(r.findings_omitted)||0;
    if(omitted>0)c.append(el('p',number(omitted)+' '+tr(omitted===1?'file is not shown':'files are not shown'),'rpc-note'));
    if(!findings.length){c.append(el('p',tr('No findings in the stored scan.'),'rpc-muted'));return;}
    const groups=new Map();
    for(const f of findings){const folder=malwareFolder(f.path);if(!groups.has(folder))groups.set(folder,[]);groups.get(folder).push(f);}
    let selected='';
    const chips=el('div',null,'rpc-folders');chips.setAttribute('role','group');chips.setAttribute('aria-label',tr('Folders'));
    const list=el('div',null,'rpc-findings');
    const draw=()=>{
        chips.replaceChildren();
        const entries=[...groups.entries()];
        if(entries.length>1){const all=el('button',tr('All')+' ['+findings.length+']','rpc-folder'+(selected?'':' is-on'));all.type='button';all.setAttribute('aria-pressed',selected?'false':'true');all.addEventListener('click',()=>{selected='';draw();});chips.append(all);}
        for(const [folder,items] of entries){const on=entries.length===1||selected===folder;const b=el('button',(folder||tr('Website root'))+' ['+items.length+']','rpc-folder'+(on?' is-on':''));b.type='button';b.setAttribute('aria-pressed',on?'true':'false');b.addEventListener('click',()=>{selected=selected===folder&&entries.length>1?'':folder;draw();});chips.append(b);}
        const shown=selected?(groups.get(selected)||[]):(entries.length===1?entries[0][1]:findings);
        list.replaceChildren();
        table(list,['File','Rule','Severity','Completed','Status'],shown.map(f=>[f.path||tr('Unknown'),f.rule||tr('Unknown'),tr(SEVERITY[f.severity]||'Unknown'),stamp(f.at),tr(FINDING_STATUS[f.status]||'Unknown')]));
    };
    c.append(chips,list);draw();
}
function security(root,s,view){if(view==='malware')malwarePage(root,s.malware);
if(['overview','reputation'].includes(view))reputation(root,s.reputation,view);
if(view==='database')databasePage(root,s.database_health||{},s.permissions||{});
else if(view==='overview'){const c=card(root,'Database Health');row(c,'Stored database scan',s.database_health.available?(s.database_health.scan_completed?'Completed':'Incomplete'):'No result available');row(c,'Last checked',stamp(s.database_health.checked_at));}
if(['overview','administrators'].includes(view)){const c=card(root,'Administrator Security');row(c,'Unreviewed administrator changes',s.administrator_security.available?s.administrator_security.pending_changes:null);}
if(view==='wordpress')wordpressScan(root,s.wordpress_integrity||{});
else if(view==='overview'){const c=card(root,'WordPress integrity');row(c,'Core file changes',s.wordpress_integrity.available?s.wordpress_integrity.changed:null);row(c,'Missing core files',s.wordpress_integrity.available?s.wordpress_integrity.missing:null);}}

function render(root,data){
    root._rpcData=data;root.replaceChildren();root.dataset.theme=darkBackground(root.parentElement)?'dark':'light';timezone=data.uptime.timezone||'UTC';
    const view=root.dataset.rpcView,header=el('div',null,'rpc-toolbar');header.append(el('p',data.website,'rpc-website'));
    if(view!=='widget'){const refresh=el('button',tr('Refresh data'),'button rpc-refresh');refresh.type='button';refresh.addEventListener('click',()=>load(root));header.append(refresh);}
    root.append(header);
    if(view==='widget'){uptime(root,data.uptime,true,data);return;}
    if(view==='uptime'||view==='overview')uptime(root,data.uptime,false,data);
    if(view==='overview')root.append(malBoard(data.security&&data.security.malware,true));
    if(view==='overview'&&['infected','suspicious'].includes(data.security.reputation.status)){const warning=el('p',tr('Vendor warnings detected'),'notice notice-warning');warning.setAttribute('role','status');root.append(warning);}
    if(view==='overview'){const more=el('details',null,'rpc-other-security');more.append(el('summary',tr('Other website security information')));security(more,data.security,view);root.append(more);}else security(root,data.security,view);
    if(view==='settings'){const c=card(root,'Hosting connection');row(c,'Website',data.website);row(c,'Access','Read-only');c.append(el('p',tr('This page uses RootPatrol as a proxy. It does not scan the website. Database cleanup is the only action that can run through WordPress, and only when your hosting provider has enabled it.')));}
    if(!['overview','uptime'].includes(view))root.append(el('p',tr('Existing RootPatrol measurements only. No additional scans or uptime checks run in WordPress.'),'rpc-note'));
}
async function load(root,chosenDay){
    const day=typeof chosenDay==='string'?chosenDay:(root.dataset.rpcDay||'');root.dataset.rpcDay=day;
    const seq=(root._rpcSequence||0)+1;root._rpcSequence=seq;
    root.setAttribute('aria-busy','true');root.querySelectorAll('.rpc-day-controls button,.rpc-date,.rpc-refresh,.rpc-dayblock').forEach(n=>n.disabled=true);
    try{const fields={action:'rootpatrol_connect_read',nonce:cfg.nonce};if(day)fields.day=day;
        const response=cfg.adapter==='plesk'?await fetch(cfg.ajax+(day?'&day='+encodeURIComponent(day):''),{method:'GET',credentials:'same-origin',cache:'no-store'}):await fetch(cfg.ajax,{method:'POST',credentials:'same-origin',body:new URLSearchParams(fields),cache:'no-store'});const d=await response.json();
        if(root._rpcSequence!==seq)return;
        if(!response.ok||!d.success){const ref=d.data&&d.data.reference;throw new Error((d.data&&d.data.message||cfg.labels.unavailable)+(typeof ref==='string'&&/^[a-f0-9]{16}$/.test(ref)?' · '+tr('Reference')+': '+ref:''));}
        if(day&&(!d.data.uptime.selected_day||d.data.uptime.selected_day.date!==day))throw new Error(cfg.labels.unavailable);
        root._rpcDayCache={};render(root,d.data);
    }catch(e){if(root._rpcSequence!==seq)return;root._rpcData=null;root.replaceChildren(el('p',e.message||cfg.labels.unavailable,'rpc-error'));const retry=el('button',tr('Try again'),'button');retry.type='button';retry.addEventListener('click',()=>load(root,day));root.append(retry);}
    finally{if(root._rpcSequence===seq)root.setAttribute('aria-busy','false');}
}
if(window.__rpcTest)Object.assign(window.__rpcTest,{niceTop,gridStep,pct3,render});
document.querySelectorAll('.rpc-root').forEach(root=>load(root));
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>document.querySelectorAll('.rpc-root').forEach(root=>{if(root._rpcData&&root.getAttribute('aria-busy')!=='true'&&root.querySelector('.rpc-monitor,.rpc-card'))render(root,root._rpcData);}),120);});
})();
