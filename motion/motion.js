/* An independent skin for the live Web transport. Library and playback settings stay shared. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const key = 'cms.web.motion.v2';
  const themes = [
    ['近未来 SF', 'HOLO', '#16eaff', '#76bfff', '#03142e', 17],
    ['旧劇エヴァ風', '音響管制', '#ff4015', '#ffad13', '#060201', 0],
    ['軍事管制', 'NAVAL', '#80ec87', '#ffbf43', '#0b1908', 9],
    ['サイバーパンク', 'VOLT', '#eeff00', '#ff16be', '#0c0c10', 12]
  ];
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  let style = Number.isInteger(saved?.style) && themes[saved.style] ? saved.style : 0;
  const canTune = index => index === 0 || index === 3;
  const palettes = themes.map((theme,i) => {
    const p = saved?.palettes?.[i];
    return canTune(i) && Array.isArray(p) && p.length === 4 && p.slice(0,3).every(v => /^#[a-f0-9]{6}$/i.test(v))
      && Number.isInteger(p[3]) && p[3] >= 0 && p[3] <= 32 ? p : theme.slice(2);
  });
  const dialog = byId('motion-options'), enabled = byId('motion-enabled');
  const inputs = [...byId('motion-tune').querySelectorAll('input')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const limited = () => reduce.matches || document.body.classList.contains('motion-off') || document.body.classList.contains('motion-reduced');
  const cv = byId('motion-strip'), c = cv.getContext('2d');
  const status = byId('motion-status');
  let dirty = true, visible = false, timer = 0;
  enabled.checked = saved?.enabled !== false;
  const choices = themes.map(([name,code,main,second,bg],i) => {
    const button = document.createElement('button');
    button.type = 'button';
    const tag = document.createElement('strong');
    tag.textContent = code;
    tag.style.color = main;
    button.style.backgroundColor = bg;
    button.style.setProperty('--chip',second);
    button.append(tag,name);
    button.onclick = () => { style = i; apply(); };
    byId('motion-styles').append(button);
    return button;
  });
  function apply(save = true) {
    const [main, accent, bg, glow] = palettes[style];
    const root = document.documentElement;
    root.dataset.deck = String(style);
    const rgb = bg.slice(1).match(/../g).map(v => parseInt(v,16));
    const light = rgb[0]*.299 + rgb[1]*.587 + rgb[2]*.114 > 145;
    for (const [name,v] of Object.entries({main,accent,bg,glow:glow+'px',ink:light?'#001226':'#f1f8ff'}))
      root.style.setProperty('--deck-'+name,v);
    choices.forEach((b,i) => b.setAttribute('aria-pressed',String(style===i)));
    byId('motion-name').textContent = themes[style][1];
    byId('motion-tune').hidden = !canTune(style);
    inputs.forEach((el,i) => { el.value = palettes[style][i]; });
    cv.hidden = !enabled.checked;
    if (save) try { localStorage.setItem(key,JSON.stringify({style,palettes,enabled:enabled.checked})); } catch {}
    dirty = true;
    schedule();
  }
  byId('motion-open').onclick = () => {
    byId('motion-limited').hidden = !limited();
    dialog.showModal();
    choices[style].focus();
  };
  byId('motion-reset').onclick = () => { palettes[style] = themes[style].slice(2); apply(); };
  enabled.onchange = () => apply();
  inputs.forEach((el,i) => {
    el.oninput = () => { palettes[style][i] = i===3 ? el.valueAsNumber : el.value; apply(false); };
    el.onchange = () => apply();
  });

  // Cross-origin embeds expose transport time only. This animation follows the clock,
  // never captures audio and does not claim to measure its spectrum.
  function draw(t) {
    const w=cv.clientWidth, h=cv.clientHeight, d=Math.min(devicePixelRatio,2);
    if (!c || !w || !h) return;
    if (cv.width!==Math.round(w*d)) cv.width=Math.round(w*d);
    if (cv.height!==Math.round(h*d)) cv.height=Math.round(h*d);
    c.setTransform(d,0,0,d,0,0);
    c.clearRect(0,0,w,h);
    c.translate(w/2,h/2);
    const [a,b,,glow]=palettes[style], tau=2*Math.PI;
    const amplitude = i => .15 + .37*Math.cos(i*14+t)**2 + .31*Math.sin(i*41-t*2)**2 + .12*Math.cos(i*99+t*4);
    function stroke(col,alpha=1,size=1) {
      c.strokeStyle=col; c.globalAlpha=alpha; c.lineWidth=size; c.stroke();
    }
    function line(x,y,X,Y,col,alpha=1,size=1) {
      c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); stroke(col,alpha,size);
    }
    function rect(x,y,width,height,col,alpha=1) {
      c.fillStyle=col; c.globalAlpha=alpha; c.fillRect(x,y,width,height);
    }
    if (style===2) {
      const radius=h*.46;
      for (let j=-12;j<=12;j++) {
        line(-w/2,j*12,w/2,j*12,a,.15); line(j*24,-h/2,j*24,h/2,a,.15);
      }
      for (let j=1;j<=4;j++) {
        c.beginPath(); c.arc(0,0,radius*j/4,0,tau); stroke(a,.7);
      }
      for (let j=0;j<24;j++) {
        const angle=t-j*.032;
        line(0,0,radius*Math.cos(angle),radius*Math.sin(angle),a,1-j/24,1.2);
      }
      for (let j=0;j<12;j++) {
        const r=radius*(.23+j/16), q=j*2.4;
        rect(r*Math.cos(q),r*Math.sin(q),3,3,j%3?a:b,amplitude(j/12));
      }
      for (let i=0;i<2;i++) {
        const x=(w*.5-10)*(i?1:-1);
        line(0,0,x,0,a,.55);
        for (let j=0;j<24;j++) rect(x*j/24,-2,1,j%4?4:10,b,.85);
      }
    } else {
      const holo=style===0, volt=style===3;
      if (holo) {
        for (let j=0;j<12;j++) {
          c.beginPath();
          for (let x=-w/2;x<w/2;x+=3) {
            const n=x/w;
            c.lineTo(x,(Math.sin(n*12+t*2+j*.09)*.12+Math.sin(n*19-t+j*.1)*.1+(j-6)*.02+.12)*h);
          }
          stroke(j<7?a:b,.35);
        }
      } else if (volt) {
        c.transform(1,0,-.15,1,0,0);
        for (let x=-w/2;x<w/2;x+=28) line(x,-h/2,x+8,-h/2+8,b,.8,2);
      } else {
        for (let j=0;j<6;j++) line(-w/2,h*(.34-j*.14),w/2,h*(.34-j*.14),a,.4);
      }
      const count=Math.floor(w/(holo?6:8)), base=h*.3;
      for (let j=0;j<count;j++) {
        const x=(j/count-.5)*w*.97, v=amplitude(Math.abs(2*j/count-1))*h*.72;
        rect(x,base-v,holo?2:5,v,style===1&&j/count<.68?b:a,.88);
        rect(x,base-v-3,holo?2:5,2,volt?b:holo?'white':a);
        if (holo) rect(x,base+2,2,v*.24,b,.33);
      }
      c.shadowBlur=glow; c.shadowColor=volt?b:a;
      line(-w/2,base,w/2,base,volt?b:a,.9,volt?2:1);
      c.shadowBlur=0;
    }
    c.globalAlpha=1;
  }
  const labels = {playing:'再生中',paused:'一時停止',loading:'読込中',buffering:'読込中',error:'再生エラー'};
  let previous;
  function tick() {
    if (!visible || document.hidden) return;
    const state=playbackMediaState;
    if (state!==previous) {
      previous=state;
      status.textContent=labels[state] || '待機中';
      dirty=true;
    }
    const active=enabled.checked && cv.clientHeight>0 && state==='playing' && !limited();
    if (enabled.checked && (dirty || active)) {
      draw(active ? (Number(getPlaybackClock()?.currentTime)||0)*1.2 : 0);
      dirty=false;
    }
    timer=setTimeout(tick,active ? 50 : 450);
  }
  function schedule() { clearTimeout(timer); timer=setTimeout(tick,0); }
  new IntersectionObserver(([entry]) => { visible=entry.isIntersecting; schedule(); }).observe(status);
  new ResizeObserver(() => { dirty=true; schedule(); }).observe(cv);
  document.addEventListener('visibilitychange',schedule);
  apply(false);
})();
