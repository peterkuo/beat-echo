# beat-echo 接手紀錄

## 施工前查核與適用條件

- 查核日期：2026-12-25。依使用者授權一次完成 `beat-echo` `v001 · Beta` 建立、實作、驗證、本機 Git、清單登記與 GitHub 發布嘗試（不修改 `webApps` 公開目錄，交由主排程對話統一處理）。
- 適用裝置：全裝置（手機雙指觸控優先，兼顧平板與電腦實體鍵盤 `D`/`F`/`J`、`Space`、`R`）。
- 必要硬體：觸控螢幕或鍵盤＋揚聲器／耳機（純 WebAudio 即時合成，使用者首次互動後啟動，內建靜音鍵）。
- 公開範圍：MIT License、純靜態 GitHub Pages、零外部 CDN、零上傳。

## 預覽編號與狀態

- 目前版號：`v002`（UI 顯示 `v002 · Beta`）。
- `offline.html` 由 `node tools/prepare-preview.mjs` 產生，內嵌 `version.js`、`locales.js`、`engine.js`、`audio.js`、`app.js`、`style.css` 與完整 MIT 授權，不含統計與更新程式。
- 已移除 `.github/workflows/verify.yml`（本機 gh token 無 workflow scope）。

## 檔案分工、資料保存與快取

- `engine.js`：純邏輯模組（10 關節奏關卡、每日節奏種子 PRNG、`#r=...` 二進位 base64url 編解碼、±25ms/±60ms/±130ms 毫秒判定、統計評級與儲存資料淨化）。
- `audio.js`：純 WebAudio 即時電鼓合成（Kick 大鼓、Snare 小鼓、Hi-Hat 鈸、預備拍與 DynamicsCompressor）。
- `app.js`：UI 狀態機、多指 `pointerdown` 零延遲鼓墊、鍵盤操作、SVG 時間軸與毫秒偏移繪製、分享連結與 18 語系切換。
- `localStorage` 僅使用 `getItem` / `setItem` / `removeItem`（相容 `tools/history.mjs` 歷史封存隔離規則）：`beat-echo.language`、`beat-echo.muted`、`beat-echo.metro`、`beat-echo.progress`。
- `sw.js` 已快取 `./engine.js`、`./audio.js` 與全部靜態資源；瀏覽器自動查版與主畫面手動更新隔離機制維持範本原設計。

## 正式站瀏覽統計與目錄

- GoatCounter 維持正式站 `/beat-echo/` 與 `index.html` 限定，排除 `#r=...` 片段、參數、離線檔與預覽。
- `tools/directory-names.json` 已填妥 18 語系在地名稱。
- 公開 `webApps` 目錄本輪依指示不修改，交由主排程對話統一處理。

## 本機預覽、測試與驗收指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

- 已執行項目：詳見最終回報（`verify.mjs` 19/19、`node --check`、核心邏輯單元測試、無頭瀏覽器 `1280×800` 與 `390×844` 零溢位確認）。
- 實機待測項目：iOS Safari / Android Chrome 實機雙指同時敲擊音訊延遲、主畫面安裝與斷網重開。

## 已知限制與下一步

- `en`、`zh-TW`、`zh-CN` 具完整遊戲 UI 翻譯，其餘 15 語系之模板說明與主按鈕已在地化，部分進階遊戲提示暫以英文補齊（待後續迭代擴充）。
- 下一步：實機觸控延遲與音色微調、待 `webApps` 公開清單同步收錄。

## 補推與公開上架紀錄（2026-12-26）
- **GitHub 儲存庫**：[peterkuo/beat-echo](https://github.com/peterkuo/beat-echo)（public，`main`）
- **正式網址 / Pages**：[https://peterkuo.github.io/beat-echo/](https://peterkuo.github.io/beat-echo/)（`main` / `/` 已啟用）
- **交付版本**：`v001`（程式提交 `f2198c7704aab4c2476eff054ca3e25aff3f00a2`，純交接紀錄不升版）
- **公開目錄佇列**：已投遞進 `webapp-kit` `directory-queue`，待全批補推完成後合批同步至 `webApps`。

## v002 評審團修繕紀錄（2026-12-26）
- **依據**：`docs/REVIEW.md` 關鍵 Bug 與 Top 3 升級建議，併同落實 `R098`、`R099`、`R100`。
- **主要修繕**：
  1. **節奏時脈與第 1 拍早敲判定修復**：`audio.js` 改為 `unlock()` 回傳 `ctx.resume()` Promise（含 120ms 防卡死超時）並新增可即時切斷排程音的 `scheduleBus` + `stopAll()`（切關／切模式秒靜音、不中斷即時敲擊）；`app.js` 先 `await audio.unlock()` 再排程，預先錨定第 1 拍零點，讓 `countin`／`recwait` 尾端搶拍（`-130ms`／`-80ms`）不再被吞鍵並保留真實負毫秒偏移，同時讓 `#tlPlayhead` 對齊 WebAudio 時脈。
  2. **重做重聽鍵與消除結算版面抖動**：`idle` 隱藏冗餘副鍵只留單一主按鈕；`done` 階段 `#secondaryBtn` 改為真正的「僅重聽示範（`replayDemoOnly()`）」，保留 `#tlHits` 毫秒誤差線、漏失紅叉與成績橫幅供對照；`#resultBanner` 改為常駐固定高度（待機顯示判定窗口提示、結算原位切換分數），徹底消滅 Layout Shift。
  3. **自錄閉環、防誤觸與基準合規**：`Create` 模式隱藏無意義的 `ACC/COMBO/AVG` 空欄，微調 BPM 改以 `Engine.scaleGrooveBpm()` 等比例換算而不靜默清空，錄完後提供「試打（Test）」「試聽（Preview）」「清除（Clear）」完整閉環；`#resetProgress` 改採 3 秒兩段式確認（R099）；`#toast` 改用 `popover="manual"`（R098）；手機版保留 `#shareBtn` 文字語意、補齊 44px 熱區（R100）與 18 語系新鍵值；移除未使用的 `progress.unlocked` 寫入。
- **測試與驗證**：
  - `node tools/prepare-preview.mjs`：編版 `v002` 並同步重建 `offline.html`
  - `node --test tools/verify.mjs`：19/19 通過
  - `stability-lint.mjs beat-echo`：0 error(s), 0 warn(s)
  - `stability-smoke.mjs beat-echo`：5/5 gates 通過
  - 核心行為測試（第 1 拍負毫秒早敲、BPM 等比例縮放、`unlock()` Promise 與 `stopAll()`）：全數通過
