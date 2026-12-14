// Local study of the same renderer and clips used for play. No game data or saved preferences.
import { DefaultLoadingManager } from "three";
import { MahjongBoard } from "../table-3d.mjs";
import { openRobinPreview } from "../robin-preview.mjs";
import { robinUrl, kohakuUrl } from "../robin-player.mjs";
const $ = (s) => document.querySelector(s);
const files = JSON.parse($("#files").textContent);
$("#files").remove();
const urls = new Map();
window.riichiAsset = (url) => {
  if (!url.startsWith("./assets/")) return url;
  const key = url.split("?")[0];
  if (!urls.has(key)) {
    const [type, source] = files[key];
    const bytes = Uint8Array.from(atob(source), (c) => c.charCodeAt(0));
    urls.set(key, URL.createObjectURL(new Blob([bytes], { type })));
    delete files[key];
  }
  return urls.get(key);
};
DefaultLoadingManager.setURLModifier(window.riichiAsset);
const selectedSeat = () => Number($("#actor").value);
function setDownload() {
  const right = selectedSeat() === 1;
  $("#save").href = window.riichiAsset(right ? kohakuUrl : robinUrl);
  $("#save").download = right ? "kohaku-blender.glb" : "robin.glb";
}
setDownload();
const tags = [null, ...document.querySelectorAll(".tag")];
for (const [seat, wind] of [..."東南西北"].entries()) {
  $("#centre").insertAdjacentHTML(
    "beforeend",
    '<div class="dial-seat ' +
      (seat === 0 ? "dial-east" : seat === 2 ? "dial-current" : "") +
      '" data-seat="' +
      seat +
      '"><i class="dial-light"></i><span class="dial-wind">' +
      wind +
      '</span><span class="dial-points">25000</span></div>',
  );
}
let board,
  preview,
  revision = 0,
  timer,
  pitch = 32;
const show = (s) => ($("#notice").textContent = s);
function camera() {
  board.setCamera({ distance: 100, pitch });
  for (const b of document.querySelectorAll("[data-view]"))
    b.setAttribute("aria-pressed", String(+b.dataset.view === pitch));
}
function animate(kind = "reset") {
  if (!board) return;
  clearTimeout(timer);
  for (const b of document.querySelectorAll("[data-cue]"))
    b.toggleAttribute("data-playing", b.dataset.cue === kind && kind !== "reset");
  const played = kind === "reach" || kind === "discard";
  const revealed = kind === "reveal";
  const river = [
    [120, 72, 65, 100],
    [4, 31, 112, 86],
    [132, 103, 0, 16],
    [108, 12, 56, 123],
  ];
  const hidden = [2, 3, 9, 17, 25, 28, 33, 39, 52, 57, 61, 75, 76];
  const players = river.map((ids, s) => ({
    river: ids.map((tile, i) => ({ tile, order: i * 4 + s + 1, sideways: false, bonus: false })),
    hand: hidden,
    drawn: null,
    winningTile: null,
    riichi: false,
    melds: [],
    bonusTiles: new Set(),
  }));
  const seat = selectedSeat();
  const opp = players[seat];
  if (played) {
    opp.riichi = kind === "reach";
    opp.river.push({ tile: 89, order: 17, sideways: opp.riichi, bonus: false });
  } else if (kind === "pon") {
    opp.hand = hidden.slice(0, 10);
    opp.melds = [{ slots: [{ id: 113, sideways: true }, { id: 114 }, { id: 115 }] }];
  } else if (kind === "draw" || kind === "tsumo" || revealed) {
    opp.hand = [5, 8, 13, 20, 24, 29, 44, 48, 53, 81, 82, 83, 128, 129];
    opp.drawn = 129;
    if (revealed) opp.winningTile = 129;
  }
  const cue = kind === "reset" ? null : { i: seat, kind, drawSeconds: 0.83 };
  if (kind !== "reset") {
    board.cast.reset();
    if (board.cast.animations.matches) {
      // Reduced motion keeps the final pose and the tile state visible.
      $("#opposite-status").textContent = "已啟用減少動態效果";
    }
  }
  board.update(
    { players, discardCount: played ? 17 : 16 },
    {
      showHands: false,
      resetCast: kind === "reset",
      characterCue: cue,
      discardOrder: played && !board.cast.animations.matches ? 17 : null,
      reveal: revealed && !board.cast.animations.matches ? { at: performance.now(), flip: 345 } : null,
    },
  );
  for (const item of document.querySelectorAll('.dial-seat')) {
    const active = Number(item.dataset.seat) === seat;
    item.classList.toggle("dial-current", active);
    item.querySelector(".dial-points").textContent = active && opp.riichi ? "24000" : "25000";
  }
  if (kind === "tsumo") timer = setTimeout(() => animate("reveal"), 1070);
  else if (kind !== "reset") timer = setTimeout(() => animate("reset"), revealed ? 3050 : 1950);
}
async function enter(model = false) {
  const id = ++revision;
  clearTimeout(timer);
  preview?.dispose();
  preview = null;
  if (board) {
    board.dispose();
    board.renderer.forceContextLoss();
    board = null;
  }
  $("#parlor").hidden = $("#actions").hidden = model;
  $("#model").hidden = $("#poses").hidden = !model;
  $("#see-model").setAttribute("aria-pressed", model);
  $("#see-table").setAttribute("aria-pressed", !model);
  show(model ? "載入角色…" : "載入牌桌中…");
  try {
    if (model) {
      for (const b of document.querySelectorAll("[data-move]")) b.toggleAttribute("data-playing", false);
      const obj = await openRobinPreview($(".character-stage"), (k, active) => {
        if (id === revision) $("[data-move=" + k + "]").toggleAttribute("data-playing", active);
      }, selectedSeat());
      if (id !== revision) {
        obj?.dispose();
        return;
      }
      preview = obj;
      show("");
    } else {
      board = new MahjongBoard($("#field"), $("#centre"), tags, $("#parlor"), () => {
        if (id === revision) show("請重新開啟預覽。");
      });
      camera();
      animate();
      const start = performance.now();
      const check = () => {
        if (id !== revision) return;
        const n = board.cast.actors.size;
        if (performance.now() - start > 20000) {
          show("部分角色未能載入。請重新開啟檔案。");
          return;
        }
        if (n === 3) {
          show("");
          return;
        }
        if ($("#opposite-status").textContent.includes("失敗") && n === 2) {
          show("");
          return;
        }
        requestAnimationFrame(check);
      };
      check();
    }
  } catch (e) {
    if (id === revision) show("未能載入場景，請使用支援 WebGL 2 的電腦瀏覽器。");
    console.error(e);
  }
}
$("#see-table").onclick = () => {
  if (!board) enter(false);
};
$("#see-model").onclick = () => {
  if (!preview) enter(true);
};
$("#opposite-style").onchange = $("#right-style").onchange = () => animate("reset");
$("#actor").onchange = () => {
  setDownload();
  if ($("#model").hidden) animate("reset");
  else enter(true);
};
$("#actions").onclick = (e) => {
  const { cue, view } = e.target.dataset;
  if (view && board) {
    pitch = Number(view);
    camera();
  }
  if (cue) animate(cue);
};
$("#poses").onclick = (e) => {
  if (e.target.dataset.move) preview?.play(e.target.dataset.move);
};
enter();
