# Loki Riichi Mahjong

| 入口 | 用途 |
| --- | --- |
| [點和](https://kawai2342006.github.io/Loki-riichi-mahjong/) | 日麻點數計算、番符練習、牌桌主題 |
| [雀研室](https://kawai2342006.github.io/Loki-riichi-mahjong/riichi-studio.html) | 四人日麻練習、Mortal 分析、牌譜回顧與重做 |

對局同牌譜保存在目前瀏覽器。用同一個 Pages 網址更新檔案，可以繼續讀取原有存檔。

## 知更鳥與琥珀 · 牌桌雙人 3D 更新 · 2026.12.14

呢版喺 `feat/live2d-characters` 開發。上面兩條連結指向原有公開網站，新角色可以先喺本機試。

- **睇摸牌同慶祝**　由「測試模式」揀對家知更鳥或下家琥珀，按「摸牌」睇手掌讓位同新牌入列。試「自摸」或「榮和」，開牌後就會單手叉腰、舉拳跳起。慶祝用表情同動作表達，無新增配音。
- **同局比較**　撳「鏡頭」獨立切換知更鳥同琥珀嘅「立體 3D」或「原畫 2.5D」。上家西斯妮沿用原畫。同一牌局可以即時比較。
- **近睇模型**　喺「測試模式」揀角色再撳「3D 角色」。拖曳旋轉、滾輪縮放，可以直接揀全身、半身、特寫同正、側、背面。
- **離線試演**　另附 `Riichi-Duet.html`，下載到 PC 雙擊開啟。右上角「試演角色」切換對家或下家，同一位置可以下載對應 GLB。用「牌桌對照」試動作，用「角色鑑賞」轉動模型。正式對局、牌譜同 Mortal 仍然喺雀研室開啟。
- **再製作**　另附 `Kohaku-Workshop.zip` 包含 Blender 4.3 原檔、Unity 6 試演工程同已接入牌桌嘅 GLB。Unity 工程待喺 Editor 實機試播。工程毋須上傳 GitHub Pages。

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
    models/parlor/           robin.glb、kohaku-blender.glb 同舊版模型
    live2d/                  琥珀、知更鳥、西斯妮嘅 2.5D 原畫與動作
    fonts/                   本機字體及新增書法字體的授權
    audio/                   日語語音和結算音效
    mortal/                  Mortal 模型分件、Worker、ONNX Runtime、Wasm
Mortal-notices/              Mortal 與 ONNX Runtime 授權、來源及建置說明
README.md
STUDIO-PROMPTS.md            兩組可複製的素材生成提示詞
tools/studio/                3D 渲染及角色模型嘅建置原始碼
tools/studio/robin/          知更鳥造型、衣飾、共用動作同離線預覽建置
tools/studio/kohaku.py       在 Blender 建立琥珀並匯出 GLB
tools/studio/rack-hands.mjs  牌列兩端手腕定位、讓位同入牌時間
docs/LIVE2D_HANDOFF.md       渲染分工、建置與測試記錄
```

要改對局按鈕配色或位置，先睇 `assets/studio/css/actions.css`。要改按鈕出現條件或顯示字樣，睇 `assets/studio/js/game.js` 中的 `battleMoves`。

金邊漆牌同和牌月弧在 `assets/studio/images/actions/`，檔案分別係 `moon-lacquer.webp` 同 `moon-sweep.webp`。漆牌用深藍漆面、香檳金鑲邊同月紋。月弧用透明底、金粉筆掃同藍銀暗部。操作文字同配色由樣式表套用。

雀研室維持靜態網頁，無需打包或架設分析伺服器。Mortal-S42 v4 用現有模型權重在瀏覽器推論。需要 AI 評分或 Mortal 型對手時，Worker 先讀取兩個模型分件，首次分析需等候下載。模型分件、解碼器和 ONNX Runtime 應一併更新。詳見 [Mortal 授權及模型來源](Mortal-notices/NOTICE-STUDIO.txt)。

## 用 GitHub 網頁更新

1. 確認目標分支係 `feat/live2d-characters`，並且已經有原本三位 2.5D 角色版本或知更鳥 3D 對照版。如果分支有更新嘅改動，請先比較差異。
2. 解壓 `Riichi-Duet-Update.zip`。喺儲存庫根目錄選 **Add file → Upload files**，拖入解壓後嘅 `assets/`、`tools/`、`docs/`、`riichi-studio.html` 同 `README.md`。保留路徑，唔好額外包多一層目錄。原有資料夾入面未涉及嘅檔案要保留。
3. 提交前核對 `assets/studio/models/parlor/` 有 `robin.glb` 同 `kohaku-blender.glb`，亦有更新 `assets/studio/js/table-3d.js`。更新包已經編譯好，唔使上傳獨立預覽、完整 ZIP 或 `node_modules/`。開發分支驗收同正式發布分開處理。

## 本機試玩

完整包 `Riichi-Duet-Full.zip` 可直接解壓去新資料夾。已有同版本專案就將更新包內容合併到有 `riichi-studio.html` 嗰層，遇到同名檔案先覆蓋。Windows 已安裝 Python 並有 `python` 指令嘅話，可以用原有 `start.bat` 開測試模式。

PC 瀏覽器需要支援 WebGL 2。亦可以喺專案根目錄執行以下指令。

```sh
python -m http.server 8766 --bind 127.0.0.1
```

開 [普通對局](http://127.0.0.1:8766/riichi-studio.html) 或 [測試模式](http://127.0.0.1:8766/riichi-studio.html?test=1)。本機 HTTP 網址可載入 Mortal Worker 同模型。試玩完按 `Ctrl+C` 停止。瀏覽器存檔按來源分開，換網址或連接埠後會見到另一組本機記錄。

## 牌桌鏡頭

喺頂部撳「鏡頭」可即時調整遠近同俯仰。距離 82% 最接近牌桌，132% 最遠。角度由 10° 低視角調到 73° 俯視。按「低視角」或「俯視」會只切換角度。「還原」會回到 100% 同 32°。

普通對局、牌譜回顧同測試模式共用鏡頭設定。輸入範圍可以用方向鍵微調，按 `Esc` 關閉面板。瀏覽器會記住最後使用嘅鏡頭。

## 測試模式

撳雀研室頂部嘅「測試模式」，再揀自家、下家、對家或上家。點「摸牌」「摸切」「手切」「吃」「碰」「大明槓」「暗槓」「加槓」「立直」「榮和」或「自摸」即刻播放。再次點同一個動作可重播，亦可以用「停止／重設」返回起始牌姿。和牌演出完成後會停留喺亮牌畫面。

測試牌局同正式存檔分開，返回對局就可以接住打。測試模式沿用正式牌桌、角色素材同演出。要加另一個固定牌姿，可以由 `assets/studio/js/test-scenarios.js` 嘅場景開始修改。

### 3D 角色

知更鳥同琥珀嘅預覽各自同牌桌共用同一份 GLB。試「打牌」時可以由側面睇手指同牌嘅相對位置，試「慶祝」時建議先揀全身。系統啟用「減少動態效果」時，部分自動演出會停用。

自家櫻保留 `assets/studio/models/sakura/sakura.glb`，內含 `Blink` 同 `Wave`。重建櫻用 `tools/studio/make-sakura.mjs` 同 `npm run model:sakura`。

### 蒼霜和風牌桌

| 位置 | 角色 | 實戰資源 |
| --- | --- | --- |
| 下家 · 右 | 琥珀 | 預設 `assets/studio/models/parlor/kohaku-blender.glb`，原畫 `assets/studio/live2d/kohaku/` |
| 對家 · 中 | 知更鳥 | 預設 `assets/studio/models/parlor/robin.glb`，原畫 `assets/studio/live2d/tsukiyo/` |
| 上家 · 左 | 西斯妮 | `assets/studio/live2d/cissnei/` |

若其中一個 3D 角色載入失敗，該座位會自動切回原畫。可以喺「鏡頭」查看提示。原有頭像同榮和、自摸切入繼續使用 `assets/studio/characters/` 嘅插畫。立體牌桌加入冰花牌背、瓷白牌面、金屬包角、風盤飾件、立直棒、座椅同流蘇吊燈。模型與動作嘅重建方法見 [技術交接](docs/LIVE2D_HANDOFF.md)。

## 版本記錄

| 版本 | 更新 |
| --- | --- |
| 2026.12.29 · 上家西斯妮自然坐姿出牌修正 | 修正上家西斯妮出牌動畫：鎖定下半身穩坐座椅（消除全身橫移滑出座椅與半空浮起）、改用腰部自然前傾配純外手腕向下輕扣放牌著色器（胸肩 0% 拉扯變形，停用過高至下巴嘅舊手切圖）、縮短換姿過渡並用能量守恆混合消除雙手殘影，3D 麻雀牌改為由牌列實際位置平滑拎起再越過牌頂落入牌河。 |
| 2026.12.24 · 西斯妮寫實 CG 與摸切／手切 | 上家西斯妮換上《FF7 Rebirth》寫實 CG 風黑色蕾絲絲緞掛脖旗袍造型、前景右手拉副露與越牌出牌（摸切／手切雙獨立原畫）、自然立直表情及兩段式企地連跳慶祝。全體對手（琥珀、知更鳥 3D/2.5D 及西斯妮）區分「摸切（打剛入章）」與「手切（手牌內抽出＋理牌入章）」兩套打牌動作，測試模式與 3D 角色預覽新增「摸切」「手切」按鈕，並修復出牌與副露／槓手部縮放問題。 |
| 2026.12.14 · 雙人 3D | 琥珀 Blender 模型接入下家，新增摸牌測試。知更鳥雙手跟隨牌列，右手帶牌入列，開心舉拳慶祝。 |
| 2026.12.14 · 知更鳥 3D 對照版 | 對家立體模型及 11 段動畫、同場切換 2.5D、可旋轉鑑賞、蒼霜和風牌桌及道具細節。 |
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
