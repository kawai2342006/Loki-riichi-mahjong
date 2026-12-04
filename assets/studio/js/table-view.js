
// One adapter for live positions and all supported replay snapshots.
const MoonStudio = (() => {
  const table = document.querySelector("#table");
  const layer = document.querySelector("#moon-layer");
  const canvasHost = document.querySelector("#moon-canvas");
  const legacy = document.querySelector("#studio-legacy-table");
  const dial = document.querySelector("#moon-dial");
  const dora = document.querySelector("#moon-dora");
  const dialSeats = Array.from(dial.querySelectorAll(".dial-seat"));
  const effects = document.querySelector("#seat-effects");
  const description = document.querySelector("#moon-description");
  const seats = Array.from({ length: 4 }, (_, i) => document.querySelector("#moon-seat-" + i));
  const note = document.querySelector("#flat-table-note");
  let board = null;
  let unavailable = typeof ResizeObserver === "undefined";
  let lastFrame = "";
  let lastIndicators = null;

  function wantsBoard() {
    return !unavailable && table.offsetWidth >= 560;
  }

  function setView(useBoard) {
    if (!useBoard && board) {
      board.dispose();
      board = null;
      lastFrame = "";
    }
    layer.hidden = !useBoard;
    legacy.hidden = useBoard;
    table.classList.toggle("moon-view", useBoard);
    table.closest(".game-shell").classList.toggle("moon-enabled", useBoard);
    note.hidden = useBoard;
  }

  function boardState(snapshot, call, winners, sortedHand, bonusCount) {
    const bonus = id => bonusCount(id, snapshot.dora) > 0;
    const players = snapshot.ps.map((player, seat) => {
      const winner = winners.get(seat);
      const hand = winner?.hand ?? sortedHand(player);
      return {
        hand,
        bonusTiles: new Set(hand.filter(bonus)),
        drawn: winner?.id ?? (player.hand.includes(player.draw) ? player.draw : null),
        winningTile: winner?.id ?? null,
        riichi: player.riichi,
        river: player.river.filter(discard => !discard.called).map(discard => ({
          tile: discard.id,
          order: discard.ts,
          sideways: !!discard.ri,
          bonus: bonus(discard.id)
        })),
        melds: player.melds.slice().reverse().map(meld => ({
          slots: Art.meldSlots(meld, seat).map(slot => ({
            ...slot,
            bonus: !slot.hidden && bonus(slot.id),
            addedBonus: slot.added != null && bonus(slot.added)
          }))
        }))
      };
    });
    if (call && call.source != null) {
      const source = players[call.source].river.find(discard => discard.tile === call.id);
      if (source) source.calling = true;
    }
    return players;
  }

  function highlight(tile) {
    const target = tile == null ? null : MJ.type(tile);
    if (board) board.highlightRiver(target);
    else {
      for (const cell of legacy.querySelectorAll(".river-cell[data-type]")) {
        cell.firstElementChild.classList.toggle("matches-pick", +cell.dataset.type === target);
      }
    }
  }

  function describe(players, names, showHands) {
    const name = id => MJ.name(MJ.key(id));
    const row = (label, values) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = label + "：" + (values.length ? values.join("、") : "無");
      return paragraph;
    };
    description.replaceChildren(...players.flatMap((player, seat) => {
      const label = names[seat];
      const river = player.river.map(entry => name(entry.tile) + (entry.sideways ? "（立直）" : "") +
        (entry.bonus ? "（寶牌）" : ""));
      const melds = player.melds.map(meld => meld.slots.flatMap(slot =>
        [slot.hidden ? "蓋牌" : name(slot.id), ...(slot.added == null ? [] : [name(slot.added)])]).join(" "));
      const rows = [row(label + "牌河", river), row(label + "副露", melds)];
      if (player.winningTile !== null) rows.push(row(label + "和牌手牌", player.hand.map(name)));
      else if (showHands && seat) rows.push(row(label + "手牌", player.hand.map(name)));
      return rows;
    }));
  }

  function renderCounters(snapshot, activeSeat, roundLabel, names, number) {
    dial.querySelector(".dial-round").textContent = roundLabel;
    dial.querySelector(".dial-count b").textContent = snapshot.liveCount;
    dial.querySelector(".dial-a11y").textContent = activeSeat == null ? "" : names[activeSeat] + "出牌";
    dialSeats.forEach((element, index) => {
      const active = index === activeSeat;
      const wind = MJ.seat(snapshot, index);
      element.classList.toggle("dial-current", active);
      element.classList.toggle("dial-east", wind === 0);
      element.querySelector(".dial-wind").textContent = MJ.WINDS[wind];
      element.querySelector(".dial-points").textContent = number(snapshot.ps[index].points);
      element.setAttribute("aria-label", names[index] + "，" + MJ.WINDS[wind] + "家，" + number(snapshot.ps[index].points) + "點");
    });
    const indicatorKey = snapshot.dora.join(",");
    if (indicatorKey !== lastIndicators) {
      dora.querySelector(".dora-tiles").innerHTML = snapshot.dora.map(id => Art.tile(MJ.key(id))).join("") +
        Array.from({ length: Math.max(0, 5 - snapshot.dora.length) }, () => Art.back()).join("");
      lastIndicators = indicatorKey;
    }
    dora.querySelector("[data-count=honba]").textContent = snapshot.honba;
    dora.querySelector("[data-count=sticks]").textContent = snapshot.sticks;
  }

  function render(snapshot, options) {
    const {
      activeSeat, target, call, showHands, winners, reveal, focused, lastDiscard, motion, sortedHand, bonusCount,
      roundLabel, names, number
    } = options;
    renderCounters(snapshot, activeSeat, roundLabel, names, number);
    if (!wantsBoard()) {
      setView(false);
      return false;
    }
    setView(true);
    try {
      if (!board) {
        board = new MoonVisuals.MahjongBoard(canvasHost, dial, seats, effects, () => {
          unavailable = true;
          setView(false);
          options.refresh();
        });
      }
      const frame = JSON.stringify([snapshot, showHands, call?.i, call?.source, call?.id,
        Array.from(winners, ([seat, win]) => [seat, win.id]), reveal?.at, focused]);
      if (frame !== lastFrame) {
        const players = boardState(snapshot, call, winners, sortedHand, bonusCount);
        board.update({ players, discardCount: lastDiscard }, {
          discardOrder: motion?.order,
          origin: motion?.origin,
          showHands,
          reveal,
          focused
        });
        describe(players, names, showHands);
        lastFrame = frame;
      }
      highlight(target);
      seats.forEach((element, index) => {
        const player = snapshot.ps[index];
        const wind = MJ.seat(snapshot, index);
        const style = index ? Coach.styles[player.style]?.label : "";
        element.classList.toggle("moon-active", index === activeSeat);
        element.classList.toggle("moon-dealer", wind === 0);
        element.classList.toggle("moon-calling", index === call?.i);
        element.querySelector(".moon-wind").textContent = MJ.WINDS[wind];
        element.querySelector(".moon-name").textContent = names[index] + (style ? " · " + style : "");
        element.querySelector(".moon-points").textContent = number(player.points);
        element.querySelector(".moon-reach").hidden = !player.riichi;
      });
      return true;
    } catch {
      // A disabled GPU or a lost graphics context must leave the entire game playable.
      unavailable = true;
      setView(false);
      return false;
    }
  }

  return { render, wantsBoard, highlight };
})();
