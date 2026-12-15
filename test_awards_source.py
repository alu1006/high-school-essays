import json
import unittest
from unittest.mock import patch

import requests

from shs_awards_source import AwardsSource


INDEX = """
<select id="contest-no">
  <option value="">請選擇</option>
  <option value="1150313">1150313</option><option value="1151015">1151015</option>
</select>
<select id="area-id">
  <option value=""></option><option value="1">新北</option><option value="10">臺北</option>
</select>"""
ESSAY = {
    "Id": 123, "HistoryEssaySchoolNo": "010304", "HistoryEssayAreaName": "新北",
    "HistoryEssaySchoolName": "測試高中", "HistoryEssaySchoolCityName": "新北市",
    "HistoryEssayUserSubject": None, "HistoryEssayUserGrade": "2", "HistoryEssayUserClass": "05",
    "HistoryEssayUserName": "甲", "HistoryEssayGroupUserName1": "", "HistoryEssayGroupUserName2": "乙",
    "HistoryEssayTeacherName1": "丙", "HistoryEssayTeacherName2": "丁",
    "HistoryEssayTitleName": "標題", "HistoryEssayCateName": "資訊類", "HistoryEssayRanking": 1,
}
READING = {
    "Id": 12, "HistoryOverAreaName": "臺北", "HistoryOverSchoolName": "測試高中",
    "HistoryOverUserName": "甲", "HistoryOverTitleName": "心得", "HistoryOverChineseName": "書名",
    "HistoryOverRanking": 1,
}


def response(body):
    result = requests.Response()
    result.status_code = 200
    result.encoding = "utf-8"
    result._content = (body if isinstance(body, str) else json.dumps(body)).encode()
    return result


def page(total, *rows):
    return response({"recordsFiltered": total, "data": rows})


@patch("shs_awards_source.time.sleep", lambda seconds: None)
class AwardsSourceTest(unittest.TestCase):
    def setUp(self):
        self.source = AwardsSource()
        self.addCleanup(self.source.session.close)
        get = patch.object(self.source.session, "get")
        self.get = get.start()
        self.addCleanup(get.stop)

    def test_essay_reads_past_first_page_and_preserves_school_code(self):
        self.get.side_effect = [
            response(INDEX), page(2, ESSAY), page(2, dict(ESSAY, Id=456, HistoryEssaySchoolNo="c08")),
        ]
        self.assertEqual(self.source.periods("essay"), ["1151015", "1150313"])
        first, second = self.source.fetch_period("essay", "1151015")
        self.assertEqual(first, {
            "id": "123", "competition_period": "1151015", "ranking": "特優",
            "region": "新北", "district": "新北市", "school": "測試高中", "category": "資訊類",
            "grade": "二", "class_name": "05", "department": "", "author": "甲  乙",
            "supervisor": "丙  丁", "title": "標題",
            "pdf_link": "https://www.shs.edu.tw/Customer/Winning/ShowWorkEssay?id=123&key=010304",
        })
        self.assertTrue(second["pdf_link"].endswith("?id=456&key=c08"))
        self.assertEqual(self.get.call_args.kwargs["params"]["start"], 1)
        self.assertEqual(self.get.call_args.kwargs["params"]["ranking"], "1")

    def test_reading_queries_all_areas_even_when_first_has_no_winners(self):
        self.get.side_effect = [response(INDEX), page(0), page(1, READING)]
        works = self.source.fetch_period("reading", "1151015")
        self.assertEqual([c.kwargs["params"]["areaId"] for c in self.get.call_args_list[1:]], ["1", "10"])
        self.assertEqual(works[0]["book_name"], "書名")
        self.assertEqual(works[0]["id"], "12")

    def test_empty_period_is_valid_only_when_all_queries_report_zero(self):
        self.get.side_effect = [response(INDEX), page(0), page(0)]
        self.assertEqual(self.source.fetch_period("reading", "1151015"), [])

    def test_reading_allows_blank_book_name_but_detects_a_missing_column(self):
        no_column = dict(READING)
        del no_column["HistoryOverChineseName"]
        self.get.side_effect = [
            response(INDEX), page(1, dict(READING, HistoryOverChineseName="")), page(0),
            page(1, no_column), page(0),
        ]
        self.assertEqual(self.source.fetch_period("reading", "1151015")[0]["book_name"], "")
        with self.assertRaises(RuntimeError):
            self.source.fetch_period("reading", "1151015")

    def test_missing_filters_cannot_masquerade_as_empty_results(self):
        self.get.side_effect = [response("<html></html>"), response(INDEX.split('<select id="area-id">')[0])]
        for kind in ["essay", "reading"]:
            with self.subTest(kind=kind), self.assertRaises(RuntimeError):
                self.source.periods(kind)

    def test_incomplete_or_inconsistent_data_aborts_the_period(self):
        self.get.return_value = response(INDEX)
        self.source.periods("essay")
        for pages in [
            [response({})], [page(2, ESSAY), page(2)], [page(2, ESSAY), page(1, ESSAY)],
            [page(2, ESSAY, ESSAY)], [page(0, ESSAY)], [page(1, dict(ESSAY, HistoryEssayRanking=2))],
            [page(1, dict(ESSAY, HistoryEssaySchoolNo=""))], [page(1, dict(ESSAY, Id=None))],
            [page(1, dict(ESSAY, HistoryEssayTitleName=" "))],
        ]:
            self.get.side_effect = pages
            with self.subTest(pages=pages), self.assertRaises(RuntimeError):
                self.source.fetch_period("essay", "1151015")

    def test_failure_in_later_area_does_not_return_partial_results(self):
        self.get.side_effect = [response(INDEX), page(1, READING), requests.Timeout()]
        with self.assertRaises(requests.Timeout):
            self.source.fetch_period("reading", "1151015")


if __name__ == "__main__":
    unittest.main()
