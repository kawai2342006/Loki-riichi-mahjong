# 雀研室 (Riichi Studio) 2.5D Live2D & 3D 牌桌升級 — 進度交接檔 (Handoff)

> 最後更新：2026-12-11  
> 開發分支：`feat/live2d-characters`（**嚴禁直接改動 `main` 或本機未追蹤的 `start.bat`**）  
> 溝通用語：**廣東話／繁體中文（簡潔、友善）**

---

## 1. 目前已完成進度（`feat/live2d-characters`）

1. **對家（Seat 2 · 知更鳥）**：
   - 淺藍／冰藍星光萌呆風格 2.5D Live2D 多姿勢立繪（`assets/studio/live2d/seat2/`）。
   - 專屬出牌前推動作（越過牌牆唔穿牌）、手背向下拉副露動作、開牌後全身 `\o/` 凌空跳躍慶祝。
   - 同步更新 2D 頭像與榮和／自摸切入立繪。
2. **副露堆疊與演出升級**：
   - 修正 `table-view.js` 與 `table-3d.mjs`（`prevMeldTileIds` diffing）：舊副露穩固留喺原位，只有新副露牌由手牌區平滑滑向副露堆最左邊＋金星閃光。
   - `吃／碰／槓／立直` 橫幅改為雀魂風格去背角色立繪＋書法字。
   - `榮和／自摸` 升級為 4 段演出：紅金墨濺「和／自摸」→ 58% 高度 `-7°` 雙白邊全幅對角切入 → 60fps Canvas2D 雷擊光柱＋震屏 → 開牌後角色跳躍慶祝。
3. **鏡頭拉近（100% / 39° & 32°）**：
   - 收緊底部多餘牌布空位，對家角色畫面放大約 20% 且頂部不裁切。
4. **Marvel Loki · Classic 3D 麻雀廳、牌桌與 HUD**：
   - `parlor-room.mjs`：官方 `assets/themes/loki-classic/bg.webp` 全景背牆（阿斯嘉金拱瀑布×Loki 翡翠大廳×TVA 時間門）、3D 墨綠雲石地板、三重古金地環、墨綠金邊王座椅。
   - `table-3d.mjs`：由官方 `felt.webp` 無拉伸重製方形 3D 牌布 `assets/studio/images/loki-classic-felt-3d.webp`（保留 Loki 金角頭盔、TVA 橙金邊與 Miss Minutes）。
   - `studio.css` & `riichi-studio.html`：風盤、寶牌盒、四家名牌與標題統一為 Loki 翡翠×古金風格。
5. **下家（Seat 1 · 琥珀 v3）**：
   - 45° 左側 3/4 坐姿**望向牌桌中央（零望鏡頭）**，紅瞳、精靈長耳、小惡魔虎牙壞笑、金高雙馬尾、紅蝴蝶結、黑紅金學院外套百褶裙（`assets/studio/live2d/kohaku/`）。
   - 全套 100% 真實手繪表情（`face-blink` 自然睫毛閉眼、`face-happy` 開眼閃亮紅瞳笑、`face-call`）與專用動作（`pose-wave`、`pose-discard`、`pose-meld`、`pose-celebrate`），`hasArmLayers: false`、`hasWavePose: true`。

---

## 2. 必須遵守嘅設計與技術標準（踩坑總結）

- **側位角色視角（Seat 1 下家 / Seat 3 上家）**：
  - 原畫必須直接畫成 **45° 3/4 側坐望向牌桌中央**（Seat 1 望左下方、Seat 3 望右下方），絕唔好望住鏡頭。
  - 3D 掛載角度：`tableYaw ≈ -0.44`（Seat 1）／ `+0.44`（Seat 3），避免側面壓扁同時自然面向牌桌。
- **100% 真實手繪幀（禁止合成眼與程式扭袖）**：
  - 唔好再用 OpenCV 合成閉眼／笑眼，亦唔好將衣袖切開做程式旋轉變形。
  - 慶祝、揮手、開心表情一律保持**開眼閃亮瞳孔**，只有正常眨眼先合眼。
  - 所有表情 patch 用亞像素 ECC 對齊（`dx/dy < 0.5px`）並乘以 `base.webp` alpha 防止白邊。
- **圖片生成併發限制**：
  - 使用 `image-generator` 生成多張動作圖時，請**逐張順序生成（1 張接 1 張）**，避免同時開 3+ 張觸發 503。
- **Build 與快取規則**：
  - 每次修改 `tools/studio/*.mjs` 後，在 `tools/studio` 執行 `npm run build` 產生 `assets/studio/js/table-3d.js`。
  - 記得喺 `riichi-studio.html` 更新 `table-3d.js?v=...` 快取版本號。

---

## 3. 核心檔案位置

- 3D 牌桌與鏡頭：`tools/studio/table-3d.mjs`
- Live2D 角色掛載與動作著色器：`tools/studio/live2d-puppet.mjs`
- 3D 麻雀廳環境：`tools/studio/parlor-room.mjs`
- 主頁面與 HUD：`riichi-studio.html`、`assets/studio/css/studio.css`、`assets/studio/js/table-view.js`
- Live2D 角色素材：`assets/studio/live2d/seat2/`（知更鳥）、`assets/studio/live2d/kohaku/`（琥珀 v3）
- 2D 頭像／切入立繪：`assets/studio/characters/`

---

## 4. 下一步計畫 (Next Steps)

1. 確認用戶對 **下家（琥珀 v3）** 與 **Loki Classic 麻雀廳** 實機效果滿意（或先做微調）。
2. 開始設計並製作 **上家（Seat 3）**：
   - 先同用戶確認上家角色外型、配色、名字、性格／風格參考圖。
   - 一開始就直接採用 **向右 45° 望向牌桌中央**＋**全套真實手繪表情／動作**（同琥珀 v3 相同高標準）實裝。
3. 全部角色完成並確認滿意後，再由用戶決定是否 merge 回 `main`。
