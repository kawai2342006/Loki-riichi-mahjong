// Controlled, legal positions for inspecting the same announcement and win
// effects as a normal hand. Each preset gets a fresh board and a fixed deck.
const StudioTestScenarios = (() => {
  const waiting = [0,1,2,9,10,11,18,19,20,31,31,31,29];
  const spare = [3,5,6,10,13,15,19,21,23,24,30];
  const presets = {
    draw: { hand: waiting },
    tsumogiri: { hand: [...waiting, 15], drawnCut: true },
    tedashi: { hand: [...waiting, 22], innerCut: 10 },
    chi: { hand: [1,2,...spare], discard: 0 },
    pon: { hand: [32,32,...spare], discard: 32 },
    daiminkan: { hand: [32,32,32,...spare.slice(0,10)], discard: 32 },
    ankan: { hand: [27,27,27,27,0,1,2,9,10,11,18,19,31,33] },
    kakan: { hand: [0,2,5,7,9,11,14,18,21,30,4], pon: 4 },
    reach: { hand: [...waiting,15] },
    ron: { hand: waiting, discard: 29 },
    tsumo: { hand: [...waiting,29] }
  };
  const seats = [0,1,2,3];
  const scenicRivers = [[6,16,25],[7,17,26],[8,21,30],[5,23,33]];

  function create(kind, actor) {
    const preset = Object.hasOwn(presets,kind) ? presets[kind] : null;
    if (!preset || !seats.includes(actor)) throw Error("找不到指定的測試場景");

    const r = Game.start("east",["balanced","balanced","balanced"],1,0);
    const previousSeat = (actor+3)%4;
    const fromDiscard = Number.isInteger(preset.discard);
    r.turn = fromDiscard ? previousSeat : actor;
    const deck = Array.from({length:136},(_,i)=>(47+i*37)%136);
    const reserve = type => {
      const index = deck.findIndex(id=>MJ.type(id)===type);
      if (index<0) throw Error("測試場景的牌張已用盡");
      return deck.splice(index,1)[0];
    };

    r.ps.forEach(p=>{p.hand=[];p.draw=null;});
    const player = r.ps[actor];
    const previewMeldRow = actor!==0 && fromDiscard && kind!=="ron";
    player.hand = (previewMeldRow?preset.hand.slice(0,-6):preset.hand).map(reserve);
    const cut = fromDiscard ? reserve(preset.discard) : null;

    function addInitialMeld(kind, tileTypes, source) {
      const tiles = tileTypes.map(reserve);
      player.melds.push({kind,ids:tiles,from:source,calledId:tiles[0]});
      r.ps[source].river.push({id:tiles[0],ts:++r.ts,called:true,ri:false,drawn:false});
      r.called=true;
    }
    if (previewMeldRow) {
      addInitialMeld("chi",[24,25,26],previousSeat);
      addInitialMeld("pon",[28,28,28],(actor+1)%4);
    }
    if (Number.isInteger(preset.pon)) addInitialMeld("pon",Array(3).fill(preset.pon),previousSeat);
    for (let step=0;step<3;step++) {
      for (const i of seats) {
        r.ps[i].river.push({id:reserve(scenicRivers[i][step]),ts:++r.ts,called:false,ri:false,drawn:false});
      }
    }
    r.ps.forEach((p,i)=>{
      if (i!==actor) p.hand=deck.splice(0,13);
      if (i===r.turn && kind!=="draw") {
        if (fromDiscard) p.hand.push(cut);
        p.draw=p.hand.at(-1);
      }
    });
    r.dead=deck.splice(-14);
    r.live=deck;
    const initial=Game.clone(r);
    const steps=[];
    const record = event => {
      if (!event) throw Error("測試場景未能完成動作");
      steps.push({state:Game.clone(r),event});
    };
    const replies = new Map(seats.map(i=>[i,null]));

    if (kind==="draw") {
      Game.draw(r,actor,false);
      record({kind,i:actor,id:player.draw});
    } else if (kind==="tsumogiri") {
      const id=player.draw;
      if (!Game.discard(r,actor,id,false)) throw Error("測試場景無法摸切");
      record({kind:"discard",i:actor,id,reach:false});
      record(Game.resolve(r,null,true,replies));
    } else if (kind==="tedashi") {
      const id=player.hand.find(t=>MJ.type(t)===preset.innerCut && t!==player.draw) ?? player.hand[5];
      if (!Game.discard(r,actor,id,false)) throw Error("測試場景無法手切");
      record({kind:"discard",i:actor,id,reach:false});
      record(Game.resolve(r,null,true,replies));
    } else if (fromDiscard) {
      if (!Game.discard(r,previousSeat,cut)) throw Error("測試場景無法打出牌張");
      record({kind:"discard",i:previousSeat,id:cut});
      const claim=Game.claims(r,actor).find(action=>action.kind===kind);
      if (!claim) throw Error("測試場景缺少合法的鳴牌");
      replies.set(actor,claim);
      record(Game.resolve(r,null,true,replies));
    } else if (kind==="reach") {
      const id=player.draw;
      if (!Game.discard(r,actor,id,true)) throw Error("測試場景無法立直");
      record({kind:"discard",i:actor,id,reach:true});
      record(Game.resolve(r,null,true,replies));
    } else {
      const action=Game.ownActions(r,actor).find(choice=>choice.kind===kind);
      if (!action || !Game.act(r,actor,action)) throw Error("測試場景缺少合法動作");
      if (kind==="tsumo") record({kind,i:actor,id:player.draw});
      else {
        record({kind:"declare-kan",method:kind,i:actor,id:r.pending.id});
        record(Game.resolve(r,null,true,replies));
      }
    }
    return {initial,steps};
  }

  return {kinds:Object.keys(presets),create};
})();
