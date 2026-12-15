# 台灣高中小論文與閱讀心得特優作品集 🎓

[![Website](https://img.shields.io/website?url=https%3A%2F%2Fhigh-school-essays.codinglu.tw)](https://high-school-essays.codinglu.tw)
[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Live-brightgreen)](https://high-school-essays.codinglu.tw)
[![Python](https://img.shields.io/badge/Python-3.8%2B-blue)](https://python.org)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

> 從 [CodingLu 互動教材與工具](https://codinglu.tw/resources#high-school-essays) 進入作品集，依梯次、標題、學校或作者查找得獎作品。

## 📖 專案簡介

本專案包含三個主要部分：
1. **網路爬蟲系統** - 自動抓取台灣高中小論文競賽特優作品資料
2. **閱讀心得爬蟲** - 自動抓取各梯次閱讀心得特優作品，並保存近三期全文
3. **線上展示平台** - 以兩個獨立頁面提供搜尋、梯次篩選與內容分頁

### 🌐 線上展示
[小論文得獎作品](https://high-school-essays.codinglu.tw/) · [閱讀心得得獎作品](https://high-school-essays.codinglu.tw/reading.html)

## 📊 資料統計

- 可在[最近一次核對結果](https://high-school-essays.codinglu.tw/sync-status.json)查看小論文、閱讀心得、已儲存全文的實際篇數與日期。
- **閱讀心得欄位**: 作者、學校、作品標題、閱讀書名、指導老師、梯次等基本資料
- **全文說明**: 每次補齊最近三期閱讀心得全文，保留先前已存的梯次，其餘作品可由卡片前往官方查詢。

## 定期更新

[GitHub Actions](https://github.com/alu1006/high-school-essays/actions/workflows/update-essays.yml) 每年依下表自動抓取特優作品。兩類作品各自更新清單、試算表與最近核對日期。

| 作品 | 每年更新日期 | 台灣時間 |
| --- | --- | --- |
| 閱讀心得與全文 | 4 月 25 日、11 月 15 日 | 06:17 |
| 小論文與 PDF 連結 | 4 月 30 日、11 月 25 日 | 06:17 |

每月 1 日只維護 GitHub 排程的啟用狀態，避免兩次公告間隔超過 [60 天閒置期限](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)。維護作業不查詢中學生網站、不提交資料。從 master 手動執行 Run workflow 時，預設的 check 僅執行測試，另可選 reading 或 essay 單獨補抓。

1. 依當次排程從[小論文](https://www.shs.edu.tw/Customer/Winning/EssayIndex)或[閱讀心得](https://www.shs.edu.tw/Customer/Winning/OverIndex)取得官方梯次。小論文查詢各期的所有分頁，閱讀心得依分區查詢新梯次、缺少的梯次及原有最新三期。
2. 僅收錄特優。已列出但尚無得獎作品的新梯次會留待下次查詢。清單有重複編號、分頁不完整、閱讀心得原有分區整區缺漏、單期原有編號消失超過 5% 或近期全文下載失敗時，停止發布，保留線上版本。
3. 自動更新有異動的 JSON 與 Excel，成功後記錄核對日期至 sync-status.json。提交後等待 GitHub Pages 建置，必要時補送建置要求，再核對部署版本和線上狀態檔。

在本機使用 Python 3.11 安裝 requirements.txt 後執行 `python update_awards.py --kind reading` 或 `python update_awards.py --kind essay`。省略參數可手動更新兩類作品。此流程使用 HTTP 查詢，不需安裝 Chromium。若排程失敗，可從上方工作流程開啟紀錄查看原因，修正後重新執行。

## ✨ 主要功能

### 🕷️ 爬蟲系統特色
- **全自動化**: 依中學生網站的梯次清單發現新資料
- **PDF連結**: 保留學校代碼的前置零，使用官方作品編號建立連結
- **錯誤處理**: 完整的錯誤處理與重試機制
- **資料驗證**: 自動驗證資料完整性

### 🌐 網站功能
- **智慧搜索**: 支援作品標題、作者、學校、指導老師搜索
- **多重篩選**: 按類別、競賽期數篩選
- **響應式設計**: 完美支援桌面與行動裝置
- **PDF直連**: 小論文連往官方 PDF
- **閱讀心得全文**: 近三期與已儲存的舊作品可直接在本站閱讀完整心得
- **統計資訊**: 即時顯示資料統計與分布

## 🚀 快速開始

### 環境需求
- Python 3.11（與雲端環境一致）
- Node.js (用於本地開發)
- Git

### 安裝步驟

1. **克隆專案**
   ```bash
   git clone https://github.com/alu1006/high-school-essays.git
   cd high-school-essays
   ```

2. **安裝Python依賴**
   ```bash
   pip install -r requirements.txt
   ```

3. **跑測試**
   ```bash
   python -m unittest discover
   node --test tests/works.test.js
   ```

4. **同步兩類作品**
   ```bash
   python update_awards.py
   ```

5. **單獨補抓閱讀心得全文**
   ```bash
   python shs_reading_content_crawler.py --periods 3
   ```

6. **本地運行網站**
   ```bash
   python -m http.server 8000
   # 小論文：http://localhost:8000/index.html
   # 閱讀心得：http://localhost:8000/reading.html
   # 閱讀心得全文由作品卡片的「本站閱讀全文」進入
   ```

## 📁 專案結構

```
├── 🕷️ 爬蟲系統
│   ├── update_awards.py        # 排程及本機同步入口
│   ├── shs_awards_source.py    # 官方清單分頁查詢
│   ├── shs_crawler_full.py      # 舊版瀏覽器爬蟲與小論文匯出
│   ├── shs_reading_crawler.py   # 閱讀心得特優作品爬蟲
│   ├── shs_reading_content_crawler.py # 閱讀心得全文爬蟲
│   ├── test_crawler.py          # 測試版爬蟲 (2期數)
│   └── requirements.txt         # Python依賴
│
├── 🌐 網站系統  
│   ├── index.html               # 主頁面
│   ├── reading.html             # 閱讀心得頁面
│   ├── reading-detail.html      # 閱讀心得全文頁面
│   ├── essays_data.json         # 小論文資料
│   ├── reading_data.json        # 閱讀心得基本資料
│   ├── reading_content/         # 已保存的閱讀心得全文（依梯次分檔）
│   ├── sync-status.json         # 最近成功核對日期與篇數
│   ├── assets/                  # 兩頁共用樣式與互動程式
│   ├── _config.yml              # Jekyll配置
│   └── CNAME                    # 自訂域名
│
├── 📊 資料檔案
│   ├── shs_essays_complete.xlsx # 完整Excel資料
│   ├── shs_reading_complete.xlsx # 閱讀心得Excel資料
│   └── test_results.xlsx        # 測試結果
│
└── 📝 文件
    ├── README.md                # 專案說明 (本檔案)
    ├── CLAUDE.md                # 開發指引
    └── README_SITE.md           # 網站說明
```

## 🛠️ 技術架構

### 後端爬蟲
- **語言**: Python 3.11
- **資料擷取**: requests、BeautifulSoup、Playwright APIRequestContext
- **資料處理**: Pandas, OpenPyXL
- **格式轉換**: JSON輸出

### 前端網站
- **框架**: 純HTML5 + CSS3 + JavaScript
- **UI**: Bootstrap 5
- **圖標**: Font Awesome 6
- **部署**: GitHub Pages
- **域名**: high-school-essays.codinglu.tw

## 📋 使用指南

### 爬蟲使用
```bash
# 查詢兩類特優作品，更新網站資料及試算表
python update_awards.py
```

### 網站部署
1. Fork此專案到你的GitHub
2. 啟用GitHub Pages
3. 設定自訂域名 (可選)
4. 網站自動部署完成

## 🎯 主要特色

### 資料品質
- ✅ **100%完整度**: 作者、標題、PDF連結
- ✅ **高品質資料**: 僅收錄特優等級作品
- ✅ **結構化資料**: 完整的Excel和JSON格式
- ✅ **即時更新**: 支援新期數的擴充

### 技術亮點
- 🚀 **高效能爬蟲**: 平行處理與錯誤重試
- 🎨 **現代化介面**: 漸層設計與流暢動畫
- 📱 **響應式設計**: 完美支援各種裝置
- 🔍 **即時搜索**: 毫秒級搜索響應

## 📈 資料來源

**官方網站**: [台灣高中學科能力競賽](https://www.shs.edu.tw/Customer/Winning/EssayIndex)

### 競賽類別詳情
- **資訊類** (ID: 13): 計算機科學、資訊工程相關主題
- **工程技術類** (ID: 8): 工程技術、製造科技相關主題  
- **商業類** (ID: 11): 商業管理、經濟貿易相關主題

### 資料範圍
- **時間跨度**: 自 2013 年起，最新梯次見各頁篩選選單
- **獎項等級**: 僅收錄「特優」等級作品
- **資料欄位**: 作者、指導老師、學校、標題、PDF連結等

## 🤝 貢獻指南

歡迎提交Issue和Pull Request！

### 開發流程
1. Fork專案
2. 創建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 開啟Pull Request

### 報告問題
如果發現問題，請在[Issues](https://github.com/alu1006/high-school-essays/issues)頁面報告。

## 📄 授權條款

本專案採用 MIT 授權條款 - 詳見 [LICENSE](LICENSE) 檔案

## 👥 貢獻者

- **主要開發**: [@alu1006](https://github.com/alu1006)
- **技術支援**: Claude Code (AI Assistant)

## 📞 聯絡資訊

- **專案主頁**: [GitHub Repository](https://github.com/alu1006/high-school-essays)
- **線上展示**: [high-school-essays.codinglu.tw](https://high-school-essays.codinglu.tw)
- **問題回報**: [GitHub Issues](https://github.com/alu1006/high-school-essays/issues)

---

<p align="center">
  <b>🎓 為台灣高中學術研究提供數位化支持 🎓</b>
</p>
