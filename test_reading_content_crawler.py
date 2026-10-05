import unittest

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
        works = [{"id": "1"}, {"id": "2"}]
        ReadingContentCrawler.mark_available(works, {"2"})
        self.assertNotIn("content_available", works[0])
        self.assertTrue(works[1]["content_available"])


if __name__ == "__main__":
    unittest.main()
