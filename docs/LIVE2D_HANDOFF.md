# 雀研室 (Riichi Studio) 2.5D Live2D & 3D 牌桌升級 — 進度交接檔 (Handoff)

> 最後更新：2026-12-12（凌晨）  
> 開發分支：`feat/live2d-characters`（**嚴禁直接改動 `main` 或本機未追蹤的 `start.bat`**）  
> 溝通用語：**廣東話／繁體中文（簡潔、友善）**

---

## 1. 目前已完成進度（`feat/live2d-characters`）

1. **對家（Seat 2 · 知更鳥 v8c — 1:1 一致體型連貫起跳慶祝＋純右手越牌出牌／副露零穿模）**：
   - 淺藍／冰藍星光萌呆風格 2.5D Live2D 多姿勢立繪（`assets/studio/live2d/tsukiyo/`）。
   - **手術級純右手遮罩出牌與副露（`v8c`）**：於 `live2dDiscardVertex` 及 `live2dMeldVertex` 為對家獨立收窄純右手前臂／手掌 UV 遮罩（精準切分於 `u ≤ 0.345` 與斜向裙緣避讓 `skirtClear`），並將整體身體前傾幅度由 `0.78` 收細至 `0.14`；徹底解決出牌時腰帶、白裙同頭髮穿出企牌前方嘅穿模問題，確保**只伸出右手越過企牌打牌／掃拉副露**，成個身軀永遠乾淨留喺企牌同桌緣後方（下家琥珀參數完全獨立不受影響）。
   - 同步更新 2D 頭像與榮和／自摸切入立繪。
   - **1:1 一致體型＋兩段式手繪站姿起跳慶祝（`v8b`）**：
     - 修正舊版慶祝圖因縮放上限被壓縮到坐姿頭部 ~58% 嘅問題，升級為 `celebScale: 1.24` 與 `heightRatio: 1.255`，令坐姿、站姿預備、凌空 `\o/` 起跳全程保持 **1:1 一致頭身比例**。
     - 全新手繪並精準手術級去背（保護白裙／白襪／羽翼並清走光環與髮隙間白底）嘅全身站姿預備／落地幀 `pose-celebrate-stand.webp`（開眼閃亮藍綠瞳、雙手舉於胸肩前預備、雙腳平貼地面），結合開牌時座椅自動後滑（`seatChairs`）、平順微屈膝蓄力（零多餘震動）、爽脆 70ms 幀切換彈跳（`0.10`/`0.88`）、光環防頂部裁切控制（`celebStandCenterY: 1.33`, `celebCenterY: 2.56`, `celebJumpY: 0.80`, `celebWorldZ: -0.24`），喺桌緣後方乾淨連跳三下並由麻雀桌自然遮擋下身（絕唔浮上桌面）。
     - 微調對家名牌座標（`anchors[2]: { x: 4.85, y: 1.50, z: -8.45 }`），慶祝張開雙臂時完全避開不遮擋。
2. **副露堆疊與演出升級**：
   - 修正 `table-view.js` 與 `table-3d.mjs`（`prevMeldTileIds` diffing）：舊副露穩固留喺原位，只有新副露牌由手牌區平滑滑向副露堆最左邊＋金星閃光。
   - `吃／碰／槓／立直` 橫幅改為雀魂風格去背角色立繪＋書法字。
   - `榮和／自摸` 升級為 4 段演出：紅金墨濺「和／自摸」→ 58% 高度 `-7°` 雙白邊全幅對角切入 → 60fps Canvas2D 雷擊光柱＋震屏 → 開牌後角色跳躍慶祝。
3. **鏡頭拉近（100% / 39° & 32°）**：
   - 收緊底部多餘牌布空位，對家角色畫面放大約 20% 且頂部不裁切。
4. **《絕區零》· 星見雅 (`miyabi-frost`) 精緻日式和風場地、牌桌、牌面、風盤與 HUD**：
   - `parlor-room.mjs`：全面由 Loki Classic 升級為星見雅日式和風聖域——採用官方 2K `assets/themes/miyabi-frost/bg.webp`（朱紅鳥居、紅葉雪階、蒼火石燈籠、滿月雪山神殿、朱漆欄杆）、黑檀墨青石紋地板與柔和月白銀地環、兩側黑檀月光障子格屏風、3D 蒼火和風吊燈籠、黑檀朱漆高背座，以及背景緩緩飄動嘅蒼霜狐火螢點與紅葉粒子。
   - `table-3d.mjs`：由官方 `assets/themes/miyabi-frost/felt.webp` 無拉伸無縫重製 1440×1440 方形 3D 牌布 `assets/studio/images/miyabi-frost-felt-3d.webp`（保留狐面社紋、紅葉、銀月、蒼藍刀光波紋、冰狐與左右吊燈籠）；黑檀漆木×月白銀邊×朱紅細線桌框；3D 立直棒直貼 `assets/themes/miyabi-frost/stick-h.webp` 刀鞘紋理。
   - **高質精緻牌面與牌背**（`table-3d.mjs`）：2× 超採樣瓷白釉面牌面（細膩內凹光澤與刻字陰影、香檳金寶牌、蒼藍同牌高亮）；預設 3D 牌背升級為深藍漆面＋程序繪製月白銀×朱紅和風菱紋冰晶狐火背紋（`miyabiTileBackArt()`）。
   - **星見雅風盤與 HUD**（`studio.css` & `riichi-studio.html`）：中央風盤升級為黑檀墨藍×月白銀邊×蒼霜發光指示燈×朱紅莊家東風章；寶牌盒、四家名牌、底部瓷白藍底自家手牌槽與標題（`星見雅 · 蒼霜和風`）全面統一和風蒼霜質感。
5. **下家（Seat 1 · 琥珀 v8 — 坐姿／桌面遮擋／自然伸直打牌免穿模／向右拉副露／拉開座椅雙腳企地連貫起跳慶祝）**：
   - 45° 左側 3/4 坐姿**望向牌桌中央（零望鏡頭）**，紅瞳、精靈長耳、小惡魔虎牙壞笑、金高雙馬尾、紅蝴蝶結、黑紅金學院外套百褶裙（`assets/studio/live2d/kohaku/`）。
   - **坐姿置中抬高＋零穿模**：抬高坐姿（`shoulderWorldY: 1.94`, `tableHeight: 7.75`）並沿右側牌牆置中（`seatZOffset: -1.30`, `seatXOffset: 0.34`）；座椅對齊後置於人物身後免穿模；名牌移至右下免遮擋服飾。
   - **桌面頂部實時 3D 遮擋著色器（`uTableClip`）**：喺 `live2dFragment` 實作精準射線—3D 桌體圓角方塊求交，令麻雀桌面與銀紅邊框由上方向前乾淨 **COVER 住琥珀下身衣服／裙襬／低垂袖襬**（附微弱桌緣接觸陰影），而打牌／副露伸出嘅上手臂與手掌（`upperArmBand`, `v >= 0.43`）自然越過桌邊與牌牆，任何鏡頭角度零重疊穿模。
   - **全新手繪動作與世界空間方向修正**：順序重新手繪並以亞像素 ECC 對齊（`< 0.5px`）`pose-discard.webp`（於胸前高度 `v ≈ 0.49` 自然伸直右手掌心向下越過企牌上方推出去，徹底消除曲腕與穿牌模）與 `pose-meld.webp`（抬手向自身右側掃拉副露＋開眼露虎牙笑）；修正 `live2d-puppet.mjs` 側位世界座標位移轉換與深度避讓，打牌時手掌全程穩固高於企牌頂部（零穿牌模），吃／碰／槓則明確向自身右側右上副露角拉動（`向右拉`），並與滑動副露牌同步。
   - **榮和／自摸拉開座椅＋雙腳企地連貫起跳慶祝（兩段式手繪幀 v8c，用戶已確認非常滿意）**：`parlor-room.mjs` 嘅可動座椅群組（`seatChairs`）喺開牌時平滑拉開騰出右側空地；新增 1:1 頭身比例對齊嘅手繪企地姿勢 `pose-celebrate-stand.webp` 與腳底錨定輕柔蹲伸著色器（`live2dCelebrateStandVertex`，3.6% 自然屈膝幅度零震動、無重複落地壓縮），實現完整流暢嘅 **「雙腳企實右側地板 → 自然輕微蓄力 → 彈起切換凌空 `\o/` 慶祝 → 雙腳落地再連跳三下 → 企穩微笑坐返落椅」**，配隨高度變化嘅地面接觸陰影，完全唔飛上桌面、唔裁邊亦零穿模。
6. **上家（Seat 3 · 西斯妮 / Cissnei v1b — 全套 FF7 Rebirth 萌系二次元 2.5D Live2D 實裝完成）**：
   - 靈感來自《FF7 Rebirth》Cissnei，全面轉化為與琥珀、知更鳥統一畫風嘅日系萌系二次元 2.5D Live2D 角色（`assets/studio/live2d/cissnei/`）：紅銅波浪長髮、閃亮琥珀金眸、粉紅紫紅滾邊立領泡袖襯衫、牛仔藍馬甲、左前景招牌棕色鉚釘皮護肩＋斜背皮帶、黑色露指戰術手套、深灰紫紅滾邊百褶裙與棕色扣帶靴。
   - **45° 向右望向牌桌中央＋左右側位鏡像著色器（`uSideDir`）**：坐姿精準對稱下家琥珀（`tableHeight: 7.20`, `shoulderWorldY: 1.90`, `seatXOffset: -0.34`, `seatZOffset: -1.30`, `tableYaw: +0.44`），座椅對齊身後免穿模（`parlor-room.mjs` `homeX = -9.95`），名牌「西斯妮」移至左下免遮服飾，並啟用 `uTableClip` 實時 3D 桌面遮擋覆蓋裙襬。
   - **全套真實手繪表情與動作（ECC 亞像素誤差 < 0.03px）**：`base.webp`、`face-blink.webp`（自然合眼）、`face-call.webp`（開眼神氣鳴牌）、`face-happy.webp`（開眼閃亮笑）、`pose-discard.webp`（自然伸直左手越過左側企牌上方推出牌，3D 麻雀牌精準貼合指尖免穿牌模）、`pose-meld.webp`（向自身右下方／左下副露角掃拉）、`pose-wave.webp`（預覽揮手）、`pose-celebrate.webp`（1:1 比例 `celebScale: 1.38` 開牌後左側座椅平滑滑開，喺左側空地連跳三下＋地面接觸陰影，並已微調落點避開左上角寶牌盒）。
   - **2D 頭像與切入立繪同步更新**：新增 `assets/studio/characters/cissnei-avatar.webp` 與 `cissnei-cut-in.webp`，同步更新 `riichi-studio.html` 與 `assets/studio/js/game.js` 顯示名稱為「西斯妮」。
   - **待補選配 1 張幀**：生成最後一張選配嘅雙腳企定預備幀 `pose-celebrate-stand.webp` 時剛好遇上 `image-generator` 配額上限（需約 2.7 小時重置）；現時已以單幀地面連跳完整運作，待配額重置後補回 `cissnei/pose-celebrate-stand.webp` 並將 `hasCelebrateStand` 設為 `true` 即可升級同款兩段式起跳。

---

## 2. 必須遵守嘅設計與技術標準（踩坑總結）

- **側位角色視角（Seat 1 下家 / Seat 3 上家）**：
  - 原畫必須直接畫成 **45° 3/4 側坐望向牌桌中央**（Seat 1 望左下方、Seat 3 望右下方），絕唔好望住鏡頭。
  - 3D 掛載角度：`tableYaw ≈ -0.44`（Seat 1）／ `+0.44`（Seat 3），避免側面壓扁同時自然面向牌桌。
  - **側位動作必須用世界空間轉局部座標**（`toLocalX / toLocalZ`）：唔好直接沿用對家 Seat 2 嘅 `rig.position.x/z`，否則會因為 `tableYaw` 偏移 65° 導致出牌滑向鏡頭、副露向前衝。
  - **側位桌面遮擋**：啟用 `uTableClip = 1.0`（預覽視窗停用），確保桌體永遠乾淨覆蓋下身衣物，並由 `vArmOverTable` 放行伸過桌邊嘅手臂；座椅亦要配置喺 2.5D 平面後方免穿模。
- **100% 真實手繪幀（禁止合成眼與程式扭袖）**：
  - 唔好再用 OpenCV 合成閉眼／笑眼，亦唔好將衣袖切開做程式旋轉變形。
  - 慶祝、揮手、開心／副露表情一律保持**開眼閃亮瞳孔**，只有正常眨眼先合眼。
  - 所有表情／動作圖用亞像素 ECC 對齊（`dx/dy < 0.5px`）並喺未改動區域鎖定 `base.webp` alpha，防止喺深色和風背景下出現白邊。
- **圖片生成併發限制**：
  - 使用 `image-generator` 生成多張動作圖時，請**逐張順序生成（1 張接 1 張）**，避免同時開 3+ 張觸發 503。
- **Git Push 認證注意（避免無聲卡死）**：
  - 喺背景終端執行 `git push` 時**必須**加上 `$env:GIT_TERMINAL_PROMPT="0"; $env:GCM_INTERACTIVE="never"`，否則如果該電腦只用 GitHub Desktop 登入而未喺 CLI Git Credential Manager 授權，GCM 會彈出背景看不見嘅登入視窗並無限卡住；如 CLI 回傳未登入，請提醒用戶直接喺 **GitHub Desktop 一鍵按 Push origin**（或喺可見終端登入一次 GCM）。
- **Build 與快取規則**：
  - 每次修改 `tools/studio/*.mjs` 後，喺 `tools/studio` 執行 `npm run build`（Windows PowerShell 如被禁用 `.ps1` 可用 `npm.cmd run build`）產生 `assets/studio/js/table-3d.js`。
  - 記得喺 `riichi-studio.html` 更新 `table-3d.js?v=...` 及 `studio.css?v=...` 快取版本號。

---

## 3. 核心檔案位置

- 3D 牌桌、牌面／牌背、立直棒與鏡頭：`tools/studio/table-3d.mjs`
- Live2D 角色掛載、桌面遮擋與動作著色器：`tools/studio/live2d-puppet.mjs`
- 3D 日式和風星見雅麻雀廳環境：`tools/studio/parlor-room.mjs`
- 主頁面與 HUD：`riichi-studio.html`、`assets/studio/css/studio.css`、`assets/studio/js/table-view.js`
- 3D 星見雅方形牌布：`assets/studio/images/miyabi-frost-felt-3d.webp`
- 官方星見雅主題素材：`assets/themes/miyabi-frost/`（`bg.webp`, `felt.webp`, `wind.webp`, `card.webp`, `stick-h.webp`, `stick-v.webp`）
- Live2D 角色素材：`assets/studio/live2d/tsukiyo/`（知更鳥 v8c）、`assets/studio/live2d/kohaku/`（琥珀 v8c）、`assets/studio/live2d/cissnei/`（西斯妮 v1b）
- 2D 頭像／切入立繪：`assets/studio/characters/`

---

## 4. 下一步計畫 (Next Steps)

1. 確認用戶對 **上家（西斯妮 / Cissnei v1b）** 嘅二次元萌系造型、坐姿、打牌、副露、名牌名稱（「西斯妮」）及慶祝起跳效果滿意。
2. 如用戶想為西斯妮補齊同款兩段式「雙腳企地 → 起跳 → 落地」慶祝動畫，待 `image-generator` 配額重置後單獨補繪 1 張 `assets/studio/live2d/cissnei/pose-celebrate-stand.webp` 並開啟 `hasCelebrateStand: true` 即可無縫升級。
3. 三位對家角色（下家琥珀、對家知更鳥、上家西斯妮）均已全面升級為 2.5D Live2D；全部細節確認滿意後，由用戶決定是否 merge 回 `main`。
