// Spiellogik für Online-Partien. Läuft nur auf dem Handy, das den Raum geöffnet hat.
// Ablauf: tick() rechnet einen Schritt weiter, solange phase 'lauf' ist. Sonst wartet das Spiel auf zug().
(function(ort){
const zufall=n=>{const a=new Uint32Array(1),max=Math.floor(4294967296/n)*n;do crypto.getRandomValues(a);while(a[0]>=max);return a[0]%n};
const mische=a=>{for(let i=a.length-1;i>0;i--){const j=zufall(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const ochsen=k=>k===55?7:k%11===0?5:k%10===0?3:k%5===0?2:1;
// Jedes sichtbare Geschehen bekommt eine Nummer, damit alle Handys es genau einmal vorspielen.
const ev=(S,art,d)=>{S.nr=(S.nr||0)+1;S.ev={nr:S.nr,art,...d}};
const summe=a=>a.reduce((x,y)=>x+y,0);

function neu(spiel,leute){
  const S={spiel,runde:0,phase:'lauf',text:'',geber:zufall(leute.length),spieler:leute.map(l=>({id:l.id,name:l.name,bot:!!l.bot,punkte:0,verlauf:[]}))};
  if(spiel==='flip7'){S.stapel=mische(deck7());S.ablage=[]}
  rundeStart(S);return S;
}
function rundeStart(S){
  S.runde++;S.sieger=null;
  if(S.spiel==='6nimmt'){
    const d=mische(Array.from({length:104},(_,i)=>i+1));
    S.spieler.forEach(p=>{p.hand=d.splice(0,10).sort((a,b)=>a-b);p.genommen=[];p.wahl=null});
    S.reihen=d.splice(0,4).sort((a,b)=>a-b).map(k=>[k]);S.offen=[];S.phase='wahl';S.text='Sucht euch alle eine Karte aus.';
  }else{
    S.geber=(S.geber+1)%S.spieler.length;
    S.spieler.forEach(p=>{if(p.karten)S.ablage.push(...p.karten);p.karten=[];p.status='aktiv';p.neu=0});
    S.am=S.geber;S.aufgaben=[{a:'geben',i:0}];S.letzte=null;S.phase='lauf';S.text=S.spieler[S.geber].name+' gibt.';
  }
}
function rundeEnde(S){
  S.spieler.forEach(p=>{const w=S.spiel==='6nimmt'?summe(p.genommen.map(ochsen)):wert7(p);p.neu=w;p.punkte+=w;p.verlauf.push(w)});
  const pkt=S.spieler.map(p=>p.punkte),max=Math.max(...pkt),best=S.spiel==='6nimmt'?Math.min(...pkt):max;
  const vorn=S.spieler.map((_,i)=>i).filter(i=>pkt[i]===best);
  if(S.spiel==='6nimmt'?max>=66:max>=200&&vorn.length===1){S.phase='ende';S.sieger=vorn;S.text=''}
  else{S.phase='rundenende';S.text=S.spiel==='flip7'&&max>=200?'Gleichstand an der Spitze. Es gibt noch eine Runde.':'Runde '+S.runde+' ist vorbei.'}
}

/* ---------- 6 nimmt ---------- */
const reiheFuer=(S,k)=>{let r=-1,b=0;S.reihen.forEach((x,i)=>{const e=x.at(-1);if(e<k&&e>b){b=e;r=i}});return r};
function nimm(S,s,r,k){const p=S.spieler[s],w=S.reihen[r],n=summe(w.map(ochsen));p.genommen.push(...w);S.reihen[r]=[k];return n}
const och=n=>n+(n===1?' Hornochse':' Hornochsen');
function tick6(S){
  if(!S.offen.length){
    if(S.spieler[0].hand.length){S.phase='wahl';S.text='Sucht euch alle eine Karte aus.';S.spieler.forEach(p=>p.wahl=null)}else rundeEnde(S);return}
  const {s,k}=S.offen[0],p=S.spieler[s],r=reiheFuer(S,k);
  if(r<0){S.phase='reihe';S.wer=s;S.text=p.name+' hat die '+k+' und muss eine Reihe nehmen.';return}
  S.offen.shift();
  if(S.reihen[r].length>=5){const n=nimm(S,s,r,k);ev(S,'nimmt',{s,k,r,n});S.text=p.name+' legt die sechste Karte und nimmt '+och(n)+'.'}
  else{S.reihen[r].push(k);ev(S,'legt',{s,k,r});S.text=p.name+' legt die '+k+' an.'}
}

/* ---------- Flip 7 ---------- */
// Karten: Zahl 0 bis 12, '+2' bis '+10', 'x2', 'frost', 'drei', 'chance'
function deck7(){const d=[0];for(let n=1;n<=12;n++)for(let i=0;i<n;i++)d.push(n);d.push('+2','+4','+6','+8','+10','x2');for(let i=0;i<3;i++)d.push('frost','drei','chance');return d}
const zahlen=p=>p.karten.filter(k=>typeof k==='number');
function wert7(p){if(p.status==='raus')return 0;const z=zahlen(p);return summe(z)*(p.karten.includes('x2')?2:1)+summe(p.karten.filter(k=>/^\+/.test(k)).map(Number))+(new Set(z).size>=7?15:0)}
const aktive=S=>S.spieler.map((_,i)=>i).filter(i=>S.spieler[i].status==='aktiv');
const ziele=(S,a)=>aktive(S).filter(i=>a.art!=='chance'||i!==a.s&&!S.spieler[i].karten.includes('chance'));
const NAME={frost:'Freeze',drei:'Flip Three',chance:'Second Chance'};
function ziehe(S,s,drei){
  const p=S.spieler[s];
  if(!S.stapel.length){S.stapel=mische(S.ablage);S.ablage=[]}
  if(!S.stapel.length){p.status='stopp';S.text='Der Stapel ist leer.';return}
  const k=S.stapel.pop();S.letzte={s,k,n:(S.letzte?.n||0)+1};ev(S,'zieh',{s,k,was:'karte',flott:S.aufgaben.at(-1)?.a==='geben'});
  if(typeof k==='number'){
    if(zahlen(p).includes(k)){
      const c=p.karten.indexOf('chance');
      if(c>=0){p.karten.splice(c,1);S.ablage.push('chance',k);S.ev.was='rettung';S.text='Doppelte '+k+'! Second Chance rettet '+p.name+'.';return}
      p.karten.push(k);p.status='raus';S.ev.was='pech';S.text='Doppelte '+k+'! '+p.name+' hat sich verzockt.';return}
    p.karten.push(k);S.text=p.name+' bekommt die '+k+'.';
    if(zahlen(p).length>=7){p.status='flip7';S.aufgaben=[];S.schluss=true;S.ev.was='flip7';S.text='Flip 7! '+p.name+' hat sieben verschiedene Zahlen.'}
    return}
  if(k==='x2'||k[0]==='+'){p.karten.push(k);S.text=p.name+' bekommt '+(k==='x2'?'×2':k)+'.';return}
  S.text=p.name+' zieht '+NAME[k]+'.';
  if(k==='chance'&&!p.karten.includes('chance')){p.karten.push(k);return}
  S.ablage.push(k);S.ev.was='aktion';
  if(k!=='chance'&&drei)drei.spaeter.push(k);else S.aufgaben.push({a:'ziel',s,art:k});
}
function treffe(S,a,z){
  const p=S.spieler[z],v=S.spieler[a.s].name,selbst=z===a.s;ev(S,'ziel',{s:a.s,z,k:a.art});
  if(a.art==='frost'){p.status='frost';S.text=selbst?v+' friert sich selbst ein.':v+' friert '+p.name+' ein.'}
  if(a.art==='drei'){S.aufgaben.push({a:'drei',s:z,n:3,spaeter:[]});S.text=p.name+' muss drei Karten nehmen.'}
  if(a.art==='chance'){S.ablage.splice(S.ablage.lastIndexOf('chance'),1);p.karten.push('chance');S.text=v+' schenkt '+p.name+' eine Second Chance.'}
}
function tick7(S){
  if(S.schluss){S.schluss=false;return rundeEnde(S)}
  const a=S.aufgaben.at(-1),n=S.spieler.length;
  if(!a){
    for(let i=1;i<=n;i++){const s=(S.am+i)%n;if(S.spieler[s].status==='aktiv'){S.am=s;S.phase='zug';S.text=S.spieler[s].name+' ist dran.';return}}
    return rundeEnde(S)}
  if(a.a==='geben'){
    while(a.i<n){const s=(S.geber+1+a.i++)%n;if(S.spieler[s].status==='aktiv')return ziehe(S,s)}
    S.aufgaben.pop();return tick7(S)}
  if(a.a==='drei'){
    if(S.spieler[a.s].status==='aktiv'&&a.n>0){a.n--;return ziehe(S,a.s,a)}
    S.aufgaben.pop();if(S.spieler[a.s].status==='aktiv')for(const art of a.spaeter.reverse())S.aufgaben.push({a:'ziel',s:a.s,art});
    return tick7(S)}
  const z=ziele(S,a);
  if(!z.length){S.aufgaben.pop();if(a.art==='chance'){S.text='Niemand braucht die Second Chance.';return}return tick7(S)}
  if(z.length===1){S.aufgaben.pop();return treffe(S,a,z[0])}
  S.phase='ziel';S.wer=a.s;S.art=a.art;S.ziele=z;
  S.text=S.spieler[a.s].name+(a.art==='frost'?' sucht aus, wer eingefroren wird.':a.art==='drei'?' sucht aus, wer drei Karten nimmt.':' verschenkt eine Second Chance.');
}

/* ---------- gemeinsam ---------- */
const tick=S=>{if(S.phase==='lauf')(S.spiel==='6nimmt'?tick6:tick7)(S)};
// Ein Spielzug. Gibt false zurück, wenn er gerade nicht erlaubt ist.
function zug(S,s,z){
  const p=S.spieler[s];if(!p||!z)return false;
  if(S.phase==='wahl'&&z.a==='karte'){
    if(p.wahl!=null||!p.hand.includes(z.k))return false;p.wahl=z.k;
    if(S.spieler.every(q=>q.wahl!=null)){S.spieler.forEach(q=>q.hand.splice(q.hand.indexOf(q.wahl),1));S.offen=S.spieler.map((q,i)=>({s:i,k:q.wahl})).sort((a,b)=>a.k-b.k);S.phase='lauf';ev(S,'auf',{});S.text='Alle decken auf.'}
    return true}
  if(S.phase==='reihe'&&z.a==='reihe'&&s===S.wer&&[0,1,2,3].includes(z.r)){const {k}=S.offen.shift(),n=nimm(S,s,z.r,k);ev(S,'nimmt',{s,k,r:z.r,n});S.text=p.name+' nimmt '+och(n)+'.';S.phase='lauf';return true}
  if(S.phase==='zug'&&s===S.am){
    if(z.a==='zieh'){S.phase='lauf';ziehe(S,s);return true}
    if(z.a==='stopp'&&p.karten.length){p.status='stopp';S.phase='lauf';ev(S,'stopp',{s,n:wert7(p)});S.text=p.name+' sichert sich '+wert7(p)+' Punkte.';return true}}
  if(S.phase==='ziel'&&z.a==='ziel'&&s===S.wer&&S.ziele.includes(z.z)){const a=S.aufgaben.pop();S.phase='lauf';treffe(S,a,z.z);return true}
  return false;
}
const wartet=(S,s)=>S.phase==='wahl'?S.spieler[s].wahl==null:S.phase==='zug'?S.am===s:(S.phase==='reihe'||S.phase==='ziel')&&S.wer===s;
// So lange braucht das letzte Ereignis auf dem Bildschirm, in Millisekunden.
const dauer=S=>{const e=S.ev;if(!e||e.nr===S.gezeigt)return 700;S.gezeigt=e.nr;return e.art==='auf'?1700:e.art==='legt'?1150:e.art==='nimmt'?2700:e.art==='ziel'?1900:e.art==='stopp'?1300:e.was==='karte'?(e.flott?1050:1900):e.was==='aktion'?1800:3300};
// Zug für Computerspieler und für Leute, die gerade weg sind. Kennt nur, was offen liegt.
function bot(S,s){
  const p=S.spieler[s];
  if(S.phase==='wahl'){let b=null;for(const k of p.hand){const r=reiheFuer(S,k);const w=r<0?Math.min(...S.reihen.map(x=>summe(x.map(ochsen))))+1:S.reihen[r].length>=5?summe(S.reihen[r].map(ochsen))+3:(k-S.reihen[r].at(-1)-1)*S.reihen[r].length*.06;if(!b||w<b.w)b={k,w}}return{a:'karte',k:b.k}}
  if(S.phase==='reihe'){const w=S.reihen.map(x=>summe(x.map(ochsen)));return{a:'reihe',r:w.indexOf(Math.min(...w))}}
  if(S.phase==='zug'){
    if(!p.karten.length||p.karten.includes('chance'))return{a:'zieh'};
    const weg=S.spieler.flatMap(q=>zahlen(q)),rest=deck7().length-weg.length,z=zahlen(p),pech=summe(z.map(k=>Math.max(0,(k||1)-weg.filter(x=>x===k).length)))/rest;
    return{a:pech*(wert7(p)+(z.length===6?-10:0))>(1-pech)*6.5?'stopp':'zieh'}}
  if(S.phase==='ziel'){const nach=(f,l)=>[...l].sort((a,b)=>f(S.spieler[b])-f(S.spieler[a]))[0],andere=S.ziele.filter(i=>i!==s);
    return{a:'ziel',z:S.art==='chance'?nach(q=>-q.punkte,S.ziele):S.art==='frost'?nach(q=>q.punkte+wert7(q),andere.length?andere:S.ziele):nach(q=>zahlen(q).length,andere.length?andere:S.ziele)}}
}
// Was Spieler s sehen darf: fremde Handkarten, verdeckte Karten und der Stapel bleiben auf dem Gastgeber-Handy.
function sicht(S,s){
  const o={ev:S.ev||null,spiel:S.spiel,runde:S.runde,phase:S.phase,text:S.text,ich:s,sieger:S.sieger,wer:S.phase==='zug'?S.am:S.phase==='reihe'||S.phase==='ziel'?S.wer:-1};
  if(S.spiel==='6nimmt'){o.reihen=S.reihen;o.offen=S.offen;o.hand=S.spieler[s]?.hand||[];o.wahl=S.spieler[s]?.wahl??null;
    o.spieler=S.spieler.map(p=>({name:p.name,bot:p.bot,punkte:p.punkte,neu:p.neu||0,jetzt:summe(p.genommen.map(ochsen)),fertig:p.wahl!=null,verlauf:p.verlauf}))}
  else{o.stapel=S.stapel.length;o.letzte=S.letzte;o.art=S.art||'';o.ziele=S.phase==='ziel'?S.ziele:[];
    o.spieler=S.spieler.map(p=>({name:p.name,bot:p.bot,punkte:p.punkte,neu:p.neu||0,jetzt:wert7(p),karten:p.karten,status:p.status,verlauf:p.verlauf}))}
  return o;
}
ort.Regeln={dauer,neu,rundeStart,tick,zug,bot,wartet,sicht,ochsen,deck7,wert7};
})(typeof window==='undefined'?globalThis:window);
