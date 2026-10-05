"""Download and sanitize reading-reflection full text for recent periods."""

import argparse
import asyncio
import json
import warnings
from datetime import datetime
from pathlib import Path

from bs4 import BeautifulSoup, MarkupResemblesLocatorWarning
from playwright.async_api import async_playwright

warnings.filterwarnings("ignore", category=MarkupResemblesLocatorWarning)


class ReadingContentCrawler:
    base_url = "https://www.shs.edu.tw/Customer/Winning/OverIndex"
    content_url = "https://www.shs.edu.tw/Customer/Winning/ShowWorkOver"
    allowed_tags = {
        "p", "br", "strong", "b", "em", "i", "u", "ul", "ol", "li",
        "h1", "h2", "h3", "h4", "blockquote", "table", "thead", "tbody",
        "tr", "th", "td", "span", "div",
    }

    def __init__(self, source="reading_data.json", output_dir="reading_content", concurrency=6, retries=3):
        self.source = Path(source)
        self.output_dir = Path(output_dir)
        self.concurrency = concurrency
        self.retries = retries

    @staticmethod
    def recent_periods(works, count=3):
        return sorted({str(work["competition_period"]) for work in works}, reverse=True)[:count]

    @classmethod
    def sanitize_html(cls, value):
        if not value:
            return ""
        soup = BeautifulSoup(str(value), "html.parser")
        for tag in soup.find_all(["script", "style", "iframe", "object", "embed", "img", "svg", "link", "meta"]):
            tag.decompose()
        for tag in soup.find_all(True):
            if tag.name not in cls.allowed_tags:
                tag.unwrap()
            else:
                tag.attrs = {}
        return str(soup).strip()

    @classmethod
    def normalize_content(cls, work_id, period, data):
        return {
            "id": str(work_id), "competition_period": str(period),
            "title": str(data.get("TitleName", "") or ""),
            "book_name": str(data.get("ChineseName", "") or ""),
            "book_info": cls.sanitize_html(data.get("BookInfo", "")),
            "abstract": cls.sanitize_html(data.get("Abstract", "")),
            "content": cls.sanitize_html(data.get("Content", "")),
            "discussion": cls.sanitize_html(data.get("Discussion", "")),
        }

    @staticmethod
    def mark_available(works, available_ids):
        for work in works:
            if str(work.get("id", "")) in available_ids:
                work["content_available"] = True

    def load_source(self):
        return json.loads(self.source.read_text(encoding="utf-8"))

    def period_path(self, period):
        return self.output_dir / f"{period}.json"

    def load_period(self, period):
        path = self.period_path(period)
        if not path.exists():
            return {}
        return json.loads(path.read_text(encoding="utf-8")).get("works", {})

    def save_period(self, period, works):
        self.output_dir.mkdir(parents=True, exist_ok=True)
        payload = {
            "metadata": {"competition_period": str(period), "total_works": len(works),
                         "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S")},
            "works": works,
        }
        self.period_path(period).write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    async def fetch_one(self, request, work, semaphore):
        async with semaphore:
            for attempt in range(self.retries + 1):
                try:
                    response = await request.post(
                        self.content_url,
                        data=json.dumps(int(work["id"])),
                        headers={"Content-Type": "application/json; charset=utf-8"},
                        timeout=60000,
                    )
                    if not response.ok:
                        raise RuntimeError(f"HTTP {response.status}")
                    result = await response.json()
                    if result.get("Code") != 200 or not result.get("Data"):
                        raise RuntimeError(result.get("Msg") or "官方未回傳內容")
                    return self.normalize_content(work["id"], work["competition_period"], result["Data"])
                except Exception:
                    if attempt >= self.retries:
                        raise
                    await asyncio.sleep(1 + attempt)

    async def run(self, period_count=3, limit=None):
        source = self.load_source()
        works = source["works"]
        periods = self.recent_periods(works, period_count)
        semaphore = asyncio.Semaphore(self.concurrency)
        async with async_playwright() as playwright:
            request = await playwright.request.new_context(base_url="https://www.shs.edu.tw")
            await request.get(self.base_url)
            for period in periods:
                period_works = [work for work in works if str(work["competition_period"]) == period]
                saved = self.load_period(period)
                pending = [work for work in period_works if str(work["id"]) not in saved]
                if limit:
                    pending = pending[:limit]
                print(f"{period}: 已有 {len(saved)}，待抓 {len(pending)}")
                for start in range(0, len(pending), self.concurrency * 4):
                    batch = pending[start:start + self.concurrency * 4]
                    results = await asyncio.gather(*(self.fetch_one(request, work, semaphore) for work in batch))
                    saved.update({item["id"]: item for item in results})
                    self.save_period(period, saved)
                    print(f"{period}: {len(saved)}/{len(period_works)}")
            await request.dispose()
        available = set()
        for period in periods:
            available.update(self.load_period(period).keys())
        self.mark_available(works, available)
        self.source.write_text(json.dumps(source, ensure_ascii=False, indent=2), encoding="utf-8")
        return periods, len(available)


async def main():
    parser = argparse.ArgumentParser(description="下載最近梯次閱讀心得全文")
    parser.add_argument("--periods", type=int, default=3)
    parser.add_argument("--concurrency", type=int, default=6)
    parser.add_argument("--retries", type=int, default=3)
    parser.add_argument("--limit", type=int)
    args = parser.parse_args()
    crawler = ReadingContentCrawler(concurrency=args.concurrency, retries=args.retries)
    periods, count = await crawler.run(args.periods, args.limit)
    print(f"完成：{periods}，共 {count} 篇全文")


if __name__ == "__main__":
    asyncio.run(main())
