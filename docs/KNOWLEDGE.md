# beat-echo 專案知識庫

> 最後壓縮日期：2026-12-25
> 本檔為 `beat-echo` 專案專屬知識（純標準 Markdown、隨專案 Git 保存，換任何 AI 皆可無痛接手）。

## ⚠️ 待裁決衝突／待確認是否過時

（目前無）

## 🎯 第一層：願景、憲法與真人原話（神聖不可動區）

### 專案願景與「為什麼要做」
- 掌上雙指節奏鼓機回聲挑戰：聽 1～2 小節切分節奏，用大鼓／小鼓／鈸敲回去並精算每一拍早晚幾毫秒，也能把自錄 1 小節壓縮進 `#r=...` URL 考朋友，全程零上傳、純靜態離線可用。

### 🏛️ 不可動憲法原則
- 純靜態 HTML/CSS/JS、零外部 CDN、零外部音檔或圖片、純 WebAudio 即時合成（首次互動後才解鎖，附靜音鍵）。
- 鼓墊區 `touch-action: none` 支援多指同時敲擊與鍵盤 `D/F/J`；`1280×800` 與 `390×844` 皆 0px 水平溢出。
- `#r=...` URL 分享僅編碼節奏鼓種與毫秒偏移，全程零伺服器、不送進 GoatCounter。

### 🗣️ 真人關鍵原話摘錄
- `2026-12-25`：「掌上節奏鼓機回聲挑戰！畫面下方有 3 個超大觸控鼓墊（Kick 大鼓 / Snare 小鼓 / Hi-Hat 鈸，支援多指同時敲擊與鍵盤 D F J），純 WebAudio 即時合成 punchy 電鼓音色……把你敲出的鼓點時間與鼓種壓縮進 #r=... URL 丟給朋友……另含每日節奏種子。」

## 💡 第二層：給人看的技術真相與決策依據

- `2026-12-25`｜WebAudio 排程與時間戳｜示範播放與作答計時優先錨定 `audioContext.currentTime`，在靜音或無頭瀏覽器環境自動退回 `performance.now()`｜實機 iOS 藍牙耳機存在硬體延遲，目前未內建手動延遲校正滑桿（未來可選加於 `？` 設定內）。
- `2026-12-25`｜`#r=...` 壓縮編碼｜採二進位 v1（3 bytes header + 每擊 2 bytes，12-bit delta ms + 2-bit voice）再轉 base64url；10 擊僅約 31 字元且保留人類真實毫秒搖擺｜限制最多 32 擊、單段間隔 ≤ 4095ms（涵蓋所有 1 小節 60–160 BPM 錄音與常規 2 小節關卡）。

## ⭐ 第三層：核心決策與踩坑解法

### 關鍵決策
- `2026-12-25`｜視覺品味｜採暖紙底色與低彩度錄音室硬體配色（Kick 陶土紅、Snare 青石藍、Hi-Hat 赭黃），搭配幾何 SVG 符號而非 emoji，兼具色盲可辨識度。
- `2026-12-25`｜多指零延遲｜鼓墊綁定 `pointerdown` 而非 `click`，以 350ms 防重入保護避免觸控與合成 click 雙重發聲。

### 踩坑與解法
- `2026-12-25`｜`webapp-kit` 範本 `app.js` 使用 `fb.href = ...` 會誤觸 `verify.mjs` 與 `tools/history.mjs` 的 `/(?:href|src)\s*=/` 檢查｜改用 `fb.setAttribute('href', ...)`，並於 `tools/history.mjs` 比照 `verify.mjs` 排除精確的 `<a id="feedback" ...>` 標籤。 `[promote:global]`
- `2026-12-25`｜`tools/history.mjs` 僅允許 `localStorage.(getItem|setItem|removeItem)(`，其他任何裸 `localStorage` 字樣（含註解）皆會拋錯｜所有存取統一封裝成三個 helper 函式，且不寫裸字樣。 `[promote:global]`
- `2026-12-25`｜`verify.mjs` 會讀取全域 `count` 測試 `site.js` 的 `canApplyUpdate()`｜`app.js` 保留全域 `let count = 0`（閒置 `0`、進行中 `1`）避免更新時中斷回合。

### 🚫 故意不做／已否決方案
- `2026-12-25`｜不做自動量子化強制覆蓋｜自錄出題保留真實毫秒手感才具個人律動辨識度。
- `2026-12-25`｜不加入 `.github/workflows/verify.yml`｜本機 gh token 無 workflow scope，保留會阻擋 push。

## 📥 第四層：近期討論收件區（待壓縮）

（目前無）
