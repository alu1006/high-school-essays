import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

from shs_reading_content_crawler import ReadingContentCrawler


class ReadingContentCrawlerTest(unittest.TestCase):
    def test_recent_periods_select_latest_three_with_records(self):
        works = [
            {"competition_period": "1140310"},
            {"competition_period": "1150310"},
            {"competition_period": "1141009"},
            {"competition_period": "1131010"},
        ]
        self.assertEqual(
            ReadingContentCrawler.recent_periods(works, 3),
            ["1150310", "1141009", "1140310"],
        )

    def test_sanitize_html_removes_active_content_and_attributes(self):
        source = '<p onclick="bad()">文字<strong>重點</strong><script>alert(1)</script></p><img src=x onerror=bad()>'
        self.assertEqual(
            ReadingContentCrawler.sanitize_html(source),
            "<p>文字<strong>重點</strong></p>",
        )

    def test_normalize_content_maps_official_response(self):
        data = {
            "TitleName": "心得題目", "ChineseName": "書名", "BookInfo": "作者資料",
            "Abstract": "<p>摘要</p>", "Content": "<p>內容</p>", "Discussion": "<p>討論</p>",
        }
        self.assertEqual(
            ReadingContentCrawler.normalize_content("123", "1150310", data),
            {
                "id": "123", "competition_period": "1150310", "title": "心得題目",
                "book_name": "書名", "book_info": "作者資料", "abstract": "<p>摘要</p>",
                "content": "<p>內容</p>", "discussion": "<p>討論</p>",
            },
        )

    def test_mark_available_only_marks_downloaded_ids(self):
        works = [{"id": "1", "content_available": True}, {"id": "2"}]
        ReadingContentCrawler.mark_available(works, {"2"})
        self.assertNotIn("content_available", works[0])
        self.assertTrue(works[1]["content_available"])


class ReadingContentSyncTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        path = Path(directory.name)
        self.crawler = ReadingContentCrawler(path / "index.json", path / "content", retries=0)
        self.work = {"id": "1", "competition_period": "1151008", "title": "題目", "book_name": "書名"}

    async def test_cached_periods_keep_links_without_network_or_rewrite(self):
        old = dict(self.work, competition_period="1140310")
        for work in [self.work, old]:
            self.crawler.save_period(work["competition_period"], {"1": dict(work, content="觀點")})
        no_file = dict(self.work, competition_period="1130310", content_available=True)
        works = [self.work, old, no_file]
        with patch("shs_reading_content_crawler.async_playwright") as network:
            self.assertEqual(await self.crawler.sync(works, period_count=1), 2)
            self.assertTrue(self.work["content_available"])
            self.assertTrue(old["content_available"])
            self.assertNotIn("content_available", no_file)
            self.crawler.source.write_text(json.dumps({"works": works}), encoding="utf-8")
            with patch.object(Path, "write_text", side_effect=AssertionError("Unexpected rewrite")):
                self.assertEqual(await self.crawler.run(1), (["1151008"], 2))
            network.assert_not_called()

    async def test_invalid_historical_records_do_not_create_links(self):
        works = [dict(self.work, id=str(i), content_available=True) for i in range(5)]
        valid = dict(self.work, content="觀點")
        self.crawler.save_period("1151008", {
            "0": dict(valid, id="0", content="<br/>&nbsp;"),
            "1": dict(valid, competition_period="1140310"),
            "2": dict(valid, id="2", title="另一篇作品"),
            "3": dict(valid, id="3", book_name="另一本書"),
            "4": valid,
        })
        self.assertEqual(await self.crawler.sync(works, period_count=0), 0)
        self.assertFalse(any(work.get("content_available") for work in works))

    async def test_rejects_invalid_official_response(self):
        request = AsyncMock()
        response = request.post.return_value
        response.ok = True
        for changes in ({"Content": "<p><br></p>"}, {"TitleName": "其他題目"}):
            data = dict({"TitleName": "題目", "ChineseName": "書名", "Content": "觀點"}, **changes)
            response.json.return_value = {"Code": 200, "Data": data}
            with self.assertRaises(RuntimeError):
                await self.crawler.fetch_one(request, self.work, asyncio.Semaphore(1))


if __name__ == "__main__":
    unittest.main()
