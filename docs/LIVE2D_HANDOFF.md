# 雀研室 · 知更鳥與琥珀 3D、原畫切換及動作交接

2026-12-14 更新於 `feat/live2d-characters`。更新包以原上傳 ZIP `6be4fa9` 為基準，包含上一次知更鳥 3D 對照版。保留 `start.bat` 同原有 2.5D 圖檔。文末有 2.5D 原版記錄。

## 在牌桌驗收

1. 由專案根目錄執行 `python -m http.server 8766 --bind 127.0.0.1`，開 [測試模式](http://127.0.0.1:8766/riichi-studio.html?test=1)。
2. 揀「對家 · 知更鳥」，留意閒置時掌心向下、手指露喺兩端。按「摸牌」，畫面左邊嘅右手先移開，新牌出現，再一齊往內收。重複按可重播。測試模式用 0.83 秒，普通對局取電腦出牌等待與 0.49 秒較短者。
3. 逐一試下家同對家嘅吃、碰、大明槓、暗槓、加槓、立直、榮和、自摸。開牌後應該見到一手叉腰、一手舉拳、張口笑同小跳。「3D 角色」可以旋轉同放大。系統「減少動態效果」會停用牌桌自動演出。
4. 喺「鏡頭」獨立切換兩個座位嘅「立體 3D」同「原畫 2.5D」。用低視角同俯視睇手位。可攔截其中一個 GLB 請求測試原畫回退。上家西斯妮沿用原有 2.5D。
5. 開 [普通對局](http://127.0.0.1:8766/riichi-studio.html) 確認摸牌同出牌相接。獨立預覽 `Riichi-Duet.html` 可離線雙擊，按「試演角色」揀位、「牌桌對照」試演，亦可揀「角色鑑賞」或下載模型。

## 現行檔案分工

| 功能 | 路徑與修改要點 |
| --- | --- |
| 載入 | `tools/studio/parlor-cast.mjs` 預設 Seat 1 琥珀 `kohaku-blender.glb`、Seat 2 知更鳥 `robin.glb`。分開處理兩個選單與非同步請求。模型放喺 `assets/studio/models/parlor/`。舊 `kohaku.glb` 保留供原有用途。 |
| 切換與後備 | `live2d-puppet.mjs` 同 `assets/studio/live2d/{kohaku,tsukiyo,cissnei}/` 保留原有三人原畫、手部遮罩及左右方向。 |
| 知更鳥 | `tools/studio/robin/` 嘅 `sculpt.mjs` 處理網格，`portrait.mjs` 處理臉、眼、頭髮同月環，`couture.mjs` 處理衣服與四肢，`choreography.mjs` 生成 11 段動畫，`build.mjs` 組裝模型。重建腰封須保留原有參考圖。 |
| 琥珀 | `tools/studio/kohaku.py` 喺 Blender 讀取上面嘅 GLB，沿用面部拓撲、分件關節同動作，重做金色雙馬尾、精靈耳、紅瞳、髮飾、外套、百褶裙、鞋襪同側座頭部角度。輸出可編輯原檔同 GLB。 |
| 摸牌與打牌 | `rack-hands.mjs` 用兩節手臂逆向運動學定位手腕，`table-3d.mjs` 提供牌列端點同摸入間隔。兩者共用 `drawMotion`，動作進度 30% 出現新牌，34% 開始回拉，85% 入位。最後一張牌移除時保留抬手前位置。實戰出牌跟隨 `GripR`。 |
| 演出 | `robin-player.mjs` 同時支援兩個 GLB。吃碰槓共用 `Meld`，榮和與自摸用 `Win`，開牌接 `Celebrate`。獨立站姿慶祝用 `Jump`。抬手同張口笑無新增語音。 |
| 近鏡 | `character-preview.mjs` 依座位分流，`robin-preview.mjs` 支援拖曳、滾輪、方向鍵、加減鍵及 Home。 |
| 場地 | `frost-details.mjs`、`parlor-room.mjs`、`table-3d.mjs` 同 `studio.css` 處理牌桌、風盤、牌身、立直棒、座椅、吊燈同地面燈光。 |
| 離線展示 | `tools/studio/robin/showcase.html`、`showcase.mjs`、`showcase-build.mjs` 將演出和模型封入單一 HTML。只用固定示範牌局，唔會載入正式存檔或 AI。 |

兩個模型都用分件關節、頂點色、裙襬形變同 `KHR_materials_unlit`。描邊、按牌列長度實時計算嘅手位、牌桌同鏡頭由播放程式處理。外部模型檢視器會睇到原始動作。兩份 GLB 都有 `Idle`、`Seat`、`Blink`、`Wave`、`Draw`、`Discard`、`Reach`、`Meld`、`Win`、`Celebrate`、`Jump`，glTF Validator 檢查為 0 錯誤、0 警告。

## 重新建置

只玩遊戲毋須裝 Node、Blender 或 Unity。以下開發指令用 Node.js 24 及 Blender 4.3.2，由專案根目錄喺 PowerShell 逐行執行。若 `blender` 未加入 PATH，可換成實際完整路徑。生成指令會重寫模型，請先另存手動雕改過嘅版本。

```powershell
Set-Location tools/studio
npm.cmd install --no-package-lock
npm.cmd run model:robin
blender -b --factory-startup --python-exit-code 1 -P kohaku.py -- ../../../Kohaku.blend
npm.cmd run build
npm.cmd run demo:robin -- ../../../Riichi-Duet.html
```

修改角色幾何或動作先重建對應 GLB。修改牌桌、角色播放器或模型網址後要重建 `assets/studio/js/table-3d.js`。最後一行只製作獨立預覽。換模型時更新 `robin-player.mjs` 入面嘅 URL 版本，同步更換 `riichi-studio.html` 相關資源版本。今版用 `20261214-duet`。

## Blender 與 Unity 交接

另附 `Kohaku-Workshop.zip`，解壓後用 Blender 開 `Kohaku.blend`，用 Unity Hub 開 `Kohaku-Unity`。Unity 試演專案讀 `Assets/StreamingAssets/kohaku-blender.glb`，同雀研室用嘅檔案逐位元一致。Unity 未於本環境實際試播。試演控制、操作說明同匯出腳本見工作包。喺 Blender 改完請匯出一次，將同一份 GLB 放去兩邊，保留所有節點同片段名稱。

---

## 2026-12-12 原有 2.5D 版本記錄

以下記錄對家原畫同兩側角色嘅參數，當中提及嘅舊版預設以本頁上方說明為準。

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
6. **上家（Seat 3 · 西斯妮 / Cissnei `20261229-real-v4` — 100%《FF7 Rebirth》真人級寫實 CG 風＋穩坐座椅腰部前傾手腕輕扣出牌／右手拉副露＋自然立直神情＋兩段式企地連跳）**：
   - 嚴格參照用戶提供嘅 IG `rekka_shuriken` 15 張原圖（`#00` 黑色絲緞蕾絲立領掛脖旗袍晚禮服＋金髮簪珍珠耳環、`#04` 近鏡五官膚質），全面重製為 **《FF7 Rebirth》次世代真人級 3D CG 寫實風格**（`assets/studio/live2d/cissnei/`）。
   - **修正為真實右撇子麻雀手姿與穩坐腰傾出牌（`20261229-real-v4`）**：
     - 停用過高至下巴嘅 `pose-discard-hand.webp`（`hasDiscardHandPose: false`），統一採用高度貼合牌牆上方嘅 `pose-discard.webp`（`handTip = [0.8750, 0.5365]`）。
     - 消除舊版 `±1.3–1.6m` 全身橫移滑出座椅及 `handMaskSide` 拉扯左肩（`90%`）／胸口（`58%`）問題：鎖定下半身穩坐椅面（`dLiftY <= 0.09`, `|dWorldZ| <= 0.28`），改以腰部樞紐自然前傾 `+7.5°` 配合 `uv.x >= 0.635` 純外手腕向下輕扣遮罩（下巴、左肩與胸口 `0.000%` 變形），並用 55ms 快速 `sqrt` 能量守恆換姿消除雙手半透明殘影。
     - `table-3d.mjs` 新增 3 段式出牌軌跡：3D 麻雀牌第 0 秒由牌列實際位置（入章位或手牌中段 `rackOrigin`）平滑向上拎起至指尖，再越過企牌頂（`Y ≈ +0.96..+1.26 > +0.88`）落入牌河，徹底消除第 1 幀半空憑空閃現。
     - 更新 `face-call.webp` 為冷靜銳利眼神＋自然粉潤微抿自信淺笑（零深色張口黑影），令立直（`Reach`）與鳴牌神情自然逼真。
   - **兩段式 1:1 雙腳企地連跳慶祝**：`pose-celebrate-stand.webp` + `pose-celebrate.webp`（`hasCelebrateStand: true`、`heightRatio: 0.955`、`celebScale: 1.36`），高跟鞋底精準平貼地板 `Y = -4.104` 連跳三下。
7. **全角色雙打牌系統（「剛入章／摸切 `tsumogiri`」vs「手牌內／手切 `tedashi`」＋3D 理牌入章動畫）**：
   - `game.js` 於 `Game.discard` 精準記錄每手棄牌屬於 `drawn: true`（剛摸入章牌）抑或 `drawn: false`（手牌內牌，連同手牌位置比例 `cutRatio` 及保留入章牌 `keptDraw`）。
   - **立體 3D 模式（琥珀 `kohaku-blender.glb`、知更鳥 `robin.glb` via `rack-hands.mjs` + `robin-player.mjs`）** 及 **原畫 2.5D 模式（琥珀、知更鳥、西斯妮 via `live2d-puppet.mjs`）** 全部實裝兩套截然不同嘅打牌軌跡：
     - **摸切（打剛入章牌）**：右手直接移去牌列最右端剛摸入章位（知更鳥畫面左端、琥珀右上遠端、西斯妮左下近鏡端）爽快拎起直接推出牌河，13 張企牌原封不動。
     - **手切（打手牌內牌）**：右手先橫移伸入企牌列中段目標位置（伴隨低頭審視手牌微動作）、向上高弧度抽出牌張越過企牌頂打落牌河；同時 `table-3d.mjs`（`handTucks`）將原本擺喺摸牌空位嘅保留入章牌平滑滑入排序位置並合攏缺口（理牌入章）。
   - **全座位 3D／2.5D 面前立牌零穿模物理包絡（2026-12-29）**：`rack-hands.mjs` 採用三段式越牆拱形 IK（先垂直抬手＋抬高肘極點與手腕水平角，回程保持高於 `0.81m` 立牌退回 `z ≥ 7.09` 後先落手），`robin-player.mjs` 補齊 `play()` 首幀即時 IK 套用與真實秒數 `discardProgress()`，`live2d-puppet.mjs` 為對家知更鳥加入肩軸 3D 透視抬升並為下家琥珀隔離下垂羽織袖口，`table-3d.mjs` 捨牌第一段先垂直抽離本位再橫移越牆，10ms 全場景檢測 `0.000` 穿模。
   - 測試模式（`?test=1`）及「3D 角色」預覽（全三家 Seat 1/2/3）同步新增 **「摸切」** 與 **「手切」** 獨立測試掣。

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
- Live2D 角色素材：`assets/studio/live2d/tsukiyo/`（知更鳥 v8c）、`assets/studio/live2d/kohaku/`（琥珀 v8c）、`assets/studio/live2d/cissnei/`（西斯妮 `20261224-real-v1` 真人寫實 CG 版）
- 2D 頭像／切入立繪：`assets/studio/characters/`

---

## 4. 下一步計畫 (Next Steps)

1. 確認用戶對 **上家（西斯妮 `20261224-real-v1` 真人寫實 CG 黑色蕾絲旗袍版）** 嘅五官質感、坐姿、打牌、副露、兩段式企地連跳慶祝及 2D 頭像／榮和切入效果滿意。
2. 如用戶之後想為上家西斯妮額外新增可切換嘅立體 3D (`.glb`) 模式，或微調任何動作參數，可於 `feat/live2d-characters` 繼續迭代。
3. 全部細節確認滿意後，由用戶決定是否 merge 回 `main`。
