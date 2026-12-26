# 產品評審團審查意見：`beat-echo`

> 修繕進度：已於 v002 完成 Top 3 與關鍵 Bug 修繕
> 審閱日期：2026-12-26｜審閱模式：多觀點產品評審團（唯讀審閱，未修改任何程式碼）
> 綜合評分：**78 / 100**（🟡 75-89 堪用待打磨）｜美學 86 · 介面合理性 72 · 極簡 78 · 傳播 76 · 護城河 83
> 一句總評：皮相是極簡美學優等生、核心創意更是滿分，但第1拍早敲被吞、首局WebAudio搶跑跟假重播鍵直接扯了節奏手感的後腿。

---

## 1. 一句總評與五維短評

> **一句總評**：視覺像 Teenage Engineering 遇上無印良品、把真實毫秒律動塞進 `#r=...` 短網址的點子極聰明，但核心節奏判定卻敗在「第 1 拍早敲會被吞掉」與「兩個按鈕做同一件事」的工程漏氣。

| 評審維度 | 分數 | 一句短評 |
| :--- | :---: | :--- |
| 🎨 美學品味 | **86** | 暖紙底色配陶土紅／青石藍／赭黃與幾何鼓徽，零 emoji 且等寬數字不抖，唯結算橫幅彈出會撐動版面。 |
| 🖐️ 介面合理性 | **72** | 底部大鼓墊配 `touch-action: none` 手感架構對了，但第 1 拍早敲漏判、切關餘音繞樑與假「重播」鍵硬傷明顯。 |
| ✂️ 80/20 極簡 | **78** | 免教學 1 秒開敲非常克制，但主頁多了顆與「聽題」功能重複的「重播」鍵，自錄模式也留著四格空跑的判定欄。 |
| 🚀 病毒傳播 | **76** | 二進位壓縮 `#r=...`（10 擊約 31 字元）零伺服器即可對戰是亮點，可惜主頁分享預設塞內建第 1 關且無成績門檻炫耀感。 |
| 🛡️ 差異化護城河 | **83** | 純 WebAudio 合成＋SVG 毫秒早晚連線診斷＋無量化真人搖擺編碼，明顯跳脫一般「點格子鼓機」的同質紅海。 |

---

## 2. 七問直擊

### 賣點是什麼？
- **核心賣點**：給節奏感玩家、業餘鼓手／編曲人與通勤手指族的「掌上毫秒級聽音打鼓回聲機」——聽一段 1–2 小節切分鼓點、雙拇指敲回去立刻看見每顆音早晚幾毫秒，還能把帶有人味搖擺（不強制量化）的自創 1 小節編成 `#r=...` 短網址考朋友。
- **差異化評估**：賣點清晰且與市面節拍器、格子型 Step Sequencer 不重疊；但目前產品重心偏向「單機練準度」，還沒把「接招朋友節奏、打贏他的紀錄」的社交對決張力做滿。

### 功能有達到宣稱嗎？（功能核實）
對照 `README.md`、`docs/HANDOFF.md` 與 `engine.js` / `audio.js` / `app.js` 實作，**8 成功能扎實可用，但抓出 5 處明確的實作漏接與邊界 Bug**：
1. **第 1 拍早敲必漏判（嚴重節奏遊戲 Bug）**：`app.js` 的 `triggerPad()` 雖然寫了 `if (elapsedMs >= -130 ...)` 想容許搶拍，但 `setPhase('echo')` 卻包在 `scheduleTimeout(..., echoStartOffsetMs)` 裡，代表系統必須等到第 1 拍 `0ms`（甚至因 `setTimeout` 抖動到 `+10ms`）才把 `phase` 從 `'countin'` 切換成 `'echo'`。玩家在預備拍 `1-2-3-4` 後只要比第 1 拍早敲 5ms（明明在 `Perfect ±25ms` 內！），`phase` 仍停在 `'countin'`，該記大鼓直接被無視並算成 `Miss`；`startRecording()` 的 `'recwait'` → `'rec'` 也有完全相同的吞拍問題。
2. **首次點擊「Listen」的 AudioContext 非同步競態**：`audio.js` 的 `unlock()` 呼叫 `c.resume()` 是非同步 Promise，但 `app.js` 的 `startListenAndEcho()` 在同一幀同步呼叫 `audio.getAudioTimeSec()`（要求 `ctx.state === 'running'`）。剛開網頁第一次按 Listen 時 `ctx.state` 還是 `'suspended'`，導致整局第一回合退回 jitter 較大的 `setTimeout`＋`performance.now()` 排程與計時，失去硬體級毫秒精度。
3. **切關／切模式時舊鼓點會幽靈續播**：`startListenAndEcho()` 開局就把整段示範與 4 拍預備拍全部預排進 WebAudio 時間軸（L9/L10 長達 7 秒以上），但 `cancelScheduled()` 只清掉 JS `setTimeout` 與動畫，沒停止 `audio.js` 內已排程的 Oscillator / BufferSource。中途按 `#lvlNext` 或切到 `#modeDaily`，畫面停了但耳朵還會繼續聽到上一關的殘餘鼓聲與滴答聲疊在新畫面上。
4. **「重播（Replay）」是假功能鍵，與「聽題（Listen）／重試（Retry）」完全重複**：檢視 `app.js` 的 `#primaryBtn` 與 `#secondaryBtn` 綁定：無論在 `idle` 還是 `done` 狀態，按 `#secondaryBtn`（`btnReplay`）都是直接呼叫 `startListenAndEcho()`，跟 `#primaryBtn` 一模一樣——會直接清空你剛敲完的成績重新再聽再打一次，無法「只重聽示範／只再重敲而不重聽預習」。
5. **死掉的關卡解鎖與自錄清除盲區**：`engine.js` 與 `app.js` 煞有介事地維護並儲存 `progress.unlocked`（`accuracy >= 65` 解鎖下一關），但 `#lvlPrev` / `#lvlNext` 從未讀取此欄位，10 關全程開放（屬於半成品殘留）；另在 `Create` 模式一旦錄完音（`recReady`），`#secondaryBtn` 從 `Clear` 變成 `Preview`，畫面上反而找不到「清除重錄」按鈕，只能按 `#bpmDown` / `#bpmUp` 順便被靜默清空。

### 操作方式、任務流程與介面配置合理且最佳化了嗎？
- **端到端流程檢查**：
  - *關卡／每日模式*：「打開 → Listen（聽 1–2 小節＋4 拍預備拍）→ 敲 3 鼓墊 → 看結果」整體順暢，但無法在聽完一次後「跳過重聽直接 Retry」或「只重聽題目保留剛剛的 SVG 落點對照」，每次按兩顆按鈕都會洗掉剛剛的毫秒誤差線，想研究自己哪一拍搶拍還沒看夠、按 Replay 又全重置了。
  - *自錄模式（Create）*：「切到 Create → 調 BPM → 錄 1 小節 → Preview → Share」流程中，**沒有「用剛錄好的節奏自己先試打一次」的按鈕**，無法親自驗證自己出的考題好不好打；而且在錄完之後微調 `#bpmDown` / `#bpmUp`（±4 BPM）會**不經確認直接歸零整段錄音**，極易做白工。
- **佈局與防誤觸問題**：
  - **結算版面抖動（Layout Shift）**：`<div id="resultBanner" hidden>` 放在 `.stage` 內、`.action-row` 與 `#pads` 上方。每局結束顯示 Rank 與分數時，會突然向下撐開約 50px，把底下的 `Retry` 按鈕與三個大鼓墊整塊往下推，手機單手操作時極易誤觸；390×844 小螢幕加上 `.pad { min-height: clamp(176px, 31dvh, 270px) }`，結算時極逼近甚至撐出單屏高度。
  - **危險操作零防護**：`?` 說明視窗內的 `#resetProgress`（重置所有關卡與每日紀錄）就緊貼在 `#metroToggle` 開關正下方，單擊直接 `removeStore(PROG_KEY)` 毫無二次確認或 Undo，極易誤刪全紀錄。
  - **手勢與鍵盤**：桌面 `D`/`F`/`J` 敲擊＋`Space`/`R` 快捷鍵完整；手機底部三顆大鼓墊熱區與幾何符號非常舒服，但 Playhead 垂直紅線（`#tlPlayhead`）使用 `setTimeout` 觸發的 `performance.now()` 繪製，跟 WebAudio 實際發聲會有幾毫秒視覺錯位。

### KISS 了嗎？最簡了嗎？
- **優點**：打開直接玩、無登入無遮罩、三鼓墊＋三軌 SVG 時間軸 5 秒內就能看懂「線在上面是鈸、下面是大鼓，點偏左就是太早、偏右就是太晚」。
- **多餘與可簡化處**：
  1. `#secondaryBtn` 在 `idle` 狀態寫著「Replay（重播）」卻跟 `#primaryBtn`「Listen」做同一件事，屬於純冗餘按鈕；閒置時根本只需要一顆主按鈕。
  2. 切到 `Create` 模式時，`.diag-row` 四格診斷列（`HITS | ACC | COMBO | AVG`）依然佔在畫面上，後三格永遠死盯著 `— | 0 | —`，這時其實只需顯示節拍數與總長或提示。
  3. 頂部 `.mode-row` 在手機版（`≤480px`）把 `#shareBtn` 的文字藏掉，只剩一顆孤零零的「鎖鏈圖示」卡在模式分頁旁邊，使用者根本看不出那是在分享「當前題目」。

### 有更好的做法嗎？
1. **區分「只聽示範」與「直接挑戰」，結算後保留殘影對照**：開局主按鈕一顆「Listen & Echo」（或「先聽再敲」）；打完結算進入 `done` 後，主按鈕是「直接重打（4 拍預備拍直接開敲，不必重等示範）」或「下一關」，副按鈕才是「僅重聽原題（不清空剛打的紅色/綠色毫秒誤差線，方便一邊聽一邊對照自己哪拍早了 +32ms）」。
2. **「以戰代分享」的對戰卡片連結**：`#r=...` 目前只打包鼓點與 BPM，若能在不違反零伺服器憲法的前提下，把創作者的稱呼（可選）或關卡資訊／甚至一個「我要考倒你」的預設目標分數（例 `#r=...&t=92`）一併進 URL，朋友點開 `#sharedBar` 就能看到「挑戰目標：92% S」，挑戰動機瞬間翻倍；而在 Campaign/Daily 模式下，結算後的 `#shareBtn` 應改成明確的「分享這關考朋友」或直接把焦點引導到 `Create` 自錄出題。
3. **加入「音訊延遲校正（Latency Offset）」進 `？`**：既然 `docs/KNOWLEDGE.md` 已誠實記錄 iOS 藍牙耳機硬體延遲問題，在 `？` 對話框補一個 `-100ms ~ +100ms` 滑桿（或 4 拍點按自動測延遲）會讓這套 ±25ms 級診斷工具在藍牙耳機下真正準確可用。

---

## 3. 六大評審犀利點評

- **🎨 美學與視覺總監**：暖紙色配三種低彩度實色樂器色、SVG 幾何形狀兼顧色盲辨識，是近期少見不靠漸層與 emoji 就撐出質感的作品；唯一美中不足是 `#resultBanner` 出現時會把整排按鈕與鼓墊往下頂，建議把成績橫幅改做成常駐預留高度（或疊在 `.diag-row` 原位替換），徹底消滅結算跳動。
- **🖐️ 互動／流程與介面合理性審查員**：第 1 拍早敲吞鍵（`phase` 切換慢於 `-130ms` 窗口）與首次開音 `AudioContext` 競態是節奏遊戲的致命傷，不修好這兩點，玩家會以為自己手殘其實是程式漏接；另外 `#resetProgress` 連個確認都不問就直接清光 `localStorage`，太危險。
- **✂️ 80/20 減法極簡師**：首屏按鈕還是多了點——`idle` 時放 `Listen` 又放 `Replay` 兩顆做同一件事的按鈕，是標準「為了湊對稱而留」；`Create` 模式裡永遠顯示 `— / 0 / —` 的 `ACC / COMBO / AVG` 三格也該順手收掉。
- **🚀 病毒傳播與分享顧問**：把真人敲出的毫秒微差壓進 31 字元 `#r=...` 超天才，但主頁右上把 `#shareBtn` 跟模式分頁並排、在手機上還縮成無字鎖鏈圖示，沒打完一局也沒錄音時根本不知道按它會分享「內建第一關」；把內建關卡分享轉成「自錄專屬出題連結」或「附上成績門檻」才會讓人想轉貼。
- **😈 魔鬼代言人**：你都宣告 `Perfect ±25ms` 的硬核精度了，結果沒做 `AudioContext` 停止排程（切關鬼打牆繼續響）、`Create` 調個 BPM 就直接洗掉玩家剛錄好的節奏、錄完音還不能自己 Echo 試打驗收——這些細節一碰就會露餡。
- **🎯 領域／目標族群專家（鼓手／節奏訓練者）**：三軌道配毫秒正負誤差連線（綠／黃／紅直覺看出搶拍還是拖拍）對節奏視譜與內在拍感訓練極有幫助；若能讓「重聽（Replay）」保留這次敲擊點讓鼓手對著聽、並加入藍牙耳機延遲校正，這就是口袋裡真正的練習神器。

> **⚖️ 評審團觀點衝突標註**：**80/20 極簡師**主張把無用的 `#secondaryBtn` 在 `idle` 砍掉、保持單一 CTA；**領域專家**則強烈要求保留結算後的「僅重聽原題（Replay）」以供比對誤差。兩者其實不衝突——解法是 **idle 時只留一顆「Listen」主按鈕（隱藏副按鈕），只有進入 `done` 結算或 `recReady` 預覽時才啟用真正的「僅重聽／試聽」功能**。

---

## 4. 🏆 Top 3 最該改的高槓桿升級建議

1. **修通第 1 拍早敲判定＋AudioContext 先 `await resume()` 再排程＋切關靜音總線**（投入小 × 爽度爆表）
   - **位置**：`app.js`（`startListenAndEcho()`、`startRecording()`、`triggerPad()`、`cancelScheduled()`）與 `audio.js`（`unlock()`、新增 `stopAll()`）。
   - **改法**：
     1. 改寫 `startListenAndEcho()` / `startRecording()` 先 `await audio.unlock()`（等待 `ctx.resume()` 完成並確保 `ctx.state === 'running'`）再抓取 `ctx.currentTime` 排程，讓第一局就精準鎖定 WebAudio 時脈。
     2. 在 `countin`／`recwait` 第 4 拍進入最後 130ms 時提前打開輸入緩衝（或記錄 `echoStartAudioSec` 並於 `phase === 'countin'` 尾端 `-130ms` 起就受理第 1 拍 `triggerPad()`），不再吞掉搶拍的第 1 顆大鼓。
     3. 在 `audio.js` 建立可中斷的子匯流排（每次開局建一個 `GainNode` 連到 `compressor`，`cancelScheduled()` 時直接把舊 `GainNode` 靜音斷開），切關／切模式秒靜音、絕不鬼打牆。

2. **讓「Replay」真正變成「只重聽不洗掉誤差線」，`idle` 時精簡成單一按鈕，並解決結算版面跳動**（投入小 × 體驗立刻升級）
   - **位置**：`index.html`（`#resultBanner`、`.action-row`）、`style.css`、`app.js`（`updatePhaseUI()`、`#secondaryBtn.onclick`）。
   - **改法**：
     1. `idle` 階段隱藏 `#secondaryBtn`，主按鈕只留一顆明確的「聽示範並跟打（Listen）」。
     2. `done` 階段時，`#primaryBtn` 為「下一關（達標）／再打一次（Retry）」，`#secondaryBtn` 改成「僅重聽示範（Listen Only）」——只重播題目與 Playhead，**保留你剛才畫在 `#tlHits` 上的毫秒誤差點與成績橫幅**，讓玩家真正看懂自己錯在哪。
     3. 為 `#resultBanner` 固定高度或整合進 `.diag-row` 區塊原地切換，消除局末 50px 向下擠壓 `#pads` 的抖動。

3. **打磨 `Create` 自錄閉環、防誤刪與手機分享語意**（投入小 × 傳播與完成度大升）
   - **位置**：`index.html`（`#recordBar`、`#shareBtn`、`#resetProgress`）、`app.js`、`style.css`。
   - **改法**：
     1. 自錄模式 `#bpmDown` / `#bpmUp` 若已有錄音，應等比例縮放 `timeMs`（或提示確認）而非靜默清空；錄完後（`recReady`）提供「試打自己錄的節奏（Echo test）」與明確的「Clear」出口，並隱藏無意義的 `ACC/COMBO/AVG` 空欄位。
     2. `#resetProgress` 改採「按一次變『確定清除？』兩秒後復原」防誤觸設計。
     3. 手機版 `@media (max-width: 480px)` 不要把 `#shareBtn` 文字藏成孤立 icon，改放在 `Create` 錄完後或結算橫幅旁以明確動詞「分享挑戰」呈現。

---

## 5. 💎 最值得保留、千萬別改壞的原亮點

- **三色幾何無字 Emoji 錄音室視覺與等寬數字**：`#f4f1ea` 暖紙底搭配 `#b84a32` / `#245b6e` / `#8a6d1f` 與實心／空心圓點＋SVG 誤差連線，在無外部資源與 0px 水平溢位限制下做到極高辨識度與色盲友善度。
- **純 WebAudio 零外部音檔即時合成＋動態壓縮**：Kick 雙振盪器打點、Snare 濾波噪聲＋鼓腔音、Hi-Hat 高頻金屬濾波與固定種子雜訊 Buffer，開箱即響且音色俐落 punchy。
- **`#r=...` 二進位 base64url 無量化分享編碼**（`engine.js` `encodeGroove` / `decodeGroove`）：3 bytes header ＋ 每擊 2 bytes（12-bit delta ms＋2-bit voice），保留人類真實毫秒搖擺且完全不經伺服器，是全案最具護城河的技術核心。
- **`pointerdown` 多指防重入鼓墊與 `touch-action: none`**：實質兼顧手機雙拇指同時敲擊 Kick+Hi-Hat 與電腦 `D`/`F`/`J` 鍵盤流。

---

## 6. 📋 給開發窗口的討論起手式（精準改版指令）

> 請針對 `beat-echo` 進行 `v002` 手感與流程精修，嚴守純靜態、零 CDN 與 `tools/verify.mjs`／`localStorage` 封裝規範，優先完成以下四項改造：
> 1. **修補節奏核心時脈與第 1 拍早敲吞鍵**：在 `audio.js` 讓 `unlock()` 回傳等待 `ctx.resume()` 完成的 Promise，並新增可秒停預排節點的 `stopAll()`（每次開局使用獨立匯流排 `GainNode`）；在 `app.js` 的 `startListenAndEcho()` 與 `startRecording()` 改為先等解鎖再取 `ctx.currentTime` 排程，並在倒數第 4 拍最後 130ms 即開放第 1 拍輸入判定，同步將 `#tlPlayhead` 的基準時間改對齊 `getElapsedFromEpochMs()`。
> 2. **重定義主／副按鈕與消除結算版面抖動**：`idle` 階段隱藏 `#secondaryBtn`，只保留單一主鍵；`done` 階段讓 `#secondaryBtn` 真正只重播題目（保留 `#tlHits` 誤差連線供對照）而非重來；將 `#resultBanner` 改為固定預留高度或原地切換，避免結算時把 `#pads` 往下推。
> 3. **補齊 `Create` 自錄閉環與防誤觸**：在自錄模式隱藏無作用的 `ACC/COMBO/AVG` 空欄位、保留 `Clear` 與「自測回聲」入口、微調 BPM 時改為等比例換算已錄擊點（而非直接清空）；將 `?` 內 `#resetProgress` 改為雙擊確認。
> 4. **清理半成品與強化分享明確度**：決定 `progress.unlocked` 是要真正套用到關卡鎖還是移除冗餘儲存；為手機版 `#shareBtn` 保留清楚的分享語意（並在 `Create` 錄完／結算時引導轉貼）。
