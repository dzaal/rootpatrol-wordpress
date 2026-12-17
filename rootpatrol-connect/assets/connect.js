(function(){'use strict';
const cfg=window.RootPatrolConnect;if(!cfg)return;
const tr=(s)=>cfg.strings&&cfg.strings[s]||s;
let timezone='UTC';
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=String(text);if(cls)n.className=cls;return n;}
function stamp(t){if(!t)return tr('No measurement available');try{return new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone});}catch(e){return new Date(t*1000).toLocaleString();}}
function when(t){if(!t)return tr('No measurement available');try{return new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone,weekday:'short',day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});}catch(e){return stamp(t);}}
function clock(t){try{return new Date(t*1000).toLocaleTimeString(cfg.locale||undefined,{timeZone:timezone,hour:'2-digit',minute:'2-digit'});}catch(e){return stamp(t);}}
function downtimeStamp(t){if(!t)return tr('No measurement available');try{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,weekday:'short',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',timeZoneName:'short'}).formatToParts(new Date(t*1000)),get=k=>(parts.find(p=>p.type===k)||{}).value||'';return [get('weekday'),get('day'),get('month'),get('year')].join(' ').toUpperCase()+' '+[get('hour'),get('minute'),get('second')].join(':')+' '+get('timeZoneName').toUpperCase();}catch(e){return stamp(t);}}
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
function pageUrl(key){return (cfg.urls&&cfg.urls[key])||(key==='uptime'?cfg.uptimeUrl:key==='malware'?cfg.malwareUrl:'')||'#';}
function badge(text,tone){return el('span',text,'rpc-pill rpc-pill--'+(tone||'neutral'));}
function actionLink(label,key){const a=el('a',tr(label),'button rpc-card-link');a.href=pageUrl(key);return a;}
function cardHead(box,title,key,linkLabel){const head=el('div',null,'rpc-card-head');head.append(el('h2',tr(title)));if(key&&linkLabel)head.append(actionLink(linkLabel,key));box.append(head);return head;}
function pathNode(path){const p=String(path||'');const idx=p.lastIndexOf('/');const wrap=el('span',null,'rpc-path');if(idx>=0){wrap.append(el('span',p.slice(0,idx+1),'rpc-path-dir'),el('strong',p.slice(idx+1),'rpc-path-file'));}else wrap.append(el('strong',p||tr('Unknown'),'rpc-path-file'));return wrap;}
function row(box,label,value){const r=el('div',null,'rpc-row');r.append(el('span',tr(label)),value&&typeof value==='object'&&value.nodeType?value:el('strong',value===null||value===undefined?tr('Unknown'):value));box.append(r);}
function card(root,title){const c=el('section',null,'rpc-card');c.append(el('h2',tr(title)));root.append(c);return c;}
function number(n){return Number(n).toLocaleString(cfg.locale||undefined,{maximumFractionDigits:3});}
function ms(n){return n===null||n===undefined?tr('Unknown'):number(n)+' ms';}
function duration(n){if(n===null||n===undefined)return tr('Unknown');n=Math.max(0,Math.round(n));if(n<60)return n+' '+tr('seconds');if(n<3600)return Math.floor(n/60)+' '+tr('min')+(n%60?' '+n%60+' '+tr('sec'):'');return Math.floor(n/3600)+' '+tr('hours')+' '+Math.floor(n%3600/60)+' '+tr('min');}
function status(s){return tr(({up:'Operational',redirect:'Reachable with redirect',maint:'Maintenance',client:'Reachable, HTTP client error',server:'HTTP server error',down:'Unreachable',unknown:'Unknown'})[s]||'Unknown');}
function reason(i){if(i.http_status)return 'HTTP '+i.http_status;return tr(({dns:'DNS lookup failed',timeout:'Connection timed out',connect:'Connection failed',tls:'TLS connection failed',redirects:'Too many redirects',suspended:'Hosting suspended',error:'Connection failed'})[i.reason||i.failure_reason]||'No HTTP response');}
function table(box,headings,rows){const wrap=el('div',null,'rpc-table-wrap'),t=el('table',null,'rpc-table'),head=el('thead'),trh=el('tr');for(const h of headings){const th=el('th',tr(h));th.scope='col';trh.append(th);}wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',tr('Scrollable data table'));head.append(trh);t.append(head);const body=el('tbody');for(const values of rows){const r=el('tr');values.forEach((v,i)=>{const cell=v&&typeof v==='object'&&v.nodeType?el('td'):el('td',v);if(v&&typeof v==='object'&&v.nodeType)cell.append(v);cell.dataset.label=tr(headings[i]);r.append(cell);});body.append(r);}t.append(body);wrap.append(t);box.append(wrap);}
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
function pct3(v){if(v===null||v===undefined)return'–';const n=Number(v);if(!Number.isFinite(n))return'–';const rounded=Math.round((n+Number.EPSILON)*100)/100;return rounded.toLocaleString(cfg.locale||undefined,{maximumFractionDigits:2})+'%';}
function darkBackground(node){for(let n=node;n&&n.nodeType===1;n=n.parentElement){const c=getComputedStyle(n).backgroundColor,m=c&&c.match(/[\d.]+/g);if(!m||m.length<3||(m.length>3&&Number(m[3])===0))continue;const [r,g,b]=m.map(Number);return (0.2126*r+0.7152*g+0.0722*b)/255<0.45;}return false;}
function responseGraph(box,points,opts){
    const all=(points||[]).filter(p=>Number.isFinite(p.at)&&p.at>=opts.from&&p.at<=opts.to).sort((a,b)=>a.at-b.at),ok=all.filter(answered);
    if(!all.length&&!(opts.incidents||[]).length){box.append(el('p',tr('No response-time measurements are available for this period.')));return;}
    const width=Math.max(opts.compact?220:320,Math.round(box.clientWidth||680)),narrow=width<560,plotH=opts.compact?72:narrow?180:240;
    const left=narrow?40:52,right=width-14,top=12,bottom=top+plotH,stripY=bottom+18,height=stripY+34;
    const from=opts.from,to=Math.max(from+1,opts.to),span=to-from,x=t=>left+(right-left)*(Math.min(to,Math.max(from,t))-from)/span;
    const topS=7,topMs=topS*1000,step=1;
    const y=v=>bottom-plotH*Math.min(Math.max(v,0),topMs)/topMs;
    const svg=mk('svg',{viewBox:'0 0 '+width+' '+height,role:'img',class:'rpc-rt','aria-label':tr('Response time')});
    svg.append(mk('title',{},tr('Response time in seconds. Gaps mean no measurement.')),mk('rect',{x:left,y:top,width:right-left,height:plotH,class:'rpc-rt-bg'}));
    for(let v=0;v<=topS+1e-9;v+=step){const yy=y(v*1000);svg.append(mk('line',{x1:left,x2:right,y1:yy,y2:yy,class:'rpc-rt-grid'}),mk('text',{x:left-8,y:yy+4,'text-anchor':'end',class:'rpc-rt-axis'},number(Math.round(v*10)/10)+' s'));}
    const gridStepSeconds=span<=48*3600?3600:86400,firstGrid=Math.ceil(from/gridStepSeconds)*gridStepSeconds;
    for(let t=firstGrid;t<to;t+=gridStepSeconds){svg.append(mk('line',{x1:x(t),x2:x(t),y1:top,y2:stripY+8,class:'rpc-rt-vgrid'}));}
    for(let k=0;k<=4;k++){const t=from+span*k/4;let label='';try{label=new Date(t*1000).toLocaleString(cfg.locale||undefined,{timeZone:timezone,...(span<=48*3600?{hour:'2-digit',minute:'2-digit'}:{day:'numeric',month:'short'})});}catch(e){}svg.append(mk('text',{x:x(t),y:height-4,'text-anchor':k===0?'start':k===4?'end':'middle',class:'rpc-rt-axis'},label));}
    const average=ok.length?ok.reduce((sum,p)=>sum+p.response_ms,0)/ok.length:null;
    // The downtime of each incident: a subtle band behind the line
    for(const i of opts.incidents||[]){const a=Math.max(from,i.start),b=Math.min(to,i.end||opts.now||to);if(b>a){const band=mk('rect',{x:x(a),y:top,width:Math.max(2,x(b)-x(a)),height:plotH,class:'rpc-rt-downband'});band.append(mk('title',{},tr('Downtime')+' · '+duration((i.end||opts.now||to)-i.start)));svg.append(band);}}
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
    if(average!==null){
        const ay=y(average),labelX=Math.max(left+8,right-150),labelY=top+24,arrowX=labelX+70,arrowY=Math.max(top+10,Math.min(bottom-10,ay-5)),annotation=mk('g',{class:'rpc-rt-average-annotation'});
        annotation.append(mk('line',{x1:left,x2:right,y1:ay,y2:ay,class:'rpc-rt-average'}),mk('rect',{x:labelX-6,y:labelY-16,width:142,height:22,rx:4,class:'rpc-rt-average-label-bg'}),mk('text',{x:labelX,y:labelY,'text-anchor':'start',class:'rpc-rt-average-label'},tr('Average')+': '+number(Math.round(average))+' ms'),mk('line',{x1:arrowX,x2:arrowX,y1:labelY+6,y2:arrowY,class:'rpc-rt-average-arrow'}),mk('polygon',{points:fx(arrowX-6)+','+fx(arrowY-10)+' '+fx(arrowX+6)+','+fx(arrowY-10)+' '+fx(arrowX)+','+fx(arrowY+3),class:'rpc-rt-average-arrowhead'}));svg.append(annotation);
    }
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
        const outage=mk('line',{x1:cx,x2:cx,y1:top,y2:stripY,class:'rpc-rt-outage-vertical'});outage.append(mk('title',{},describe(p)));d.append(mk('title',{},describe(p)));d.addEventListener('focus',()=>{tip.textContent=describe(p);tip.hidden=false;});d.addEventListener('blur',()=>{tip.hidden=true;});svg.append(outage,d);}
    const hover=mk('circle',{r:4,class:'rpc-rt-hover',visibility:'hidden'});svg.append(hover);
    const selection=mk('rect',{x:0,y:top,width:0,height:plotH,class:'rpc-zoom-selection',visibility:'hidden'});svg.append(selection);
    let dragStart=null;
    const chartX=ev=>{const r=svg.getBoundingClientRect();return Math.max(left,Math.min(right,ev.clientX-r.left));};
    svg.addEventListener('pointerdown',ev=>{if(ev.button!==undefined&&ev.button!==0)return;dragStart=chartX(ev);selection.setAttribute('x',dragStart);selection.setAttribute('width','0');selection.setAttribute('visibility','visible');if(svg.setPointerCapture)svg.setPointerCapture(ev.pointerId);});
    svg.addEventListener('pointermove',ev=>{if(!all.length)return;const r=svg.getBoundingClientRect(),at=from+((ev.clientX-r.left)/r.width*width-left)/(right-left)*span;
        const p=all.reduce((a,b)=>Math.abs(a.at-at)<=Math.abs(b.at-at)?a:b);hover.setAttribute('cx',x(p.at));hover.setAttribute('cy',answered(p)?y(p.response_ms):stripY);hover.setAttribute('visibility','visible');tip.textContent=describe(p);tip.hidden=false;if(dragStart!==null){const current=chartX(ev);selection.setAttribute('x',Math.min(dragStart,current));selection.setAttribute('width',Math.abs(current-dragStart));}});
    svg.addEventListener('pointerup',ev=>{if(dragStart===null)return;const end=chartX(ev),a=Math.min(dragStart,end),b=Math.max(dragStart,end);let zoomFrom=from+(a-left)/(right-left)*span,zoomTo=from+(b-left)/(right-left)*span;const minZoom=900;if(zoomTo-zoomFrom<minZoom){const center=(zoomFrom+zoomTo)/2;zoomFrom=Math.max(from,Math.min(to-minZoom,center-minZoom/2));zoomTo=Math.min(to,zoomFrom+minZoom);zoomFrom=Math.max(from,zoomTo-minZoom);}dragStart=null;selection.setAttribute('visibility','hidden');if(svg.releasePointerCapture&&ev.pointerId!==undefined){try{svg.releasePointerCapture(ev.pointerId);}catch(e){}}if(opts.root&&zoomTo>zoomFrom){opts.root._rpcZoom={from:Math.round(zoomFrom),to:Math.round(zoomTo)};opts.root._rpcRange=null;render(opts.root,opts.root._rpcData);}});
    svg.addEventListener('pointercancel',()=>{dragStart=null;selection.setAttribute('visibility','hidden');});
    svg.addEventListener('pointerleave',()=>{hover.setAttribute('visibility','hidden');tip.hidden=true;});
    box.append(svg,tip,el('p',tr('Click and drag across the timeline to zoom in.'),'rpc-zoom-hint'));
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
    for(const i of opts.incidents||[]){const a=Math.max(from,i.start),b=Math.min(to,i.end||to);if(b>a){const band=mk('rect',{x:x(a),y:top,width:Math.max(2,x(b)-x(a)),height:bottom-top,class:'rpc-outage-band'});band.append(mk('title',{},tr('Incident report')+': '+reason(i)));band.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();openReport(i,null,opts.now||to,opts.base||{points:all,from,to},opts.root);});svg.append(band);
        const startLine=mk('line',{x1:x(a),x2:x(a),y1:top,y2:bottom,class:'rpc-outage-edge'}),stopLine=mk('line',{x1:x(b),x2:x(b),y1:top,y2:bottom,class:'rpc-outage-edge'});
        startLine.append(mk('title',{},tr('Downtime started')+': '+downtimeStamp(i.start)));stopLine.append(mk('title',{},tr('Downtime stopped')+': '+downtimeStamp(i.end||opts.now||to)));
        svg.append(startLine,stopLine);
        const labelY=top+12,label=mk('a',{href:'#rpc-downtime-report',class:'rpc-outage-link'});label.append(mk('text',{x:(x(a)+x(b))/2,y:labelY+30,'text-anchor':'middle',class:'rpc-outage-label'},tr('Downtime')+' · '+duration((i.end||opts.now||to)-i.start)));label.append(mk('title',{},tr('Open downtime report')));svg.append(label,mk('text',{x:x(a)+4,y:labelY,'text-anchor':'start',class:'rpc-outage-label'},clock(i.start)),mk('text',{x:x(b)-4,y:labelY+14,'text-anchor':'end',class:'rpc-outage-label'},i.end?clock(i.end):tr('Ongoing')),mk('text',{x:(x(a)+x(b))/2,y:bottom-8,'text-anchor':'middle',class:'rpc-outage-duration'},duration((i.end||opts.now||to)-i.start)));}}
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
    const selection=mk('rect',{x:0,y:top,width:0,height:bottom-top,class:'rpc-zoom-selection',visibility:'hidden'});svg.append(selection);
    let dragStart=null;
    const chartX=ev=>{const r=svg.getBoundingClientRect();return Math.max(left,Math.min(right,ev.clientX-r.left));};
    svg.addEventListener('pointerdown',ev=>{if(ev.button!==undefined&&ev.button!==0)return;dragStart=chartX(ev);selection.setAttribute('x',dragStart);selection.setAttribute('width','0');selection.setAttribute('visibility','visible');if(svg.setPointerCapture)svg.setPointerCapture(ev.pointerId);});
    svg.addEventListener('pointermove',ev=>{const r=svg.getBoundingClientRect(),at=from+((ev.clientX-r.left)/r.width*width-left)/(right-left)*(to-from);const p=all.reduce((a,b)=>Math.abs(a.at-at)<=Math.abs(b.at-at)?a:b);hover.setAttribute('cx',x(p.at));hover.setAttribute('cy',Number.isFinite(p.response_ms)?y(p.response_ms):bottom);hover.setAttribute('visibility','visible');tip.textContent=describe(p);tip.hidden=false;if(dragStart!==null){const current=chartX(ev);selection.setAttribute('x',Math.min(dragStart,current));selection.setAttribute('width',Math.abs(current-dragStart));}});
    svg.addEventListener('pointerup',ev=>{if(dragStart===null)return;const end=chartX(ev),a=Math.min(dragStart,end),b=Math.max(dragStart,end);let zoomFrom=from+(a-left)/(right-left)*(to-from),zoomTo=from+(b-left)/(right-left)*(to-from);const minZoom=900;if(zoomTo-zoomFrom<minZoom){const center=(zoomFrom+zoomTo)/2;zoomFrom=Math.max(from,Math.min(to-minZoom,center-minZoom/2));zoomTo=Math.min(to,zoomFrom+minZoom);zoomFrom=Math.max(from,zoomTo-minZoom);}dragStart=null;selection.setAttribute('visibility','hidden');if(opts.root&&zoomTo>zoomFrom){opts.root._rpcZoom={from:Math.round(zoomFrom),to:Math.round(zoomTo)};opts.root._rpcRange=null;render(opts.root,opts.root._rpcData);}});
    svg.addEventListener('pointerleave',()=>{tip.hidden=true;hover.setAttribute('visibility','hidden');});
    box.append(svg,tip,el('p',tr('Click and drag across the timeline to zoom in.'),'rpc-zoom-hint'));
}
function certificateDate(value){if(!Number(value))return tr('Unknown');try{return new Date(Number(value)*1000).toLocaleDateString(cfg.locale||undefined,{year:'numeric',month:'short',day:'numeric'});}catch(e){return tr('Unknown');}}
function certificateSeal(state){
    const svg=mk('svg',{viewBox:'0 0 64 72',class:'rpc-certificate-seal-svg','aria-hidden':'true'});
    const points=Array.from({length:32},(_,i)=>{const angle=(-Math.PI/2)+(i*Math.PI/16),radius=i%2?18:21;return (32+Math.cos(angle)*radius).toFixed(2)+','+(22+Math.sin(angle)*radius).toFixed(2);}).join(' ');
    svg.append(mk('path',{d:'M7 47v19l10-6 7 9V48z M57 47v19l-10-6-7 9V48z',class:'rpc-certificate-seal-ribbons'}));
    svg.append(mk('polygon',{points,class:'rpc-certificate-seal-medallion'}),mk('circle',{cx:32,cy:22,r:17,class:'rpc-certificate-seal-medallion-ring'}),mk('circle',{cx:32,cy:22,r:14,class:'rpc-certificate-seal-medallion-inner'}));
    svg.append(mk('path',{d:'M32 10l10 4v8c0 8-5 14-10 18-5-4-10-10-10-18v-8z',class:'rpc-certificate-seal-shield'}));
    svg.append(mk('path',{d:'M26 22l4 4 9-10',class:'rpc-certificate-seal-shield-check'}));
    svg.append(mk('text',{x:32,y:48,'text-anchor':'middle',class:'rpc-certificate-seal-label'},'SSL'));
    if(state!=='valid')svg.classList.add('is-'+state);
    return svg;
}
function certificateWindowPlatform(){
    const value=(typeof navigator!=='undefined'&&((navigator.userAgent||'')+' '+(navigator.platform||''))).toLowerCase();
    return /mac|iphone|ipad|ipod/.test(value)?'mac':/win/.test(value)?'windows':'generic';
}
function certificateWindowBar(close){
    const platform=certificateWindowPlatform(),bar=el('div',null,'rpc-certificate-windowbar is-'+platform),controls=el('div',null,'rpc-certificate-window-controls'),title=el('span',tr('SSL Certificate'),'rpc-certificate-window-title');
    bar.dataset.platform=platform;
    if(platform==='mac')bar.append(controls,title);else bar.append(title,controls);
    controls.append(close);
    return bar;
}
function certificateState(ssl){
    if(!ssl||!ssl.available)return {key:'unknown',label:tr('Unknown')};
    if(ssl.hostname_matches===false)return {key:'mismatch',label:tr('Hostname mismatch')};
    if(ssl.trusted===false)return {key:'untrusted',label:tr('Untrusted certificate')};
    if(ssl.stale)return {key:'unknown',label:tr('Unknown')};
    const days=Number(ssl.days_remaining);
    if(!Number.isFinite(days))return {key:'unknown',label:tr('Unknown')};
    if(days<0)return {key:'expired',label:tr('Expired')};
    if(days<=30)return {key:'expiring',label:tr('Expiring soon')};
    return {key:'valid',label:tr('Valid')};
}
function sslCertificateCard(ssl){
    if(!ssl)return null;
    const state=certificateState(ssl),names=Array.isArray(ssl.alternative_names)?ssl.alternative_names:Array.isArray(ssl.names)?ssl.names:[],primary=ssl.common_name||ssl.primary_domain||names[0]||tr('Unknown');
    const card=el('aside',null,'rpc-certificate');
    card.classList.add('is-'+state.key);card.setAttribute('role','dialog');card.setAttribute('aria-label',tr('SSL certificate'));card.setAttribute('tabindex','-1');
    const close=el('button','×','rpc-certificate-close');close.type='button';close.setAttribute('aria-label',tr('Close'));card.append(certificateWindowBar(close));
    const head=el('div',null,'rpc-certificate-head'),seal=el('div',null,'rpc-certificate-seal'),brand=el('div',null,'rpc-certificate-brand');
    seal.append(certificateSeal(state.key));brand.append(el('strong','RootPatrol','rpc-certificate-brand-name'),el('strong',state.key==='valid'?tr('Certificate OK'):state.label,'rpc-certificate-minimized-status'),el('span',tr('Certificate of website security'),'rpc-certificate-brand-sub'));head.append(seal,brand);card.append(head);
    const body=el('div',null,'rpc-certificate-body');
    const primaryBox=el('div',null,'rpc-certificate-primary');primaryBox.append(el('small',tr('Primary domain / Common Name')),el('strong',primary));body.append(primaryBox);
    const validity=el('div',null,'rpc-certificate-validity'),from=el('div'),until=el('div');from.append(el('small',tr('Valid from')),el('strong',certificateDate(ssl.valid_from)));until.append(el('small',tr('Valid until')),el('strong',certificateDate(ssl.expires_at)));validity.append(from,until);body.append(validity);
    const issuer=ssl.issuer||ssl.issuer_name;if(issuer)body.append(el('p',tr('Issued by')+': '+issuer,'rpc-certificate-issuer'));
    const namesBox=el('section',null,'rpc-certificate-names'),namesHead=el('div',null,'rpc-certificate-names-head');namesHead.append(el('strong',tr('Covered domain names (SANs)')),el('span',number(names.length)));namesBox.append(namesHead);
    const list=el('div',null,'rpc-certificate-name-list');list.setAttribute('tabindex','0');list.setAttribute('role','list');names.forEach(name=>{const row=el('div',String(name));row.setAttribute('role','listitem');list.append(row);});if(!names.length)list.append(el('div',tr('No SAN names available'),'rpc-certificate-name-empty'));namesBox.append(list);body.append(namesBox);
    body.append(el('div',state.label,'rpc-certificate-status'));
    card.append(body);
    const closeCard=()=>{card.hidden=true;card._toggle&&card._toggle.focus();};close.addEventListener('click',ev=>{if(ev.stopPropagation)ev.stopPropagation();closeCard();});card.addEventListener('click',ev=>{if(ev.stopPropagation)ev.stopPropagation();});list.addEventListener('wheel',ev=>{if(ev.stopPropagation)ev.stopPropagation();},{passive:true});list.addEventListener('touchmove',ev=>{if(ev.stopPropagation)ev.stopPropagation();},{passive:true});list.addEventListener('pointerdown',ev=>{if(ev.stopPropagation)ev.stopPropagation();});
    return card;
}
function uptime(root,u,compact,data){
    const panel=el('section',null,'rpc-monitor');root.append(panel);
    if(compact&&root.dataset.rpcView==='overview'){
        panel.classList.add('rpc-uptime-widget');
        const head=el('div',null,'rpc-widget-head');
        head.append(el('h2',tr('Uptime Monitor')));
        const link=el('a',tr('Open uptime monitor'),'button');
        link.href=cfg.uptimeUrl||'#';
        head.append(link);
        panel.append(head);
    }
    if(u.data_state==='no_monitoring_data')panel.append(el('p',tr('No monitoring data has been collected yet. The first measurements will appear automatically.'),'rpc-note'));
    if(u.data_state==='monitoring_disabled')panel.append(el('p',tr('Your hosting provider has disabled access to website monitoring.'),'rpc-warning'));
    const line=el('div',null,'rpc-statusline'),isOffline=u.stale||['server','down'].includes(u.status),state=el('strong',u.stale?tr('Unknown — measurement is stale'):status(u.status),'rpc-state '+(u.stale?'unknown':isOffline?'down':'up'));
    line.append(state,el('span',(u.http_status?'HTTP '+u.http_status:tr('No HTTP response'))+' · '+ms(u.response_ms)),el('span',tr('Last check')+': '+stamp(u.last_check),'rpc-muted'));
    if(compact&&root.dataset.rpcView==='overview')line.append(el('strong',(isOffline?tr('Offline'):tr('Online'))+' · '+(u.http_status?'HTTP '+u.http_status:tr('No HTTP response')),'rpc-widget-http-status '+(isOffline?'is-offline':'is-online')));
    panel.append(line);
    const PERIODS=[['24h','24 hours'],['7d','7 days'],['30d','30 days'],['90d','90 days']];
    if(compact&&root.dataset.rpcView==='overview'){const tiles=el('div',null,'rpc-tiles rpc-overview-tiles');
    for(const [key,label]of PERIODS){const c=u.period_details&&u.period_details[key],t=el('div',null,'rpc-tile rpc-tile-'+key);
        t.append(el('span',tr(label),'rpc-tile-period'),el('strong',pct3(u.percentages[key]),'rpc-tile-pct'),el('span',c?(key==='24h'?number(c.checks)+' '+tr('checks'):c.days_with_data+'/'+c.calendar_days+' '+tr('days measured')):'\u00a0','rpc-tile-sub'));
        const link=el('a',null,'rpc-tile-link');link.href=cfg.uptimeUrl||'#';link.append(t);tiles.append(link);}panel.append(tiles);
        const now=u.generated_at||data.generated_at||Math.floor(Date.now()/1000),miniPoints=(u.points||[]).filter(p=>Number.isFinite(p.at)&&p.at<=now&&p.at>=now-3600),miniFrom=now-3600,mini=el('a',null,'rpc-tile rpc-tile-mini');mini.href=cfg.uptimeUrl||'#';const miniChart=el('div',null,'rpc-overview-response');mini.append(el('span',tr('Response time · last hour'),'rpc-tile-period'),miniChart);responseGraph(miniChart,miniPoints,{from:miniFrom,to:now,gap:Math.max(300,u.interval_seconds||300)*2.5,incidents:u.incidents||[],now,base:{points:miniPoints,from:miniFrom,to:now},root,compact:true});tiles.append(mini);}
    else if(compact){const periods=el('div',null,'rpc-uptime-strip');
    for(const [key,label]of PERIODS){const n=el('span');n.append(el('span',tr(label)+' '),el('strong',u.percentages[key]===null||u.percentages[key]===undefined?'–':number(u.percentages[key])+'%'));const c=u.period_details&&u.period_details[key];if(c){const coverage=key==='24h'?number(c.checks)+' '+tr('checks'):c.days_with_data+'/'+c.calendar_days+' '+tr('days measured');const small=el('small',' '+coverage);n.append(small);}periods.append(n);}panel.append(periods);}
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
    if(days.length){const strip=el('div',null,'rpc-dayblocks');strip.setAttribute('role','list');strip.setAttribute('aria-label',tr('Last 30 days'));const min=u.detail_min_date||'',max=u.detail_max_date||'',monthDays=[...days].sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))).slice(-30);
        for(const d of monthDays){const none=!d.checks,failed=!none&&Number(d.failed)>0,sel=d.date===day,b=el('button',null,'rpc-dayblock'+(none?' is-none':failed?' is-down':'')+(sel?' is-sel':''));b.type='button';b.dataset.date=d.date||'';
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
    const rangeBox=el('div',null,'rpc-range-controls'),ranges=[['15m',900],['30m',1800],['1h',3600],['3h',10800],['6h',21600],['24h',86400],['48h',172800],['7d',604800],['LIVE',0]];
    const currentRange=root._rpcRange===null||root._rpcRange===undefined?86400:root._rpcRange;
    for(const [name,seconds]of ranges){const b=el('button',name,'button rpc-range-button'+((currentRange===seconds)?' is-selected':'')+(name==='LIVE'&&currentRange===0&&!day?' is-live-current':''));b.type='button';b.dataset.range=String(seconds);b.addEventListener('click',()=>{root._rpcRange=seconds;root._rpcZoom=null;if(seconds===0||seconds>=172800)load(root,'');else render(root,root._rpcData);});rangeBox.append(b);}
    controls.append(title,previous,label,next,reset,rangeBox);panel.append(controls);
    const zoom=root._rpcZoom,range=currentRange||null,baseFrom=selected?selected.from:now-86400,baseTo=currentRange===0?now:(selected?selected.to:now),rangeTo=range?Math.min(baseTo,now):now,rangeFrom=Math.max(baseFrom,rangeTo-(range||86400)),from=zoom?Math.max(baseFrom,zoom.from):rangeFrom,to=zoom?Math.min(baseTo,zoom.to):rangeTo,allPoints=selected?selected.points:(u.points||[]),points=allPoints.filter(p=>Number.isFinite(p.at)&&p.at>=from&&p.at<=to),stats=selected?selected.response:u.response_24h;
    const stage=el('div',null,'rpc-chart-stage');
    const certificate=sslCertificateCard(u.ssl);
    const chart=el('div',null,'rpc-chart');
    const certificateToggle=el('button',tr('Certificate details'),'button rpc-certificate-toggle');
    certificateToggle.type='button';
    if(certificate){
        const min=el('button','−','rpc-certificate-minimize');
        min.type='button';min.setAttribute('aria-label',tr('Minimize'));
        const controls=certificate.querySelector('.rpc-certificate-window-controls');
        if(controls&&controls.insertBefore)controls.insertBefore(min,controls.firstChild);else if(controls)controls.append(min);
        certificate._minimize=min;
        stage.append(certificate,certificateToggle);
        certificate._toggle=certificateToggle;
        certificateToggle.hidden=true;
        certificateToggle.addEventListener('click',()=>{
            certificate.hidden=false;certificateToggle.hidden=true;
            if(certificate.focus)certificate.focus();
        });
        const setMinimized=flag=>{
            certificate.classList.toggle('is-minimized',flag);
            certificate.setAttribute('aria-expanded',flag?'false':'true');
            min.textContent=flag?'＋':'−';
        };
        min.addEventListener('click',ev=>{
            if(ev.stopPropagation)ev.stopPropagation();
            setMinimized(!certificate.classList.contains('is-minimized'));
        });
        let moving=false,dx=0,dy=0;
        const header=certificate.querySelector('.rpc-certificate-head'),windowbar=certificate.querySelector('.rpc-certificate-windowbar'),dragTargets=[header,windowbar].filter(Boolean);
        const stop=ev=>{if(ev.stopPropagation)ev.stopPropagation();};
        const beginDrag=ev=>{
            if(ev.target===min||ev.target===certificate.querySelector('.rpc-certificate-close'))return;
            moving=true;
            const cr=certificate.getBoundingClientRect();
            dx=ev.clientX-cr.left;dy=ev.clientY-cr.top;
            certificate.classList.add('is-dragging');
            if(ev.currentTarget.setPointerCapture)ev.currentTarget.setPointerCapture(ev.pointerId);
            stop(ev);if(ev.preventDefault)ev.preventDefault();
        };
        const moveDrag=ev=>{
            if(!moving)return;
            const sr=stage.getBoundingClientRect(),cr=certificate.getBoundingClientRect();
            const left=Math.max(0,Math.min(sr.width-cr.width,ev.clientX-sr.left-dx));
            const top=Math.max(0,Math.min(sr.height-cr.height,ev.clientY-sr.top-dy));
            certificate.style.left=left+'px';certificate.style.top=top+'px';
            certificate.style.right='auto';certificate.style.bottom='auto';stop(ev);
        };
        const endDrag=()=>{moving=false;certificate.classList.remove('is-dragging');};
        dragTargets.forEach(target=>{target.addEventListener('pointerdown',beginDrag);target.addEventListener('pointermove',moveDrag);target.addEventListener('pointerup',endDrag);target.addEventListener('pointercancel',endDrag);});
        stage.addEventListener('click',ev=>{
            if(ev.target!==certificate&&ev.target!==certificateToggle&&!certificate.hidden){
                certificate.hidden=true;certificateToggle.hidden=false;
            }
        });
        document.addEventListener('keydown',ev=>{
            if(ev.key==='Escape'&&!certificate.hidden){
                certificate.hidden=true;certificateToggle.hidden=false;certificateToggle.focus();
            }
        });
    }
    stage.append(chart);panel.append(stage);
    const base={points,from,to};
    responseGraph(chart,points,{from,to,gap:Math.max(300,u.interval_seconds||300)*2.5,incidents:u.incidents||[],now,base,root});
    if(zoom){const selectedWindow=el('p',null,'rpc-zoom-caption');selectedWindow.append(el('strong',tr('Selected time frame')+': '),document.createTextNode(downtimeStamp(from)+' → '+downtimeStamp(to)));const clear=el('button',tr('Clear zoom'),'button rpc-clear-zoom');clear.type='button';clear.addEventListener('click',()=>{root._rpcZoom=null;render(root,root._rpcData);});selectedWindow.append(document.createTextNode(' '),clear);panel.append(selectedWindow);}
    const legend=el('div',null,'rpc-chart-legend rpc-rt-legend');for(const [label,cls]of [['Response time','rpc-key-line'],['Available','rpc-key-avail'],['Failed check','rpc-key-fail'],['Recorded incident','rpc-key-inc']])legend.append(el('span',tr(label),cls));panel.append(legend);
    const metrics=el('div',null,'rpc-inline-metrics');for(const [text,value]of [['Average',stats&&stats.average_ms],['Fastest',stats&&stats.minimum_ms],['Slowest',stats&&stats.maximum_ms],['95th percentile',stats&&stats.p95_ms]]){const n=el('span',tr(text)+': ');n.append(el('strong',ms(value)));metrics.append(n);}metrics.append(el('span',number(selected?selected.checks:((u.period_details&&u.period_details['24h']&&u.period_details['24h'].checks)||points.length))+' '+tr('checks')));panel.append(metrics);
    const report=el('section',null,'rpc-incidents');report.id='rpc-downtime-report';const reportHead=el('div',null,'rpc-report-head'),reportLink=el('a',tr('Downtime report'),'button');reportLink.href='#rpc-downtime-report';reportHead.append(el('h2',tr('Downtime report')),reportLink,el('span',day||tr('Last 30 days'),'rpc-muted'));report.append(reportHead);root.append(report);
    const cut=selected?from:now-30*86400,end=selected?Math.min(to,now):now,list=(u.incidents||[]).filter(i=>(i.end||now)>cut&&i.start<end);
    let downtime=0;for(const i of list)downtime+=Math.max(0,Math.min(end,i.end||now)-Math.max(cut,i.start));
    const count=el('p',null,'rpc-report-summary');count.append(document.createTextNode(tr('Incidents')+': '+number(list.length)+' · '+tr('Recorded downtime')+': '),el('strong',duration(downtime),'rpc-down-dur'));report.append(count);
    if(list.length){const latest=list.reduce((p,q)=>q.start>p.start?q:p),focus=el('div',null,'rpc-incident-focus');focus.append(el('p',tr('Latest incident')+': '+downtimeStamp(latest.start)+' · '+duration((latest.end||now)-latest.start),'rpc-zoom-caption'));report.append(focus);}
    if(list.length){const listBox=el('div',null,'rpc-incident-list');for(const i of list){const open=!i.end,b=el('button',null,'rpc-incident'+(open?' is-open':''));b.type='button';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-label',tr('Incident report')+': '+reason(i));const mark=el('span',null,'rpc-incident-mark');mark.setAttribute('aria-hidden','true');const main=el('span',null,'rpc-incident-main');main.append(el('span',reason(i),'rpc-incident-title'),el('span',downtimeStamp(i.start)+(i.end?' → '+downtimeStamp(i.end):''),'rpc-incident-when'));const meta=el('span',null,'rpc-incident-meta');meta.append(el('span',open?tr('Ongoing'):tr('Recovered'),'rpc-incident-state'),el('span',duration(i.duration_seconds===undefined?(i.end||now)-i.start:i.duration_seconds),'rpc-incident-dur'));b.append(mark,main,meta);b.addEventListener('click',()=>openReport(i,b,now,base,root));listBox.append(b);}report.append(listBox);}else report.append(el('p',tr('No recorded incidents in this period.'),'rpc-muted'));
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
    const c=el('section',null,'rpc-card rpc-rep-'+(r.available?r.status:'unknown'));root.append(c);
    if(view==='overview')cardHead(c,'Website Reputation','reputation','Open reputation');
    else c.append(el('h2',tr('Website Reputation')));
    const labels={clean:'No vendor warnings',infected:'Vendor warnings detected',suspicious:'Suspicious reputation',error:'Reputation check failed',unknown:'Unknown'};
    const repTone=!r.available?'neutral':r.status==='clean'?'good':r.status==='infected'?'danger':r.status==='suspicious'||r.status==='error'?'warning':'neutral';
    row(c,'Stored result',badge(r.available?tr(labels[r.status]||'Unknown'):tr('No result available'),repTone));
    row(c,'Last updated',stamp(r.checked_at));
    if(r.stale)c.append(el('p',tr('Reputation information is missing or older than 24 hours.'),'rpc-warning'));
    const metrics=el('div',null,'rpc-inline-metrics');
    for(const [label,key]of [['Malicious','malicious'],['Suspicious','suspicious'],['Undetected','undetected'],['Reporting engines','total']]){const n=el('span',tr(label)+': ');n.append(el('strong',r.available?number(r[key]||0):'–'));metrics.append(n);}c.append(metrics);
    if((r.total||0)>0){const bar=el('div',null,'rpc-reputation-bar');bar.setAttribute('role','img');bar.setAttribute('aria-label',tr('Reputation engine results'));for(const [key,cls]of [['malicious','danger'],['suspicious','warning'],['undetected','neutral']]){const value=Math.max(0,Number(r[key])||0),segment=el('span',null,'rpc-rep-'+cls);segment.style.flex=String(value);segment.title=tr(key==='malicious'?'Malicious':key==='suspicious'?'Suspicious':'Undetected')+': '+number(value);if(value)bar.append(segment);}c.append(bar);}
    const verdicts={malicious:'Malicious',suspicious:'Suspicious',phishing:'Phishing',malware:'Malware',flagged:'Flagged',not_currently_flagged:'Not currently flagged'};
    const flagged=(r.vendors||[]).filter(v=>v.flagged),others=(r.vendors||[]).filter(v=>!v.flagged);
    if(view!=='reputation'){
        if(flagged.length){
            const chips=el('div',null,'rpc-rep-flagged-chips');
            for(const v of flagged)chips.append(badge(v.name+' · '+tr(verdicts[v.verdict]||'Flagged'),['malicious','malware','phishing'].includes(v.verdict)?'danger':'warning'));
            c.append(chips);
        }
        return;
    }
    c.append(el('p',tr('Undetected means no detection was reported; it is not a guarantee that a website is safe.'),'rpc-note'));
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
const CLEANUP_LABELS={revisions:'Old revisions of posts and pages',autodrafts:'Old auto-drafts',trash_posts:'Posts in the Trash',comments_pending:'Pending comments',comments_spam:'Spam comments',comments_trash:'Comments in the Trash',pingbacks:'Pingbacks',trackbacks:'Trackbacks',orphan_postmeta:'Post meta without its post',orphan_commentmeta:'Comment meta without its comment',orphan_usermeta:'User meta without its user',orphan_termmeta:'Term meta without its term',orphan_relationships:'Orphaned taxonomy relationships',expired_transients:'Expired transients',dup_postmeta:'Duplicate post meta',dup_commentmeta:'Duplicate comment meta',dup_usermeta:'Duplicate user meta',dup_termmeta:'Duplicate term meta',oembed:'oEmbed caches',cleanable_revisions:'Cleanable: revisions, drafts & trash',cleanable_comments:'Cleanable comments & pings',cleanable:'Cleanable metadata & caches'};
function bytes(n){n=Number(n)||0;if(n<1024)return number(n)+' B';const u=['KB','MB','GB'];let i=-1;do{n/=1024;i++;}while(n>=1024&&i<u.length-1);return number(Math.round(n*10)/10)+' '+u[i];}
function dbTile(label,value,cls){const t=el('div',null,'rpc-db-tile '+(cls||''));t.append(el('span',tr(label)),el('strong',value));return t;}
const DB_STORAGE=[['pages','Pages','#257de0'],['posts','Posts','#f47230'],['comments_online','Comments online','#f2a600'],['comments_offline','Comments offline','#ee7fac'],['cleanable_comments','Cleanable comments & pings','#ee7fac','hatch'],['settings','Settings & metadata','#008a17'],['cleanable','Cleanable metadata & caches','#008a17','hatch'],['plugins','Plugin data','#6a4ce2'],['logs','Logs & statistics','#ec4647'],['other','Other data','#9c9c9c'],['cleanable_revisions','Cleanable: revisions, drafts & trash','#9c9c9c','hatch']];
function cleanupOptions(d,analysis){
    if(Array.isArray(d.options))return d.options;
    const storage=analysis&&analysis.storage_breakdown&&typeof analysis.storage_breakdown==='object'?analysis.storage_breakdown:{};
    return [['cleanable_revisions','Cleanable: revisions, drafts & trash',storage.cleanable_revisions],['cleanable_comments','Cleanable comments & pings',storage.cleanable_comments],['cleanable','Cleanable metadata & caches',storage.cleanable]].map(([id,label,value])=>({id,label,available:Number(value)>0,selected:false,count:null,bytes:Number(value)||0}));
}
function storageParts(d){
    const values=d&&d.storage_breakdown&&typeof d.storage_breakdown==='object'?d.storage_breakdown:null;
    if(!values)return null;
    return DB_STORAGE.map(([key,label,color,style])=>{
        let n=Number(values[key])||0;
        if(key==='comments_online'&&!Object.prototype.hasOwnProperty.call(values,key))n=Number(values.comments)||0;
        return {key,label,color,style,n};
    }).filter(p=>p.n>0);
}
function storagePercent(value,total){const p=total?value/total*100:0;return p>0&&p<1?'<1%':p.toLocaleString(cfg.locale||undefined,{minimumFractionDigits:3,maximumFractionDigits:3})+'%';}
function storageChart(d){
    const parts=storageParts(d),svg=mk('svg',{viewBox:'-48 -6 216 132',class:'rpc-storage-chart',role:'img','aria-label':tr('How the data is stored')});
    if(!parts||!parts.length){svg.append(mk('text',{x:280,y:150,'text-anchor':'middle',class:'rpc-storage-empty'},tr('No storage breakdown is available in the current customer API response.')));return svg;}
    const total=Number(d.storage_breakdown.total_bytes)||parts.reduce((sum,p)=>sum+p.n,0),cx=60,cy=60,r=44,circumference=2*Math.PI*r,gap=.9;
    const order=['pages','posts','comments_online','comments_offline','settings','plugins','logs','other','cleanable_revisions','cleanable_comments','cleanable'];
    const ordered=order.map(key=>parts.find(p=>p.key===key)).filter(Boolean),defs=mk('defs');
    for(const p of ordered.filter(p=>p.style==='hatch')){const id='rpc-hatch-'+p.key+'-'+(++svgSeq),pattern=mk('pattern',{id,width:3,height:3,patternUnits:'userSpaceOnUse',patternTransform:'rotate(45)'});pattern.append(mk('rect',{width:3,height:3,fill:'#fff'}),mk('rect',{width:1.6,height:3,fill:p.color}));defs.append(pattern);p.stroke='url(#'+id+')';}
    if(ordered.some(p=>p.style==='hatch'))svg.append(defs);
    let start=0;const callouts=[];
    for(const p of ordered){
        const share=p.n/total,len=Math.max(.6,share*circumference-(ordered.length>1?gap:0)),mid=(start+share/2)*Math.PI*2-Math.PI/2,rotation=start*360-90;
        const segment=mk('circle',{cx,cy,r,fill:'none',stroke:p.stroke||p.color,'stroke-width':24,class:'rpc-storage-segment','data-key':p.key,'data-base-transform':'rotate('+rotation.toFixed(3)+' 60 60)','data-shift-x':fx(4/1.7*Math.cos(mid)),'data-shift-y':fx(4/1.7*Math.sin(mid)),'stroke-dasharray':len.toFixed(2)+' '+circumference.toFixed(2),transform:'rotate('+rotation.toFixed(3)+' 60 60)'});
        segment.append(mk('title',{},tr(p.label)+': '+bytes(p.n)+' ('+storagePercent(p.n,total)+')'));svg.append(segment);
        if(share>=.06)callouts.push({key:p.key,share,mid,color:p.color});
        start+=share;
    }
    const short={pages:'Pages',posts:'Posts',comments_online:'Comments',comments_offline:'Comments',settings:'Settings',plugins:'Plugins',logs:'Logs',other:'Other',cleanable_revisions:'Cleanable',cleanable_comments:'Cleanable',cleanable:'Cleanable'};
    for(const side of [1,-1]){
        const list=callouts.slice().sort((a,b)=>b.share-a.share).slice(0,8).filter(c=>(Math.cos(c.mid)>=0?1:-1)===side).map(c=>Object.assign({},c,{y:cy+62*Math.sin(c.mid)})).sort((a,b)=>a.y-b.y);
        for(let i=1;i<list.length;i++)if(list[i].y-list[i-1].y<10)list[i].y=list[i-1].y+10;
        for(const c of list){
            const x0=cx+56*Math.cos(c.mid),y0=cy+56*Math.sin(c.mid),x1=cx+62*Math.cos(c.mid),x2=side>0?124:-4;
            const label=mk('g',{'class':'rpc-storage-label','data-key':c.key});label.append(mk('polyline',{points:fx(x0)+','+fx(y0)+' '+fx(x1)+','+fx(c.y)+' '+x2+','+fx(c.y),fill:'none',stroke:c.color,'stroke-width':.8}),mk('circle',{cx:fx(x0),cy:fx(y0),r:1.3,fill:c.color}));
            const text=mk('text',{x:side>0?x2+2:x2-2,y:fx(c.y+2.4),'text-anchor':side>0?'start':'end','class':'rpc-storage-callout'},tr(short[c.key]||c.key)+' ');text.append(mk('tspan',{},storagePercent(ordered.find(p=>p.key===c.key).n,total)));label.append(text);svg.append(label);
        }
    }
    svg.append(mk('text',{x:cx,y:61,'text-anchor':'middle',class:'rpc-storage-total'},bytes(total)),mk('text',{x:cx,y:72,'text-anchor':'middle',class:'rpc-storage-total-label'},tr('total')));
    return svg;
}
function cleanupPrediction(d,analysis){
    const options=cleanupOptions(d,analysis).filter(o=>o&&o.available&&Number(o.bytes)>0),box=el('div',null,'rpc-cleanup-prediction');
    box.append(el('h3',tr('Cleanup prediction')));
    const summary=analysis.cleanup&&typeof analysis.cleanup==='object'?analysis.cleanup:null,total=Number(summary?.bytes)||options.reduce((sum,o)=>sum+Number(o.bytes||0),0),percent=summary?.percent===undefined?null:Number(summary.percent);
    if(total)box.append(el('p',tr('Potentially reclaimable')+': '+bytes(total)+(percent===null?'':' · '+number(percent)+'% '+tr('of database size')),'rpc-cleanup-summary'));
    const databaseTotal=Number(analysis.storage_breakdown&&analysis.storage_breakdown.total_bytes)||Number(d.storage_breakdown&&d.storage_breakdown.total_bytes)||0;
    if(total&&databaseTotal){
        const ring=el('div',null,'rpc-cleanup-ring-wrap'),svg=mk('svg',{viewBox:'0 0 180 180',class:'rpc-cleanup-ring',role:'img','aria-label':tr('Potentially reclaimable')});
        const radius=58,circumference=2*Math.PI*radius,share=Math.max(0,Math.min(1,total/databaseTotal)),visible=Math.max(1.8,share*circumference);
        svg.append(mk('circle',{cx:90,cy:90,r:radius,fill:'none','stroke-width':20,class:'rpc-cleanup-ring-track'}),mk('circle',{cx:90,cy:90,r:radius,fill:'none','stroke-width':20,class:'rpc-cleanup-ring-value','stroke-dasharray':visible.toFixed(2)+' '+circumference.toFixed(2),transform:'rotate(-90 90 90)'}),mk('text',{x:90,y:87,'text-anchor':'middle',class:'rpc-cleanup-ring-total'},bytes(total)),mk('text',{x:90,y:108,'text-anchor':'middle',class:'rpc-cleanup-ring-percent'},(percent===null?share*100:percent<1?0:percent)+'%'),mk('text',{x:90,y:126,'text-anchor':'middle',class:'rpc-cleanup-ring-label'},tr('reclaimable')));
        ring.append(svg,el('span',tr('of database size')+': '+bytes(databaseTotal),'rpc-cleanup-ring-note'));box.append(ring);
    }
    if(!options.length){if(!total)box.append(el('p',tr('No cleanup prediction is available in the current customer API response.'),'rpc-note'));return box;}
    const max=Math.max(1,...options.map(o=>Number(o.bytes)||0)),svg=mk('svg',{viewBox:'0 0 760 '+Math.max(112,options.length*48+40),class:'rpc-cleanup-chart',role:'img','aria-label':tr('Predicted database cleanup')});
    options.forEach((o,i)=>{const y=26+i*48,value=Number(o.bytes)||0,label=tr(CLEANUP_LABELS[o.id]||o.id),share=total?value/total*100:0,bar=Math.max(4,300*value/max);svg.append(mk('text',{x:4,y:y+15,class:'rpc-cleanup-label'},label),mk('rect',{x:270,y,width:300,height:20,rx:5,class:'rpc-cleanup-track'}),mk('rect',{x:270,y,width:bar,height:20,rx:5,class:'rpc-cleanup-bar'}),mk('text',{x:585,y:y+15,class:'rpc-cleanup-value'},bytes(value)),mk('text',{x:700,y:y+15,class:'rpc-cleanup-percent','text-anchor':'end'},(share<1?'<1':number(share))+'%'));});
    box.append(svg);
    const tiles=el('div',null,'rpc-cleanup-tiles'),tileColors=['is-green','is-blue','is-orange','is-purple'];
    options.forEach((o,i)=>{const value=Number(o.bytes)||0,tile=el('div',null,'rpc-cleanup-tile '+tileColors[i%tileColors.length]);tile.append(el('span',tr(CLEANUP_LABELS[o.id]||o.id),'rpc-cleanup-tile-label'),el('strong',bytes(value),'rpc-cleanup-tile-value'),el('small',(total?number(value/total*100):0)+'% '+tr('of cleanup total'),'rpc-cleanup-tile-percent'));tiles.append(tile);});
    box.append(tiles);
    return box;
}
function databaseAnalysis(d,title='Database analysis'){
    return storageChart(d);
}
function databaseInfoFacts(d,analysis){
    const box=el('div',null,'rpc-db-info-facts');
    row(box,'Application','WordPress');
    const state=analysis.status||(!d.available?'unknown':d.scan_completed?'approved':'review');
    row(box,'Scan status',tr({approved:'Approved',review:'Needs review',clean:'Approved',unknown:'Unknown'}[state]||'Unknown'));
    const total=Number(d.storage_breakdown&&d.storage_breakdown.total_bytes)||0;
    if(total)row(box,'Database size',bytes(total));
    if(Number.isFinite(Number(analysis.rows_scanned)))row(box,'Rows scanned',number(analysis.rows_scanned));
    const checked=analysis.rows_checked&&typeof analysis.rows_checked==='object'?analysis.rows_checked:null;
    if(checked){
        const summary=Object.entries(checked).filter(([key,value])=>['options','posts','postmeta','comments'].includes(key)&&Number.isFinite(Number(value))).map(([key,value])=>key+': '+number(value)).join(' · ');
        if(summary)row(box,'Database rows checked',summary);
    }
    return box;
}
function databaseStorageLegend(d){
    const parts=storageParts(d);
    if(!parts)return el('p',tr('No storage breakdown is available in the current customer API response.'),'rpc-note');
    const total=Number(d.storage_breakdown.total_bytes)||parts.reduce((sum,p)=>sum+p.n,0),list=el('div',null,'rpc-db-storage-list');
    for(const p of parts){const item=el('div',null,'rpc-db-storage-item');item.dataset.storageKey=p.key;const sw=el('i');sw.style.background=p.style==='hatch'?'repeating-linear-gradient(135deg, '+p.color+' 0 2px, #fff 2px 4px)':p.color;item.append(sw,el('span',tr(p.label),'rpc-db-storage-name'),el('span',bytes(p.n),'rpc-db-storage-size'),el('strong',storagePercent(p.n,total)));list.append(item);}
    return list.children.length?list:el('p',tr('No storage breakdown is available in the current customer API response.'),'rpc-note');
}
function bindStorageInteraction(chart,list){
    if(!chart||!list)return;
    const segments=[...chart.querySelectorAll('.rpc-storage-segment')],labels=[...chart.querySelectorAll('.rpc-storage-label')],items=[...list.querySelectorAll('[data-storage-key]')],setActive=key=>{
        segments.forEach(segment=>{const active=segment.dataset.key===key;segment.classList.toggle('is-active',active);segment.classList.toggle('is-dimmed',!!key&&!active);segment.setAttribute('transform',active?'translate('+segment.dataset.shiftX+' '+segment.dataset.shiftY+') '+segment.dataset.baseTransform:segment.dataset.baseTransform);segment.setAttribute('stroke-width',active?'27':'24');});
        labels.forEach(label=>label.classList.toggle('is-active',label.dataset.key===key));
        items.forEach(item=>item.classList.toggle('is-active',item.dataset.storageKey===key));
    };
    [...segments,...labels,...items].forEach(node=>{node.addEventListener('mouseenter',()=>setActive(node.dataset.key||node.dataset.storageKey));node.addEventListener('mouseleave',()=>setActive(''));});
}
function databaseMetricTiles(box,items){const tiles=el('div',null,'rpc-db-tiles');for(const [label,value,cls]of items)tiles.append(dbTile(label,value,cls));box.append(tiles);}
function databasePage(root,d,permissions){
    const analysis=d.analysis&&typeof d.analysis==='object'?d.analysis:d;
    const storageData=analysis.storage_breakdown&&typeof analysis.storage_breakdown==='object'?Object.assign({},d,{storage_breakdown:analysis.storage_breakdown}):d;
    const masonry=el('div',null,'rpc-db-masonry');root.append(masonry);
    const info=card(masonry,'Database information');
    info.append(databaseInfoFacts(d,analysis));
    if(storageData.storage_breakdown)info.append(el('p',tr('Storage categories are estimates from the stored database analysis.'),'rpc-note'));
    else info.append(el('p',tr('No database information is available in the current customer API response.'),'rpc-note'));
    const storage=card(masonry,'How the data is stored'),storageChartNode=databaseAnalysis(storageData,'Storage breakdown'),storageLegend=databaseStorageLegend(storageData),storageIn=el('div',null,'rpc-storage-in');
    storageIn.append(storageChartNode,storageLegend);storage.append(el('h3',tr('Storage breakdown')),storageIn);
    bindStorageInteraction(storageChartNode,storageLegend);
    if(storageData.storage_breakdown)storage.append(el('p',tr('Storage categories are estimates from the stored database analysis.'),'rpc-note'));
    const c=card(masonry,'Database scan');
    c.append(el('p',tr('RootPatrol scanned this website. This page does not run a scan.'),'rpc-note'));
    const state=analysis.status||(!d.available?'unknown':d.scan_completed?'approved':'review');
    const states={approved:'Approved',review:'Needs review',clean:'Approved',unknown:'Unknown'};
    row(c,'Scan status',tr(states[state]||'Unknown'));
    row(c,'Last checked',stamp(d.checked_at));
    const found=d.findings&&typeof d.findings==='object'?d.findings:{},hasCounts=!!(d.findings&&typeof d.findings==='object');
    databaseMetricTiles(c,[['High',hasCounts?number(found.high||0):'–','is-high'],['Medium',hasCounts?number(found.medium||0):'–','is-medium'],['Low',hasCounts?number(found.low||0):'–','is-low']]);
    const signals=analysis.signals&&typeof analysis.signals==='object'?analysis.signals:null;
    if(signals)databaseMetricTiles(c,[['Keywords',number(signals.keywords||0),''],['Scripts',number(signals.scripts||0),''],['Links to review',number(signals.links_review||0),''],['Phishing signals',number(signals.phishing_signals||0),'']]);
    const checked=analysis.rows_checked&&typeof analysis.rows_checked==='object'?analysis.rows_checked:null;
    if(checked){const summary=Object.entries(checked).filter(([key,value])=>['options','posts','postmeta','comments'].includes(key)&&Number.isFinite(Number(value))).map(([key,value])=>key+': '+number(value)).join(' · ');if(summary)row(c,'Database rows checked',summary);}
    if(Number.isFinite(Number(analysis.duration_ms)))row(c,'Scan duration',number(analysis.duration_ms)+' ms');
    const cleanup=card(masonry,'Database cleanup');
    cleanup.append(cleanupPrediction(d,analysis));
    const settings=el('details',null,'rpc-cleanup-settings');settings.append(el('summary',tr('Cleanup settings')));
    const form=el('form',null,'rpc-cleanup');form.addEventListener('submit',ev=>ev.preventDefault());
    form.append(el('p',tr('Database cleanup is the only action this page can run. It runs through WordPress. This page does not scan the website.'),'rpc-note'));
    form.append(el('p',tr('These choices are the cleanup selection stored by RootPatrol.'),'rpc-note'));
    const allowed=!!(permissions&&permissions.cleanup);
    const byId=Object.fromEntries(cleanupOptions(d,analysis).map(o=>[o.id,o]));
    const cleanupSummary=analysis.cleanup&&typeof analysis.cleanup==='object'?analysis.cleanup:null;
    if(cleanupSummary){
        const total=Number(cleanupSummary.bytes)||0,percent=cleanupSummary.percent===undefined?'–':number(cleanupSummary.percent)+'%';
        form.append(el('p',tr('Estimated cleanup')+': '+bytes(total)+' · '+percent,'rpc-cleanup-summary'));
    }
    if(!Array.isArray(d.options)){
        const fs=el('fieldset');fs.append(el('legend',tr('Stored cleanup totals')));
        for(const o of cleanupOptions(d,analysis))fs.append(el('p',tr(o.label)+' · '+bytes(o.bytes),'rpc-cleanup-total'));
        form.append(fs);
    }else for(const [title,ids] of CLEANUP_GROUPS){const fs=el('fieldset');fs.append(el('legend',tr(title)));
        for(const id of ids){const o=byId[id]||{available:false,selected:false,count:null,bytes:0},label=el('label');const box=el('input');box.type='checkbox';box.name='cleanup';box.value=id;box.checked=!!(o.available&&o.selected);box.disabled=!allowed||!o.available;const count=o.count===null||o.count===undefined?tr('Unknown'):number(o.count);label.append(box,document.createTextNode(' '+tr(CLEANUP_LABELS[id]||id)+' · '+count+' · '+bytes(o.bytes)));fs.append(label);}form.append(fs);}
    const go=el('button',tr('Clean up'),'button rpc-cleanup-go');go.type='button';
    const note=el('p','','rpc-cleanup-note');note.hidden=true;
    go.addEventListener('click',()=>{note.hidden=false;note.textContent=tr('Your hosting provider has not enabled database cleanup for this website.');});
    form.append(go,note);settings.append(form);cleanup.append(settings);
}
function wordpressScan(root,w,title='WordPress scan'){
    const c=card(root,title);
    c.append(el('p',tr(w.available?'RootPatrol compared the WordPress core files. This page does not scan them.':'No stored WordPress scan is available. This page does not scan the website.'),'rpc-note'));
    row(c,'Core file changes',w.available?w.changed:null);row(c,'Missing core files',w.available?w.missing:null);row(c,'Last checked',stamp(w.checked_at));
    const states={changed:'Changed',missing:'Missing',unavailable:'Unknown',unknown:'Unknown'};
    if((w.files||[]).length)table(c,['File','Status'],w.files.map(f=>[f.file,tr(states[f.state]||'Unknown')]));
    else if(w.available)c.append(el('p',tr('No changed or missing core files in the stored WordPress scan.'),'rpc-muted'));
}
function wpLogo(){
    const svg=mk('svg',{viewBox:'0 0 24 24',class:'rpc-wp-logo','aria-hidden':'true'});
    svg.append(mk('circle',{cx:12,cy:12,r:11,class:'rpc-wp-logo-bg'}),mk('path',{d:'M5.2 7.1c.7 0 1.2.4 1.5 1.2l2.2 6.2 1.5-4.5-1-2.7c-.3-.8-.8-1.2-1.5-1.2V5.3h5.2v.8c-.7 0-1.1.3-1.1.8 0 .2.1.5.2.8l1.5 4.1 1.4-4.2c.1-.3.2-.6.2-.8 0-.5-.4-.7-1.1-.7v-.8h3.8v.8c-.7.1-1.2.6-1.5 1.4l-2.8 8.4h-1.2l-2-5.5-1.9 5.5H7.3L4.1 7.1H5.2z',class:'rpc-wp-logo-mark'}));
    return svg;
}
function wpSectionIcon(type){
    const svg=mk('svg',{viewBox:'0 0 32 32',class:'rpc-wp-section-icon','aria-hidden':'true'});
    const paths={
        checksum:'M8 5h16v22H8z M11 10h10 M11 15h10 M11 20h6',
        security:'M16 4l10 4v7c0 6-4 10-10 13C10 25 6 21 6 15V8l10-4z M11 16l3 3 7-8',
        startup:'M7 6h18v20H7z M11 10h10 M11 15h7 M4 10v16h18',
        core:'M16 4l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z'
    };
    for(const d of (paths[type]||paths.core).split(' M'))svg.append(mk('path',{d:(d[0]==='M'?d:'M'+d),class:'rpc-wp-section-icon-path'}));
    return svg;
}
function wordpressReviewItem(box,icon,title,detail,badge,tone){
    const item=el('div',null,'rpc-wp-review-item'),mark=el('span',null,'rpc-wp-review-icon'),body=el('div',null,'rpc-wp-review-body');
    if(typeof icon==='string'&&['checksum','security','startup','core'].includes(icon))mark.append(wpSectionIcon(icon));else mark.textContent=icon;
    item.setAttribute('role','button');item.tabIndex=0;item.setAttribute('aria-expanded','false');item.dataset.wpDetail=title;
    body.append(el('strong',tr(title)),el('span',tr(detail),'rpc-wp-review-detail'));
    const right=el('div',null,'rpc-wp-review-right'),status=el('span',badge,'rpc-wp-review-badge '+(tone||''));
    right.append(status,el('span','›','rpc-wp-review-arrow'));item.append(mark,body,right);box.append(item);
    const toggle=()=>{const detailBox=box._rpcWpDetailMap&&box._rpcWpDetailMap[title];if(!detailBox)return;detailBox.open=!detailBox.open;item.setAttribute('aria-expanded',detailBox.open?'true':'false');item.classList.toggle('is-open',detailBox.open);};
    item.addEventListener('click',toggle);item.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();toggle();}});
    return item;
}
function wpList(value,...keys){
    for(const key of keys)if(Array.isArray(value&&value[key]))return value[key].filter(item=>item&&typeof item==='object');
    return [];
}
function wpText(item,...keys){
    for(const key of keys)if(item&&item[key]!==undefined&&item[key]!==null&&String(item[key])!=='')return String(item[key]);
    return tr('Unknown');
}
function wpStatusBadge(value){
    const raw=String(value||'').toLowerCase(),labels={match:'Match',clean:'Clean',passed:'Passed',enabled:'Enabled',approved:'Approved',changed:'Changed',missing:'Missing',review:'Review',disabled:'Disabled',unknown:'Unknown'};
    const tone=['match','clean','passed','enabled','approved'].includes(raw)?'good':['changed','missing','review','disabled'].includes(raw)?'warning':'neutral';
    return badge(tr(labels[raw]||value||tr('Unknown')),tone);
}
function wordpressReviewDetails(box,w){
    let count=0;
    const detailBox=(title)=>{count++;const detail=el('details',null,'rpc-wp-detail');detail.dataset.wpDetail=title;detail.append(el('summary',tr(title)));const map=(box._rpcWpDetailMap||(box._rpcWpDetailMap={}));map[title]=detail;const aliases={'Plugin checksum findings':'WordPress.org plugin checksums','Security measure findings':'Security measures','Startup and uploads findings':'WordPress startup and uploads check','Core integrity findings':'WordPress core integrity'};if(aliases[title])map[aliases[title]]=detail;return detail;};
    const checks=w.plugin_checksums&&typeof w.plugin_checksums==='object'?w.plugin_checksums:{};
    const plugins=wpList(checks,'items','plugins').concat(wpList(w,'plugin_checksums'));
    if(plugins.length){
        const detail=detailBox('Plugin checksum findings');
        table(detail,['Plugin','Version','Status'],plugins.map(item=>[wpText(item,'plugin','name','slug'),wpText(item,'version','installed_version'),wpStatusBadge(wpText(item,'status','result','match'))]));
        box.append(detail);
    }
    const security=w.security_measures&&typeof w.security_measures==='object'?w.security_measures:{};
    let measures=wpList(security,'items','measures').concat(wpList(w,'security_measures'));
    if(!measures.length&&security.measures&&typeof security.measures==='object'&&!Array.isArray(security.measures))measures=Object.entries(security.measures).map(([name,value])=>({name,enabled:value}));
    if(measures.length){
        const detail=detailBox('Security measure findings');
        table(detail,['Measure','Status','Details'],measures.map(item=>[wpText(item,'name','label','id'),wpStatusBadge(item.enabled===true?'enabled':item.enabled===false?'disabled':wpText(item,'status','result')),wpText(item,'reason','description','details')]));
        box.append(detail);
    }
    const startupSource=Array.isArray(w.startup_uploads)?{items:w.startup_uploads}:w.startup_uploads&&typeof w.startup_uploads==='object'?w.startup_uploads:w;
    const startup=wpList(startupSource,'items','results').concat(wpList(w,'startup_items','startup_results'));
    if(startup.length){
        const detail=detailBox('Startup and uploads findings');
        table(detail,['Type','Location','Status','Details'],startup.map(item=>[wpText(item,'type','kind'),pathNode(wpText(item,'path','name','location')),wpStatusBadge(wpText(item,'status','result')),wpText(item,'reason','description','details')]));
        box.append(detail);
    }
    const files=wpList(w,'files','core_files');
    if(files.length){
        const detail=detailBox('Core integrity findings');
        table(detail,['File','Status'],files.map(item=>[pathNode(wpText(item,'file','path','name')),wpStatusBadge(wpText(item,'status','state','result'))]));
        box.append(detail);
    }
    const map=box._rpcWpDetailMap||{};
    box.querySelectorAll('.rpc-wp-review-item').forEach(item=>{const has=!!map[item.dataset.wpDetail];item.classList.toggle('has-detail',has);if(!has){item.setAttribute('aria-disabled','true');}});
    return count;
}
function wordpressReview(root,w){
    const c=card(root,'WordPress file review');c.classList.add('rpc-wp-review');
    const heading=el('div',null,'rpc-wp-review-heading'),headingCopy=el('div',null,'rpc-wp-review-heading-copy');headingCopy.append(el('strong','WordPress','rpc-wp-review-brand'),el('span',tr('RootPatrol WordPress review'),'rpc-wp-review-subtitle'));heading.append(wpLogo(),headingCopy);
    const meta=el('div',null,'rpc-wp-review-meta');
    meta.append(badge(w.available?tr('Core scan available'):tr('Awaiting API details'),w.available?'good':'neutral'));
    meta.append(el('span',tr('Last checked')+': '+(w.checked_at?stamp(w.checked_at):tr('Not in response')),'rpc-muted'));
    heading.append(meta);c.append(heading);
    const checks=w.plugin_checksums&&typeof w.plugin_checksums==='object'?w.plugin_checksums:{};
    const matched=Number.isFinite(Number(checks.matched))?Number(checks.matched):Number.isFinite(Number(w.plugins_matched))?Number(w.plugins_matched):null;
    const total=Number.isFinite(Number(checks.total))?Number(checks.total):Number.isFinite(Number(w.plugins_checked))?Number(w.plugins_checked):null;
    const security=w.security_measures&&typeof w.security_measures==='object'?w.security_measures:{};
    const enabled=Number.isFinite(Number(security.enabled))?Number(security.enabled):null,totalSecurity=Number.isFinite(Number(security.total))?Number(security.total):null;
    const changed=Number(w.changed)||0,missing=Number(w.missing)||0;
    const startupSource=Array.isArray(w.startup_uploads)?{items:w.startup_uploads}:w.startup_uploads&&typeof w.startup_uploads==='object'?w.startup_uploads:null;
    const startupItems=wpList(startupSource||w,'items','results').concat(wpList(w,'startup_items','startup_results'));
    const startup=w.startup_uploads_status||w.startup_status||(startupSource&&startupSource.status)||(startupItems.length?'review':'');
    const coreFiles=wpList(w,'files','core_files');
    const coreKnown=!!(w.available||coreFiles.length);
    const kpis=el('div',null,'rpc-wp-kpis');
    const addKpi=(label,val,tone)=>{const tile=el('div',null,'rpc-wp-kpi is-'+(tone||'neutral'));tile.append(el('span',tr(label)),el('strong',val));kpis.append(tile);};
    addKpi('WordPress core integrity',!coreKnown?tr('Unavailable'):(changed||missing)?number(changed)+' '+tr('Changed')+' · '+number(missing)+' '+tr('Missing'):tr('Matches official release'),!coreKnown?'neutral':(changed||missing)?'warning':'good');
    addKpi('WordPress.org plugin checksums',matched===null?tr('Unavailable'):total===null?number(matched):number(matched)+' / '+number(total),matched===null?'neutral':matched===total?'good':'warning');
    addKpi('Security measures',enabled===null?tr('Unavailable'):totalSecurity===null?number(enabled):number(enabled)+' / '+number(totalSecurity),enabled===null?'neutral':enabled===totalSecurity?'good':'warning');
    addKpi('WordPress startup and uploads check',startup?tr(startup):startupItems.length?number(startupItems.length)+' '+tr('findings'):tr('Unavailable'),startup==='clean'||startup==='passed'?'good':startup?'warning':'neutral');
    c.append(kpis);
    const checksumDetail=matched===null?'No stored checksum result is available.':total===null?matched+' '+tr('match official releases'):matched+' / '+total+' '+tr('match official releases')+' · '+tr('View results per plugin →');
    const checksumBadge=matched===null?tr('Unavailable'):total===null?number(matched)+' '+tr('Match'):number(matched)+' / '+number(total);
    wordpressReviewItem(c,'checksum','WordPress.org plugin checksums',checksumDetail,checksumBadge,matched===null?'is-unknown':matched===total?'is-good':'is-warning');
    const securityDetail=enabled===null?'No stored security-measure result is available.':totalSecurity===null?enabled+' '+tr('enabled'):enabled+' / '+number(totalSecurity)+' '+tr('enabled');
    const securityBadge=enabled===null?tr('Unavailable'):totalSecurity===null?number(enabled)+' '+tr('Enabled'):number(enabled)+' / '+number(totalSecurity);
    wordpressReviewItem(c,'security','Security measures',securityDetail,securityBadge,enabled===null?'is-unknown':enabled===totalSecurity?'is-good':'is-warning');
    const startupDetail=startup?tr(startup):startupItems.length?number(startupItems.length)+' '+tr('findings'):tr('No stored startup and uploads result is available.');
    wordpressReviewItem(c,'startup','WordPress startup and uploads check',startupDetail,startup?tr(startup):tr('Unavailable'),startup==='clean'||startup==='passed'?'is-good':startup?'is-warning':'is-unknown');
    const coreDetail=!coreKnown?'No stored WordPress scan is available.':changed||missing?number(changed)+' '+tr('Changed')+' · '+number(missing)+' '+tr('Missing'):tr('Matches official release');
    const coreBadge=!coreKnown?tr('Unavailable'):changed||missing?tr('Review'):tr('Matches official release');
    wordpressReviewItem(c,'core','WordPress core integrity',coreDetail,coreBadge,!coreKnown?'is-unknown':changed||missing?'is-warning':'is-good');
    const detailCount=wordpressReviewDetails(c,w);
    if(!detailCount){
        const info=el('div',null,'rpc-wp-coverage-note');
        info.append(el('strong',tr('Waiting for WordPress detail projection in the customer API')),el('p',tr('Detailed plugin checksums, security measures, startup/uploads checks and core file diffs are not yet included in the current schema-1 customer API response. Once the hosting API projection is enabled, clicking any row above will expand the full findings here.')));
        c.append(info);
    }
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
function malTile(label,value,hot){const key=String(label).toLowerCase().replace(/\s+/g,'-');const t=el('div',null,'rpc-mal-tile rpc-mal-tile-'+key+(hot?' is-hot':''));t.append(el('span',tr(label)),el('strong',value));return t;}
function malBoard(m,compact,showHeading=true){
    const sec=el('section',null,'rpc-mal-board'+(compact?' is-compact':'')),head=el('div',null,'rpc-mal-head');
    if(showHeading){
        head.append(el('h2',tr('Malware Scanner')));
        if(compact&&pageUrl('malware')!=='#'){const a=el('a',tr('Open malware scanner'),'button rpc-mal-link');a.href=pageUrl('malware');head.append(a);}
        sec.append(head);
    }
    const scanners=orderScanners(m&&m.scanners);
    if(!m||!m.available||!scanners.length){sec.append(el('p',tr('No stored scan result is available.'),'rpc-note'));return sec;}
    const listed=scanners.filter(hasFindings),findings=listed.flatMap(findingList),open=findings.filter(f=>f.status==='open');
    const sev=tally(open,'severity',SEV_KEYS),st=tally(findings,'status',ST_KEYS);
    const totalFiles=scanners.reduce((sum,r)=>sum+(Number.isFinite(Number(r.files))?Number(r.files):0),0);
    const totalInfected=scanners.reduce((sum,r)=>sum+(Number.isFinite(Number(r.infected))?Number(r.infected):0),0);
    const latestFinished=Math.max(0,...scanners.map(r=>Number(r.finished)||0));
    const tiles=el('div',null,'rpc-mal-tiles');
    tiles.append(malTile('Open findings',listed.length?number(open.length):number(totalInfected),open.length>0||totalInfected>0));
    tiles.append(malTile('High',listed.length?number(sev.high):tr('Not available'),sev.high>0));
    tiles.append(malTile('Quarantined',listed.length?number(st.quarantined):tr('Not available'),false));
    tiles.append(malTile('Scanners completed',scanners.filter(r=>r.status==='done').length+' / '+scanners.length,false));
    sec.append(tiles);
    const strip=el('div',null,'rpc-mal-strip');
    strip.append(badge(tr('Files scanned')+': '+number(totalFiles),'neutral'));
    for(const r of scanners){
        const name=SCANNER_NAMES[r.scanner]||r.scanner||tr('Unknown'),listCount=hasFindings(r)?findingList(r).length:null,count=listCount!==null?listCount:(Number.isFinite(Number(r.infected))?Number(r.infected):null);
        const tone=r.status==='error'?'danger':count>0?'warning':r.status==='done'?'good':'neutral';
        const item=el(compact?'a':'span',null,'rpc-mal-scanner-pill is-'+tone);
        if(compact)item.href=pageUrl('malware');
        item.append(el('strong',tr(name)),el('span',count===null?tr(SCAN_STATUS[r.status]||'Unknown'):count===0?tr('Clean')+' · '+number(r.files||0)+' '+tr('files'):number(count)+' '+tr(count===1?'finding':'findings')));
        strip.append(item);
    }
    if(latestFinished)strip.append(el('span',tr('Last scan')+': '+stamp(latestFinished),'rpc-muted'));
    sec.append(strip);
    const missing=scanners.length-listed.length;
    if(missing)sec.append(el('p',number(missing)+' '+tr(missing===1?'scan has no file list':'scans have no file list'),'rpc-note'));
    if(compact)return sec;
    if(listed.length){
        const grid=el('div',null,'rpc-mal-grid'),sevBox=el('div',null,'rpc-mal-chart'),stBox=el('div',null,'rpc-mal-chart');
        sevBox.append(el('h3',tr('By severity')),donut(SEV_KEYS.map(k=>({n:sev[k],color:SEV_COLOR[k]})),number(open.length),tr('Open findings')),malLegend(SEV_KEYS.map(k=>({n:sev[k],label:SEVERITY[k],color:SEV_COLOR[k]}))));
        if(!open.length)sevBox.append(el('p',tr('No open findings'),'rpc-muted'));
        stBox.append(el('h3',tr('By status')),barChart([{label:tr('All'),parts:ST_KEYS.map(k=>({n:st[k],color:ST_COLOR[k],title:tr(FINDING_STATUS[k])}))}]),malLegend(ST_KEYS.map(k=>({n:st[k],label:FINDING_STATUS[k],color:ST_COLOR[k]}))));
        const rules=new Map();
        for(const f of findings){const rule=f.rule||'unknown',g=rules.get(rule)||{n:0};if(!rules.has(rule)){for(const k of SEV_KEYS)g[k]=0;rules.set(rule,g);}const k=SEV_KEYS.includes(f.severity)?f.severity:'unknown';g[k]++;g.n++;}
        const ruleRows=[...rules.entries()].sort((a,b)=>b[1].n-a[1].n).slice(0,6);
        const folders=new Map();
        for(const f of findings){const folder=malwareFolder(f.path),g=folders.get(folder)||{n:0};if(!folders.has(folder)){for(const k of SEV_KEYS)g[k]=0;folders.set(folder,g);}const k=SEV_KEYS.includes(f.severity)?f.severity:'unknown';g[k]++;g.n++;}
        const rows=[...folders.entries()].sort((a,b)=>b[1].n-a[1].n).slice(0,8);
        grid.append(sevBox,stBox);
        if(ruleRows.length){const rbox=el('div',null,'rpc-mal-chart');rbox.append(el('h3',tr('Top triggered rules')),barChart(ruleRows.map(([rule,g])=>({label:rule,parts:SEV_KEYS.map(k=>({n:g[k],color:SEV_COLOR[k],title:tr(SEVERITY[k])})),note:String(g.n)}))));grid.append(rbox);}
        if(rows.length){const fbox=el('div',null,'rpc-mal-chart');fbox.append(el('h3',tr('By folder')),barChart(rows.map(([folder,g])=>({label:folder||tr('Website root'),parts:SEV_KEYS.map(k=>({n:g[k],color:SEV_COLOR[k],title:tr(SEVERITY[k])})),note:String(g.n)}))));grid.append(fbox);}
        sec.append(grid);
    }
    const sbox=el('div',null,'rpc-mal-chart');
    sbox.append(el('h3',tr('Scanner status')),barChart(scanners.map(r=>({label:(SCANNER_NAMES[r.scanner]||r.scanner||tr('Unknown'))+' · '+tr(SCAN_STATUS[r.status]||'Unknown'),parts:hasFindings(r)?ST_KEYS.map(k=>({n:tally(findingList(r),'status',ST_KEYS)[k],color:ST_COLOR[k]})):[],note:hasFindings(r)?String(findingList(r).length):tr('Not available')}))));
    sec.append(sbox);
    return sec;
}
function malwarePage(root,s){
    const results=card(root,'File scan results');
    const malware=s&&s.malware||{};
    const scanners=orderScanners(malware.scanners);
    results.append(malBoard(malware,false,false));
    for(const r of scanners)malwareScanner(results,r);
    const companion=el('div',null,'rpc-mal-companion');root.append(companion);
    wordpressScan(companion,s&&s.wordpress_integrity||{},'WordPress core');
    const startup=card(companion,'Startup & plugins');
    const wi=s&&s.wordpress_integrity||{};
    const startupSource=Array.isArray(wi.startup_uploads)?{items:wi.startup_uploads}:wi.startup_uploads&&typeof wi.startup_uploads==='object'?wi.startup_uploads:null;
    const startupItems=wpList(startupSource||wi,'items','results').concat(wpList(wi,'startup_items','startup_results'));
    if(startupItems.length){
        table(startup,['Type','Location','Status','Details'],startupItems.map(item=>[wpText(item,'type','kind'),pathNode(wpText(item,'path','name','location')),wpStatusBadge(wpText(item,'status','result')),wpText(item,'reason','description','details')]));
    }else{
        startup.append(el('p',tr('No stored startup and plugin review is available for this website.'),'rpc-note'));
        const noteLink=actionLink('Open WordPress','wordpress');startup.append(noteLink);
    }
}
function malwareScanner(root,r){
    const c=el('section',null,'rpc-card rpc-scan rpc-scan-'+(SCAN_STATUS[r.status]?r.status:'unknown'));root.append(c);
    const head=el('div',null,'rpc-scan-head');
    const titleWrap=el('div',null,'rpc-scan-title-wrap');
    titleWrap.append(el('h2',tr(SCANNER_NAMES[r.scanner]||r.scanner||'Unknown')),badge(tr(SCAN_STATUS[r.status]||'Unknown'),r.status==='done'?'good':r.status==='error'?'danger':r.status==='running'?'info':'neutral'));
    const listed=hasFindings(r),findings=listed?findingList(r):[];
    const openCount=findings.filter(f=>f.status==='open').length;
    const outcomeTone=r.status==='error'?'danger':!listed?'neutral':openCount>0?'warning':'good';
    const outcomeText=!listed?tr('No file list'):openCount>0?number(openCount)+' '+tr('Open findings'):findings.length?number(findings.length)+' '+tr('Handled'):tr('No findings');
    head.append(titleWrap,badge(outcomeText,outcomeTone));c.append(head);
    const stats=el('div',null,'rpc-scan-stats');
    const addStat=(label,val)=>{const box=el('div',null,'rpc-scan-stat');box.append(el('span',tr(label)),el('strong',val===null||val===undefined?tr('Unknown'):val));stats.append(box);};
    addStat('Stored infected count',Number.isFinite(r.infected)?number(r.infected):null);
    addStat('Files scanned',Number.isFinite(r.files)?number(r.files):null);
    addStat('Listed findings',listed?number(findings.length):tr('Not available'));
    addStat('Completed',stamp(r.finished));
    c.append(stats);
    if(!listed){c.append(el('p',tr('The file list is not available for this scan.'),'rpc-note'));return;}
    if(r.findings_truncated)c.append(el('p',tr('Showing the first 200 findings.'),'rpc-note'));
    const omitted=Number(r.findings_omitted)||0;
    if(omitted>0)c.append(el('p',number(omitted)+' '+tr(omitted===1?'file is not shown':'files are not shown'),'rpc-note'));
    if(!findings.length){c.append(el('p',tr('No findings in the stored scan.'),'rpc-muted'));return;}
    const groups=new Map();
    for(const f of findings){const folder=malwareFolder(f.path);if(!groups.has(folder))groups.set(folder,[]);groups.get(folder).push(f);}
    const sevCounts=tally(findings,'severity',SEV_KEYS),stCounts=tally(findings,'status',ST_KEYS);
    let selected='',sevFilter='',stFilter='',query='',sortBy='severity';
    const controls=el('div',null,'rpc-scan-controls');
    const search=el('input');search.type='search';search.className='rpc-scan-search';search.placeholder=tr('Filter by file path or rule…');search.setAttribute('aria-label',tr('Filter by file path or rule…'));
    const sortSel=el('select');sortSel.className='rpc-scan-sort';sortSel.setAttribute('aria-label',tr('Sort findings'));
    for(const [val,lbl]of [['severity','Severity'],['path','File'],['rule','Rule'],['status','Status']]){const opt=el('option',tr(lbl));opt.value=val;sortSel.append(opt);}
    const countNote=el('span',null,'rpc-scan-count');
    controls.append(search,sortSel,countNote);
    const sevChips=el('div',null,'rpc-folders rpc-sev-filters');sevChips.setAttribute('role','group');sevChips.setAttribute('aria-label',tr('Severity'));
    const stChips=el('div',null,'rpc-folders rpc-st-filters');stChips.setAttribute('role','group');stChips.setAttribute('aria-label',tr('Status'));
    const chips=el('div',null,'rpc-folders');chips.setAttribute('role','group');chips.setAttribute('aria-label',tr('Folders'));
    const list=el('div',null,'rpc-findings');
    const sevRank={high:0,medium:1,low:2,review:3,unknown:4},stRank={open:0,quarantined:1,approved:2,handled:3};
    const sevTone={high:'danger',medium:'warning',low:'info',review:'neutral',unknown:'neutral'};
    const stTone={open:'danger',approved:'good',quarantined:'info',handled:'good'};
    const draw=()=>{
        sevChips.replaceChildren();
        const activeSevs=SEV_KEYS.filter(k=>sevCounts[k]>0);
        if(activeSevs.length>1){
            const allS=el('button',tr('All severities'),'rpc-folder'+(sevFilter?'':' is-on'));allS.type='button';allS.addEventListener('click',()=>{sevFilter='';draw();});sevChips.append(allS);
            for(const k of activeSevs){const b=el('button',tr(SEVERITY[k])+' ['+sevCounts[k]+']','rpc-folder'+(sevFilter===k?' is-on':''));b.type='button';b.addEventListener('click',()=>{sevFilter=sevFilter===k?'':k;draw();});sevChips.append(b);}
        }
        stChips.replaceChildren();
        const activeSts=ST_KEYS.filter(k=>stCounts[k]>0);
        if(activeSts.length>1){
            const allSt=el('button',tr('All statuses'),'rpc-folder'+(stFilter?'':' is-on'));allSt.type='button';allSt.addEventListener('click',()=>{stFilter='';draw();});stChips.append(allSt);
            for(const k of activeSts){const b=el('button',tr(FINDING_STATUS[k])+' ['+stCounts[k]+']','rpc-folder'+(stFilter===k?' is-on':''));b.type='button';b.addEventListener('click',()=>{stFilter=stFilter===k?'':k;draw();});stChips.append(b);}
        }
        chips.replaceChildren();
        const entries=[...groups.entries()];
        if(entries.length>1){const all=el('button',tr('All')+' ['+findings.length+']','rpc-folder'+(selected?'':' is-on'));all.type='button';all.setAttribute('aria-pressed',selected?'false':'true');all.addEventListener('click',()=>{selected='';draw();});chips.append(all);}
        for(const [folder,items] of entries){const on=entries.length===1||selected===folder;const b=el('button',(folder||tr('Website root'))+' ['+items.length+']','rpc-folder'+(on?' is-on':''));b.type='button';b.setAttribute('aria-pressed',on?'true':'false');b.addEventListener('click',()=>{selected=selected===folder&&entries.length>1?'':folder;draw();});chips.append(b);}
        const needle=query.trim().toLowerCase();
        let shown=selected?(groups.get(selected)||[]):(entries.length===1?entries[0][1]:findings);
        if(sevFilter)shown=shown.filter(f=>f.severity===sevFilter);
        if(stFilter)shown=shown.filter(f=>f.status===stFilter);
        if(needle)shown=shown.filter(f=>(f.path||'').toLowerCase().includes(needle)||(f.rule||'').toLowerCase().includes(needle));
        shown=[...shown].sort((a,b)=>{
            if(sortBy==='path')return String(a.path||'').localeCompare(String(b.path||''));
            if(sortBy==='rule')return String(a.rule||'').localeCompare(String(b.rule||''));
            if(sortBy==='status')return (stRank[a.status]??9)-(stRank[b.status]??9)||String(a.path||'').localeCompare(String(b.path||''));
            return (sevRank[a.severity]??9)-(sevRank[b.severity]??9)||(stRank[a.status]??9)-(stRank[b.status]??9)||String(a.path||'').localeCompare(String(b.path||''));
        });
        countNote.textContent=tr('Showing')+' '+number(shown.length)+' / '+number(findings.length);
        list.replaceChildren();
        if(!shown.length)list.append(el('p',tr('No findings match the current filter.'),'rpc-muted'));
        else table(list,['File','Rule','Severity','Completed','Status'],shown.map(f=>[pathNode(f.path),el('code',f.rule||tr('Unknown'),'rpc-rule-code'),badge(tr(SEVERITY[f.severity]||'Unknown'),sevTone[f.severity]||'neutral'),stamp(f.at),badge(tr(FINDING_STATUS[f.status]||'Unknown'),stTone[f.status]||'neutral')]));
    };
    search.addEventListener('input',()=>{query=search.value;draw();});
    sortSel.addEventListener('change',()=>{sortBy=sortSel.value;draw();});
    c.append(controls,sevChips,stChips,chips,list);draw();
}
const BOT_GROUPS={
    password_guessers:['Password guessers','#7c3aed','#ffffff'],
    ai_search:['AI search engines','#ea580c','#ffffff'],
    visitors:['Visitors','#cbd5e1','#334155'],
    search:['Search engines','#007F79','#ffffff'],
    ai_training:['AI training','#d97706','#ffffff'],
    ai_user:['AI assistants','#fb923c','#334155'],
    tool:['Attack & scan tools','#dc2626','#ffffff'],
    seo:['SEO & marketing','#eab308','#334155'],
    social:['Social previews','#db2777','#ffffff'],
    service:['Services & monitors','#16a34a','#ffffff'],
    imitation:['Browser imitation','#b91c1c','#ffffff'],
    headless:['Headless browsers','#92400e','#ffffff'],
    library:['HTTP libraries','#78350f','#ffffff'],
    empty:['Empty user agent','#94a3b8','#1e293b'],
    other:['Other bots','#64748b','#ffffff'],
};
const BOT_GROUP_ALIASES={
    login:'password_guessers',xmlrpc:'password_guessers',plesk_login:'password_guessers',brute_force:'password_guessers',password_guesser:'password_guessers',
    browser:'visitors',human:'visitors',visitor:'visitors',
    ai:'ai_search',badua:'tool',scan:'tool',rate:'tool',swarm:'tool',fakebot:'imitation',crawler:'seo',noua:'empty',
};
const BOT_ACTIONS={banned:['Banned','#c23946','danger'],challenged:['Challenged','#d18a15','warning'],logged:['Logged','#257de0','info'],watch:['Watched','#6a4ce2','info'],skipped:['Skipped','#64748b','neutral'],unknown:['Recorded','#52623b','neutral']};
function botGroupKey(k){const s=String(k||'other').toLowerCase();return BOT_GROUPS[s]?s:(BOT_GROUP_ALIASES[s]||'other');}
function botGroupInfo(k){return BOT_GROUPS[botGroupKey(k)]||BOT_GROUPS.other;}
function countryFlag(code){
    const cc=String(code||'').trim().toUpperCase();
    return /^[A-Z]{2}$/.test(cc)?String.fromCodePoint(...[...cc].map(c=>127397+c.charCodeAt(0))):'';
}
function siteShot(u){
    let bestUp=null,bestBefore=null;
    for(const i of (u&&u.incidents)||[])for(const s of i.shots||[]){
        if(s&&s.kind==='up'&&s.id){const k=[s.taken||s.at||0,s.simulated?0:1];if(!bestUp||k[0]>bestUp.k[0]||(k[0]===bestUp.k[0]&&k[1]>bestUp.k[1]))bestUp={s,k};}
        if(s&&s.before&&s.before.id){const k=s.before.taken||0;if(!bestBefore||k>bestBefore.k)bestBefore={s:{id:s.before.id,taken:s.before.taken,kind:'up'},k};}
    }
    if(bestUp)return bestUp.s;
    if(bestBefore)return bestBefore.s;
    const any=latestShot(u||{});
    return any&&any.s&&any.s.id?any.s:null;
}
function collectBotCircleGroups(b){
    const map=new Map();
    const add=(rawKey,reqs,bots,label)=>{
        const count=Math.max(0,Number(reqs)||0);if(!count)return;
        const key=botGroupKey(rawKey),info=botGroupInfo(key),prev=map.get(key);
        if(prev){prev.requests+=count;prev.bots+=Math.max(0,Number(bots)||0);}
        else map.set(key,{key,label:label||tr(info[0]),color:info[1],eye:info[2],requests:count,bots:Math.max(0,Number(bots)||0)});
    };
    if(Array.isArray(b.groups))for(const g of b.groups){if(g&&typeof g==='object')add(g.group||g.kind||g.key,g.requests??g.count,g.bots,g.label);}
    else if(b.groups&&typeof b.groups==='object')for(const [k,v] of Object.entries(b.groups))add(k,typeof v==='object'&&v?v.requests??v.count:v,typeof v==='object'&&v?v.bots:0);
    if(!map.size&&Array.isArray(b.kinds))for(const k of b.kinds){if(k&&typeof k==='object')add(k.kind,k.requests,k.bots);}
    if(!map.has('password_guessers')&&Number(b.password_guessers)>0)add('password_guessers',b.password_guessers);
    if(!map.has('visitors')&&Number(b.visitors)>0)add('visitors',b.visitors);
    const list=[...map.values()];
    const order=['password_guessers','ai_search','visitors','tool','ai_training','ai_user','search','seo','social','service','imitation','headless','library','empty','other'];
    list.sort((a,c)=>order.indexOf(a.key)-order.indexOf(c.key)||c.requests-a.requests);
    return list;
}
function distributeOrbitLabels(items,cy,minGap,minY,maxY){
    if(!items.length)return;
    items.sort((a,b)=>a.y-b.y);
    for(let i=1;i<items.length;i++)if(items[i].y-items[i-1].y<minGap)items[i].y=items[i-1].y+minGap;
    const over=items[items.length-1].y-maxY;
    if(over>0){items[items.length-1].y=maxY;for(let i=items.length-2;i>=0;i--)items[i].y=Math.min(items[i].y,items[i+1].y-minGap);}
    if(items[0].y<minY){items[0].y=minY;for(let i=1;i<items.length;i++)items[i].y=Math.max(items[i].y,items[i-1].y+minGap);}
}
function botJitter(seed){
    let h=0;for(let i=0;i<String(seed).length;i++)h=(h*31+String(seed).charCodeAt(i))%2147483647;
    return ((h*48271)%2147483647)/2147483647*2-1;
}
function botCharacterKind(botKey,hostile){
    const key=botGroupKey(botKey);
    return key==='password_guessers'?'hood':(hostile||['tool','imitation','headless','empty','other'].includes(key)?'bad':'generic');
}
function appendBotCharacter(parent,x,y,color,eyeColor,botKey,hostile){
    const kind=botCharacterKind(botKey,hostile);
    if(botKey==='visitors'){
        parent.append(mk('circle',{cx:fx(x),cy:fx(y),r:6,fill:color,stroke:'none',class:'rpc-bot-smiley-face rpc-bot-character-fill'}));
        parent.append(mk('circle',{cx:fx(x-2.3),cy:fx(y-1),r:1.2,fill:eyeColor,stroke:'none'}),mk('circle',{cx:fx(x+2.3),cy:fx(y-1),r:1.2,fill:eyeColor,stroke:'none'}),mk('path',{d:'M'+fx(x-3)+','+fx(y+2)+' Q'+fx(x)+','+fx(y+4.4)+' '+fx(x+3)+','+fx(y+2),fill:'none',stroke:eyeColor,'stroke-width':1,'stroke-linecap':'round',class:'rpc-bot-smiley-mouth'}));
    }else if(kind==='hood'){
        parent.append(mk('path',{d:'M'+fx(x-7)+','+fx(y+6)+' Q'+fx(x-8)+','+fx(y-5)+' '+fx(x)+','+fx(y-8)+' Q'+fx(x+8)+','+fx(y-5)+' '+fx(x+7)+','+fx(y+6)+' Z',fill:color,stroke:'none',class:'rpc-bot-hood rpc-bot-character-fill'}));
        parent.append(mk('circle',{cx:fx(x),cy:fx(y-1),r:4.2,fill:'#2e1065',stroke:'none'}));
        parent.append(mk('circle',{cx:fx(x-1.6),cy:fx(y-1.5),r:.8,fill:eyeColor,stroke:'none'}),mk('circle',{cx:fx(x+1.6),cy:fx(y-1.5),r:.8,fill:eyeColor,stroke:'none'}));
        parent.append(mk('path',{d:'M'+fx(x+4)+','+fx(y+1)+' h5 m-2,-2 v4',fill:'none',stroke:'#f8d477','stroke-width':1.2,'stroke-linecap':'round',class:'rpc-bot-key'}));
    }else if(kind==='bad'){
        parent.append(mk('path',{d:'M'+fx(x-6)+','+fx(y-5)+' l-3,-4 5,2 4,-3 4,3 5,-2-3,4',fill:color,stroke:'none',class:'rpc-bot-horns'}));
        parent.append(mk('rect',{x:fx(x-7),y:fx(y-5),width:14,height:12,rx:2.5,fill:color,stroke:'none',class:'rpc-bot-bad-body rpc-bot-character-fill'}));
        parent.append(mk('path',{d:'M'+fx(x-4)+','+fx(y-1)+' l3,1 M'+fx(x+4)+','+fx(y-1)+' l-3,1',fill:'none',stroke:eyeColor,'stroke-width':1.3,'stroke-linecap':'round',class:'rpc-bot-angry-eyes'}));
        parent.append(mk('path',{d:'M'+fx(x-3)+','+fx(y+3)+' h6',fill:'none',stroke:eyeColor,'stroke-width':1,'stroke-linecap':'round'}));
    }else{
        parent.append(mk('rect',{x:fx(x-6),y:fx(y-6),width:12,height:12,rx:2.2,fill:color,stroke:'none',class:'rpc-bot-head-box rpc-bot-character-fill'}));
        parent.append(mk('circle',{cx:fx(x-2.3),cy:fx(y-1),r:1.35,fill:eyeColor,stroke:'none'}),mk('circle',{cx:fx(x+2.3),cy:fx(y-1),r:1.35,fill:eyeColor,stroke:'none'}));
    }
}
function createBotAnimationEngine(root){
    const states=new Map(),events=new Map();
    let svg=null,bindings=new Map(),geometry=null,last=0,raf=0,hidden=document.hidden;
    const nowTime=()=>typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
    const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const engine={
        states,events,paused:false,
        bind(nextSvg,nextBindings,nextGeometry){
            svg=nextSvg;bindings=nextBindings;geometry=nextGeometry;
            if(!raf&&!reduced&&typeof requestAnimationFrame==='function')raf=requestAnimationFrame(frame);
            apply();
        },
        addEvent(event){
            if(!events.has(event.key))events.set(event.key,{event,started:nowTime(),expires:nowTime()+2800});
        },
        activeEvents(){return [...events.values()].filter(e=>e.expires>nowTime()).map(e=>e.event);},
        destroy(){if(raf&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(raf);raf=0;states.clear();events.clear();}
    };
    const onVisibility=()=>{hidden=document.hidden;last=0;if(!hidden&&!raf&&!reduced&&typeof requestAnimationFrame==='function')raf=requestAnimationFrame(frame);};
    document.addEventListener('visibilitychange',onVisibility);
    function frame(now){
        raf=typeof requestAnimationFrame==='function'?requestAnimationFrame(frame):0;
        if(hidden||engine.paused||!geometry){last=now;return;}
        const dt=Math.min(.05,last?Math.max(0,(now-last)/1000):0);last=now;
        if(dt)update(dt,now);
        apply();
    }
    function update(dt,now){
        const g=geometry,walkers=[];
        for(const [id,s] of states){
            const b=bindings.get(id);if(!b){states.delete(id);continue;}
            if(s.phase==='SPAWNING'){
                s.elapsed+=dt;
                if(s.elapsed>=s.spawnDelay){s.phase=s.nextPhase;s.elapsed=0;}
            }else if(s.phase==='APPROACHING'){
                s.elapsed+=dt;s.radius=s.spawnRadius-(s.spawnRadius-g.innerR)*Math.min(1,s.elapsed/s.arrivalSeconds);
                if(s.elapsed>=s.arrivalSeconds){
                    const minimum=(s.width+8)+10,others=[...states.values()].filter(other=>other!==s&&other.phase==='WALKING');
                    let target=s.angle,bestScore=-1;
                    const scanStep=Math.max(.08,minimum/g.innerR);
                    for(let angle=s.minAngle+.04;angle<=s.maxAngle-.04;angle+=scanStep/2){
                        const score=others.reduce((min,other)=>Math.min(min,Math.abs(other.angle-angle)*g.innerR),Infinity);
                        if(score>bestScore){bestScore=score;target=angle;}
                    }
                    s.angle=target;
                    s.radius=g.innerR;s.phase='WALKING';s.elapsed=0;s.pauseUntil=0;
                }
            }else if(s.phase==='TURNING'){
                if(now>=s.turnUntil)s.phase='WALKING';
            }else if(s.phase==='HOSTILE_LOOP'){
                s.elapsed+=dt;
                const cycle=2.45,t=s.elapsed%cycle,hit=g.outerR+7;
                if(t<.78)s.radius=s.spawnRadius-(s.spawnRadius-hit)*(t/.78);
                else if(t<.94)s.radius=hit;
                else s.radius=hit+(s.spawnRadius-hit)*Math.min(1,(t-.94)/1.51);
                s.opacity=t>1.92?Math.max(0,1-(t-1.92)/.53):1;
            }else if(s.phase==='WALKING'){
                if(s.pauseUntil&&now<s.pauseUntil)continue;
                const edge=Math.min(s.angle-s.minAngle,s.maxAngle-s.angle);
                const edgeDistance=Math.max(.02,Math.min(.18,edge));
                const desired=s.direction*s.speed;
                s.velocity+=(desired-s.velocity)*Math.min(1,dt*3.4);
                if(edgeDistance<.16){s.velocity*=Math.max(0,edgeDistance/.16);if(edgeDistance<.035&&now>=s.turnUntil){s.direction*=-1;s.phase='TURNING';s.turnUntil=now+650;s.velocity=0;}}
                s.angle+=s.velocity*dt;
                if(s.angle<s.minAngle){s.angle=s.minAngle;s.direction=1;s.phase='TURNING';s.turnUntil=now+650;}
                if(s.angle>s.maxAngle){s.angle=s.maxAngle;s.direction=-1;s.phase='TURNING';s.turnUntil=now+650;}
                walkers.push(s);
            }
        }
        // Predictive separation: all traffic categories share the same inner-ring space.
        for(let i=0;i<walkers.length;i++)for(let j=i+1;j<walkers.length;j++){
            const a=walkers[i],b=walkers[j],predA=a.angle+a.velocity*dt,predB=b.angle+b.velocity*dt;
            const separation=Math.abs(predA-predB)*g.innerR,minimum=(a.width+b.width)/2+10;
            if(separation<minimum&&Math.sign(a.velocity)!==Math.sign(b.velocity)||separation<minimum&&Math.abs(predA-predB)<Math.abs(a.angle-b.angle)){
                const nowMs=nowTime();
                if(nowMs-a.lastTurn>700){a.direction*=-1;a.velocity*=.25;a.lastTurn=nowMs;a.phase='TURNING';a.turnUntil=nowMs+650;}
                if(nowMs-b.lastTurn>700){b.direction*=-1;b.velocity*=.25;b.lastTurn=nowMs;b.phase='TURNING';b.turnUntil=nowMs+650;}
            }
        }
        for(const e of events.values())if(e.expires<=now)events.delete(e.event.key);
    }
    function apply(){
        if(!svg)return;
        for(const [id,s] of states){
            const b=bindings.get(id);if(!b)continue;
            const p=orbitPoint(geometry.cx,geometry.cy,s.radius,s.angle);
            b.node.setAttribute('transform','translate('+fx(p.x-b.baseX)+' '+fx(p.y-b.baseY)+')');
            b.node.style.opacity=s.opacity===undefined?1:String(s.opacity);
            b.node.dataset.animationState=s.phase;
            const wig=b.node.querySelector('.rpc-bot-wiggle');
            if(wig){const bob=Math.sin((nowTime()/220)+(s.phase==='WALKING'?s.angle:0))*0.9,scale=Math.max(4,Math.min(22,s.size||12))/12;wig.setAttribute('transform','translate(0 '+fx(bob)+') translate('+fx(b.baseX)+' '+fx(b.baseY)+') scale('+fx(scale)+') translate('+fx(-b.baseX)+' '+fx(-b.baseY)+')');}
        }
    }
    return engine;
}
function syncBotAnimation(root,svg,pendingHeads,cx,cy,innerR,outerR){
    const engine=root._rpcBotAnimation||(root._rpcBotAnimation=createBotAnimationEngine(root));
    const bindings=new Map(),now=typeof performance!=='undefined'&&performance.now?performance.now():Date.now();
    for(const h of pendingHeads){
        const id=h.ringName+':'+h.g.key+':'+h.q, node=h.node;
        bindings.set(id,{node,baseX:h.sx,baseY:h.sy});
        let s=engine.states.get(id);
        if(!s){
            const angle=Math.atan2(h.sy-cy,h.sx-cx),width=h.ringName==='inner'?14:16;
            const inner=h.ringName==='inner',hostile=!h.g.standby&&h.ringName==='outer';
            s={id,category:h.botKey,angle,initialAngle:angle,minAngle:angle-Math.PI*.6,maxAngle:angle+Math.PI*.6,
                radius:inner?outerR+42:(hostile?outerR+42:outerR+7),spawnRadius:inner||hostile?outerR+42:outerR+7,
                innerR,outerR,direction:botJitter(id)>0?1:-1,speed:(.055+Math.abs(botJitter(id+'speed'))*.07),
                velocity:0,width:Math.max(4,Math.min(22,h.size||12)),height:Math.max(4,Math.min(22,h.size||12)),size:h.size||12,rotation:0,opacity:1,
                phase:inner||hostile?'SPAWNING':'STATIC',nextPhase:inner?'APPROACHING':hostile?'HOSTILE_LOOP':'STATIC',
                spawnDelay:1+Math.abs(botJitter(id+'spawn'))*.18,elapsed:0,arrivalSeconds:.7+Math.abs(botJitter(id+'arrival'))*.5,pauseUntil:0,turnUntil:0,lastTurn:0};
            engine.states.set(id,s);
        }else{s.size=h.size||s.size||12;s.width=s.height=s.size;}
    }
    for(const [id,s] of engine.states)if(!bindings.has(id))s.missingAt??=now;
    engine.bind(svg,bindings,{cx,cy,innerR,outerR});
    return engine;
}
function drawBotHead(svg,x,y,color,eyeColor,ring,standby,fly,wiggleDelay,detail,onPick,onHover,blocked,botKey,motion,size){
    const legitimate=ring==='inner',cls='rpc-bot-head'+(standby?' is-standby':'')+(fly?' is-incoming':'')+(legitimate?' is-legitimate':'')+(botKey==='visitors'?' is-visitor':'');
    const attrs={class:cls,'data-ring':ring,tabindex:0,role:'button','aria-label':detail};
    if(motion)attrs.style='--rpc-drift-x:'+fx(motion.dx)+'px;--rpc-drift-y:'+fx(motion.dy)+'px;';
    attrs['data-character-id']=ring+':'+botKey+':'+String(svg.querySelectorAll('.rpc-bot-head').length);
    const g=mk('g',attrs);
    g.append(mk('title',{},detail));
    const wig=mk('g',{class:'rpc-bot-wiggle',style:'animation-delay:'+Math.round(wiggleDelay)+'ms'});
    appendBotCharacter(wig,x,y,color,eyeColor,botKey,ring==='outer');
    const scale=Math.max(4,Math.min(22,Number(size)||12))/12;
    wig.setAttribute('transform','translate('+fx(x)+' '+fx(y)+') scale('+fx(scale)+') translate('+fx(-x)+' '+fx(-y)+')');
    g.append(wig);
    if(onPick){g.addEventListener('click',onPick);g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();onPick();}});}
    if(onHover){g.addEventListener('mouseenter',ev=>onHover(detail,ev));g.addEventListener('mouseleave',()=>onHover(null));g.addEventListener('focus',ev=>onHover(detail,ev));g.addEventListener('blur',()=>onHover(null));}
    svg.append(g);
    return g;
}
function blockedEventKey(event,index){
    return String(event.id||event.event_id||event.uuid||(
        String(event.at||event.timestamp||'')+'|'+String(event.kind||event.group||event.bot_kind||'')+'|'+String(event.ip||event.name||'')+'|'+String(event.requests||event.count||index)
    ));
}
function isConfirmedBlockedEvent(event){
    if(!event||typeof event!=='object')return false;
    const action=String(event.action||event.status||event.result||'').toLowerCase();
    return event.blocked===true||event.enforced===true||['banned','blocked','denied','rejected','challenged'].includes(action);
}
function collectBlockedEvents(b,incidents){
    const candidates=[];
    for(const node of [b&&b.blocked,b&&b.blocked_summary,b&&b]){
        if(!node||typeof node!=='object')continue;
        for(const key of ['events','recent_events','incidents']){
            if(Array.isArray(node[key]))candidates.push(...node[key]);
        }
    }
    candidates.push(...incidents);
    const seen=new Set(),events=[];
    for(let i=0;i<candidates.length;i++){
        const event=candidates[i];if(!isConfirmedBlockedEvent(event))continue;
        const key=blockedEventKey(event,i);if(seen.has(key))continue;
        seen.add(key);events.push({...event,key,group:botGroupKey(event.group||event.kind||event.bot_kind||event.rule||'tool')});
    }
    return events.sort((a,b)=>Number(a.at||a.timestamp||0)-Number(b.at||b.timestamp||0));
}
function orbitPoint(cx,cy,r,angle){return {x:cx+r*Math.cos(angle),y:cy+r*Math.sin(angle)};}
function orbitArcPath(cx,cy,r,start,end){
    const a=orbitPoint(cx,cy,r,start),b=orbitPoint(cx,cy,r,end),large=Math.abs(end-start)>Math.PI?1:0;
    return 'M'+fx(a.x)+','+fx(a.y)+' A'+fx(r)+','+fx(r)+' 0 '+large+' 1 '+fx(b.x)+','+fx(b.y);
}
function drawBlockedEvent(svg,event,cx,cy,outerR,index){
    const angle=-Math.PI/2+(botJitter(event.key)*.78)+index*.37;
    const collisionR=outerR+7,startR=collisionR+172+(index%3)*24,returnR=startR+42+(index%2)*18;
    const hit=orbitPoint(cx,cy,collisionR,angle),start=orbitPoint(cx,cy,startR,angle);
    const tangent=botJitter(event.key+'-tangent')*28;
    const ret=orbitPoint(cx,cy,returnR,angle);
    const color=botGroupInfo(event.group)[1],eye=botGroupInfo(event.group)[2],delay=index*130;
    const rotation=30+Math.round(Math.abs(botJitter(event.key+'-rotation'))*90);
    const eventG=mk('g',{class:'rpc-bot-event','data-event-key':event.key,style:'--rpc-event-start-x:'+fx(start.x-hit.x)+'px;--rpc-event-start-y:'+fx(start.y-hit.y)+'px;--rpc-event-return-x:'+fx(ret.x-hit.x+tangent*(-Math.sin(angle)))+'px;--rpc-event-return-y:'+fx(ret.y-hit.y+tangent*Math.cos(angle))+'px;--rpc-event-angle:'+fx(angle*180/Math.PI)+'deg;--rpc-event-rotation:'+rotation+'deg;animation-delay:'+delay+'ms'});
    eventG.append(mk('title',{},tr('Blocked')+' · '+(event.kind||event.group||tr('Bot'))));
    const character=mk('g',{class:'rpc-bot-event-character'});
    appendBotCharacter(character,hit.x,hit.y,color,eye,event.group,true);
    eventG.append(character);
    svg.append(eventG);
    const impact=mk('g',{class:'rpc-bot-impact','data-event-key':event.key,style:'--rpc-impact-color:'+color+';animation-delay:'+(delay+390)+'ms'});
    impact.append(mk('path',{d:orbitArcPath(cx,cy,outerR,angle-.11,angle+.11),class:'rpc-bot-impact-arc'}));
    for(const offset of [-.12,0,.12]){
        const p1=orbitPoint(cx,cy,outerR+9,angle+offset),p2=orbitPoint(cx,cy,outerR+24,angle+offset);
        impact.append(mk('line',{x1:fx(p1.x),y1:fx(p1.y),x2:fx(p2.x),y2:fx(p2.y),class:'rpc-bot-impact-line'}));
    }
    impact.append(mk('circle',{cx:fx(hit.x),cy:fx(hit.y),r:8,class:'rpc-bot-impact-wave'}));
    svg.append(impact);
}
function drawBotOrbitDiagram(root,orbitCard,data,b,u,incidents){
    const siteGroups=collectBotCircleGroups(b),blk=normalizeBlockedSummary(b,incidents);
    const blockedEvents=collectBlockedEvents(b,incidents);
    const seenEvents=root._rpcBlockedEventKeys instanceof Set?root._rpcBlockedEventKeys:null;
    const newBlockedEvents=[];
    if(seenEvents){
        for(const event of blockedEvents)if(!seenEvents.has(event.key))newBlockedEvents.push(event);
    }else if(root._rpcBotSimulation)newBlockedEvents.push(...blockedEvents);
    const nextEventKeys=new Set(seenEvents||[]);
    for(const event of blockedEvents)nextEventKeys.add(event.key);
    root._rpcBlockedEventKeys=nextEventKeys;
    const named=Array.isArray(b.named)?b.named.filter(n=>n&&typeof n==='object'&&Number(n.requests)>0):Array.isArray(b.bots)?b.bots.filter(n=>n&&typeof n==='object'&&Number(n.requests)>0):[];
    const topIps=(Array.isArray(b.top_ips)?b.top_ips:[]).filter(ip=>ip&&typeof ip==='object'&&ip.ip);
    for(const incident of incidents)if(incident&&incident.ip&&!topIps.some(ip=>ip.ip===incident.ip))topIps.push(incident);
    const standby=!siteGroups.length&&!blk.groups.length;
    const innerGroups=standby?[
        {key:'ai_search',label:tr('AI search engines'),color:BOT_GROUPS.ai_search[1],eye:BOT_GROUPS.ai_search[2],requests:1,bots:0,standby:true},
        {key:'visitors',label:tr('Visitors'),color:BOT_GROUPS.visitors[1],eye:BOT_GROUPS.visitors[2],requests:1,bots:0,standby:true},
    ]:siteGroups;
    const outerGroups=standby?[
        {key:'password_guessers',label:tr('Password guessers'),color:BOT_GROUPS.password_guessers[1],eye:BOT_GROUPS.password_guessers[2],count:1,standby:true},
    ]:blk.groups.map(g=>({key:g.key,label:g.label,color:g.color,eye:botGroupInfo(g.key)[2],count:g.count,standby:false}));
    const innerTotal=innerGroups.reduce((s,g)=>s+g.requests,0)||1;
    const outerTotal=outerGroups.reduce((s,g)=>s+g.count,0)||1;
    const shot=siteShot(u),cx=380,cy=300,cardW=176,cardH=110,innerR=126,outerR=204,labelR=244,seq=++svgSeq;
    const svg=mk('svg',{viewBox:'0 0 760 600',class:'rpc-bots-orbit-svg',role:'img','aria-label':tr('Bots around this website')});
    const x0=cx-cardW/2,y0=cy-cardH/2;
    const defs=mk('defs'),clip=mk('clipPath',{id:'rpc-bots-clip-'+seq}),grad=mk('linearGradient',{id:'rpc-bots-shade-'+seq,x1:0,x2:0,y1:0,y2:1});
    clip.append(mk('rect',{x:x0,y:y0,width:cardW,height:cardH,rx:8}));
    grad.append(mk('stop',{offset:0,'stop-color':'rgba(15,23,42,0)'}),mk('stop',{offset:.56,'stop-color':'rgba(15,23,42,0)'}),mk('stop',{offset:1,'stop-color':'rgba(15,23,42,0.86)'}));
    defs.append(clip,grad);svg.append(defs);
    svg.append(mk('circle',{cx,cy,r:innerR,fill:'none',class:'rpc-bots-ring-outline'}));
    svg.append(mk('circle',{cx,cy,r:outerR,fill:'none',class:'rpc-bots-ring-outline'}));
    if(shot&&shot.id){
        svg.append(mk('image',{x:x0,y:y0,width:cardW,height:cardH,href:shotUrl(shot.id,'full'),preserveAspectRatio:'xMidYMin slice','clip-path':'url(#rpc-bots-clip-'+seq+')'}));
        svg.append(mk('rect',{x:x0,y:y0,width:cardW,height:cardH,rx:8,fill:'url(#rpc-bots-shade-'+seq+')'}));
        svg.append(mk('rect',{x:x0,y:y0,width:cardW,height:cardH,rx:8,class:'rpc-bots-site-border'}));
        svg.append(mk('text',{x:cx,y:y0+cardH-22,'text-anchor':'middle',class:'rpc-bots-site-title'},data.website||''));
        svg.append(mk('text',{x:cx,y:y0+cardH-8,'text-anchor':'middle',class:'rpc-bots-site-sub'},shot.taken?clock(shot.taken):''));
    }else{
        svg.append(mk('rect',{x:cx-40,y:cy-34,width:80,height:48,rx:6,class:'rpc-bots-site-frame'}));
        svg.append(mk('line',{x1:cx-40,x2:cx+40,y1:cy-22,y2:cy-22,class:'rpc-bots-site-bar'}));
        svg.append(mk('text',{x:cx,y:cy+32,'text-anchor':'middle',class:'rpc-bots-empty-title'},data.website||''));
        svg.append(mk('text',{x:cx,y:cy+49,'text-anchor':'middle',class:'rpc-bots-empty-sub'},tr('No cached screenshot')));
    }
    const readout=el('p',standby?tr('Waiting for grouped bot counts from the customer API.'):tr('Click or hover any robot head to inspect its group.'),'rpc-bots-readout');
    const balloon=el('div',null,'rpc-bot-hover-balloon');balloon.hidden=true;balloon.setAttribute('role','status');
    const showBalloon=(detail,ev)=>{
        if(!detail){balloon.hidden=true;return;}
        balloon.textContent=detail;balloon.hidden=false;
        if(ev&&Number.isFinite(ev.clientX)&&Number.isFinite(ev.clientY)){
            const r=orbitCard.getBoundingClientRect();balloon.style.left=Math.max(8,Math.min(r.width-220,ev.clientX-r.left+12))+'px';balloon.style.top=Math.max(8,ev.clientY-r.top-42)+'px';
        }
    };
    const prevHeads=root._rpcBotHeadCounts instanceof Map?root._rpcBotHeadCounts:new Map();
    const nextHeads=new Map();
    const namedByGroup=new Map();
    for(const n of named){const gk=botGroupKey(n.kind);const arr=namedByGroup.get(gk)||[];arr.push(n);namedByGroup.set(gk,arr);}
    const leftLabels=[],rightLabels=[],pendingHeads=[];
    const collectRing=(items,ringName,baseR,totalVal,startOffset,isBlocked)=>{
        if(!items.length)return;
        const countBudget=standby?items.length*6:Math.max(items.length*2,Math.min(72,Math.round(Math.max(16,Math.min(72,totalVal/4)))));
        const stepAngle=(Math.PI*2)/items.length;
        const maxClusterArc=Math.min(stepAngle*0.72*baseR,baseR*1.12);
        items.forEach((g,idx)=>{
            const val=isBlocked?g.count:g.requests;
            const headCount=standby?6:Math.max(2,Math.min(30,Math.round((val/totalVal)*countBudget)));
            const snapKey=ringName+':'+g.key,hadCount=prevHeads.has(snapKey)?prevHeads.get(snapKey):0;
            nextHeads.set(snapKey,headCount);
            const centerAng=startOffset+idx*stepAngle;
            const usedArc=headCount>1?Math.min(maxClusterArc,(headCount-1)*13.5):0;
            const stepPx=headCount>1?usedArc/(headCount-1):0;
            const clusterSpan=usedArc/baseR;
            const groupNamed=(namedByGroup.get(g.key)||[]).sort((x,y)=>Number(y.requests)-Number(x.requests));
            let sumCos=0,sumSin=0,maxR=baseR;
            for(let q=0;q<headCount;q++){
                const t=headCount===1?0:((q/(headCount-1))-0.5);
                const jitter=botJitter(ringName+':'+g.key+':'+q);
                const ang=centerAng+t*clusterSpan+jitter*0.018;
                const r=baseR+jitter*6+(stepPx>0&&stepPx<12?((q%2)?1.6:-1.6):0);
                if(r>maxR)maxR=r;
                const cos=Math.cos(ang),sin=Math.sin(ang);
                sumCos+=cos;sumSin+=sin;
                const sx=cx+r*cos,sy=cy+r*sin;
                const drift=ringName==='inner'?{dx:-sin*(6+Math.abs(jitter)*3),dy:cos*(6+Math.abs(jitter)*3)}:null;
                const sample=groupNamed.length?groupNamed[q%groupNamed.length]:null;
                const pct=standby?'':(' ('+Math.max(1,Math.round(val*100/totalVal))+'%)');
                const ringTag=isBlocked?tr('Blocked bots'):tr('Reaching website');
                const ip=topIps.length?topIps[q%topIps.length]:null;
                const origin=ip?((countryFlag(ip.country_code)||'')+' '+(ip.country||ip.country_code||tr('Unknown country'))+(ip.city?' · '+ip.city:'')):'';
                const classification=sample&&sample.name?sample.name:g.label;
                const detail=standby?(g.label+' · '+ringTag+' · '+tr('Awaiting API details')):(g.label+' · '+ringTag+' · '+number(val)+' '+(isBlocked?tr('bots'):tr('requests'))+pct+'\n'+tr('Classification')+': '+classification+(sample?' ('+number(sample.requests)+' '+tr('requests')+')':'')+'\n'+tr('Origin')+': '+(origin||tr('Not available'))+'\n'+tr('IP address')+': '+(ip?.ip||tr('Not available')));
                const isNew=!root._rpcResizeRender&&q>=hadCount;
                const flyDist=230+(q%5)*20;
                pendingHeads.push({sx,sy,cos,sin,flyDist,isNew,g,ringName,detail,q,idx,isBlocked,botKey:g.key,motion:drift});
            }
            const mCos=sumCos/headCount,mSin=sumSin/headCount,mAng=Math.atan2(mSin,mCos);
            const c2=Math.cos(mAng),s2=Math.sin(mAng),isRight=c2>=0;
            const ax=cx+(maxR+10)*c2,ay=cy+(maxR+10)*s2;
            const target={g,isBlocked,val,totalVal,ax,ay,lx:ax+(isRight?28:-28),y:ay+(s2*24),isRight};
            (isRight?rightLabels:leftLabels).push(target);
        });
    };
    collectRing(innerGroups,'inner',innerR,innerTotal,-Math.PI/2,false);
    collectRing(outerGroups,'outer',outerR+7,outerTotal,-Math.PI/2+(outerGroups.length===1?Math.PI*0.72:0.38),true);
    const incomingHeads=pendingHeads.filter(h=>h.isNew);
    const staggerStep=incomingHeads.length>1?Math.min(18,620/(incomingHeads.length-1)):0;
    let inIdx=0;
    const maxInnerHeads=Math.max(1,Math.floor((Math.PI*2*innerR)/22));
    const densityScale=Math.min(1,Math.sqrt(maxInnerHeads/Math.max(1,pendingHeads.filter(h=>h.ringName==='inner').length)));
    for(const h of pendingHeads){
        const fly=h.isNew&&!h.isBlocked&&h.ringName!=='inner'?{dx:h.cos*h.flyDist,dy:h.sin*h.flyDist,delay:(inIdx++)*staggerStep}:null;
        const wigDelay=1050+((h.q*370+h.idx*610)%3400);
        h.size=h.ringName==='inner'?Math.max(8,Math.min(22,18*densityScale)):18;
        h.node=drawBotHead(svg,h.sx,h.sy,h.g.color,h.g.eye,h.ringName,h.g.standby,fly,wigDelay,h.detail,()=>{readout.textContent=h.detail;},showBalloon,false,h.botKey,h.motion,h.size);
    }
    const engine=root._rpcBotAnimation||(root._rpcBotAnimation=createBotAnimationEngine(root));
    for(const event of newBlockedEvents)engine.addEvent(event);
    const activeEvents=(typeof requestAnimationFrame==='function'?engine.activeEvents():newBlockedEvents).slice(0,8);
    activeEvents.forEach((event,index)=>drawBlockedEvent(svg,event,cx,cy,outerR,index));
    const overflow=Math.max(0,engine.activeEvents().length-8);
    root._rpcBlockedEventOverflow=overflow;
    if(overflow)readout.textContent=tr('Blocked events')+': '+number(newBlockedEvents.length)+' · '+number(overflow)+' '+tr('queued');
    syncBotAnimation(root,svg,pendingHeads,cx,cy,innerR,outerR);
    root._rpcBotHeadCounts=nextHeads;
    distributeOrbitLabels(rightLabels,cy,28,28,572);
    distributeOrbitLabels(leftLabels,cy,28,28,572);
    const labelGroup=mk('g',{class:'rpc-bots-orbit-labels'});
    for(const lbl of [...rightLabels,...leftLabels]){
        const lx=Math.max(118,Math.min(642,lbl.lx)),ly=lbl.y;
        const elbowX=lbl.isRight?Math.max(lbl.ax+8,lx-12):Math.min(lbl.ax-8,lx+12);
        labelGroup.append(mk('polyline',{points:fx(lbl.ax)+','+fx(lbl.ay)+' '+fx(elbowX)+','+fx(ly)+' '+fx(lx)+','+fx(ly),class:'rpc-bots-leader',stroke:lbl.g.color}));
        const swX=lbl.isRight?lx+4:lx-14;
        labelGroup.append(mk('rect',{x:fx(swX),y:fx(ly-5),width:10,height:10,rx:1.8,fill:lbl.g.color,stroke:'none'}));
        labelGroup.append(mk('circle',{cx:fx(swX+3),cy:fx(ly-1),r:1.1,fill:lbl.g.eye,stroke:'none'}),mk('circle',{cx:fx(swX+7),cy:fx(ly-1),r:1.1,fill:lbl.g.eye,stroke:'none'}));
        const tx=lbl.isRight?lx+18:lx-18,anchor=lbl.isRight?'start':'end';
        const pct=lbl.g.standby?'':Math.max(1,Math.round(lbl.val*100/lbl.totalVal))+'%';
        const ringTag=lbl.isBlocked?tr('Blocked'):tr('On site');
        labelGroup.append(mk('text',{x:fx(tx),y:fx(ly-1),'text-anchor':anchor,class:'rpc-bots-orbit-label'+(lbl.g.standby?' is-standby':'')},lbl.g.label));
        labelGroup.append(mk('text',{x:fx(tx),y:fx(ly+11),'text-anchor':anchor,class:'rpc-bots-orbit-sub'},lbl.g.standby?(ringTag+' · '+tr('Awaiting API details')):(ringTag+' · '+number(lbl.val)+' · '+pct)));
    }
    svg.append(labelGroup);
    const ringLegend=el('div',null,'rpc-bots-ring-legend');
    ringLegend.append(el('span',tr('Inner circle: bots reaching the website'),'rpc-bots-ring-pill'),el('span',tr('Outer circle: blocked bots'),'rpc-bots-ring-pill is-outer'));
    orbitCard.append(svg,balloon,ringLegend,readout);
    if(standby){
        const note=el('div',null,'rpc-wp-coverage-note');
        note.append(el('strong',tr('Waiting for bot group breakdown in the customer API')),el('p',tr('The inner circle shows visitors and AI search engines reaching your website; the outer circle shows blocked bots such as password guessers. Exact counts appear automatically once extended in the customer API.')));
        orbitCard.append(note);
    }
}
function normalizeBlockedSummary(b,incidents){
    const raw=(b.blocked&&typeof b.blocked==='object')?b.blocked:(b.blocked_summary&&typeof b.blocked_summary==='object'?b.blocked_summary:null);
    const groups=[];
    if(raw){
        const list=Array.isArray(raw.by_group)?raw.by_group:(Array.isArray(raw.groups)?raw.groups:null);
        if(list)for(const item of list){if(item&&typeof item==='object'&&Number(item.count??item.bots??item.requests)>0){const k=botGroupKey(item.group||item.kind||item.rule||item.key);const info=botGroupInfo(k);groups.push({key:k,label:item.label||tr(info[0]),color:info[1],count:Number(item.count??item.bots??item.requests)||0});}}
        else if(raw.by_group&&typeof raw.by_group==='object')for(const [k,v] of Object.entries(raw.by_group)){const n=Number(v)||0;if(n>0){const info=botGroupInfo(k);groups.push({key:botGroupKey(k),label:tr(info[0]),color:info[1],count:n});}}
    }
    const merged=new Map();
    for(const g of groups){const prev=merged.get(g.key);if(prev)prev.count+=g.count;else merged.set(g.key,{...g});}
    const sorted=[...merged.values()].sort((a,c)=>c.count-a.count);
    const groupSum=sorted.reduce((s,g)=>s+g.count,0);
    const bannedFromIncidents=incidents.filter(i=>i.action==='banned').reduce((s,i)=>s+Math.max(1,Number(i.bots||1)),0);
    const total=raw&&Number.isFinite(Number(raw.total))?Number(raw.total):(groupSum>0?groupSum:(b.available&&bannedFromIncidents>0?bannedFromIncidents:null));
    const scope=raw&&raw.scope==='server'?'server':(raw&&raw.scope==='site'?'site':null);
    return {total,scope,groups:sorted,fromApi:!!raw};
}
function drawBlockedPanel(sideCard,b,incidents){
    const blk=normalizeBlockedSummary(b,incidents);
    const head=el('div',null,'rpc-card-head');
    const scopeLabel=blk.scope==='server'?tr('Server-wide'):tr('This website');
    head.append(el('h2',tr('Blocked bots')),badge(scopeLabel,blk.scope==='server'?'info':'neutral'));
    sideCard.append(head);
    const totalBox=el('div',null,'rpc-bots-blocked-total');
    totalBox.append(el('span',tr('Total blocked bots'),'rpc-bots-blocked-label'),el('strong',blk.total!==null?number(blk.total):tr('Awaiting API details'),'rpc-bots-blocked-num'));
    sideCard.append(totalBox);
    if(blk.groups.length){
        const maxC=Math.max(1,...blk.groups.map(g=>g.count));
        const list=el('ul',null,'rpc-bots-blocked-list');
        for(const g of blk.groups){
            const li=el('li',null,'rpc-bots-blocked-item');
            const top=el('div',null,'rpc-bots-blocked-row');
            const sw=el('span',null,'rpc-bots-swatch');sw.style.background=g.color;
            top.append(sw,el('span',g.label,'rpc-bots-blocked-name'),el('strong',number(g.count),'rpc-bots-blocked-val'));
            const bar=el('div',null,'rpc-bots-blocked-bar'),fill=el('i');fill.style.width=Math.max(4,Math.round(g.count*100/maxC))+'%';fill.style.background=g.color;
            bar.append(fill);li.append(top,bar);list.append(li);
        }
        sideCard.append(list);
    }else if(blk.total!==null){
        sideCard.append(el('p',tr('Group breakdown of blocked bots is awaiting API extension. Currently counting banned incidents for this website.'),'rpc-note'));
    }else{
        sideCard.append(el('p',tr('No blocked bot group breakdown is available yet in the customer API response. Server-wide or per-site totals by group will appear here automatically.'),'rpc-note'));
    }
    sideCard.append(el('p',tr('Read-only overview. Bot blocking rules are managed centrally in RootPatrol.'),'rpc-muted rpc-bots-readonly-note'));
}
function normalizeGeoRows(node){
    const raw=node&&typeof node==='object'?(node.countries||node.cc||node):null;
    const rows=[];
    if(Array.isArray(raw)){
        for(const r of raw){if(!r||typeof r!=='object')continue;const cc=String(r.cc||r.country||'').toUpperCase();const v=Number(r.requests??r.bots??r.count??0);if(/^[A-Z]{2}$/.test(cc)&&v>0)rows.push({cc,v,bots:Number(r.bots)||0,groups:r.groups||{}});}
    }else if(raw&&typeof raw==='object'){
        for(const [k,x] of Object.entries(raw)){
            const cc=String(k).toUpperCase();if(!/^[A-Z]{2}$/.test(cc))continue;
            const v=Array.isArray(x)?Number(x[0]||0):(typeof x==='object'&&x?Number(x.requests??x.req??x.bots??x.count??0):Number(x||0));
            const bots=Array.isArray(x)?Number(x[1]||0):(typeof x==='object'&&x?Number(x.bots??x.ips??0):0);
            const groups=typeof x==='object'&&x&&x.groups&&typeof x.groups==='object'?x.groups:{};
            if(v>0)rows.push({cc,v,bots,groups});
        }
    }
    return rows.sort((a,c)=>c.v-a.v);
}
function dominantOriginColor(groups){
    let best=null,bestV=0;
    for(const [k,v] of Object.entries(groups||{})){const n=Number(v)||0;if(n>bestV){bestV=n;best=k;}}
    return best?botGroupInfo(best)[1]:'#dc2626';
}
function drawWorldMapCard(container,opts){
    const cardEl=el('section',null,'rpc-card rpc-wm-card'+(opts.compact?' is-compact':''));
    container.append(cardEl);
    const head=el('div',null,'rpc-card-head');
    const titleWrap=el('div',null,'rpc-wm-title-wrap');
    titleWrap.append(el('h2',tr(opts.title)));
    if(opts.liveBadge){const lv=el('span',null,'rpc-wm-live-pill');lv.append(el('i'),document.createTextNode(tr('Live · 2 min refresh')));titleWrap.append(lv);}
    head.append(titleWrap);
    if(opts.subRight)head.append(el('span',opts.subRight,'rpc-muted'));
    cardEl.append(head);
    if(opts.subtitle)cardEl.append(el('p',tr(opts.subtitle),'rpc-wm-sub'));
    const paths=typeof RPB_WORLD_PATHS==='object'&&RPB_WORLD_PATHS?RPB_WORLD_PATHS:null;
    const pts=typeof RPB_WORLD_PTS==='object'&&RPB_WORLD_PTS?RPB_WORLD_PTS:{};
    const lakes=typeof RPB_WORLD_LAKES==='string'?RPB_WORLD_LAKES:'';
    const rows=normalizeGeoRows(opts.geo),srvCc=String(opts.serverCc||'NL').toUpperCase();
    const coord=cc=>{
        const p=paths&&paths[cc],pt=pts[cc],x=p?p[1]:pt&&pt[0],y=p?p[2]:pt&&pt[1];
        return Number.isFinite(Number(x))&&Number.isFinite(Number(y))?[Number(x),Number(y),p?Number(p[3])||0:0]:null;
    };
    const srvPt=coord(srvCc)||coord('NL')||[381.1,68.3,22];
    const [tx,ty]=srvPt;
    const byCc=new Map(rows.map(r=>[r.cc,r])),maxV=Math.max(1,...rows.map(r=>r.v)),totV=rows.reduce((s,r)=>s+r.v,0);
    const stage=el('div',null,'rpc-wm-stage');
    const svg=mk('svg',{viewBox:'0 0 760 356',class:'rpc-wm-svg',role:'img','aria-label':tr(opts.title)});
    const landG=mk('g',{class:'rpc-wm-land-g'});
    if(paths){
        for(const [cc,info] of Object.entries(paths)){
            const r=byCc.get(cc);
            let cls='rpc-wm-land'+(cc===srvCc?' is-server':'');
            if(r)cls+=' is-active'+(r.v/maxV>=0.35?' is-hot':'');
            const pathEl=mk('path',{d:info[0],class:cls,'data-cc':cc});
            if(r)pathEl.append(mk('title',{},cc+' · '+number(r.v)+' '+tr('requests')+(r.bots?' · '+number(r.bots)+' '+tr('bots'):'')));
            else if(cc===srvCc)pathEl.append(mk('title',{},tr('Server location')+' ('+srvCc+')'));
            landG.append(pathEl);
        }
    }
    svg.append(landG);
    if(lakes){const lkG=mk('g',{class:'rpc-wm-lakes'});lkG.append(mk('path',{d:lakes}));svg.append(lkG);}
    const arcsG=mk('g',{class:'rpc-wm-arcs'}),lblG=mk('g',{class:'rpc-wm-labels'});
    const activeArcs=[...rows].slice(0,40).reverse();
    for(const r of activeArcs){
        const c=coord(r.cc);if(!c)continue;
        const [sx,sy]=c,dist=Math.hypot(tx-sx,ty-sy),col=dominantOriginColor(r.groups);
        const w=(0.9+2.1*Math.sqrt(r.v/maxV)).toFixed(2);
        let dPath;
        if(dist<8)dPath='M'+fx(sx)+','+fx(sy)+' C'+fx(sx-12)+','+fx(sy-24)+' '+fx(tx+12)+','+fx(ty-24)+' '+fx(tx)+','+fx(ty);
        else{const mx=(sx+tx)/2,my=Math.max(6,Math.min(sy,ty)-(dist*0.26+14));dPath='M'+fx(sx)+','+fx(sy)+' Q'+fx(mx)+','+fx(my)+' '+fx(tx)+','+fx(ty);}
        const tip=r.cc+' · '+number(r.v)+' '+tr('requests');
        const bg=mk('path',{d:dPath,class:'rpc-wm-arc-bg',stroke:col,'stroke-width':w});
        const flow=mk('path',{d:dPath,class:'rpc-wm-arc-flow',stroke:col,'stroke-width':(Number(w)+0.5).toFixed(2)});
        const dot=mk('circle',{cx:fx(sx),cy:fx(sy),r:opts.compact?2.6:3.2,fill:col,class:'rpc-wm-origin-dot'});
        [bg,flow,dot].forEach(n=>n.append(mk('title',{},tip)));
        arcsG.append(bg,flow,dot);
    }
    svg.append(arcsG);
    const srvG=mk('g',{class:'rpc-wm-srv'});
    srvG.append(mk('circle',{cx:fx(tx),cy:fx(ty),r:7,class:'rpc-wm-srv-halo'}),mk('circle',{cx:fx(tx),cy:fx(ty),r:3.4,class:'rpc-wm-srv-dot'}));
    srvG.append(mk('title',{},tr('Server location')+' ('+srvCc+')'));
    svg.append(srvG);
    for(const r of rows.slice(0,opts.compact?6:12)){
        const c=coord(r.cc);if(!c)continue;
        lblG.append(mk('text',{x:fx(c[0]),y:fx(c[1]+3.5),'text-anchor':'middle',class:'rpc-wm-lbl'},r.cc));
    }
    svg.append(lblG);
    stage.append(svg);
    if(!rows.length){
        const ov=el('div',null,'rpc-wm-empty-overlay');
        ov.append(el('span',tr(opts.emptyText||'Waiting for bot origin data from the customer API.')));
        stage.append(ov);
    }
    cardEl.append(stage);
    if(rows.length){
        const topList=el('ul',null,'rpc-wm-top');
        for(const r of rows.slice(0,opts.compact?5:8)){
            const li=el('li');const pct=totV?Math.round(100*r.v/totV)+'%':'';
            li.append(el('strong',r.cc),el('span',number(r.v)),pct?el('small',pct):null);
            topList.append(li);
        }
        if(rows.length>(opts.compact?5:8)){const more=el('li',null,'is-more');more.append(el('small','+'+(rows.length-(opts.compact?5:8))+' '+tr('countries')));topList.append(more);}
        cardEl.append(topList);
    }
}
function botsPage(root,data){
    const s=data.security||{},u=data.uptime||{};let b=(s.bots&&typeof s.bots==='object')?s.bots:(s.bot_protection&&typeof s.bot_protection==='object'?s.bot_protection:{});
    const simulation=typeof window!=='undefined'&&window.location&&new URLSearchParams(window.location.search||'').get('rpc_bot_sim')==='1';
    root._rpcBotSimulation=simulation;
    if(simulation){
        b={...b,available:true,requests:128,flagged:18,
            groups:[{group:'visitors',requests:46,bots:18},{group:'ai_search',requests:24,bots:6},{group:'search',requests:18,bots:4},{group:'tool',requests:12,bots:5}],
            blocked:{scope:'site',total:18,by_group:[{group:'tool',count:9},{group:'password_guessers',count:6},{group:'imitation',count:3}]},
            recent_incidents:[
                {id:'rpc-sim-blocked-1',at:Math.floor(Date.now()/1000),action:'banned',requests:1,kind:'tool'},
                {id:'rpc-sim-blocked-2',at:Math.floor(Date.now()/1000)-1,action:'banned',requests:1,kind:'password_guessers'}
            ]};
    }
    const incidents=Array.isArray(b.recent_incidents)?b.recent_incidents.filter(i=>i&&typeof i==='object'):[];
    const blk=normalizeBlockedSummary(b,incidents),groups=collectBotCircleGroups(b);
    const kpis=el('div',null,'rpc-bots-kpis');
    const addKpi=(label,val,tone)=>{const tile=el('div',null,'rpc-wp-kpi is-'+(tone||'neutral'));tile.append(el('span',tr(label)),el('strong',val));kpis.append(tile);};
    addKpi('Bot & client requests',b.available?number(b.requests||0):tr('Not available'),b.available?'good':'neutral');
    addKpi('Flagged',b.available?number(b.flagged||0):tr('Not available'),!b.available?'neutral':Number(b.flagged)>0?'warning':'good');
    addKpi('Blocked bots',blk.total!==null?number(blk.total):tr('Awaiting API details'),blk.total===null?'neutral':blk.total>0?'danger':'good');
    addKpi('Bot groups',groups.length?number(groups.length):tr('Awaiting API details'),groups.length?'good':'neutral');
    root.append(kpis);
    const mainGrid=el('div',null,'rpc-bots-main-grid');root.append(mainGrid);
    const orbitCard=el('section',null,'rpc-card rpc-bots-orbit-card');mainGrid.append(orbitCard);
    const orbitHead=el('div',null,'rpc-card-head');
    orbitHead.append(el('h2',tr('Bots around this website')),el('span',(simulation?tr('Developer simulation')+' · ':'')+tr('Last checked')+': '+stamp(b.checked_at)+' · '+tr('Updates every 2 min'),'rpc-muted'));
    orbitCard.append(orbitHead);
    drawBotOrbitDiagram(root,orbitCard,data,b,u,incidents);
    const sideCard=el('section',null,'rpc-card rpc-bots-blocked-card');mainGrid.append(sideCard);
    drawBlockedPanel(sideCard,b,incidents);
    const geo=b.geo&&typeof b.geo==='object'?b.geo:{};
    const serverCc=geo.server||b.server_country||'NL';
    const liveGeo=geo.live||b.geo_live||null,dayGeo=geo.last_24h||geo.hours_24||b.geo_24h||null;
    drawWorldMapCard(root,{title:'Live bots approaching this website',subtitle:'Bots and attack traffic currently approaching this website, with arcs to the server.',liveBadge:true,subRight:liveGeo&&liveGeo.checked_at?stamp(liveGeo.checked_at):stamp(b.checked_at),geo:liveGeo,serverCc,compact:false,emptyText:'Waiting for live country data in the customer API.'});
    const bottomGrid=el('div',null,'rpc-bots-bottom-grid');root.append(bottomGrid);
    drawWorldMapCard(bottomGrid,{title:'Bots in the last 24 hours',subtitle:'Bot origins approaching this website over the past 24 hours.',liveBadge:false,geo:dayGeo,serverCc,compact:true,emptyText:'Waiting for 24-hour country data in the customer API.'});
    const actCard=card(bottomGrid,'Recent bot actions & legend');
    const legend=el('div',null,'rpc-bots-legend');
    for(const key of ['password_guessers','ai_search','visitors','tool','search']){
        const info=BOT_GROUPS[key],pill=el('span',null,'rpc-bots-legend-item'),sw=el('i');
        sw.style.background=info[1];sw.style.borderColor=info[2];
        pill.append(sw,document.createTextNode(tr(info[0])));legend.append(pill);
    }
    actCard.append(legend);
    if(incidents.length)table(actCard,['Time','Action','Requests'],incidents.slice(0,10).map(i=>{const act=BOT_ACTIONS[i.action]||BOT_ACTIONS.unknown;return [stamp(i.at),badge(tr(act[0]),act[2]),number(i.requests||0)];}));
    else actCard.append(el('p',tr('No recent bot actions recorded for this website.'),'rpc-note'));
}
function administratorPage(root,a){
    const hasChangesList=Array.isArray(a.recent_changes)||Array.isArray(a.changes);
    const changes=Array.isArray(a.recent_changes)?a.recent_changes:Array.isArray(a.changes)?a.changes:[],overview=el('section',null,'rpc-admin-overview');
    const pending=Math.max(0,Number(a.pending_changes)||0);
    const pwnedItems=Array.isArray(a.pwned_admins)?a.pwned_admins:Array.isArray(a.pwned)?a.pwned:[];
    const hasPwned=pwnedItems.length>0||Number.isFinite(Number(a.pwned_count));
    const heading=el('div',null,'rpc-admin-heading');heading.append(el('span',pending?'!':'✓','rpc-admin-alert'+(pending?'':' is-clear')),el('div',null,'rpc-admin-heading-copy'));heading.children[1].append(el('h2',tr('Admin changes')),el('p',tr('New or changed admin accounts since the last hourly scan'),'rpc-admin-subtitle'));overview.append(heading);
    const kpis=el('div',null,'rpc-admin-kpis');
    const addKpi=(label,val,tone)=>{const tile=el('div',null,'rpc-wp-kpi is-'+(tone||'neutral'));tile.append(el('span',tr(label)),el('strong',val));kpis.append(tile);};
    addKpi('Monitoring',a.available?tr('Active'):tr('Unavailable'),a.available?'good':'neutral');
    addKpi('Pending changes',a.available?number(pending):tr('Not available'),!a.available?'neutral':pending>0?'warning':'good');
    addKpi('Recorded administrator changes',hasChangesList?number(changes.length):tr('Awaiting API details'),hasChangesList?'good':'neutral');
    addKpi('Pwned administrators',pwnedItems.length?number(pwnedItems.length):Number.isFinite(Number(a.pwned_count))?number(a.pwned_count):tr('Awaiting API details'),pwnedItems.length||Number(a.pwned_count)>0?'danger':hasPwned?'good':'neutral');
    overview.append(kpis);
    const stateOf=item=>{if(item.approved===true||(item.approved&&typeof item.approved==='object'))return'approved';const value=String(item.status||'').toLowerCase();return value==='pending'||value==='approved'?value:'recorded';};
    const approvedCount=changes.filter(item=>stateOf(item)==='approved').length,summary=el('p',null,'rpc-admin-summary');
    summary.textContent=changes.length&&approvedCount===changes.length&&pending===0?tr('All recorded changes approved — no pending issues.'):changes.length?tr('Recorded administrator changes')+': '+number(changes.length)+(pending?' · '+tr('Pending')+': '+number(pending):''):pending?tr('The API reports pending administrator changes, but individual event details are not available in this response.'):a.available?tr('0 pending administrator changes reported by RootPatrol.'):tr('No recorded administrator changes are available.');
    summary.classList.add(pending?'is-pending':'is-clear');overview.append(summary);
    if(changes.length){
        const toolbar=el('div',null,'rpc-admin-toolbar'),search=el('input');search.type='search';search.value=a.search||'';search.placeholder=tr('Search administrator changes');search.setAttribute('aria-label',tr('Search administrator changes'));toolbar.append(search);
        const hasStates=changes.some(item=>stateOf(item)!=='recorded'),filters=el('div',null,'rpc-admin-filters'),names=hasStates?['All','Pending','Approved']:['All'];
        let activeFilter='All';
        const applyFilter=()=>{const needle=search.value.trim().toLowerCase();overview.querySelectorAll('.rpc-admin-change').forEach(rowNode=>{const stOk=activeFilter==='All'||rowNode.dataset.adminStatus===activeFilter.toLowerCase();const qOk=!needle||(rowNode.textContent||'').toLowerCase().includes(needle);rowNode.hidden=!(stOk&&qOk);});};
        for(const name of names){const b=el('button',tr(name),'button rpc-admin-filter'+(name==='All'?' is-selected':''));b.type='button';b.addEventListener('click',()=>{activeFilter=name;filters.querySelectorAll('button').forEach(x=>x.classList.remove('is-selected'));b.classList.add('is-selected');applyFilter();});filters.append(b);}
        search.addEventListener('input',applyFilter);
        toolbar.append(filters);if(Number.isFinite(Number(a.checked_at)))toolbar.append(el('span',tr('Last scan')+': '+stamp(a.checked_at),'rpc-admin-last-scan'));overview.append(toolbar);
        const changeList=el('div',null,'rpc-admin-change-list'),changeHead=el('div',null,'rpc-admin-change-head');
        for(const label of ['Domain','What happened','Approved','Explain'])changeHead.append(el('strong',tr(label)));
        changeList.append(changeHead);
        for(const item of changes){const state=stateOf(item),rowNode=el('article',null,'rpc-admin-change');rowNode.dataset.adminStatus=state;
            const domain=el('div',null,'rpc-admin-domain');domain.append(el('strong',item.host||a.website||tr('Current website')));const what=el('div',null,'rpc-admin-what');what.append(el('strong',item.change_type||item.type||tr('Administrator change')),el('span',tr('Account')+' '+(item.username||item.login||item.name||tr('Unknown')),'rpc-admin-detail'),el('time',stamp(item.at||item.timestamp||item.changed_at||item.t),'rpc-admin-detail'));
            if(item.detail||item.prev)what.append(el('span',(item.detail||'')+(item.prev?' · '+tr('Previously')+': '+item.prev:''),'rpc-admin-detail'));
            const approval=el('div',null,'rpc-admin-approval');approval.append(el('strong',state==='approved'?'✓ '+tr('Approved'):state==='pending'?tr('Pending'):tr('Recorded'),state==='approved'?'is-approved':state==='pending'?'is-pending':'is-recorded'),el('span',state==='approved'?tr('Approved by RootPatrol'):state==='pending'?tr('Requires review'):tr('Status supplied by RootPatrol'),'rpc-admin-detail'));
            const explain=el('details',null,'rpc-admin-explain');explain.append(el('summary',tr('Explain')));explain.append(el('p',item.description||item.reason||item.detail||tr('No additional explanation is available.'),'rpc-admin-detail'));
            rowNode.append(domain,what,approval,explain);changeList.append(rowNode);}
        overview.append(changeList);
    }else{
        const empty=el('div',null,'rpc-wp-coverage-note');
        empty.append(el('strong',tr('Waiting for administrator event details in the customer API')),el('p',tr('The current customer API response only reports the pending change count. Detailed change history (account, action and timestamp) will appear here automatically once the hosting API projection is extended.')));
        overview.append(empty);
    }
    root.append(overview);
    const pwned=card(root,'Pwned administrators');
    if(pwnedItems.length)table(pwned,['Administrator','Status'],pwnedItems.map(item=>[item.username||item.name||tr('Unknown'),badge(item.status||tr('Pwned'),'danger')]));
    else if(Number.isFinite(Number(a.pwned_count)))row(pwned,'Pwned administrators',badge(number(a.pwned_count),Number(a.pwned_count)>0?'danger':'good'));
    else pwned.append(el('p',tr('No stored pwned administrator results are available in the current customer API response.'),'rpc-note'));
}
function overviewPulse(root,data){
    const u=data.uptime||{},s=data.security||{},ssl=u.ssl||{},m=s.malware||{},r=s.reputation||{},w=s.wordpress_integrity||{},db=s.database_health||{},a=s.administrator_security||{};
    const pulse=el('section',null,'rpc-overview-pulse');pulse.setAttribute('aria-label',tr('Overview summary'));
    const add=(key,label,value,sub,tone)=>{
        const link=el('a',null,'rpc-pulse-card is-'+(tone||'neutral'));link.href=pageUrl(key);
        link.append(el('span',tr(label),'rpc-pulse-label'),el('strong',value,'rpc-pulse-value'),el('span',sub,'rpc-pulse-sub'));
        pulse.append(link);
    };
    const isOffline=u.stale||['server','down'].includes(u.status);
    const sslText=!ssl.available?tr('No cached certificate information'):ssl.hostname_matches===false?tr('Hostname mismatch'):ssl.days_remaining<0?tr('Expired'):tr('SSL valid')+' · '+number(ssl.days_remaining)+' '+tr('days remaining');
    add('uptime','Availability & SSL',u.stale?tr('Unknown'):(isOffline?tr('Offline'):tr('Online'))+(u.http_status?' · HTTP '+u.http_status:''),sslText,u.stale?'neutral':isOffline||ssl.hostname_matches===false||(ssl.available&&ssl.days_remaining<0)?'danger':'good');
    const scanners=orderScanners(m.scanners),listed=scanners.filter(hasFindings),findings=listed.flatMap(findingList),open=findings.filter(f=>f.status==='open');
    const totalFiles=scanners.reduce((sum,x)=>sum+(Number.isFinite(Number(x.files))?Number(x.files):0),0);
    const totalInfected=scanners.reduce((sum,x)=>sum+(Number.isFinite(Number(x.infected))?Number(x.infected):0),0);
    const openTotal=listed.length?open.length:totalInfected;
    add('malware','Malware Scanner',!m.available?tr('Not available'):openTotal>0?number(openTotal)+' '+tr('Open findings'):tr('Clean'),m.available?(number(totalFiles)+' '+tr('Files scanned')+' · '+scanners.filter(x=>x.status==='done').length+'/'+scanners.length+' '+tr('Completed')):tr('No stored scan result is available.'),!m.available?'neutral':openTotal>0?'danger':'good');
    const repLabels={clean:'No vendor warnings',infected:'Vendor warnings detected',suspicious:'Suspicious reputation',error:'Reputation check failed',unknown:'Unknown'};
    const flagged=(r.vendors||[]).filter(v=>v.flagged);
    add('reputation','Website Reputation',r.available?tr(repLabels[r.status]||'Unknown'):tr('No result available'),r.available?(flagged.length?number(flagged.length)+' '+tr('flagged')+' · ':'')+number(r.total||0)+' '+tr('Reporting engines'):stamp(r.checked_at),!r.available?'neutral':r.status==='clean'?'good':r.status==='infected'?'danger':'warning');
    const wpTone=!w.available?'neutral':(w.changed||w.missing)?'warning':'good';
    const wpVal=!w.available?tr('Unavailable'):(w.changed||w.missing)?number(w.changed||0)+' '+tr('Changed')+' · '+number(w.missing||0)+' '+tr('Missing'):tr('Matches official release');
    const checks=w.plugin_checksums&&typeof w.plugin_checksums==='object'?w.plugin_checksums:null;
    const wpSub=checks&&Number.isFinite(Number(checks.matched))?number(checks.matched)+'/'+number(checks.total||checks.matched)+' '+tr('match official releases'):w.available?tr('Core integrity'):tr('Awaiting API details');
    add('wordpress','WordPress',wpVal,wpSub,wpTone);
    const dbState=db.status||(!db.available?'unknown':db.scan_completed?'approved':'review');
    const dbLabel={approved:'Approved',clean:'Approved',review:'Needs review',unknown:'Unknown'}[dbState]||'Unknown';
    const dbSize=Number(db.storage_breakdown&&db.storage_breakdown.total_bytes)||0,cleanBytes=Number(db.cleanup&&db.cleanup.bytes)||0;
    add('database','Database Health',db.available?tr(dbLabel):tr('No result available'),(dbSize?bytes(dbSize)+' · ':'')+(cleanBytes?bytes(cleanBytes)+' '+tr('reclaimable'):stamp(db.checked_at)),!db.available?'neutral':dbState==='review'?'warning':'good');
    const pending=Math.max(0,Number(a.pending_changes)||0),hasChanges=Array.isArray(a.recent_changes)||Array.isArray(a.changes);
    add('administrators','Administrator Security',!a.available?tr('Unavailable'):number(pending)+' '+tr('Pending'),hasChanges?number((a.recent_changes||a.changes).length)+' '+tr('Recorded administrator changes'):tr('Awaiting API details'),!a.available?'neutral':pending>0?'warning':'good');
    root.append(pulse);
}
function overviewMixIcon(kind){
    const svg=mk('svg',{viewBox:'0 0 80 74',class:'rpc-overview-mix-icon','aria-hidden':'true'});
    if(kind==='human'){
        svg.append(mk('circle',{cx:40,cy:18,r:12,class:'rpc-mix-human-head'}),mk('path',{d:'M18 65c2-17 11-27 22-27s20 10 22 27',class:'rpc-mix-human-body'}));
    }else{
        const good=kind==='good',color=good?'#8fc27b':'#111',stroke=good?'#8fc27b':'#111';
        svg.append(mk('path',{d:good?'M22 30h36a7 7 0 0 1 7 7v12a7 7 0 0 1-7 7H22a7 7 0 0 1-7-7V37a7 7 0 0 1 7-7Z':'M21 27h38a7 7 0 0 1 7 7v15a7 7 0 0 1-7 7H21a7 7 0 0 1-7-7V34a7 7 0 0 1 7-7Z',fill:good?'none':color,stroke, 'stroke-width':5,'stroke-linejoin':'round'}));
        svg.append(mk('circle',{cx:29,cy:42,r:3.2,fill:good?color:'#fff'}),mk('circle',{cx:51,cy:42,r:3.2,fill:good?color:'#fff'}));
        svg.append(mk('path',{d:good?'M31 49h18':'M31 49l4 2h10l4-2',fill:'none',stroke:good?color:'#fff','stroke-width':3,'stroke-linecap':'round'}));
        if(!good)svg.append(mk('path',{d:'M25 25l-5-8 9 5 11-8 11 8 9-5-5 8',fill:'none',stroke:'#111','stroke-width':5,'stroke-linecap':'round','stroke-linejoin':'round'}));
        svg.append(mk('path',{d:good?'M20 59l-5 11M60 59l5 11':'M20 57l-6 14M60 57l6 14',fill:'none',stroke, 'stroke-width':5,'stroke-linecap':'round'}));
    }
    return svg;
}
function overviewBotMix(root,data){
    const security=data.security||{},b=(security.bots&&typeof security.bots==='object')?security.bots:(security.bot_protection&&typeof security.bot_protection==='object'?security.bot_protection:{});
    const source=b.bot_mix||b.traffic_mix||b.mix||null,values={bad:{count:null,percent:null,change:null,types:[]},good:{count:null,percent:null,change:null,types:[]},human:{count:null,percent:null,change:null,types:[]}};
    const typeBucket=key=>['visitors','browser'].includes(key)?'human':(['ai_search','search','service','ai_training','ai_user'].includes(key)?'good':'bad');
    const addType=(bucket,rawKey,count)=>{
        const key=botGroupKey(rawKey),n=Number(count)||0;if(!n)return;
        const info=botGroupInfo(key),existing=values[bucket].types.find(item=>item.key===key);
        if(existing)existing.count+=n;else values[bucket].types.push({key,label:tr(info[0]),color:info[1],count:n});
    };
    const set=(key,node)=>{
        if(node===null||node===undefined)return;
        const item=typeof node==='object'?node:{count:node};
        const count=Number(item.count??item.requests??item.total??item.value);
        const percent=Number(item.percent??item.percentage);
        const change=Number(item.change_percent??item.year_change_percent??item.previous_year_change);
        if(Number.isFinite(count))values[key].count=count;
        if(Number.isFinite(percent))values[key].percent=percent;
        if(Number.isFinite(change))values[key].change=change;
    };
    if(source&&typeof source==='object'){
        set('bad',source.bad??source.bad_bots??source.malicious);
        set('good',source.good??source.good_bots??source.verified);
        set('human',source.human??source.humans??source.visitors);
        for(const [bucket,node] of [['bad',source.bad??source.bad_bots??source.malicious],['good',source.good??source.good_bots??source.verified],['human',source.human??source.humans??source.visitors]]){
            const types=node&&typeof node==='object'?(node.types||node.by_type||node.groups):null;
            if(Array.isArray(types))for(const item of types)if(item&&typeof item==='object')addType(bucket,item.kind||item.group||item.key,item.count??item.requests??item.bots);
            else if(types&&typeof types==='object')for(const [key,item] of Object.entries(types))addType(bucket,key,typeof item==='object'?item.count??item.requests??item.bots:item);
        }
    }
    const groups=b.groups&&typeof b.groups==='object'?b.groups:null;
    if(Array.isArray(groups)){
        for(const item of groups)if(item&&typeof item==='object'){const key=botGroupKey(item.group||item.kind||item.key),count=item.requests??item.count??item.bots;addType(typeBucket(key),key,count);}
    }else if(groups){
        let good=0,human=0;
        for(const [raw,node] of Object.entries(groups)){
            const key=botGroupKey(raw),count=Number(typeof node==='object'?(node.requests??node.count??node.bots):node)||0;
            addType(typeBucket(key),key,count);
            if(key==='visitors')human+=count;
            else if(['ai_search','search','service','ai_training','ai_user'].includes(key))good+=count;
        }
        if(values.good.count===null&&good)values.good.count=good;
        if(values.human.count===null&&human)values.human.count=human;
    }
    if(Array.isArray(b.kinds))for(const item of b.kinds){
        if(!item||typeof item!=='object')continue;
        const key=botGroupKey(item.kind||item.key||item.group),count=item.requests??item.count??item.bots;
        addType(typeBucket(key),key,count);
    }
    for(const key of ['bad','good','human']){
        if(values[key].count===null&&values[key].types.length)values[key].count=values[key].types.reduce((sum,item)=>sum+item.count,0);
    }
    const blocked=b.blocked&&typeof b.blocked==='object'?b.blocked:null;
    const blockedGroups=blocked&&(Array.isArray(blocked.by_group)?blocked.by_group:blocked.by_group&&typeof blocked.by_group==='object'?Object.entries(blocked.by_group).map(([key,value])=>({key,count:value})):[])||[];
    for(const item of blockedGroups){const key=botGroupKey(item.group||item.kind||item.key),count=typeof item==='object'?item.count??item.bots??item.requests:item[1];addType('bad',key,count);}
    const blockedCount=blocked&&Number(blocked.total);
    if(values.bad.count===null&&Number.isFinite(blockedCount))values.bad.count=blockedCount;
    const known=Object.values(values).map(v=>v.count).filter(Number.isFinite),total=known.length===3?known.reduce((sum,n)=>sum+n,0):0;
    if(total)for(const value of Object.values(values))if(value.percent===null)value.percent=value.count/total*100;
    const section=el('section',null,'rpc-overview-bot-mix');section.append(el('div',null,'rpc-overview-mix-head'));
    const head=section.querySelector('.rpc-overview-mix-head');head.append(el('h2',tr('Traffic overview')),el('p',tr('Bad bots, good bots and human visitors from the available traffic breakdown.')));
    const grid=el('div',null,'rpc-overview-mix-grid');
    const detail={bad:['Bad Bots',['DDoS','Site scraping','Comment spam','SEO spam']],good:['Good Bots',['Search engines','Website health monitoring','Vulnerability scanning','Fetching content','Powering APIs']],human:['Human',['Normal website visitors']]};
    for(const key of ['bad','good','human']){
        const v=values[key],card=el('a',null,'rpc-overview-mix-card is-'+key);card.href=pageUrl('bots');card.append(overviewMixIcon(key),el('strong',tr(detail[key][0]),'rpc-overview-mix-label'),el('span',v.percent===null?'–':pct3(v.percent),'rpc-overview-mix-percent'));
        const types=el('div',null,'rpc-overview-mix-types');
        if(v.types.length){for(const item of v.types.sort((a,b)=>b.count-a.count)){const chip=el('span',null,'rpc-overview-mix-type');const sw=el('i');sw.style.background=item.color;chip.append(sw,el('span',item.label));types.append(chip);}}
        else types.append(el('span',tr('Bot-type classification unavailable'),'rpc-overview-mix-type-empty'));
        card.append(types);
        const bar=el('div',null,'rpc-overview-mix-bar'),details=el('ul',null,'rpc-overview-mix-details');for(const item of detail[key][1])details.append(el('li','- '+tr(item)));bar.append(details);
        const delta=v.change===null?'–':(v.change>0?'+':'')+pct3(v.change);bar.append(el('strong',delta,'rpc-overview-mix-change'));card.append(bar);grid.append(card);
    }
    section.append(grid);root.append(section);
}
function overviewSecurityGrid(root,data){
    const s=data.security||{},u=data.uptime||{},grid=el('div',null,'rpc-overview-grid');
    reputation(grid,s.reputation||{},'overview');
    const db=s.database_health||{},dbCard=el('section',null,'rpc-card');grid.append(dbCard);
    cardHead(dbCard,'Database Health','database','Open database scan');
    const dbState=db.status||(!db.available?'unknown':db.scan_completed?'approved':'review');
    const dbLabels={approved:'Approved',clean:'Approved',review:'Needs review',unknown:'Unknown'};
    row(dbCard,'Stored database scan',badge(db.available?tr(dbLabels[dbState]||'Unknown'):tr('No result available'),!db.available?'neutral':dbState==='review'?'warning':'good'));
    const dbTotal=Number(db.storage_breakdown&&db.storage_breakdown.total_bytes)||0;
    if(dbTotal)row(dbCard,'Database size',bytes(dbTotal));
    if(Number.isFinite(Number(db.rows_scanned)))row(dbCard,'Rows scanned',number(db.rows_scanned));
    row(dbCard,'Last checked',stamp(db.checked_at));
    dbCard.append(cleanupPrediction(db,db));
    const ssl=u.ssl||{},sslCard=el('section',null,'rpc-card');grid.append(sslCard);
    cardHead(sslCard,'SSL & incidents','uptime','Open uptime monitor');
    const sslOk=ssl.available&&ssl.hostname_matches!==false&&!(Number(ssl.days_remaining)<0);
    row(sslCard,'SSL certificate',ssl.available?badge((ssl.hostname_matches===false?tr('Hostname mismatch'):Number(ssl.days_remaining)<0?tr('Expired'):tr('Valid'))+' · '+number(ssl.days_remaining)+' '+tr('days remaining'),sslOk?'good':'danger'):badge(tr('No cached certificate information'),'neutral'));
    if(ssl.available){row(sslCard,'Valid until',certificateDate(ssl.expires_at));if(ssl.issuer||ssl.issuer_name)row(sslCard,'Issued by',ssl.issuer||ssl.issuer_name);}
    const now=data.generated_at||Math.floor(Date.now()/1000),incList=(u.incidents||[]).filter(i=>(i.end||now)>now-30*86400);
    row(sslCard,'Incidents',number(incList.length)+' ('+tr('Last 30 days')+')');
    if(incList.length){const latest=incList.reduce((p,q)=>q.start>p.start?q:p);row(sslCard,'Latest incident',reason(latest)+' · '+when(latest.start));}
    const w=s.wordpress_integrity||{},wpCard=el('section',null,'rpc-card');grid.append(wpCard);
    cardHead(wpCard,'WordPress integrity','wordpress','Open WordPress');
    row(wpCard,'Status',badge(!w.available?tr('Unavailable'):(w.changed||w.missing)?tr('Review'):tr('Matches official release'),!w.available?'neutral':(w.changed||w.missing)?'warning':'good'));
    row(wpCard,'Core file changes',w.available?w.changed:null);
    row(wpCard,'Missing core files',w.available?w.missing:null);
    if(w.plugin_checksums&&Number.isFinite(Number(w.plugin_checksums.matched)))row(wpCard,'WordPress.org plugin checksums',number(w.plugin_checksums.matched)+' / '+number(w.plugin_checksums.total||w.plugin_checksums.matched));
    if(w.security_measures&&Number.isFinite(Number(w.security_measures.enabled)))row(wpCard,'Security measures',number(w.security_measures.enabled)+' / '+number(w.security_measures.total||w.security_measures.enabled));
    const a=s.administrator_security||{},adminCard=el('section',null,'rpc-card');grid.append(adminCard);
    cardHead(adminCard,'Administrator Security','administrators','Open administrator security');
    const pending=Math.max(0,Number(a.pending_changes)||0);
    row(adminCard,'Unreviewed administrator changes',a.available?badge(number(pending)+' '+tr(pending?'Pending':'Approved'),pending?'warning':'good'):null);
    const changes=Array.isArray(a.recent_changes)?a.recent_changes:Array.isArray(a.changes)?a.changes:null;
    row(adminCard,'Recorded administrator changes',changes?number(changes.length):tr('Awaiting API details'));
    const pwnedItems=Array.isArray(a.pwned_admins)?a.pwned_admins:Array.isArray(a.pwned)?a.pwned:null;
    row(adminCard,'Pwned administrators',pwnedItems?number(pwnedItems.length):Number.isFinite(Number(a.pwned_count))?number(a.pwned_count):tr('Awaiting API details'));
    root.append(grid);
}
function security(root,s,view,data){if(view==='malware')malwarePage(root,s);
if(view==='reputation')reputation(root,s.reputation,view);
if(view==='database')databasePage(root,s.database_health||{},s.permissions||{});
if(view==='administrators')administratorPage(root,s.administrator_security||{});
if(view==='wordpress')wordpressReview(root,s.wordpress_integrity||{});
if(view==='bots')botsPage(root,data||{security:s});}

function render(root,data){
    root._rpcData=data;root.replaceChildren();root.dataset.theme=darkBackground(root.parentElement)?'dark':'light';timezone=data.uptime.timezone||'UTC';
    if(root._rpcAutoRefresh){clearInterval(root._rpcAutoRefresh);root._rpcAutoRefresh=null;}
    if(root.dataset.rpcView==='uptime'){const refreshRange=root._rpcRange===0?900:root._rpcRange||86400,refreshMs=refreshRange<=3600?120000:refreshRange<=86400?300000:600000;root._rpcAutoRefresh=setInterval(()=>{if(document.body.contains(root)&&root.getAttribute('aria-busy')!=='true')load(root);},refreshMs);}
    if(root.dataset.rpcView==='bots')root._rpcAutoRefresh=setInterval(()=>{if(document.body.contains(root)&&root.getAttribute('aria-busy')!=='true')load(root);},120000);
    const view=root.dataset.rpcView,header=el('div',null,'rpc-toolbar');
    if(root.dataset.rpcView!=='bots')delete root._rpcBotHeadCounts;header.append(el('p',data.website,'rpc-website'));
    if(view!=='widget'){const refresh=el('button',tr('Refresh data'),'button rpc-refresh');refresh.type='button';refresh.addEventListener('click',()=>load(root));header.append(refresh);}
    root.append(header);
    if(view==='widget'){uptime(root,data.uptime,true,data);return;}
    if(view==='uptime')uptime(root,data.uptime,false,data);
    if(view==='overview'){
        overviewPulse(root,data);
        overviewBotMix(root,data);
        uptime(root,data.uptime,true,data);
        root.append(malBoard(data.security&&data.security.malware,true));
        if(['infected','suspicious'].includes(data.security.reputation.status)){const warning=el('p',tr('Vendor warnings detected'),'notice notice-warning');warning.setAttribute('role','status');root.append(warning);}
        overviewSecurityGrid(root,data);
    }else security(root,data.security,view,data);
    if(view==='settings'){const c=card(root,'Hosting connection');row(c,'Website',data.website);row(c,'Access','Read-only');c.append(el('p',tr('This page uses RootPatrol as a proxy. It does not scan the website. Database cleanup is the only action that can run through WordPress, and only when your hosting provider has enabled it.')));}
    if(!['overview','uptime'].includes(view))root.append(el('p',tr('Existing RootPatrol measurements only. No additional scans or uptime checks run in WordPress.'),'rpc-note'));
}
async function load(root,chosenDay){
    const day=typeof chosenDay==='string'?chosenDay:(root.dataset.rpcDay||'');root.dataset.rpcDay=day;
    if(day){root._rpcRange=86400;root._rpcZoom=null;}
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
if(window.__rpcTest)Object.assign(window.__rpcTest,{niceTop,gridStep,pct3,render,sslCertificateCard});
document.querySelectorAll('.rpc-root').forEach(root=>load(root));
let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>document.querySelectorAll('.rpc-root').forEach(root=>{if(root._rpcData&&root.getAttribute('aria-busy')!=='true'&&root.querySelector('.rpc-monitor,.rpc-card')){root._rpcResizeRender=true;try{render(root,root._rpcData);}finally{root._rpcResizeRender=false;}}}),120);});
})();
