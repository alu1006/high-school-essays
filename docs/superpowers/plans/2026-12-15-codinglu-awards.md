# CodingLu 作品集整合與定期同步

目標是讓師生在 CodingLu 工具頁找到兩種特優作品，並能知道最近一次查核日期。保留原本獨立的網站與作品網址，透過 GitHub Actions 在雲端更新。兩份清單必須都查核完成才發布。

- [x] 在 CodingLu 的 resources-data 與 ResourceCard 新增「高中得獎作品集」，驗證桌面、手機與公開連結。
- [x] 在 shs_awards_source.py 查官方梯次與排序分頁，依 recordsFiltered 核對全部小論文及分區閱讀心得。用 test_awards_source.py 驗證回應不全會失敗。
- [x] 在 update_awards.py 重新核對小論文，查閱讀心得新梯次及最近三期。用 test_update_awards.py 驗證保留歷史、公告空窗、異常筆數、重跑不改作品與失敗不發布。
- [x] 由 shs_reading_content_crawler.py 補齊近三期全文，依梯次和編號保留既有連結。比對清單和分檔後，才寫入兩份 JSON、Excel 與查核日期。
- [x] 在兩個列表與全文頁加回到工具頁的連結。在 .github/workflows/update-essays.yml 設定週一台灣時間 06:17 查核及手動執行，讓 Pages 在機器人推送後建置。
- [x] 執行 Python、Node 測試與實際同步。確認公開入口連到作品頁、篩選與閱讀正常，並手動執行雲端排程驗證發布結果。
