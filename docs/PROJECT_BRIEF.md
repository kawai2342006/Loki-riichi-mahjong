# Loki Riichi Mahjong — 專案前摘提要（新對話快速接軌指南）

> **最後更新**：2026-12-29  
> **目前開發分支**：`feat/live2d-characters`（**嚴禁直接修改 `main` 或本機未追蹤的 `start.bat`**）  
> **偏好溝通用語**：廣東話／繁體中文（簡潔、友善）  
> **詳細細節交接檔**：如要睇每位角色參數與歷史調試細節，請同步閱讀 `docs/LIVE2D_HANDOFF.md`

---

## 1. 專案背景與目標

**Loki Riichi Mahjong** 係一個**純靜態前端（無後端伺服器、直接部署於 GitHub Pages）**嘅日本立直麻雀練習與對局網站，包含兩個入口：

| 入口檔案 | 名稱 | 核心用途 |
| --- | --- | --- |
| `index.html` | **點和** | 日麻點數計算、番符練習、多款牌桌主題素材（`assets/themes/`） |
| `riichi-studio.html` | **雀研室** | 3D WebGL 四人立直麻雀實戰練習、瀏覽器端 **Mortal-S42 v4** AI 即時評分、牌譜回顧／重做、測試模式（`?test=1`），以及 **《絕區零》星見雅和風 3D 場地＋三位 2.5D Live2D 對手角色** |

對局與牌譜存檔全部保存在瀏覽器本地，所有 AI 推論透過 Web Worker + ONNX Runtime (WASM) 於用戶端完成。

---

## 2. 核心流程（Core Flows）

### A. 洗牌、對局與評分流程（真隨機＋嚴格盲打）
1. **真隨機洗牌（`assets/studio/js/game.js`）**：開局以 `crypto.getRandomValues` 做無偏差 Fisher-Yates 洗亂 136 張牌，切出 14 張王牌（`dead`）與牌山（`live`），每次摸牌由 `live.pop()` 抽出，絕不操控牌序。
2. **Mortal-S42 v4 AI 評分（`assets/studio/js/mortal-client.js` → `assets/studio/mortal/worker.js`）**：
   - `MortalTimeline.events()` 將牌譜轉成 mjai 事件時，**強制將所有對手手牌及摸牌遮罩為 `"?"`**，亦完全不傳入未摸牌山，確保評分 100% 根據公開資訊＋玩家手牌盲打判斷。
   - 模型輸出各合法動作嘅 Q 值，按比例換算成 0–100 分。
3. **電腦對手與局面指標（`Coach` in `game.js`）**：只使用 `visible`（手牌＋各家河牌＋明副露＋已翻開寶牌指示牌）計算向聽數、有效進張（`uke`）、打點期望與放銃風險（現物／筋／壁／立直威脅）。

### B. 3D 牌桌渲染與 2.5D Live2D 演出流程
1. **狀態同步**：`game.js` 狀態變化 → `table-view.js` 驅動 `table-3d.js`（由 `tools/studio/table-3d.mjs` 編譯）。
2. **副露與出牌同步**：
   - `table-3d.mjs` 透過 `prevMeldTileIds` diffing 確保舊副露穩固不動，只讓新副露牌滑向副露區＋金星閃光。
   - 角色出牌時，3D 麻雀牌透過 `puppet.heldTileWorldPosition()` 緊貼 Live2D 角色指尖飛出並落入河牌。
3. **榮和／自摸 4 段演出**：紅金書法墨濺「和／自摸」→ `-7°` 雙白邊巨幅角色切入（`*-cut-in.webp`）→ 60fps Canvas2D 雷擊光柱＋震屏 → 亮牌後可動座椅（`seatChairs`）平滑滑開，角色以 **1:1 坐姿比例** 進行連跳慶祝。

### C. 建置與實機測試流程
- 修改 `tools/studio/*.mjs` 後，喺 `tools/studio/` 執行 `npm.cmd run build`（esbuild 約 50–120ms 輸出 `assets/studio/js/table-3d.js`）。
- 同步喺 `riichi-studio.html` 更新 `table-3d.js?v=...`（及如有改動嘅 `game.js?v=...` / `studio.css?v=...`）防止瀏覽器讀舊快取。
- 本機測試用 `python -m http.server 8766 --bind 127.0.0.1`，開 `http://127.0.0.1:8766/riichi-studio.html?test=1` 測試各座位動作（吃／碰／槓／立直／榮和／自摸），以及開普通模式測試實戰出牌。

---

## 3. 技術結構與核心檔案地圖

```text
index.html                         點和首頁
riichi-studio.html                 雀研室主入口（含 2D 頭像／切入路徑與快取版本號）
assets/
  themes/miyabi-frost/             官方《絕區零》星見雅主題素材（bg, felt, stick-h 等）
  studio/
    css/                           studio.css（星見雅風盤／HUD）、actions.css、appearance.css
    js/
      game.js                      日麻規則、洗牌、Coach、對局、牌譜、測試模式、座位名稱
      table-3d.js                  【編譯產物】由 tools/studio/table-3d.mjs 打包而成，勿直接手改
      table-view.js                對局／回顧畫面與 3D 牌桌同步
      results.js                   和牌結算、音效與演出
      mortal-client.js             牌譜轉 mjai（遮罩暗牌）＋ Web Worker 請求
    images/miyabi-frost-felt-3d.webp  1440×1440 無拉伸方形 3D 星見雅牌布
    characters/                    四家 2D 頭像與切入立繪（sakura / kohaku / tsukiyo / cissnei）
    live2d/
      kohaku/                      Seat 1 下家・琥珀（45° 左向、全套手繪＋雙腳企地起跳 v8c）
      tsukiyo/                     Seat 2 對家・知更鳥（正面、純右手越牌出牌＋1:1 兩段起跳 v8c）
      cissnei/                     Seat 3 上家・西斯妮（FF7 Rebirth 真人寫實 CG 黑色蕾絲旗袍版、45° 右向全套＋兩段企地起跳 20261224-real-v1）
    mortal/                        Mortal-S42 v4 模型分件、Worker、ONNX Runtime WASM
tools/studio/                      【3D 原始碼，改完必須 build】
  table-3d.mjs                     Three.js 牌桌、2× 超採樣瓷白牌面、和風背紋、鏡頭、名牌錨點
  parlor-room.mjs                  星見雅日式和風 3D 聖域、可動座椅（seatChairs）、粒子效果
  parlor-cast.mjs                  座位掛載與動作觸發（Live2D 優先，其餘回退 GLB）
  live2d-puppet.mjs                2.5D Live2D 著色器核心（uTableClip、uSideDir、動作與跳躍機）
docs/
  PROJECT_BRIEF.md                 本檔（專案總覽與新對話快速接軌指南）
  LIVE2D_HANDOFF.md                Live2D 角色參數、版本進度與踩坑紀錄
```

---

## 4. 目前進度與後續修改方向

### 已完成（分支 `feat/live2d-characters`）
- **星見雅蒼霜和風場地、牌桌、2× 瓷白牌面、菱紋冰晶牌背、風盤與 HUD** 已全面實裝。
- **三位電腦對手全員升級為 2.5D Live2D**（風格統一、頭身比例 1:1 對齊、零穿模）：
  - **Seat 1 下家・琥珀（v8c）**：45° 左向坐姿、`uTableClip` 桌面覆蓋裙襬、自然伸直右手越牌打牌、副露向右拉、開牌滑開座椅＋雙腳企地連貫兩段式起跳（用戶已確認滿意）。
  - **Seat 2 對家・知更鳥（v8c）**：手術級純右手遮罩出牌／副露零穿模（腰帶與白裙永留企牌後方）、1:1 一致體型＋兩段式手繪站姿起跳、名牌避開雙臂。
  - **Seat 3 上家・西斯妮（`20261229-real-v4`）**：參照 IG `rekka_shuriken` 原圖重製為 100%《FF7 Rebirth》真人級寫實 CG 黑色絲緞蕾絲掛脖旗袍＋金髮簪珍珠耳環造型；改用**近鏡前景右手（手背向上）**拉副露，出牌改為**下半身穩坐座椅＋腰部自然前傾＋純外手腕向下輕扣放牌**（胸肩 `0%` 拉扯變形、消除全身橫移滑出座椅與雙手殘影、3D 牌由牌列實際位置拎起越頂落河）、自然冷靜立直淺笑表情、1:1 兩段式企地連跳慶祝及寫實 CG 2D 頭像／切入立繪。
- **全體對手角色（琥珀 3D/2.5D、知更鳥 3D/2.5D、西斯妮 2.5D）實裝「摸切（剛入章）」與「手切（手牌內）」雙打牌動作＋3D 牌列理牌入章動畫**，並於測試模式（`?test=1`）及「3D 角色」預覽加入獨立「摸切」／「手切」測試掣。
- **全座位 3D／2.5D 面前立牌（`z = 6.43`）零穿模物理升級（2026-12-29）**：修復下家琥珀與對家知更鳥於立體 3D（`rack-hands.mjs` 三段越牆拱形 IK＋抬高肘位與手腕水平角＋摸牌後退安全深度＋`robin-player.mjs` 首幀 IK 與真實時間對齊）、原畫 2.5D（知更鳥肩軸 3D 前俯透視抬升、琥珀下垂廣袖遮罩隔離與穩坐椅墊）及 `table-3d.mjs` 捨牌垂直先抽後移包絡，10ms 全場景碰撞檢測 `0.000` 穿模。

### 後續修改方向（Next Steps）
1. **確認上家・西斯妮寫實 CG 版實機手感**：如用戶對造型、比例或動作幅度有微調要求，按需調整 `live2dCast[3]` 參數。
2. **最終審視並合併**：待用戶確認整體滿意後，再決定將 `feat/live2d-characters` merge 回 `main` 並部署至 GitHub Pages。

---

## 5. 必須遵守嘅注意事項與紅線

1. **Git 分支、README 版本記錄與檔案紅線**：
   - **所有改動只在 `feat/live2d-characters` 進行，嚴禁直接改動 `main` 或本機未追蹤的 `start.bat`**。
   - **每次更新（每個功能或修正 commit）必須同步喺 `README.md` 嘅「版本記錄」表格頂部新增／更新對應版本說明**（同一個 commit 一併記錄程式變更與 `README.md` 版本記錄）。
   - **完成階段後記得同步更新 `docs/LIVE2D_HANDOFF.md`（必要時更新本檔）並 `git push`**，方便公司與屋企電腦無縫接軌。
2. **Windows 環境指令注意**：
   - 本機 `git` 未加入預設 PATH，需呼叫 GitHub Desktop 內置 git：`C:\Users\user\AppData\Local\GitHubDesktop\app-3.7.2\resources\app\git\cmd\git.exe`。
   - 執行 `git push` **必須**設定 `$env:GIT_TERMINAL_PROMPT="0"; $env:GCM_INTERACTIVE="never"`，避免背景 GCM 彈出無形登入窗無限卡死。
   - PowerShell 5.1 不支援 `&&` / `||`；在 `tools/studio/` 建置時請用 `npm.cmd run build`（避開 `.ps1` 執行原則阻擋），切勿提交 `package-lock.json` 或暫存圖。
3. **2.5D Live2D 美術與技術紅線**：
   - **100% 真實手繪幀**：禁止 OpenCV 合成眼或切割衣袖程式扭曲；除正常眨眼（`face-blink`）外，開心／慶祝／副露／揮手表情一律保持**開眼閃亮瞳孔**。
   - **亞像素 ECC 對齊與深色背景驗收**：所有同姿勢表情／動作圖必須 ECC 對齊（`< 0.5px`），並於未改動區域鎖定 `base.webp` alpha；去背後務必貼喺深色星見雅底色 `(14, 28, 42)` 上目視檢查，確保零白邊與零封閉白洞（如光環內、髮隙間）。
   - **圖片生成併發限制**：呼叫 `image-generator` 必須**逐張順序生成（1 張接 1 張）**，避免並發觸發 HTTP 503。
   - **側位／對家著色器隔離**：側位（Seat 1 / Seat 3）動作必須經過 `uSideDir` 與 `toLocalX/toLocalZ` 世界座標轉換並啟用 `uTableClip = 1.0`；對家（Seat 2）出牌／副露只可動用手術級純右手遮罩，切勿再拉動整體腰帶與白裙前移穿過企牌。

---

## 6. 新對話框「無痛接軌」開場白模板

開新對話框時，直接複製以下內容貼給 AI 即可即刻接手：

```text
請先閱讀 docs/PROJECT_BRIEF.md 同 docs/LIVE2D_HANDOFF.md，確認目前喺 feat/live2d-characters 分支（切勿改動 main 同 start.bat）。
睇完之後，今次我想跟進嘅係：[喺呢度填你想改嘅方向，例如：幫上家西斯妮補齊 pose-celebrate-stand.webp 兩段式起跳 / 微調某某動畫 / 準備 merge 回 main]
```
