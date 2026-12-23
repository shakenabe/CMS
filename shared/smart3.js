// Shared Web / extension / Studio module. No cloud dependency.
(function(root){
'use strict';
const unique=a=>[...new Set(a.filter(Boolean))];
const names=r=>unique([...(Array.isArray(r.folders)?r.folders:[]),r.folder].map(x=>String(x||'').trim()));
const defaults=()=>[
 ['standard','通常',['作業用V','VV','MUSIC','アニソンメドレ','メドレー（アニメ）'],[]],
 ['high_energy','ドパガキ',[],['DP']],
 ['all_mix','ごちゃまぜ',[],[]]
].map(([id,label,include,priority])=>({id,label,include,priority,exclude:[],only:id==='all_mix'?['保存のみ']:[],future:id==='all_mix',multiplier:2,builtin:true}));
function eligible(m,folders){
 if(folders.some(x=>m.exclude.includes(x)) || folders.length&&folders.every(x=>m.only.includes(x)))return 0;
 if(folders.some(x=>m.priority.includes(x)))return m.multiplier;
 return m.future||folders.some(x=>m.include.includes(x))?1:0;
}
function pool(mode,records,key){
 const groups=new Map();
 for(const r of records){
   const k=key(r); if(!k||r.deleted)continue;
   if(!groups.has(k))groups.set(k,{key:k,record:r,folders:new Set(),tags:new Set()});
   const g=groups.get(k);for(const f of names(r))g.folders.add(f);
   for(const t of [r.tags,r.confirmedTags].flat())if(t)g.tags.add(t);
 }
 for(const [k,g] of groups){
   g.folders=[...g.folders];g.multiplier=eligible(mode,g.folders);
   if(!g.multiplier){groups.delete(k);continue}
   g.folder=g.folders.find(f=>mode.priority.includes(f))||g.folders.find(f=>mode.include.includes(f))||g.folders[0]||'';
   g.artist=g.record.channelName||g.record.artist||g.record.author;
   if(mode.id==='high_energy'&&[...g.tags].some(t=>/remix|ユーロビート|eurobeat/i.test(t)))g.multiplier*=1.4;
 }
 return groups;
}
function compose({groups,candidates,seed,length=200,recent=[],mode,previous=[]}){
 let s=seed>>>0;
 const rand=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
 const seen=new Set(),items=[],cards=[],last=previous.slice(-2),slots=[];
 let left=[];
 for(const v of candidates){
   const g=groups.get(v.contentKey);if(!g||seen.has(g.key))continue;seen.add(g.key);
   const [d7,d30,d90]=v.dayCounts||[0,0,0];
   const w=g.multiplier*(1+2*d7+d30+.4*d90+8*Number(!!v.favorite)+2*Math.min(4,v.manualDays||0));
   left.push({v,g,w});
 }
 const avoid=new Set(recent.slice(-10));
 while(left.length&&items.length<length){
   if(!slots.length){
     slots.push(...'FFFFFFFRRE');
     for(let i=9;i>0;i--){const j=Math.floor(rand()*(i+1));[slots[i],slots[j]]=[slots[j],slots[i]]}
   }
   const slot=slots.shift(),prev=last.at(-1),older=last.at(-2);
   let choices=left.filter(x=>!avoid.has(x.g.key));
   if(!choices.length){
     const oldest=recent.slice(-10).find(k=>left.some(x=>x.g.key===k));
     choices=left.filter(x=>x.g.key===oldest);
   }
   if(mode.id==='all_mix'&&prev?.g.folder&&prev.g.folder===older?.g.folder){
     const diverse=choices.filter(x=>x.g.folder!==prev.g.folder);
     if(diverse.length)choices=diverse;
   }
   let rediscovered=false;
   if(slot==='R'){
     for(const [n,gap] of [[3,30],[2,30],[2,14]]){
       const rare=choices.filter(x=>x.v.totalDays>=n&&x.v.daysSinceLastPlay>=gap);
       if(rare.length){choices=rare;rediscovered=true;break}
     }
   }
   let sum=0;
   for(const x of choices){
     let w=x.w;
     if(prev){
       if(x.g.artist&&x.g.artist===prev.g.artist)w*=.18;
       if(x.g.folder&&x.g.folder===prev.g.folder)w*=mode.id==='all_mix'?.15:.64;
       if(x.v.confirmedFamilyIds?.some(id=>prev.v.confirmedFamilyIds?.includes(id)))w*=.1;
     }
     x.end=sum+=w;
   }
   const u=rand(),pick=choices.find(x=>x.end>u*sum)||choices.at(-1);
   const {v,g}=pick;
   if(slot==='E')cards.push({query:[v.title,g.artist].filter(Boolean).join(' ').slice(0,120),category:g.folder,seedKey:g.key});
   items.push({...v,weight:pick.w,originBucket:rediscovered?'rediscovery':'core',requestedBucket:slot==='R'?'rediscovery':slot==='E'?'discovery':'core',slot,drawIndex:items.length,orderIndex:items.length,randomValue:u,totalWeight:sum,relaxationLevel:avoid.has(g.key)?1:0,reasonCodes:v.reasonCodes||[],reasons:v.reasons||[]});
   last.push(pick);left.splice(left.indexOf(pick),1);
 }
 return {items,cards};
}
root.CMSSmart3={defaults,eligible,pool,compose,names,unique};
function plan({mode,records,key,history=[],recent=[],length=200,seed=crypto.getRandomValues(new Uint32Array(1))[0],now=Date.now()}){
 const groups=pool(mode,records,key),ids=new Map(records.map(r=>[r.id,key(r)])),days=new Map();
 const day=t=>Math.floor((+new Date(t)+32400000)/86400000);
 for(const h of history){
   const k=ids.get(h.mediaId||h.recordId||h.id)||h.contentKey||h.url;
   if(!groups.has(k)||h.countedAsPlay===false||['skipped','cancelled','technicalError'].includes(h.outcome))continue;
   const ago=day(now)-day(h.playedAt||h.playedDate);if(!(ago>=0))continue;
   if(!days.has(k))days.set(k,new Map());
   const d=days.get(k);d.set(ago,d.get(ago)||h.playContext?.source==='manual');
 }
 const candidates=[...groups.values()].map(g=>{
   const d=days.get(g.key)||new Map(),a=[...d.keys()];
   return {recordId:g.record.id,title:g.record.title,contentKey:g.key,favorite:g.record.favorite,
     dayCounts:[7,30,90].map(n=>a.filter(x=>x<n).length),totalDays:a.length,manualDays:a.filter(x=>x<30&&d.get(x)).length,daysSinceLastPlay:a.length?Math.min(...a):null};
 });
 return compose({groups,candidates,seed,length,recent,mode});
}
function mount({host,records,onChange=()=>{},owner=()=>'local',onSave=()=>{}}){
 const dom=(tag,p,t,c)=>{const e=document.createElement(tag);if(t)e.textContent=t;if(c)e.className=c;p.append(e);return e};
 const btn=(p,t,fn)=>{const b=dom('button',p,t);b.type='button';b.onclick=fn;return b};
 const get=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}};
 const copy=o=>JSON.parse(JSON.stringify(o));
 let ns,modes,active,rev,override,draft,temp;
 const date=()=>new Date().toDateString();
 function load(){
   ns='cmsSmart3:'+owner();
   const data=get(ns,{});modes=data.modes||defaults();rev=data.updatedAt||0;
   active=get(ns+':active','standard');if(!modes.some(m=>m.id===active))active='standard';
   override=null;
 }
 load();
 function current(){
   if(ns!=='cmsSmart3:'+owner())load();
   if(override?.date!==date())override=null;
   return override?.mode||modes.find(m=>m.id===active)||modes[0];
 }
 function select(id){
   active=id;override=null;localStorage.setItem(ns+':active',JSON.stringify(id));refresh();onChange(current());
 }
 function persist(){
   rev=Math.max(Date.now(),rev+1);
   const data={modes:copy(modes),updatedAt:rev};localStorage.setItem(ns,JSON.stringify(data));onSave(data);
 }
 const style=dom('style',document.head);
 style.textContent=[
 '.ss3-bar,.ss3-tools,.ss3-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.ss3-bar{min-width:0;max-width:100%;margin:4px 0}',
 '.ss3-bar button,.ss3-bar select,.ss3-editor button,.ss3-editor select,.ss3-editor input{font:inherit;line-height:1.35;color:inherit;background:transparent;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:8px;padding:7px 10px;min-height:34px;cursor:pointer;width:auto}',
 '.ss3-bar button,.ss3-bar select{font-size:13px;font-weight:600;padding:6px 9px}.ss3-bar [aria-pressed=true],.ss3-editor button.primary{background:#00776c;color:#fff;border-color:#00776c}',
 '.ss3-bar option,.ss3-editor option{background:Canvas;color:CanvasText}',
 'dialog.ss3-editor{color-scheme:light dark;color:CanvasText;background:Canvas;border:0;border-radius:16px;padding:20px;width:min(640px,94vw);max-height:89vh;box-sizing:border-box;overflow:auto;font:14px/1.5 system-ui}',
 '.ss3-editor::backdrop{background:#061420a8}.ss3-editor h2{font:700 20px system-ui;margin:0 0 14px;color:inherit}.ss3-editor input[type=checkbox]{min-height:0;margin-right:6px}',
 '.ss3-line{justify-content:space-between;padding:6px 0;border-bottom:1px solid #87979544}.ss3-line span{flex:1;overflow-wrap:anywhere}',
 '.ss3-editor .ss3-tools{margin:10px 0}.ss3-footer{position:sticky;bottom:-20px;background:Canvas;padding:12px 0}.ss3-editor .ss3-warn{color:#bd6a11}',
 '.cms-rec-history-entry{font:600 15px/1.4 system-ui!important;min-height:44px!important;padding:10px 14px!important;max-width:100%;white-space:normal}'
 ].join('\n');
 const bar=dom('div',host,null,'ss3-bar'),editor=dom('dialog',document.body,null,'ss3-editor');
 function refresh(){
   const m=current();bar.replaceChildren();
   for(const p of modes.filter(x=>x.builtin)){
     const b=btn(bar,p.label,()=>select(p.id));b.setAttribute('aria-pressed',String(m.id===p.id));
   }
   const menu=dom('select',bar);menu.setAttribute('aria-label','その他の選曲モード');
   for(const [id,name] of [['','その他'],...modes.filter(p=>!p.builtin).map(p=>[p.id,p.label]),['edit','モード編集'],['once','今だけ変更']])menu.add(new Option(name,id));
   menu.value=m.builtin?'':m.id;
   menu.onchange=()=>{const v=menu.value;if(v==='edit'||v==='once'){open(v==='once');menu.value=m.builtin?'':m.id}else if(v)select(v)};
   btn(bar,'編集',()=>open(false));
   if(override)btn(bar,'今だけ · 解除',()=>select(active));
 }
 function open(once=false){
   current();temp=once;draft=copy(once?current():modes.find(x=>x.id===active));render();
   if(!editor.open)editor.showModal();
 }
 function render(){
   editor.replaceChildren();dom('h2',editor,temp?'今だけ変更 · 日付が変わるまで':'モード編集');
   if(!temp){
     const row=dom('div',editor,null,'ss3-tools'),name=dom('input',row);name.value=draft.label;name.maxLength=30;name.setAttribute('aria-label','モード名');name.oninput=()=>draft.label=name.value;
     btn(row,'複製して編集',()=>{draft={...draft,id:crypto.randomUUID(),builtin:false,label:draft.label.slice(0,24)+' コピー',future:false};render()});
     if(!draft.builtin&&modes.some(m=>m.id===draft.id)){
       btn(row,'先頭へ',()=>{draft.first=true;dom('small',row,'保存時にカスタムの先頭へ')});
       btn(row,'削除',()=>{row.replaceChildren();btn(row,'削除を確定',()=>{modes=modes.filter(m=>m.id!==draft.id);persist();editor.close();select('standard')});btn(row,'戻る',render)});
     }
   }
   dom('strong',editor,'対象フォルダ');
   dom('p',editor,'対象外は重複登録も除外。「指定なし」は他の対象フォルダに所属すれば選曲します。');
   const all=unique((records()||[]).flatMap(names)),known=new Set(all);
   const list=unique([...all,...draft.priority,...draft.include,...draft.exclude,...draft.only]);
   const policy=f=>['exclude','priority','include','only'].find(k=>draft[k].includes(f))||'';
   const set=(f,v)=>{for(const k of ['exclude','priority','include','only'])draft[k]=draft[k].filter(x=>x!==f);if(v)draft[v].push(f)};
   for(const f of list){
     const row=dom('div',editor,null,'ss3-line'); dom('span',row,f+(known.has(f)?'':' · 未検出'),known.has(f)?'':'ss3-warn');
     const s=dom('select',row);s.setAttribute('aria-label',f);
     for(const [k,t] of [['priority','優先'],['include','対象'],['exclude','対象外'],['only','単独所属のみ除外'],['',draft.future?'自動で対象':'指定なし']])s.add(new Option(t,k));
     s.value=policy(f);s.onchange=()=>set(f,s.value);
   }
   dom('h3',editor,'選曲詳細');
   const weight=dom('label',editor,'優先倍率　'),num=dom('input',weight);num.type='number';num.min=1;num.max=8;num.step=.5;num.value=draft.multiplier;num.oninput=()=>draft.multiplier=Math.min(8,Math.max(1,Number(num.value)||2));
   if(draft.id==='all_mix'){
     const l=dom('label',dom('div',editor,null,'ss3-tools')),box=dom('input',l);box.type='checkbox';box.checked=draft.future;l.append('新しいフォルダも対象にする');
     box.onchange=()=>{draft.future=box.checked;if(!box.checked)for(const f of all)if(!policy(f))set(f,'include');render()};
   }
   dom('p',editor,'10枠ごとに好きな曲 7・再発見 2・新曲を探す 1。新曲は自動登録せず、再生には登録曲を使います。');
   const end=dom('div',editor,null,'ss3-tools ss3-footer');
   btn(end,'キャンセル',()=>editor.close());
   btn(end,temp?'今だけ適用':'保存して使う',()=>{
     if(ns!=='cmsSmart3:'+owner()){editor.close();load();refresh();return}
     if(temp){override={mode:draft,date:date()};editor.close();refresh();onChange(current());return}
     draft.label=draft.label.trim()||'カスタム';
     const i=modes.findIndex(x=>x.id===draft.id);
     if(draft.first){delete draft.first;modes=[...modes.filter(m=>m.builtin),draft,...modes.filter(m=>!m.builtin&&m.id!==draft.id)]}
     else if(i<0)modes.push(draft);else modes[i]=draft;
     persist();editor.close();select(draft.id);
   }).className='primary';
 }
 function adopt(data){
   current();if(!data||data.updatedAt<rev||!Array.isArray(data.modes)||!data.modes.every(m=>m&&typeof m.label==='string'&&['exclude','only','include','priority'].every(k=>Array.isArray(m[k])))||!defaults().every(x=>data.modes.some(m=>m.id===x.id)))return;
   localStorage.setItem(ns,JSON.stringify(data));if(data.updatedAt!==rev||JSON.stringify(data.modes)!==JSON.stringify(modes)){const tmp=override;load();override=tmp;refresh()}
 }
 window.addEventListener('storage',e=>{if(e.key===ns||e.key===ns+':active'){load();refresh()}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&override&&override.date!==date())refresh()});
 refresh();return {current,refresh,adopt,open,snapshot:()=>({updatedAt:rev,modes:copy(modes)})};
}
Object.assign(root.CMSSmart3,{mount,plan});
})(globalThis);
