# Loki Riichi Mahjong

| 入口 | 用途 |
| --- | --- |
| [點和](https://kawai2342006.github.io/Loki-riichi-mahjong/) | 日麻點數計算、番符練習、牌桌主題 |
| [雀研室](https://kawai2342006.github.io/Loki-riichi-mahjong/riichi-studio.html) | 四人日麻練習、Mortal 分析、牌譜回顧與重做 |

對局同牌譜保存在目前瀏覽器。用同一個 Pages 網址更新檔案，可以繼續讀取原有存檔。

## 專案結構

```text
index.html                   點和首頁
riichi-studio.html           雀研室入口
assets/
  themes/                    點和現有主題
  studio/
    css/
      studio.css             雀研室主題、牌桌和面板
      actions.css            吃、碰、杠、和、自摸、跳過和立直按鈕
      appearance.css         自訂外觀及素材顯示
    js/
      game.js                日麻規則、設定、對局、牌譜與操作介面
      table-3d.js            Three.js 牌桌、牌面、茶屋及角色渲染
      table-view.js          對局及回顧畫面與牌桌同步
      results.js             和牌結算、音效與演出
      mortal-client.js       牌譜轉換與瀏覽器推論請求
      test-scenarios.js       測試模式使用的固定牌姿及動作
      appearance.js           外觀目錄與素材載入
    images/                  牌面、紋理、結算圖與網站圖示
    characters/              原版四個座位嘅頭像及動作立繪
    custom/                  自訂頭像、橫幅、桌布、牌背同風盤
    models/live-scoreboard/  直播記分板經典款嘅 GLB 模型同 Sculta 原稿
    models/sakura/           櫻嘅 3D 角色模型同眨眼、揮手動畫
    models/parlor/           實戰三位電腦對手嘅 3D 模型
    fonts/                   本機字體及新增書法字體的授權
    audio/                   日語語音和結算音效
    mortal/                  Mortal 模型分件、Worker、ONNX Runtime、Wasm
Mortal-notices/              Mortal 與 ONNX Runtime 授權、來源及建置說明
README.md
STUDIO-PROMPTS.md            兩組可複製的素材生成提示詞
tools/studio/                3D 渲染及角色模型嘅建置原始碼
```

要改對局按鈕配色或位置，先睇 `assets/studio/css/actions.css`。要改按鈕出現條件或顯示字樣，睇 `assets/studio/js/game.js` 中的 `battleMoves`。

金邊漆牌同和牌月弧在 `assets/studio/images/actions/`，檔案分別係 `moon-lacquer.webp` 同 `moon-sweep.webp`。漆牌用深藍漆面、香檳金鑲邊同月紋。月弧用透明底、金粉筆掃同藍銀暗部。操作文字同配色由樣式表套用。

雀研室維持靜態網頁，無需打包或架設分析伺服器。Mortal-S42 v4 用現有模型權重在瀏覽器推論。需要 AI 評分或 Mortal 型對手時，Worker 先讀取兩個模型分件，首次分析需等候下載。模型分件、解碼器和 ONNX Runtime 應一併更新。詳見 [Mortal 授權及模型來源](Mortal-notices/NOTICE-STUDIO.txt)。

## 用 GitHub 網頁更新

已拆分資源嘅版本可以直接在儲存庫根目錄用 **Add file → Upload files**，將今次更新包解壓，再按原路徑拖入包內嘅檔案同資料夾。等 Pages 部署成功，再開雀研室。

如果由舊單檔 HTML 版升級到資源拆分版，用以下步驟上傳完整更新包。

1. 解壓更新包。在本機先將 `assets/studio/audio/` 暫時移到解壓後資料夾以外。
2. 在 GitHub 儲存庫的根目錄按 **Add file → Upload files**，拖入解壓後的 `assets/` 和 `Mortal-notices/` 資料夾，提交新增資源與更新說明檔。原有 `assets/themes/` 繼續使用。
3. 在 GitHub 開啟新建的 `assets/studio/`，再用 **Upload files** 拖入第 1 步移出的整個 `audio/` 資料夾。提交後確認有 `assets/studio/audio/`。
4. 返回根目錄，最後上傳 `riichi-studio.html` 同 `README.md`，提交更新。可以用簡短的提交訊息，例如 `雀研室 2026.12.04 · 書法按鈕與資源拆分`。
5. 到 **Actions** 等候 Pages 部署成功，再開 [雀研室](https://kawai2342006.github.io/Loki-riichi-mahjong/riichi-studio.html) 試玩。若仍見到舊畫面，可強制重新整理一次。

分開上傳是因為 GitHub 網頁每次可上傳 100 個檔案，每個檔案最多 25 MiB。更新包內的模型已經分件。[GitHub 上傳說明](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)

現有 Pages 網址可照用。若日後需要重新設定，到 **Settings → Pages**，選 **Deploy from a branch**，指定 `main` 同 `/(root)`。[GitHub Pages 設定說明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 本機試玩

雀研室以 PC 瀏覽器嘅滑鼠操作為主。月見茶屋同立體對手需要瀏覽器支援 WebGL 2。

將更新包解壓合併入完整專案。打開終端機並切換到專案根目錄，執行以下指令。

```sh
python3 -m http.server 8000
```

Windows 可以用 `py -m http.server 8000`。用瀏覽器開 [本機雀研室](http://localhost:8000/riichi-studio.html)。本機 HTTP 網址可載入 Mortal Worker 同模型。試玩完可按 `Ctrl+C` 停止伺服器。

## 牌桌鏡頭

喺頂部撳「鏡頭」可即時調整遠近同俯仰。距離 82% 最接近牌桌，132% 最遠。角度由 10° 低視角調到 73° 俯視。按「低視角」或「俯視」會只切換角度。「還原」會回到 100% 同 32°。

普通對局、牌譜回顧同測試模式共用鏡頭設定。輸入範圍可以用方向鍵微調，按 `Esc` 關閉面板。瀏覽器會記住最後使用嘅鏡頭。

## 測試模式

撳雀研室頂部嘅「測試模式」，再揀自家、下家、對家或上家。點「吃」「碰」「大明槓」「暗槓」「加槓」「立直」「榮和」或「自摸」即刻播放。再次點同一個動作可重播，亦可以用「停止／重設」返回起始牌姿。和牌演出完成後會停留喺亮牌畫面。

測試牌局同正式存檔分開，返回對局就可以接住打。測試模式沿用正式牌桌、角色素材同演出。要加另一個固定牌姿，可以由 `assets/studio/js/test-scenarios.js` 嘅場景開始修改。

### 3D 角色

喺測試模式揀座位，再撳「3D 角色」睇相應角色嘅和服造型。角色會隔幾秒眨眼，亦可以撳「眨眼」或「揮手」即時試播。開啟系統嘅減少動態效果設定後，眨眼改為手動播放。

模型同兩段動畫一併存喺 `assets/studio/models/sakura/sakura.glb`。要換上其他模型，可以沿用呢個路徑同 `Blink`、`Wave` 動畫名稱。預覽按模型高度取景，模型用 Y 軸向上，正面朝 +Z。腰帶吊飾用返直播記分板嘅 Sculta 牌身。

要改櫻嘅模型或動畫，修改 `tools/studio/make-sakura.mjs`。喺 `tools/studio/` 安裝依賴後執行 `npm run model:sakura`，就會重建 GLB。預覽器原始碼係 `character-preview.mjs`，修改後用 `npm run build` 重建網站用嘅 JavaScript。

面形、寶石虹膜同細線由 `tools/studio/anime-face.mjs` 建模。`anime-cel.mjs` 負責遊戲同預覽共用嘅柔邊賽璐珞上色及輪廓線。模型入面已經有眼睛顏色同面部線條，牌桌嘅賽璐珞光影由渲染器即時套用。

### 月見茶屋

開啟普通對局即可見到三位電腦對手坐喺牌桌旁。自家沿用第一身出牌視角。名牌顯示座位同打法，各家分數喺中央風盤。角色會眨眼，摸牌、打牌、鳴牌、立直及和牌時會郁手。喺測試模式揀電腦座位再撳對應操作，可以直接睇鳴牌同和牌動作。

| 位置 | 角色 | 模型 |
| --- | --- | --- |
| 下家 | 琥珀 | `assets/studio/models/parlor/kohaku.glb` |
| 對家 | 月夜 | `assets/studio/models/parlor/tsukiyo.glb` |
| 上家 | 青葉 | `assets/studio/models/parlor/aoba.glb` |

角色配色同髮型喺 `tools/studio/parlor-designs.mjs`。喺 `tools/studio/` 執行 `npm run model:parlor` 可重新匯出三個 GLB。替換模型時，保持 Y 軸向上、正面朝 +Z，沿用 `Head`、`RestShoulder`、`RestElbow`、`RestWrist`、`WaveShoulder`、`WaveElbow`、`WaveWrist` 節點同 `Blink` 動畫。`parlor-cast.mjs` 負責座位同牌局姿勢，`parlor-room.mjs` 負責茶屋場景。改完渲染程式後執行 `npm run build`。

## 版本記錄

| 版本 | 更新 |
| --- | --- |
| 2026.12.09 · 插畫角色與鏡頭 | 四位 3D 角色換上重塑面形、細線、寶石虹膜同柔邊賽璐珞上色。頂列新增即時遠近及俯仰調整，設定會記住。 |
| 2026.12.09 · 月見茶屋 | PC 實戰加入三位坐枱嘅和風 3D 電腦對手，手部姿勢跟隨牌局動作。牌桌改用較低視角，中央風盤按透視取景。 |
| 2026.12.09 · 櫻 3D 角色 | 測試模式加入可眨眼、抬手同揮手嘅和服角色，兩段動畫隨 GLB 一併匯出。 |
| 2026.12.09 · 直播記分板 3D | 以經典直播記分板嘅墨綠同暖金配色製作牌桌、風盤外殼、象牙牌身及立直棒。喺「外觀」切換模型組。 |
| 2026.12.06 · 自訂外觀與寬版牌桌 | 五類素材可獨立切換。練習輔助、牌譜入口同練習評分移到頂列，差異導覽放進本局重點，自家頭像移到手牌區。 |
| 2026.12.05 · 角色頭像 | 四個座位加入頭像及各自嘅自摸橫幅。電腦副露沿各自手牌方向排成一列。名牌顯示座位同打法，分數集中喺中央風盤。 |
| 2026.12.05 · 測試模式 | 四個座位可直接播放八種牌局動作，支援重播同停止／重設。 |
| 2026.12.05 · 金邊漆牌 | 重繪對局按鈕同席位宣告嘅底牌，以分色書法字辨認動作。加上和牌月弧，同步更新自摸橫幅。 |
| 2026.12.05 | 電腦宣告動作時，由該家牌列前方滑入角色切入框和書法字。榮和依次顯示「和」字、閃電擊中和牌張及翻牌。自摸加上橫幅切入，閃電落到獨立顯示嘅摸牌。翻好手牌後保留至少兩秒，再進入番符流程。 |
| 2026.12.04 · 桌面與攻守比較 | 書法動作放到牌桌右下方。攻守比較並排列出有效進張、剩餘枚數與放銃風險，並可展開查看 Mortal 評分換算。 |
| 2026.12.04 | 對局動作改用雀研室書法牌。將雀研室的 CSS、JavaScript、圖片、字體、語音同 Mortal 拆到獨立目錄。HTML 由約 88 MB 降至約 25 KB。 |
| 既有對局介面 | 最多五個動作分兩排顯示。懸停手牌時顯示進張、剩餘枚數與振聽。 |
| 既有牌譜與分析 | 保留最近五場牌譜。按局、巡、步回顧，可自動播放。加入 Mortal 型對手、局後重做和攻守比較。 |
| 既有雀研室 | 月見 3D 牌桌、日麻規則、本場與本局練習、可選的番符題。 |

以後每次更新在版本表頂部加一列，同一個 commit 記錄程式變更同版本說明。可從 GitHub 的 **Commits** 檢視歷史，或在 **Releases** 為想保留的版本加標籤。

## 自訂外觀

### 直播記分板 3D 模型

喺雀研室撳「外觀」，將「3D 模型組」揀做「直播記分板 · 經典」。撳「套用外觀」後，桌面 3D 牌桌會換上同一套模型。窄畫面嘅平面牌桌亦會用呢套配色。喺測試模式揀一個座位再撳「立直」，就可以睇新立直棒擺上枱。

四個模型同對應嘅 Sculta 原稿都喺 `assets/studio/models/live-scoreboard/`。

| 檔案 | 用途 |
| --- | --- |
| `table.glb` | 桌身、綠漆外框、金邊同桌布底座 |
| `wind-dial.glb` | 中央風盤外殼，局數、座風同點數由雀研室即時顯示 |
| `tile.glb` | 共用嘅瓷白牌面層同青瓷牌背層，牌面和自訂圖案由遊戲套上 |
| `riichi-stick.glb` | 象牙色棒身同單個紅點，宣告立直後出現 |

調整原稿後，用 Sculta 嘅 `eval --strict --scene --out 檔名.glb 檔名.sculta` 重新匯出。`tile.glb` 嘅兩個部件名係 `ivory` 同 `back`。修改 3D 渲染程式時，原始碼喺 `tools/studio/table-3d.mjs`，可喺該資料夾執行 `npm install` 同 `npm run build` 產生網站用嘅 `table-3d.js`。

### 自訂圖片

先將圖放入下表嘅預設 `custom` 資料夾，GitHub Pages 更新後喺雀研室撳「外觀」，將相應項目選為「自訂」，再撳「套用外觀」。五類可以各自配搭。設定記喺目前瀏覽器，實戰、牌譜回顧同測試模式共用。

下面路徑由 `assets/studio/custom/` 起計。檔名要加返真實格式嘅副檔名，可用 `.webp`、`.png`、`.jpg` 或 `.jpeg`。同名有多個版本時會先讀 WebP，再試 PNG 或 JPG。

| 外觀選項 | 資料夾 | 檔名 | 建議尺寸 |
| --- | --- | --- | --- |
| 角色頭像 | `avatars/custom/` | `self`、`lower`、`opposite`、`upper` | 512 × 512 |
| 自摸橫幅 | `tsumo-banners/custom/` | `self`、`lower`、`opposite`、`upper` | 1500 × 500 |
| 桌布 | `table-cloths/custom/` | `cloth` | 1536 × 1536 |
| 牌背 | `tile-backs/custom/` | `back` | 640 × 896 |
| 風盤 | `wind-dials/custom/` | `dial` | 928 × 800 |

四個座位依次係 `self` 自家、`lower` 下家、`opposite` 對家、`upper` 上家。例如只想換自家頭像，可以先加 `assets/studio/custom/avatars/custom/self.png`。未放圖嘅座位會用原版。橫幅嘅「自摸」字同座位名、風盤嘅計分同局數都由程式疊上。

想保存多款，例如新增夜櫻桌布，可加 `table-cloths/night-sakura/cloth.webp`，再喺 `assets/studio/custom/catalog.json` 嘅 `table-cloths` 設定加入 `"night-sakura": "夜櫻"`，保留原有 `custom` 項目。資料夾名用小寫英文字母、數字、連字號或底線。其他四類嘅新增方式相同。

[兩組素材生成提示詞](STUDIO-PROMPTS.md)

### 原版角色素材

| 座位 | 配色 | 素材檔名前綴 |
| --- | --- | --- |
| 0 自家 | 櫻紅 | `sakura` |
| 1 下家 | 琥珀 | `kohaku` |
| 2 對家 | 月紫 | `tsukiyo` |
| 3 上家 | 青綠 | `aoba` |

每個角色有一張正方形頭像同一張透明底立繪，放喺 `assets/studio/characters/`。角色按座位固定，名牌會按對局設定顯示電腦打法。喺「測試模式」揀座位再點「自摸」，就可以觀看橫幅。揀電腦再點「吃」、「碰」或「大明槓」，可以睇第三組副露接到牌列上。
