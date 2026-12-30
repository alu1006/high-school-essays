# 小論文三關練習

正式頁面為 `writing.html#research`，作品卡以 `#research-作品數字ID` 開啟。資訊、商業、文學三篇導讀使用既有的作品連結與判讀題，其他作品由清單找到原文，學生自行閱讀。訪客草稿以 sessionStorage 暫存，登入後可選擇匯入。會員三關進度由 codinglu-next 的 writing-api/research 獨立同步，只有學生主動加入前言時才沿用章節筆記儲存流程。本 AI 服務無權讀取會員草稿。

## 部署與檢查

GitHub Pages 由 master 根目錄發布，Jekyll 略過本目錄。Worker 另行部署。使用 Node 22.18 以上，在此目錄執行 `npm ci`、`npm test`、`npm run deploy -- --dry-run` 和 `npm run deploy`。Cloudflare 設定使用現有 AI binding、Rate Limit 和 D1。新環境須先建立專用 D1，套用 schema.sql，更新設定的資料庫 ID、允許的網站來源與前端 API 網址。

POST /v1/ask 接受 stage 0–2 與 values。第一關傳觀察、範圍。第二關傳標題、問題、方法、證據。第三關傳觀察、範圍、證據、問句。登入會員免費使用，訪客仍能完成練習與下載。主站會員面板附上 Firebase ID token，Worker 驗證後才占用額度。憑證不交給作品集頁面或 AI 模型。AI 不下載 PDF，不驗證學生描述與原文是否一致。回傳內容以純文字呈現，若回覆格式錯誤、超時或超量則使用固定提示。

每次向 AI 提問前，Worker 會用經驗證的 Firebase ID token 向 Firestore 核對作品集權限 `siteAccess/{uid}.essays`。只有文件不存在時才採用 `siteAccessConfig/defaults.allowNew`。未獲授權會回傳 403，權限查詢失敗時回傳 503，兩者都不會呼叫模型或占用額度。先發布 Firestore 權限規則和預設設定，再部署 Worker。

D1 只記 UTC 日期與每日請求次數，每日上限 240 次，包含已送給模型但未通過格式檢查的請求。IP 限速每分鐘 60 次。全站會員共用額度，每天台灣時間上午 8 點重設，總用量由資料庫的原子更新限制。

## 發布後驗收

1. 用訪客開啟首頁與任一作品卡，確認可讀原文並帶入第二關。
2. 確認訪客按下 AI 按鈕會開啟登入視窗。登入後測試每關的追問、判讀題答錯重試、切換作品再切回、重整後恢復。
3. 測試關閉 API 的情境，確認可繼續完成自查、下載和加入前言。
4. 確認再次加入相同內容不重複，舊筆記不被取代，重設草稿不影響已加入的筆記。
