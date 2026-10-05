import json
import tempfile
import unittest
from pathlib import Path

from shs_reading_crawler import SHSReadingCrawler


class ReadingCrawlerTest(unittest.TestCase):
    def test_excel_value_removes_illegal_control_characters(self):
        self.assertEqual(SHSReadingCrawler.clean_excel_value("標題\x0b內容"), "標題內容")

    def test_expand_data_url_requests_all_filtered_rows(self):
        url = "https://example.test/GetOverAll?draw=1&start=10&length=10&ranking=1"
        expanded = SHSReadingCrawler.expand_data_url(url, 39)
        self.assertIn("start=0", expanded)
        self.assertIn("length=39", expanded)
        self.assertIn("ranking=1", expanded)

    def test_next_page_selector_targets_the_clickable_anchor(self):
        self.assertEqual(SHSReadingCrawler.NEXT_PAGE_SELECTOR, "#tableWinningOver_next")

    def test_selectable_options_drop_blank_values(self):
        options = [
            {"value": "", "text": "--選擇--"},
            {"value": "1150310", "text": "1150310"},
        ]
        self.assertEqual(
            SHSReadingCrawler.selectable_options(options),
            [{"value": "1150310", "text": "1150310"}],
        )

    def test_normalize_row_maps_official_fields(self):
        row = {
            "Id": 123,
            "HistoryOverAreaName": "新北",
            "HistoryEssayOverCityName": "新北市",
            "HistoryOverSchoolName": "板橋高中",
            "HistoryOverUserGrade": "2",
            "HistoryOverUserClass": "02",
            "HistoryOverUserName": "王小明",
            "HistoryOverTeacherName1": "林老師",
            "HistoryOverTeacherName2": "",
            "HistoryOverTitleName": "閱讀讓我看見世界",
            "HistoryOverChineseName": "書名",
            "HistoryOverRanking": 1,
        }
        self.assertEqual(
            SHSReadingCrawler.normalize_row(row, "1150310"),
            {
                "id": "123", "region": "新北", "district": "新北市",
                "school": "板橋高中", "grade": "二", "class_name": "02",
                "author": "王小明", "supervisor": "林老師",
                "title": "閱讀讓我看見世界", "book_name": "書名",
                "ranking": "特優", "competition_period": "1150310",
            },
        )

    def test_deduplicate_keeps_one_record_per_id(self):
        records = [{"id": "1", "title": "A"}, {"id": "1", "title": "A"}, {"id": "2", "title": "B"}]
        self.assertEqual(SHSReadingCrawler.deduplicate(records), [records[0], records[2]])

    def test_build_json_payload_summarizes_records(self):
        works = [
            {"id": "1", "competition_period": "1150310"},
            {"id": "2", "competition_period": "1141009"},
        ]
        payload = SHSReadingCrawler.build_json_payload(works)
        self.assertEqual(payload["metadata"]["total_works"], 2)
        self.assertEqual(payload["metadata"]["periods_covered"], 2)
        self.assertEqual(payload["works"], works)

    def test_checkpoint_round_trip(self):
        with tempfile.TemporaryDirectory() as directory:
            checkpoint = Path(directory) / "checkpoint.json"
            crawler = SHSReadingCrawler(checkpoint_file=checkpoint)
            expected = {"completed": ["1150310_1"], "works": [{"id": "1"}]}
            crawler.save_checkpoint(expected)
            self.assertEqual(crawler.load_checkpoint(), expected)


if __name__ == "__main__":
    unittest.main()
