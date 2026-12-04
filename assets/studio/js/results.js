
'use strict';
(() => {
  const $=id=>document.getElementById(id),fmt=n=>String(n);
  const bank=JSON.parse($('soulVoiceData').textContent),clips=bank.clips,effects=bank.effects||{},audioItems={...clips,...effects};
  const titleArt=JSON.parse($('soulTitleData').textContent);
  const OPENING_PAUSE=1000,AFTER_SCORE_PAUSE=1000,YAKU_PAUSE=500,VOICE_LEAD=80;
  const rankProfiles=[null,
    {art:'mangan',voiceGain:1.25,effect:'impact_1',flames:4,fireScale:.50,fireTime:1.10,sparks:10,rings:1,shake:2,quake:.32,flash:.16,stamp:2.1,font:1,rgb:'244,190,92',spread:6.5,glow:16},
    {art:'haneman',voiceGain:1.40,effect:'impact_2',flames:7,fireScale:.66,fireTime:1.45,sparks:18,rings:2,shake:4,quake:.44,flash:.23,stamp:2.6,font:1.1,rgb:'255,167,70',spread:8,glow:25},
    {art:'baiman',voiceGain:1.60,effect:'impact_3',flames:12,fireScale:.85,fireTime:1.90,sparks:30,rings:3,shake:7,quake:.6,flash:.31,stamp:3.2,font:1.2,rgb:'255,133,78',spread:9.5,glow:36},
    {art:'sanbaiman',voiceGain:1.80,effect:'impact_4',flames:18,fireScale:1.05,fireTime:2.50,sparks:46,rings:4,shake:10,quake:.78,flash:.4,stamp:3.9,font:1.3,rgb:'255,101,90',spread:11,glow:49},
    {art:'yakuman',voiceGain:2.00,effect:'impact_5',flames:28,fireScale:1.35,fireTime:3.35,sparks:68,rings:6,shake:14,quake:1,flash:.52,stamp:4.8,font:1.45,rgb:'255,224,150',spread:13,glow:66}
  ];
  const rankLevel=limit=>!limit?0:limit.includes('役滿')?5:({'滿貫':1,'跳滿':2,'倍滿':3,'三倍滿':4}[limit]||0);
  const voiceNames={
    '立直':'riichi','平和':'pinfu','一發':'ippatsu','門前清自摸和':'menzen_tsumo',
    '一盃口':'iipeikou','斷么九':'tanyao','役牌':'yakuhai','役牌 白':'haku',
    '役牌 發':'hatsu','役牌 中':'chun','嶺上開花':'rinshan','搶槓':'chankan',
    '海底摸月':'haitei','河底撈魚':'houtei','兩立直':'double_riichi','七對子':'chiitoitsu',
    '對對和':'toitoi','三暗刻':'sanankou','三槓子':'sankantsu','三色同刻':'sanshoku_doukou',
    '小三元':'shousangen','混老頭':'honroutou','三色同順':'sanshoku_doujun','一氣通貫':'ittsu',
    '混全帶么九':'chanta','混一色':'honitsu','純全帶么九':'junchan','清一色':'chinitsu',
    '二盃口':'ryanpeikou','國士無雙':'kokushi','國士無雙十三面聽':'kokushi_13',
    '四暗刻':'suuankou','四暗刻單騎':'suuankou_tanki','大三元':'daisangen',
    '小四喜':'shousuushii','大四喜':'daisuushii','字一色':'tsuuiisou','綠一色':'ryuuiisou',
    '清老頭':'chinroutou','四槓子':'suukantsu','九蓮寶燈':'chuuren','純正九蓮寶燈':'junsei_chuuren',
    '天和':'tenhou','地和':'chiihou','寶牌':'dora','赤寶牌':'aka_dora','裏寶牌':'ura_dora',
    '裡寶牌':'ura_dora','手動番數':'manual_han','手動役滿':'yakuman'
  };
  const tierNames={'滿貫':'mangan','跳滿':'haneman','倍滿':'baiman','三倍滿':'sanbaiman',
    '役滿':'yakuman','累計役滿':'kazoe_yakuman','兩倍役滿':'double_yakuman',
    '三倍役滿':'triple_yakuman','四倍役滿':'quadruple_yakuman',
    '五倍役滿':'quintuple_yakuman','六倍役滿':'sextuple_yakuman'};
  const voiceAliases={'雙立直':'兩立直','槍槓':'搶槓','國士無雙十三面':'國士無雙十三面聽'};
  const voiceKey=name=>{
    name=(voiceAliases[name]||name).replace('・',' ');
    return /^場風 /.test(name)?'bakaze':/^自風 /.test(name)?'jikaze':voiceNames[name]||null;
  };
  const tierKey=limit=>tierNames[limit]?'tier_'+tierNames[limit]:null;
  const voiceDuration=key=>clips[key]?.duration||0;
  // Decode each local recording once, when the result flow needs it.
  class WinSound {
    constructor(){this.context=null;this.master=null;this.sources=new Set();this.enabled=true;this.buffers=new Map();this.loading=new Map();this.voiceSource=null;this.audioRun=0;}
    unlock(enabled){
      this.enabled=enabled;
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        if(!this.context&&Audio){
          this.context=new Audio();this.master=this.context.createGain();this.limiter=null;
          if(this.context.createDynamicsCompressor){
            this.limiter=this.context.createDynamicsCompressor();this.limiter.threshold.value=-1;
            this.limiter.knee.value=2;this.limiter.ratio.value=16;this.limiter.attack.value=.002;this.limiter.release.value=.16;
            this.master.connect(this.limiter);this.limiter.connect(this.context.destination);
          }else this.master.connect(this.context.destination);
        }
        if(this.context){this.master.gain.value=enabled?0.62:0;if(this.context.state==='suspended')this.context.resume().catch(()=>{});}
      }catch{/* A browser without audio still gets the complete result. */}
    }
    setEnabled(enabled){this.unlock(enabled);if(!enabled)this.stop();}
    loadAudio(keys){
      if(!this.context)return Promise.resolve();
      return Promise.all([...new Set(keys.filter(Boolean))].map(key=>{
        if(this.buffers.has(key))return Promise.resolve();
        if(this.loading.has(key))return this.loading.get(key);
        const data=audioItems[key];if(!data)return Promise.resolve();
        const pending=fetch(data.src).then(response=>{
          if(!response.ok)throw Error("無法讀取語音 "+key+" ("+response.status+")");
          return response.arrayBuffer();
        }).then(bytes=>this.context.decodeAudioData(bytes))
          .then(buffer=>{this.buffers.set(key,buffer);})
          .catch(()=>{})
          .finally(()=>{this.loading.delete(key);});
        this.loading.set(key,pending);
        return pending;
      }));
    }
    duration(key){return this.buffers.get(key)?.duration||audioItems[key]?.duration||0;}
    voice(key,delay=.08,onEnd,rank=0){
      if(!this.context||!this.enabled||!key)return false;
      if(!this.buffers.has(key)){
        const token=this.audioRun;
        this.loadAudio([key]).then(()=>{if(token===this.audioRun&&this.enabled&&this.buffers.has(key))this.voice(key,delay,onEnd,rank);});return false;
      }
      if(this.voiceSource){try{this.voiceSource.stop();}catch{}}
      const source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=this.buffers.get(key);gain.gain.value=1.25*(rankProfiles[rank]?.voiceGain||1);source.connect(gain);gain.connect(this.master);
      this.sources.add(source);this.voiceSource=source;
      source.onended=()=>{this.sources.delete(source);if(this.voiceSource===source)this.voiceSource=null;source.disconnect();gain.disconnect();onEnd?.();};
      source.start(this.context.currentTime+delay);
      return true;
    }
    impact(level,spokenDuration=0){
      const key=rankProfiles[level]?.effect;
      if(!this.context||!this.enabled||!key)return;
      if(!this.buffers.has(key)){
        const token=this.audioRun;this.loadAudio([key]).then(()=>{if(token===this.audioRun&&this.enabled&&this.buffers.has(key))this.impact(level,spokenDuration);});return;
      }
      const source=this.context.createBufferSource(),gain=this.context.createGain();source.buffer=this.buffers.get(key);
      const at=this.context.currentTime,peak=this.limiter?1:.72;
      gain.gain.setValueAtTime(peak,at);
      // Retain the initial hit, then let the amplified voice sit in front.
      if(spokenDuration){
        gain.gain.setValueAtTime(peak,at+.025);
        gain.gain.linearRampToValueAtTime(peak*.20,at+.075);
        gain.gain.setValueAtTime(peak*.20,at+Math.max(.10,spokenDuration+.06));
        gain.gain.linearRampToValueAtTime(peak*.82,at+Math.max(.10,spokenDuration+.06)+.30);
      }
      source.connect(gain);gain.connect(this.master);this.sources.add(source);
      source.onended=()=>{this.sources.delete(source);source.disconnect();gain.disconnect();};source.start();
    }
    yakuHit(){
      const key='yaku_hit';if(!this.context||!this.enabled)return;
      if(!this.buffers.has(key)){
        const token=this.audioRun;this.loadAudio([key]).then(()=>{if(token===this.audioRun&&this.enabled&&this.buffers.has(key))this.yakuHit();});return;
      }
      const source=this.context.createBufferSource(),gain=this.context.createGain();
      source.buffer=this.buffers.get(key);gain.gain.value=.95;
      source.connect(gain);gain.connect(this.master);this.sources.add(source);
      source.onended=()=>{this.sources.delete(source);source.disconnect();gain.disconnect();};source.start();
    }
    tone(frequency,start,duration=.18,gain=.13,type='sine',endFrequency){
      if(!this.context||!this.enabled)return;
      const ctx=this.context,osc=ctx.createOscillator(),env=ctx.createGain(),at=ctx.currentTime+start;
      osc.type=type;osc.frequency.setValueAtTime(frequency,at);
      if(endFrequency)osc.frequency.exponentialRampToValueAtTime(endFrequency,at+duration);
      env.gain.setValueAtTime(.0001,at);env.gain.exponentialRampToValueAtTime(gain,at+.012);env.gain.exponentialRampToValueAtTime(.0001,at+duration);
      osc.connect(env);env.connect(this.master);this.sources.add(osc);
      osc.onended=()=>{this.sources.delete(osc);osc.disconnect();env.disconnect();};osc.start(at);osc.stop(at+duration+.02);
    }
    brush(gain=.12,duration=.15,frequency=1300,type='lowpass',delay=0){
      if(!this.context||!this.enabled)return;
      const ctx=this.context,buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,3);
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),env=ctx.createGain();source.buffer=buffer;filter.type=type;filter.frequency.value=frequency;env.gain.value=gain;source.connect(filter);filter.connect(env);env.connect(this.master);this.sources.add(source);
      source.onended=()=>{this.sources.delete(source);source.disconnect();filter.disconnect();env.disconnect();};source.start(ctx.currentTime+delay);
    }
    play(kind,index=0){
      if(!this.enabled)return;
      if(kind==='open'){this.brush(.17,.18,2000,'bandpass');this.tone(132,0,.28,.17,'triangle',54);}
      // The short impact is isolated from the user's 倍滿.mp4 reference.
      if(kind==='yaku')this.yakuHit();
      if(kind==='summary'){this.brush(.16,.14,1700,'bandpass');this.tone(142,0,.32,.2,'triangle',64);this.tone(820,.025,.16,.06,'sine',440);}
      if(kind==='count')this.tone(1750+index%3*85,0,.03,.023,'sine');
      if(kind==='finish'){this.brush(.15,.16,900);this.tone(104,0,.38,.22,'triangle',48);}
      if(kind==='tier')this.impact(index);
    }
    stop(){this.audioRun++;for(const source of this.sources){try{source.stop();}catch{}}this.sources.clear();this.voiceSource=null;}
  }
  function create({getSound,setSound,onComplete}){
    const dialog=$('soulDialog'),sound=new WinSound();
    let timers=[],frame=0,fireFrame=0,fxRun=0,run=0,snapshot=null,finished=false,started=false,rows=[],rowVoices=[],rankPlayed=false;
    function later(fn,ms){const id=setTimeout(fn,ms);timers.push(id);return id;}
    function cancel(stopAudio=true){run++;for(const t of timers)clearTimeout(t);timers=[];cancelAnimationFrame(frame);frame=0;if(stopAudio)sound.stop();}
    function visible(id){const node=$(id);node.classList.add('is-revealed');node.removeAttribute('aria-hidden');}
    function progress(text){$('soulProgress').replaceChildren(document.createTextNode(text));const small=document.createElement('small');small.textContent='雀魂和牌模式';$('soulProgress').append(small);}
    function updateSound(){const enabled=getSound();$('soulSound').setAttribute('aria-pressed',String(enabled));$('soulSound').setAttribute('aria-label',enabled?'關閉日文女聲及結算音效':'開啟日文女聲及結算音效');$('soulSound').querySelector('span').textContent=enabled?'聲音開啟':'已靜音';sound.setEnabled(enabled);}
    function rankSound(){
      if(rankPlayed)return;rankPlayed=true;
      const limit=snapshot.result.limit;
      const level=rankLevel(limit),key=tierKey(limit);
      if(limit){sound.impact(level,sound.duration(key));sound.voice(key,0,undefined,level);}
      else sound.play('finish');
    }
    function clearRankEffects(){
      fxRun++;cancelAnimationFrame(fireFrame);fireFrame=0;
      $('soulImpactFX').replaceChildren();$('soulScene').classList.remove('is-rank-impact');dialog.classList.remove('has-rank-impact');
    }
    function fireBurst(profile,level,box,bounds,stamp){
      const canvas=document.createElement('canvas');canvas.className='rank-fire-canvas';box.append(canvas);
      const ctx=canvas.getContext('2d');if(!ctx){canvas.remove();return;}
      // Render at a capped scale, keeping mobile GPUs responsive.
      const dpr=Math.min(devicePixelRatio||1,1.5);
      canvas.width=Math.ceil(bounds.width*dpr);canvas.height=Math.ceil(bounds.height*dpr);
      canvas.style.width=bounds.width+'px';canvas.style.height=bounds.height+'px';ctx.scale(dpr,dpr);
      const cx=stamp.left+stamp.width/2-bounds.left,cy=stamp.top+stamp.height*.66-bounds.top;
      const uiScale=globalThis.PageLayout?.scale?.()||1;
      const unit=Math.min(stamp.width*.66,125*uiScale)*profile.fireScale;
      const born=performance.now(),token=fxRun,life=profile.fireTime;
      const licks=Array.from({length:profile.flames},(_,i)=>({
        phase:i*2.399963,spread:(i/(profile.flames-1)-.5)*2.7,
        size:.58+(i*13%11)/13,delay:(i%5)*.019
      }));
      function draw(now){
        if(token!==fxRun||!dialog.open){fireFrame=0;return;}
        const t=(now-born)/1000;ctx.clearRect(0,0,bounds.width,bounds.height);
        if(t>life){canvas.remove();fireFrame=0;return;}
        const attack=1-Math.exp(-t*28),fade=Math.pow(Math.max(0,1-t/life),1.25);
        const blast=attack*Math.exp(-t*3.9),energy=fade*(.34+.66*Math.exp(-t*1.5));
        ctx.globalCompositeOperation='lighter';
        const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,unit*(1.5+blast));
        glow.addColorStop(0,`rgba(255,226,107,${energy*.43})`);
        glow.addColorStop(.3,`rgba(255,103,17,${energy*.32})`);glow.addColorStop(1,'rgba(182,25,4,0)');
        ctx.fillStyle=glow;ctx.fillRect(cx-unit*3,cy-unit*3,unit*6,unit*6);
        ctx.globalCompositeOperation='source-over';
        for(const f of licks){
          if(t<f.delay)continue;
          const sway=Math.sin(t*9+f.phase),pulse=.88+.12*Math.sin(t*17+f.phase);
          const rootX=cx+f.spread*unit*(.40+blast*.35),rootY=cy+unit*.11;
          const height=unit*f.size*(.80+blast*1.28)*pulse*attack;
          const bend=f.spread*unit*(.20+blast*.48)+sway*unit*.13;
          const width=unit*(.17+.10*f.size)*Math.max(.4,energy);
          const tipX=rootX+bend+sway*unit*.16,tipY=rootY-height;
          const flame=ctx.createLinearGradient(rootX,rootY,tipX,tipY);
          flame.addColorStop(0,`rgba(255,204,62,${energy*.58})`);
          flame.addColorStop(.28,`rgba(255,150,22,${energy*.86})`);
          flame.addColorStop(.65,`rgba(247,68,5,${energy*.75})`);
          flame.addColorStop(.88,`rgba(211,38,2,${energy*.34})`);
          flame.addColorStop(1,'rgba(239,28,1,0)');
          ctx.fillStyle=flame;ctx.beginPath();ctx.moveTo(rootX-width,rootY);
          ctx.bezierCurveTo(rootX-width*1.3,rootY-height*.36,tipX-width*.72-bend*.12,tipY+height*.31,tipX,tipY);
          ctx.bezierCurveTo(tipX+width*.32,tipY+height*.34,rootX+width*1.25,rootY-height*.28,rootX+width,rootY);
          ctx.quadraticCurveTo(rootX,rootY+width*.6,rootX-width,rootY);ctx.fill();
          if((f.phase/2.399963|0)%3===0){
            const core=ctx.createLinearGradient(rootX,rootY,rootX,rootY-height*.58);
            core.addColorStop(0,`rgba(255,247,174,${energy*.72})`);core.addColorStop(.5,`rgba(255,206,62,${energy*.44})`);core.addColorStop(1,'rgba(255,150,15,0)');
            ctx.fillStyle=core;ctx.beginPath();ctx.moveTo(rootX-width*.45,rootY);
            ctx.bezierCurveTo(rootX-width*.55,rootY-height*.24,rootX+bend*.4,rootY-height*.33,rootX+bend*.5,rootY-height*.58);
            ctx.quadraticCurveTo(rootX+width*.65,rootY-height*.19,rootX+width*.45,rootY);ctx.closePath();ctx.fill();
          }
        }
        // Yakuman sends two curved jets outwards, like the reference fire burst.
        if(level>=4){
          for(const side of [-1,1]){
            const jetEnergy=energy*Math.exp(-t*3.2),curl=unit*(.83+blast*.45);
            const jet=ctx.createLinearGradient(cx,cy,cx+side*unit*1.8,cy-curl);
            jet.addColorStop(0,`rgba(255,235,126,${jetEnergy*.85})`);jet.addColorStop(.55,`rgba(255,133,20,${jetEnergy*.86})`);jet.addColorStop(1,`rgba(255,63,9,${jetEnergy*.48})`);
            ctx.fillStyle=jet;ctx.beginPath();ctx.moveTo(cx+side*unit*.25,cy);
            ctx.bezierCurveTo(cx+side*unit*.85,cy-unit*.08,cx+side*unit*2.1*attack,cy-unit*.25,cx+side*unit*1.95*attack,cy-curl*.85);
            ctx.bezierCurveTo(cx+side*unit*1.88*attack,cy-curl*1.13,cx+side*unit*1.52*attack,cy-curl*.97,cx+side*unit*1.60*attack,cy-curl*.88);
            ctx.bezierCurveTo(cx+side*unit*1.91*attack,cy-curl*1.10,cx+side*unit*1.72*attack,cy-unit*.32,cx+side*unit*.45,cy-unit*.10);
            ctx.closePath();ctx.fill();
          }
        }
        ctx.globalCompositeOperation='lighter';
        for(let i=0;i<level*7;i++){
          const age=t-(i%8)*.035;if(age<0)continue;
          const vx=Math.sin(i*2.399963)*unit*(.55+(i%5)*.21);
          const x=cx+vx*(1-Math.exp(-age*3)),y=cy-unit*(.7+(i%9)*.21)*age+unit*.16*age*age;
          const alpha=Math.max(0,1-age/(.8+(i%5)*.32))*fade;
          if(alpha<=0)continue;
          ctx.fillStyle=`rgba(255,${170+i%4*20},${80+i%3*35},${alpha})`;
          ctx.beginPath();ctx.ellipse(x,y,(.8+i%3*.45)*Math.max(.2,fade)*uiScale,(2+i%4)*uiScale,Math.sin(i),0,Math.PI*2);ctx.fill();
        }
        fireFrame=requestAnimationFrame(draw);
      }
      fireFrame=requestAnimationFrame(draw);
    }
    function showRankEffects(){
      const level=rankLevel(snapshot.result.limit),profile=rankProfiles[level],uiScale=globalThis.PageLayout?.scale?.()||1;
      if(!profile||dialog.classList.contains('has-rank-impact'))return;
      dialog.classList.add('has-rank-impact');
      if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const scene=$('soulScene'),box=$('soulImpactFX'),bounds=scene.getBoundingClientRect(),stamp=$('soulTier').getBoundingClientRect();
      box.style.setProperty('--burst-x',`${stamp.left+stamp.width/2-bounds.left}px`);
      box.style.setProperty('--burst-y',`${stamp.top+stamp.height/2-bounds.top}px`);
      const glow=document.createElement('i');glow.className='rank-impact-glow';
      const flash=document.createElement('i');flash.className='rank-impact-flash';box.append(glow,flash);
      // The title's entrance transform is initially enlarged; use its final
      // layout box as the origin so fire does not launch from a scaled edge.
      const title=$('soulTier');let layoutX=0,layoutY=0;
      for(let node=title;node&&node!==scene;node=node.offsetParent){layoutX+=node.offsetLeft;layoutY+=node.offsetTop;}
      const origin={left:bounds.left+layoutX,top:bounds.top+layoutY,width:title.offsetWidth,height:title.offsetHeight};
      box.style.setProperty('--burst-x',`${origin.left+origin.width/2-bounds.left}px`);
      box.style.setProperty('--burst-y',`${origin.top+origin.height/2-bounds.top}px`);
      fireBurst(profile,level,box,bounds,origin);
      for(let i=0;i<profile.rings;i++){
        const ring=document.createElement('i');ring.className='rank-impact-ring';ring.style.setProperty('--ring-delay',`${i*.13}s`);box.append(ring);
      }
      for(let i=0;i<profile.sparks;i++){
        const spark=document.createElement('i'),angle=i*2.399963,reach=.45+(i%7)*.09;
        spark.className='rank-impact-spark';spark.style.setProperty('--spark-x',`${Math.cos(angle)*bounds.width*(.12+level*.034)*reach}px`);
        spark.style.setProperty('--spark-y',`${Math.sin(angle)*bounds.height*(.08+level*.025)*reach}px`);
        spark.style.setProperty('--spark-delay',`${(i%5)*.018}s`);spark.style.setProperty('--spark-size',`${(2+(i%3)+level*.35)*uiScale}px`);box.append(spark);
      }
      scene.classList.add('is-rank-impact');
    }
    function revealRank(){
      visible('soulTier');visible('soulPayments');showRankEffects();rankSound();
    }
    function complete(audible=true){
      if(finished||!snapshot)return;
      cancel(!(audible&&rankPlayed));finished=true;
      rows.forEach(row=>{row.classList.add('is-revealed');row.removeAttribute('aria-hidden');});
      ['soulSummary','soulScorebar','soulTier','soulPayments'].forEach(visible);
      $('soulTotal').textContent=fmt(snapshot.result.total);$('soulSkip').hidden=true;$('soulConfirm').hidden=false;$('soulReplay').hidden=false;
      progress('結算完成');if(audible){showRankEffects();rankSound();}
      onComplete(snapshot.key);
    }
    function countScore(onDone){
      const key=run,began=performance.now(),duration=700,total=snapshot.result.total;let tick=-1;
      function step(now){
        if(key!==run||finished)return;
        const elapsed=Math.min((now-began)/duration,1),eased=1-Math.pow(1-elapsed,3),value=elapsed===1?total:Math.floor(total*eased/100)*100;
        $('soulTotal').textContent=fmt(value);
        const nextTick=Math.floor(elapsed*9);if(nextTick!==tick){tick=nextTick;sound.play('count',tick);}
        if(elapsed<1)frame=requestAnimationFrame(step);
        else{frame=0;onDone?.();}
      }
      frame=requestAnimationFrame(step);
    }
    function appendTiles(h){
      const rack=$('soulTiles');
      rack.innerHTML=h.display;
      [...rack.children].forEach((item,i)=>item.style.setProperty('--delay',Math.min(i,18)*.023+'s'));
    }
    function prepare(){
      const {state:s,answer:a,result:r}=snapshot,isHand=s.entry==='hand',yakuman=isHand?a.yakuman:s.mode==='yakuman'?s.yakuman:0,han=isHand?a.han:s.han,fu=isHand?a.fu:s.fu;
      clearRankEffects();const level=rankLevel(r.limit),profile=rankProfiles[level],uiScale=globalThis.PageLayout?.scale?.()||1;dialog.dataset.rankLevel=String(level);
      if(profile){
        for(const [key,value] of Object.entries({'--rank-rgb':profile.rgb,'--rank-shake':profile.shake*uiScale+'px','--rank-quake-time':profile.quake+'s',
          '--rank-flash':profile.flash,'--rank-stamp-from':profile.stamp,'--rank-font-scale':profile.font,'--rank-ring-scale':profile.spread,
          '--rank-glow':profile.glow*uiScale+'px','--rank-fx-time':(.9+level*.35)+'s'}))dialog.style.setProperty(key,String(value));
      }
      $('soulContext').textContent=`${s.dealer?'莊家':'閒家'} · ${s.method==='ron'?'榮和':'自摸'}${isHand?' · '+(a.closed?'門前':'副露'):''}`;
      $('soulCallout').textContent=s.method==='ron'?'榮和':'自摸';appendTiles(s.hand);
      $('soulIndicatorLine').hidden=!isHand;$('soulIndicatorNote').hidden=!isHand;
      $('soulIndicators').innerHTML=s.hand.indicators;
      $('soulIndicatorNote').textContent=s.hand.note;
      const values=isHand?a.yaku:[{name:yakuman?'手動役滿':'手動番數',han:yakuman?0:han,yakuman,bonus:false}];
      const box=$('soulYakus');box.replaceChildren();box.classList.toggle('is-many',values.length>5);rows=[];rowVoices=values.map(y=>voiceKey(y.name));rankPlayed=false;
      for(const y of values){
        const row=document.createElement('div');row.className='soul-yaku'+(y.bonus?' is-bonus':'');row.setAttribute('role','listitem');row.setAttribute('aria-hidden','true');
        const name=document.createElement('span');name.className='soul-yaku-name';name.textContent=y.name;
        const value=document.createElement('span');value.className='soul-yaku-value'+(y.yakuman?' is-yakuman':'');
        if(y.yakuman)value.textContent=y.yakuman===1?'役滿':`×${y.yakuman} 役滿`;
        else{const b=document.createElement('b');b.textContent=String(y.han);const small=document.createElement('small');small.textContent='番';value.append(b,small);}
        row.append(name,value);box.append(row);rows.push(row);
      }
      box.scrollTop=0;
      $('soulHan').classList.toggle('is-yakuman',Boolean(yakuman));$('soulHanValue').textContent=yakuman?(yakuman===1?'役滿':`×${yakuman}`):(han===13&&!isHand?'13+':String(han));$('soulHanUnit').textContent=yakuman?(yakuman===1?'':'役滿'):'番';
      $('soulFu').textContent=yakuman?'役滿不計符':!isHand&&han>=5?'固定點數':`${fu} 符`;
      const title=$('soulTier'),artKey=tierNames[r.limit],hasArt=Boolean(artKey&&titleArt[artKey]),longTitle=hasArt&&(r.limit||'').length>3;
      title.replaceChildren();title.classList.toggle('is-art',hasArt);title.classList.toggle('is-long',longTitle);
      $('soulScorebar').classList.toggle('has-long-title',longTitle);
      title.dataset.rankArt=hasArt?artKey:'';
      title.setAttribute('aria-label',r.limit||'和牌');title.setAttribute('role','img');
      if(hasArt){
        const art=document.createElement('img');art.className='soul-tier-art';art.src=titleArt[artKey];art.alt='';art.setAttribute('aria-hidden','true');art.draggable=false;
        title.append(art);
      }else title.textContent=r.limit||'和牌';
      $('soulScoreParts').textContent=`和牌 ${fmt(r.handPoints)} ＋ 本場 ${fmt(r.honbaPoints)} ＋ 供託 ${fmt(r.riichiPoints)}`;
      $('soulPayments').textContent=r.payments.map(p=>`${p.who}${p.count>1?'各':''}付 ${fmt(p.amount)} 點${p.count>1?' × '+p.count+' 人':''}`).join('　／　');
      $('soulTotal').textContent='0';
      ['soulSummary','soulScorebar','soulTier','soulPayments'].forEach(id=>{$(id).classList.remove('is-revealed');$(id).setAttribute('aria-hidden','true');});
      $('soulSkip').hidden=false;$('soulConfirm').hidden=true;$('soulReplay').hidden=true;progress('展示和牌手牌');
      $('soulPetals').replaceChildren();for(let i=0;i<12;i++){const petal=document.createElement('i');petal.className='soul-petal';petal.style.setProperty('--x',`${i*8+2}%`);petal.style.setProperty('--delay',`${i*.7}s`);petal.style.setProperty('--duration',`${7+i%4}s`);$('soulPetals').append(petal);}
    }
    function animate(){
      cancel();finished=false;prepare();sound.unlock(getSound());updateSound();
      const opening=snapshot.state.method==='ron'?'ron':'tsumo',rank=tierKey(snapshot.result.limit),effect=rankProfiles[rankLevel(snapshot.result.limit)]?.effect;
      const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(reduced)complete(false);else sound.play('open');
      const token=run;
      if(!reduced)progress('準備日文女聲');
      const active=()=>token===run&&dialog.open&&(!finished||reduced);
      sound.loadAudio([opening,...rowVoices,rank,effect,'yaku_hit']).then(()=>{
        if(!active())return;
        function startRows(){
          if(!active())return;let end=0;
          rows.forEach((row,i)=>{
            const key=rowVoices[i];
            later(()=>{
              if(!active())return;
              if(!reduced){row.classList.add('is-revealed');row.removeAttribute('aria-hidden');const box=$('soulYakus');if(row.offsetTop+row.offsetHeight>box.offsetTop+box.clientHeight)box.scrollTo({top:row.offsetTop-box.offsetTop+row.offsetHeight-box.clientHeight,behavior:'smooth'});progress('役種判定 '+(i+1)+' / '+rows.length);sound.play('yaku');}
              sound.voice(key,VOICE_LEAD/1000);
            },end);
            end+=Math.max(620,Math.ceil(sound.duration(key)*1000)+YAKU_PAUSE);
          });
          if(reduced){later(rankSound,end+AFTER_SCORE_PAUSE);return;}
          later(()=>{visible('soulSummary');progress('番符確定');sound.play('summary');},end+100);
          later(()=>{
            visible('soulScorebar');progress('正在結算點數');
            countScore(()=>{
              if(!active())return;progress('點數確定');
              // This pause begins after the final displayed point value, not
              // after an estimated animation duration.
              later(()=>{
                if(!active())return;revealRank();
                later(()=>complete(),Math.max(1500,Math.ceil(sound.duration(rank)*1000)+250));
              },AFTER_SCORE_PAUSE);
            });
          },end+720);
        }
        let openingEnded=false;
        function afterOpening(){
          if(openingEnded||!active())return;openingEnded=true;
          if(!reduced)progress('和牌成立');
          // The reveal sound leads the speech by 80ms. The next spoken yaku
          // therefore starts exactly 1s after the opening audio ends.
          later(startRows,OPENING_PAUSE-VOICE_LEAD);
        }
        if(!reduced)progress('展示和牌手牌');
        const played=sound.voice(opening,.025,afterOpening);
        if(!played)later(afterOpening,25+sound.duration(opening)*1000);
      });
    }
    function play(data){
      cancel();snapshot=JSON.parse(JSON.stringify(data));started=true;finished=false;
      document.body.classList.add('soul-playing');
      if(!dialog.open)dialog.showModal();dialog.scrollTop=0;animate();$(finished?'soulConfirm':'soulSkip').focus({preventScroll:true});
    }
    function close(){if(started&&!finished)complete(false);dialog.close();}
    $('soulSkip').addEventListener('click',()=>{complete();$('soulConfirm').focus({preventScroll:true});});
    $('soulConfirm').addEventListener('click',close);$('soulClose').addEventListener('click',close);
    $('soulReplay').addEventListener('click',()=>{animate();$(finished?'soulConfirm':'soulSkip').focus({preventScroll:true});});
    $('soulSound').addEventListener('click',()=>{setSound(!getSound());updateSound();});
    dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
    dialog.addEventListener('close',()=>{if(started&&!finished)complete(false);cancel();clearRankEffects();document.body.classList.remove('soul-playing');started=false;});
    return {play,setSound:updateSound};
  }
  globalThis.SoulWin=Object.freeze({create,voiceKey,tierKey,voiceDuration,rankLevel});
})();

