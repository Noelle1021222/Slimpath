# Slimpath · 醬汁計劃生活日誌

把紙本「生活日誌」搬到網頁上：選好開始日，三個階段自動排進行事曆，每天一頁日誌。
網站是純靜態（可放 GitHub Pages），資料、帳號、照片都存在 **Supabase**，手機和電腦同步。

## 功能

- **登入 / 註冊 / 忘記密碼**（Email + 密碼），每個人只看得到自己的資料
- **兩種使用方式**（第一次選，之後可在設定切換，資料都保留）：
  - **自由記錄**：不跟課程，只有一般習慣檢核（體重、喝水、拍照、睡眠、放鬆），行事曆與進度看最近 12 週
  - **跟著醬汁計劃**：選開始日 → 調適期（2 週）→ 戒斷期（6 週）→ 穩定期（4 週），共 84 天；課程的檢核、指引、單餐 600 kcal 規則只在這個模式出現
- **行事曆**：月曆＋84 天進度軌道，顯示階段、第幾天、檢核完成度、體重／照片／喝水標記
- **每日生活日誌**（對照紙本格式）：三餐（＋副餐）的時間、六色蔬菜、蛋白質、油脂、穩定期優質澱粉、餐點照片；今日自我檢核 9 項（部分自動勾選）；睡眠、飲水、心情、放鬆、運動、體重、體脂；明天想更好的事；自動儲存
- **進度頁**：體重／體脂趨勢、84 天檢核熱度、平均睡眠／飲水、心情分佈
- **體重趨勢**（`public/js/trend.js`）：以 7 天平均為主線（單次體重只當參考點）、近 3 週線性擬合算出每週變化、照目前速度推估達標日（虛線）；速度太快（每週超過體重 1%）、持平或反向時給溫和建議。日誌頁輸入體重時即時顯示 7 天平均
- **批次壓日期**（`batch.html`，不用登入）：一次選多張照片，從設定的日期起依序壓上「日期＋早餐／午餐／晚餐」（可只選午餐、晚餐交替），點某張可改日期或餐別、後面自動接著排；可調字色／底色，壓好後一次分享到 LINE 或存到相簿。照片只在裝置上處理，不上傳、不存檔
- **加到主畫面（PWA）**：`manifest.webmanifest`＋`sw.js`，可安裝到手機桌面、離線開啟與記錄（照片估熱量需要網路）；設定頁依裝置顯示安裝步驟（Android 一鍵安裝、iPhone Safari 步驟、LINE／FB／IG 內建瀏覽器提示改用瀏覽器開啟），手機第二次開啟起有可關閉的小提示
- **個人設定**：第一次開啟有引導（可跳過），填暱稱、身體資料、活動量、目標、飲食偏好、過敏原、想少吃清單；用 Mifflin-St Jeor 估算每日熱量、蛋白質、零食額度（僅供參考，可自行修改或直接輸入）
- **今日總覽**：熱量／蛋白質／零食的已吃、目標、剩餘與進度條；「只記錄」模式只顯示總數
- **逐項記錄食物**：手動「記一筆」，或用 AI 照片估算後「檢查並記錄」（可改名稱、份量、熱量、蛋白質、餐別）；符合想少吃清單時標示本週次數，不會阻止記錄
- **用文字找熱量**：「記一筆」上方輸入「榛果可可 一杯」「茶葉蛋 兩顆」，馬上列出你記過的同名食物和常見份量（不用金鑰、離線也能用，會照數量換算）；按「查熱量」則由 Claude 估算清單裡沒有的品項（例如連鎖店飲料），同樣的文字第二次查會直接用手機裡的結果
- **個人化提醒**：達到門檻（預設 80%、100%）、超過額度、零食用完、傍晚蛋白質不足時各提醒一次；三種語氣；可「今天不再提醒」
- **我壓力大，想吃東西**：自訂倒數（預設 10 分鐘）與替代選項，結束後選擇「吃一小份並記錄／不吃了／再等一下」
- **匯出／匯入 JSON 備份**（換裝置用）、手機版、深色模式

---

## 部署步驟（第一次，約 10 分鐘）

### 1. 建立 Supabase 專案
1. 到 <https://supabase.com> 註冊並 **New project**（免費方案即可，區域可選 Tokyo / Singapore）。
2. 左側 **SQL Editor → New query**，貼上 [`supabase/schema.sql`](supabase/schema.sql) 全部內容 → **Run**。
   這會建立資料表、照片儲存空間 `meal-photos`，以及「只能讀寫自己資料」的安全規則（RLS）。
3. **Authentication → URL Configuration**
   - **Site URL**：`https://noelle1021222.github.io/Slimpath/`
   - **Redirect URLs** 加入：`https://noelle1021222.github.io/Slimpath/`（本機測試再加 `http://127.0.0.1:5173/`）
4. （可選）**Authentication → Sign In / Providers → Email**：若不想收確認信，可關閉 *Confirm email*。

### 2. 把 Supabase 金鑰交給 GitHub
**Project Settings → API**（或 *Data API / API Keys*）複製：
- **Project URL**（例如 `https://abcd1234.supabase.co`）
- **anon public key**（`eyJ...` 或 `sb_publishable_...`）

到 GitHub repo **Settings → Secrets and variables → Actions → Variables** 分頁，新增：

| Name | Value |
| --- | --- |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | anon public key |

> anon key 本來就是設計給前端公開使用的；真正保護資料的是 RLS 規則。**千萬不要**放 `service_role` key。
> 也可以直接把這兩個值寫進 `public/js/config.js`。

### 3. 開啟 GitHub Pages
1. repo **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**。
2. 把程式合併到 `master`，`.github/workflows/pages.yml` 會自動測試並部署。之後也可以在 **Actions** 分頁手動 *Run workflow*。
3. 網址：`https://noelle1021222.github.io/Slimpath/`

> ⚠️ **私有 repo** 需要 GitHub Pro 才能使用 Pages。免費帳號可以把 repo 改成 Public——程式碼會公開，但你的紀錄與照片在 Supabase，不在 repo 裡，不會外流。

---

## 儲存模式（`public/js/mode.js`）

| 設定 | 說明 |
| --- | --- |
| `STORAGE_MODE = 'local'`（目前） | 不需登入、不連 Supabase。紀錄與照片存在這個瀏覽器的 IndexedDB，只在這台裝置上；清除瀏覽器網站資料會一起刪除，請定期在「設定」匯出備份。 |
| `STORAGE_MODE = 'supabase'` | 雲端資料庫＋Email 登入，手機與電腦同步（需完成下方部署步驟）。 |

個人設定存在 `settings.profile`，並有 `settings.profileId`（每台瀏覽器一個，匯出／匯入時保留），每筆日誌也會記下 `profileId`，之後要加登入或多人時可以直接沿用。目前沒有寫死任何人的資料或目標。

切換後重新部署即可。兩種模式的資料不互通：切回雲端時，本機模式期間的紀錄不會自動搬過去。

## AI 照片估熱量（選用）

在「設定 › 照片估熱量」貼上自己的 Claude API 金鑰（在 Claude Console 建立）。上傳餐點照片後，Claude 會逐項估算食物、份量、熱量和蛋白質，按「檢查並記錄」打開編輯視窗，確認或修改後才會寫進日誌。

- 金鑰只存在這台裝置瀏覽器的 localStorage，不會寫入日誌、備份檔、Supabase 或這個 repo。
- 瀏覽器直接呼叫 Anthropic API（`public/vendor/anthropic.js`：`@anthropic-ai/sdk` 1.21.0 用 esbuild 打包成 ESM，只在第一次估算時載入）。
- 預設模型 `claude-opus-5-5`（effort `low`，並開啟伺服器端 `fallbacks: "default"`，被安全分類器拒絕時自動改用備援模型）；可在設定改用 `claude-haiku-5-5`。
- 輸出用 JSON schema 結構化（`output_config.format`），程式在 `public/js/ai.js`。

重新打包 SDK：

```bash
npm i @anthropic-ai/sdk@1.21.0 esbuild && echo "export { default } from '@anthropic-ai/sdk';" > entry.js
npx esbuild entry.js --bundle --format=esm --minify --target=es2020 --platform=browser --outfile=public/vendor/anthropic.js
```

## 離線與快取（`public/sw.js`）

- 只快取這個網站自己的檔案和 Google Fonts；Claude API、Supabase 的請求一律不經過快取。紀錄本來就存在 IndexedDB，離線也能寫入。
- 部署時 `scripts/version-assets.mjs` 會把 `sw.js` 裡的 `__BUILD__` 換成 commit 版本：每次部署是一個新的快取，舊的自動刪除。
- 頁面用 network-first（有網路就拿最新版），帶 `?v=` 的 JS／CSS 用 cache-first。
- 從主畫面開啟時會請瀏覽器保留網站資料（`navigator.storage.persist()`）。

## 本機開發

```bash
npm start      # http://127.0.0.1:5173 （需先在 public/js/config.js 填入 Supabase 設定）
npm test       # 行事曆／階段計算等單元測試
```

## 架構

```
public/                 ← 整個網站（GitHub Pages 發佈這個資料夾）
  index.html, css/app.css
  vendor/supabase.js    supabase-js v2（MIT），內附以免依賴 CDN
  js/config.js          Supabase URL / anon key
  js/api.js             資料存取（Postgres、Storage、Auth）
  js/program.js         三階段、檢核項目、日期計算
  js/views/*.js         登入、開始頁、行事曆、每日日誌、進度、設定
supabase/schema.sql     資料表、RLS、照片 bucket
scripts/serve.js        本機靜態伺服器
.github/workflows/pages.yml  自動部署
```

### 資料表

| 表 | 內容 |
| --- | --- |
| `profiles` | 每位使用者的設定（開始日、性別、起始／目標體重） |
| `entries` | 每人每天一筆：完整日誌 JSON ＋ 體重、體脂、喝水、睡眠、心情、完成項數等欄位 |
| `photos` | 餐點照片紀錄；檔案存在私有 bucket `meal-photos/<user_id>/<date>/…`，以短效簽名網址顯示 |

> 備註：Supabase 免費專案若連續 7 天沒有任何使用會被暫停，回到後台按 *Restore* 即可，資料不會遺失。
