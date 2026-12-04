
// Converts Studio replay steps to the mjai events visible to one seat.
const MortalTimeline = (() => {
  const honors = ["E", "S", "W", "N", "P", "F", "C"];
  const tile = id => {
    if (!Number.isInteger(id)) throw Error("Missing mjai tile");
    const type = id >> 2;
    return type < 27
      ? (type % 9 + 1) + "mps"[Math.floor(type / 9)] + ([16, 52, 88].includes(id) ? "r" : "")
      : honors[type - 27];
  };

  function events(record, at = record.steps.length, seat = 0) {
    const first = record.initial;
    if (!first || record.partial || first.ts !== 0 || first.phase !== "turn" ||
        first.turn !== first.dealer || first.ps.some(p => p.melds.length)) {
      return null;
    }
    const dealer = first.dealer;
    const players = first.ps.map(p => ({ draw: p.draw, melds: p.melds, riichi: p.riichi }));
    const player = first.ps[seat];
    const concealed = player.hand.filter(id => id !== player.draw);
    if (concealed.length !== 13) return null;
    const output = [{
      type: "start_kyoku",
      bakaze: honors[Math.floor(first.kyoku / 4)], kyoku: first.kyoku % 4 + 1,
      honba: first.honba, kyotaku: first.sticks, oya: dealer,
      scores: first.ps.map(p => p.points), dora_marker: tile(first.dead[4]),
      tehais: first.ps.map((_, index) => index === seat ? concealed.map(tile) : Array(13).fill("?"))
    }];
    const draw = actor => output.push({ type: "tsumo", actor, pai: actor === seat ? tile(players[actor].draw) : "?" });
    draw(dealer);
    let pending = first.pending, kans = first.kanCount;
    for (let index = 0; index < at; index++) {
      const { event, state, players: delta } = record.steps[index];
      const previousPending = pending;
      if ("pending" in state) pending = state.pending;
      let discard;
      for (const [seat, changes] of delta) {
        if ("draw" in changes) players[seat].draw = changes.draw;
        if ("melds" in changes) players[seat].melds = changes.melds;
        if ("riichi" in changes) {
          if (changes.riichi && !players[seat].riichi && previousPending?.declare && previousPending.source === seat) {
            output.push({ type: "reach_accepted", actor: seat });
          }
          players[seat].riichi = changes.riichi;
        }
        if (seat === event.i && changes.drop?.length) discard = changes.drop[0];
      }
      const actor = event.i;
      switch (event.kind) {
        case "discard":
          if (event.reach) output.push({ type: "reach", actor });
          output.push({ type: "dahai", actor, pai: tile(discard.id), tsumogiri: discard.drawn });
          break;
        case "draw":
          draw(actor);
          break;
        case "chi":
        case "pon":
        case "daiminkan": {
          const meld = players[actor].melds.at(-1);
          output.push({
            type: event.kind, actor, target: meld.from, pai: tile(meld.calledId),
            consumed: meld.ids.filter(id => id !== meld.calledId).map(tile)
          });
          break;
        }
        case "declare-kan": {
          if (event.method === "ankan") {
            output.push({ type: "ankan", actor, consumed: pending.action.ids.map(tile) });
          } else {
            const meld = players[actor].melds[pending.action.index];
            output.push({ type: "kakan", actor, pai: tile(pending.id), consumed: meld.ids.map(tile) });
          }
          break;
        }
      }
      if (event.rinshan) {
        const total = state.kanCount ?? kans;
        while (kans < total) {
          kans++;
          output.push({ type: "dora", dora_marker: tile(first.dead[4 + 2 * kans]) });
        }
        draw(actor);
      }
    }
    return output;
  }

  function label(action, pending) {
    switch (action.kind) {
      case "tile": {
        const id = action.id;
        const red = [16, 52, 88].indexOf(id);
        return red < 0 ? id >> 2 : 34 + red;
      }
      case "reach": return 37;
      case "chi": return 38 + action.ids.filter(id => (id >> 2) < (pending.id >> 2)).length;
      case "pon": return 41;
      case "daiminkan":
      case "ankan":
      case "kakan": return 42;
      case "ron":
      case "tsumo": return 43;
      case "nine": return 44;
      case "pass": return 45;
      default: return null;
    }
  }

  function ratings(choices, q, kanQ) {
    const available = choices.filter(choice => Number.isFinite(q[choice.label]));
    if (!available.length) return [];
    const lowest = Math.min(...available.map(choice => q[choice.label]));
    const highest = Math.max(...available.map(choice => q[choice.label]));
    const kanHighest = kanQ ? Math.max(...kanQ.filter(Number.isFinite)) : -Infinity;
    return available.map(choice => {
      const value = q[choice.label];
      const kan = choice.kanTile == null || !kanQ ? null : kanQ[choice.kanTile];
      const fraction = value === highest ? 1 : (value - lowest) / Math.max(1e-6, highest - lowest);
      return { ...choice, q: value, kanQ: Number.isFinite(kan) ? kan : null,
        fraction, score: Math.round(fraction * 100), preferred: value === highest &&
          (!Number.isFinite(kan) || kan === kanHighest) };
    }).sort((a, b) => b.q - a.q || (b.kanQ ?? -Infinity) - (a.kanQ ?? -Infinity));
  }

  return { events, label, ratings };
})();
const MortalRuntime = (() => {
  let worker, failure, ready = false, nextId = 0;
  const pending = new Map();

  function failed(error) {
    failure = error;
    worker?.terminate();
    worker = null;
    ready = false;
    pending.forEach(item => {
      clearTimeout(item.timer);
      item.reject(error);
    });
    pending.clear();
  }

  function start() {
    if (failure) throw failure;
    if (worker) return worker;
    try {
      worker = new Worker("./assets/studio/mortal/worker.js");
    } catch (error) {
      failed(error);
      throw error;
    }
    worker.addEventListener("message", ({ data }) => {
      if (data.ready) {
        ready = true;
        return;
      }
      if (data.startupError) {
        failed(Error(data.startupError));
        return;
      }
      const task = pending.get(data.id);
      if (!task) return;
      pending.delete(data.id);
      clearTimeout(task.timer);
      if (data.error) task.reject(Error(data.error));
      else task.resolve(data);
    });
    worker.addEventListener("error", event => failed(Error(event.message || "Worker error")));
    try {
      worker.postMessage({ init: true });
      return worker;
    } catch (error) {
      failed(error);
      throw error;
    }
  }

  const holds = new WeakMap();
  function request(record, index, choices, seat = 0, afterReach = false) {
    if (!record?.initial || !choices.length) return Promise.resolve([]);
    let positions = holds.get(record);
    if (!positions) holds.set(record, positions = new Map());
    const key = `${index}/${seat}/${Number(afterReach)}`;
    const kan = choices.filter(choice => choice.kanTile != null).length > 1;
    let evaluation = positions.get(key);
    if (!evaluation || (kan && !evaluation.kan)) {
      const promise = Promise.resolve().then(() => {
        const events = MortalTimeline.events(record, index, seat);
        if (!events) return null;
        if (afterReach) events.push({ type: "reach", actor: seat });
        return new Promise((resolve, reject) => {
          const connection = start();
          const id = ++nextId;
          const timer = setTimeout(() => failed(Error("Mortal inference timed out")), ready ? 30000 : 150000);
          pending.set(id, { resolve, reject, timer });
          try { connection.postMessage({ id, events, kan, seat }); }
          catch (error) { clearTimeout(timer); pending.delete(id); reject(error); }
        });
      });
      evaluation = { kan, promise };
      positions.set(key, evaluation);
    }
    return evaluation.promise.then(result => result ? MortalTimeline.ratings(choices, result.q, result.kanQ) : []);
  }
  return { request };
})();
