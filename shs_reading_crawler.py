"""Crawl special-award reading reflections from Taiwan's SHS website."""

import argparse
import asyncio
import json
import logging
import os
import re
from datetime import datetime
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import pandas as pd
from playwright.async_api import async_playwright

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


class SHSReadingCrawler:
    base_url = "https://www.shs.edu.tw/Customer/Winning/OverIndex"
    NEXT_PAGE_SELECTOR = "#tableWinningOver_next"
    GRADE_LABELS = {"1": "一", "2": "二", "3": "三"}
    RANKING_LABELS = {1: "特優", 2: "優等", 3: "甲等", "1": "特優", "2": "優等", "3": "甲等"}

    def __init__(self, headless=True, max_retries=3, checkpoint_file="reading_crawler_checkpoint.json"):
        self.headless = headless
        self.max_retries = max_retries
        self.checkpoint_file = Path(checkpoint_file)

    @staticmethod
    def selectable_options(options):
        return [option for option in options if option.get("value") and option.get("text")]

    @staticmethod
    def normalize_row(row, period):
        teachers = "  ".join(str(value).strip() for value in (
            row.get("HistoryOverTeacherName1", ""), row.get("HistoryOverTeacherName2", "")
        ) if value and str(value).strip())
        grade = str(row.get("HistoryOverUserGrade", "") or "")
        return {
            "id": str(row.get("Id", "") or ""),
            "region": row.get("HistoryOverAreaName", "") or "",
            "district": row.get("HistoryEssayOverCityName", "") or "",
            "school": row.get("HistoryOverSchoolName", "") or "",
            "grade": SHSReadingCrawler.GRADE_LABELS.get(grade, grade),
            "class_name": row.get("HistoryOverUserClass", "") or "",
            "author": row.get("HistoryOverUserName", "") or "",
            "supervisor": teachers,
            "title": row.get("HistoryOverTitleName", "") or "",
            "book_name": row.get("HistoryOverChineseName", "") or "",
            "ranking": SHSReadingCrawler.RANKING_LABELS.get(row.get("HistoryOverRanking"), ""),
            "competition_period": str(period),
        }

    @staticmethod
    def deduplicate(records):
        unique = {}
        for record in records:
            record_id = str(record.get("id", ""))
            if record_id:
                unique.setdefault(record_id, record)
        return list(unique.values())

    @staticmethod
    def build_json_payload(works):
        return {"metadata": {
            "total_works": len(works),
            "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "periods_covered": len({str(work["competition_period"]) for work in works}),
        }, "works": works}

    @staticmethod
    def clean_excel_value(value):
        if not isinstance(value, str):
            return value
        return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", value)

    def load_checkpoint(self):
        if not self.checkpoint_file.exists():
            return {"completed": [], "works": []}
        try:
            return json.loads(self.checkpoint_file.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as error:
            logger.warning("無法載入進度檔：%s", error)
            return {"completed": [], "works": []}

    def save_checkpoint(self, checkpoint):
        self.checkpoint_file.write_text(json.dumps(checkpoint, ensure_ascii=False, indent=2), encoding="utf-8")

    @staticmethod
    def expand_data_url(url, record_count):
        parts = urlsplit(url)
        query = dict(parse_qsl(parts.query, keep_blank_values=True))
        query["start"] = "0"
        query["length"] = str(max(int(record_count), 1))
        return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))

    async def get_options(self, page, selector):
        options = await page.locator(f"{selector} option").evaluate_all(
            "options => options.map(option => ({value: option.value, text: option.textContent.trim()}))"
        )
        return self.selectable_options(options)

    async def search(self, page, period, area):
        await page.select_option("#contest-no", period["value"])
        await page.select_option("#area-id", area["value"])
        await page.select_option("#ranking", "1")
        async with page.expect_response(lambda response: "GetOverAll" in response.url) as response_info:
            await page.locator("#btnSearch").click()
        response = await response_info.value
        first_page = await response.json()
        total = int(first_page.get("recordsFiltered", 0))
        if total <= len(first_page.get("data", [])):
            return first_page.get("data", [])
        expanded = self.expand_data_url(response.url, total)
        complete_response = await page.request.get(expanded)
        if not complete_response.ok:
            raise RuntimeError(f"完整資料查詢失敗：HTTP {complete_response.status}")
        return (await complete_response.json()).get("data", [])

    async def extract_current_page(self, page, period):
        rows = await page.locator("#tableWinningOver tbody tr").evaluate_all("""rows => rows.map(row => {
            const cells = Array.from(row.querySelectorAll('td')).map(cell => cell.textContent.trim());
            const button = row.querySelector('button[onclick*="ShowWorkOver"]');
            const match = (button?.getAttribute('onclick') || '').match(/ShowWorkOver\\((\\d+)\\)/);
            return {cells, id: match ? match[1] : ''};
        })""")
        works = []
        for raw in rows:
            cells = raw["cells"]
            if len(cells) < 11 or not raw["id"]:
                continue
            works.append({
                "id": raw["id"], "region": cells[0], "district": cells[1], "school": cells[2],
                "grade": cells[3], "class_name": cells[4], "author": cells[5],
                "supervisor": re.sub(r"\s+", "  ", cells[6]).strip(), "title": cells[7],
                "book_name": cells[8], "ranking": cells[9], "competition_period": str(period["text"]),
            })
        return works

    async def extract_all_pages(self, page, period):
        works = []
        while True:
            works.extend(await self.extract_current_page(page, period))
            next_button = page.locator(self.NEXT_PAGE_SELECTOR)
            if await next_button.count() == 0 or "disabled" in (await next_button.get_attribute("class") or ""):
                break
            await next_button.click()
            await page.wait_for_timeout(250)
        return works

    async def crawl_combination(self, page, period, area):
        for attempt in range(self.max_retries + 1):
            try:
                rows = await self.search(page, period, area)
                return [self.normalize_row(row, period["text"]) for row in rows]
            except Exception as error:
                if attempt >= self.max_retries:
                    raise
                logger.warning("重試 %s/%s：%s", attempt + 1, self.max_retries, error)
                await page.reload(wait_until="networkidle")
        return []

    async def run(self, resume=True, limit_periods=None, limit_areas=None):
        checkpoint = self.load_checkpoint() if resume else {"completed": [], "works": []}
        completed = set(checkpoint.get("completed", []))
        works = checkpoint.get("works", [])
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=self.headless)
            page = await browser.new_page(viewport={"width": 1600, "height": 1000})
            page.set_default_timeout(60000)
            await page.goto(self.base_url, wait_until="networkidle")
            periods = await self.get_options(page, "#contest-no")
            areas = await self.get_options(page, "#area-id")
            periods = periods[:limit_periods] if limit_periods else periods
            areas = areas[:limit_areas] if limit_areas else areas
            for period in periods:
                for area in areas:
                    key = f"{period['value']}_{area['value']}"
                    if key in completed:
                        continue
                    logger.info("抓取閱讀心得：%s / %s", period["text"], area["text"])
                    works.extend(await self.crawl_combination(page, period, area))
                    completed.add(key)
                    works = self.deduplicate(works)
                    self.save_checkpoint({"completed": sorted(completed), "works": works})
                    await page.wait_for_timeout(250)
            await browser.close()
        return self.deduplicate(works)

    def save_to_json(self, works, filename="reading_data.json"):
        payload = self.build_json_payload(works)
        Path(filename).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return payload

    def save_to_excel(self, works, filename="shs_reading_complete.xlsx"):
        frame = pd.DataFrame(works).map(self.clean_excel_value)
        with pd.ExcelWriter(filename, engine="openpyxl") as writer:
            frame.to_excel(writer, sheet_name="全部資料", index=False)
            if not frame.empty:
                frame["competition_period"].value_counts().rename_axis("梯次").reset_index(name="數量").to_excel(
                    writer, sheet_name="按梯次統計", index=False)
        return frame

    def cleanup_checkpoint(self):
        if self.checkpoint_file.exists():
            os.remove(self.checkpoint_file)


async def main():
    parser = argparse.ArgumentParser(description="閱讀心得特優作品爬蟲")
    parser.add_argument("--no-headless", dest="headless", action="store_false", default=True)
    parser.add_argument("--no-resume", action="store_true")
    parser.add_argument("--retries", type=int, default=3)
    parser.add_argument("--limit-periods", type=int)
    parser.add_argument("--limit-areas", type=int)
    args = parser.parse_args()
    crawler = SHSReadingCrawler(headless=args.headless, max_retries=args.retries)
    works = await crawler.run(not args.no_resume, args.limit_periods, args.limit_areas)
    crawler.save_to_json(works)
    crawler.save_to_excel(works)
    crawler.cleanup_checkpoint()
    print(f"完成：{len(works)} 篇閱讀心得特優作品")


if __name__ == "__main__":
    asyncio.run(main())
