"""Read special-award lists from the public SHS search tables."""

import re
import time
from urllib.parse import urlencode

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from shs_reading_crawler import SHSReadingCrawler


BASE = "https://www.shs.edu.tw/Customer/Winning/"
TABLES = {"essay": "Essay", "reading": "Over"}


def normalize_essay(row, period):
    def field(name):
        return str(row.get("HistoryEssay" + name) or "").strip()

    def names(*keys):
        return "  ".join(filter(None, map(field, keys)))

    code = field("SchoolNo")
    if not re.fullmatch(r"[a-zA-Z0-9]+", code):
        raise RuntimeError(f"{period} 小論文缺少有效的學校代碼")
    query = urlencode({"id": row["Id"], "key": code})
    grade = field("UserGrade")
    return {
        "id": str(row["Id"]),
        "region": field("AreaName"),
        "district": field("SchoolCityName"),
        "school": field("SchoolName"),
        "department": field("UserSubject"),
        "grade": SHSReadingCrawler.GRADE_LABELS.get(grade, grade),
        "class_name": field("UserClass"),
        "author": names("UserName", "GroupUserName1", "GroupUserName2"),
        "supervisor": names("TeacherName1", "TeacherName2"),
        "title": field("TitleName"),
        "ranking": "特優",
        "pdf_link": f"{BASE}ShowWorkEssay?{query}",
        "competition_period": period,
        "category": field("CateName"),
    }


class AwardsSource:
    def __init__(self):
        self.session = requests.Session()
        retry = Retry(total=3, backoff_factor=1, status_forcelist=(429, 500, 502, 503, 504))
        self.session.mount(BASE, HTTPAdapter(max_retries=retry))
        self._periods = {}
        self._areas = []

    def _get(self, path, **kwargs):
        time.sleep(0.25)
        response = self.session.get(BASE + path, timeout=(10, 30), **kwargs)
        response.raise_for_status()
        return response

    def periods(self, kind):
        if kind not in self._periods:
            html = self._get(TABLES[kind] + "Index").content
            soup = BeautifulSoup(html, "html.parser")

            def options(selector, pattern):
                values = [o["value"] for o in soup.select(selector + " option") if o.get("value")]
                if not values or any(not re.fullmatch(pattern, value) for value in values):
                    raise RuntimeError(f"{kind} 查詢頁面缺少有效的 {selector} 選項")
                return values

            if kind == "reading":
                self._areas = options("#area-id", r"[0-9]+")
            self._periods[kind] = sorted(set(options("#contest-no", r"[0-9]{7}")), reverse=True)
        return self._periods[kind]

    def _rows(self, kind, period, area):
        # SHS requires DataTables ordering fields. Stable ID order keeps pages disjoint.
        params = {
            "contestNo": period, "ranking": "1", "draw": 1, "length": 500,
            "order[0][column]": 0, "order[0][dir]": "asc",
            "columns[0][name]": "Id", "columns[0][data]": "Id",
        }
        if area is not None:
            params["areaId"] = area
        offset = 0
        expected = None
        while expected is None or offset < expected:
            page = self._get("Get" + TABLES[kind] + "All", params={**params, "start": offset}).json()
            if not isinstance(page, dict) or page.get("error"):
                raise RuntimeError(f"{kind} {period} 查詢失敗")
            total, rows = page.get("recordsFiltered"), page.get("data")
            if type(total) is not int or total < 0 or not isinstance(rows, list):
                raise RuntimeError(f"{kind} {period} 查詢回傳格式異常")
            if expected is not None and total != expected:
                raise RuntimeError(f"{kind} {period} 查詢期間筆數變動")
            if offset + len(rows) > total or (not rows and offset < total):
                raise RuntimeError(f"{kind} {period} 分區 {area} 分頁資料與總筆數不符")
            expected = total
            offset += len(rows)
            yield from rows

    def fetch_period(self, kind, period):
        if period not in self.periods(kind):
            raise ValueError(f"未知梯次 {kind} {period}")
        # GetEssayAll includes every category. GetOverAll requires a separate query per area.
        areas = self._areas if kind == "reading" else [None]
        normalize = SHSReadingCrawler.normalize_row if kind == "reading" else normalize_essay
        rank = "History" + TABLES[kind] + "Ranking"
        required = ("school", "author", "title", "region")
        if kind == "essay":
            required += ("category",)
        works = {}
        for area in areas:
            for row in self._rows(kind, period, area):
                if not isinstance(row, dict) or str(row.get(rank)) != "1":
                    raise RuntimeError(f"{kind} {period} 回傳非特優資料")
                key = str(row.get("Id"))
                if not re.fullmatch(r"[1-9][0-9]*", key) or key in works:
                    raise RuntimeError(f"{kind} {period} 作品編號無效或重複")
                # A few historical entries have an empty book name, but the column must exist.
                if kind == "reading" and "HistoryOverChineseName" not in row:
                    raise RuntimeError(f"{period} 閱讀心得缺少書名欄位")
                work = normalize(row, period)
                if any(not isinstance(work[k], str) or not work[k].strip() for k in required):
                    raise RuntimeError(f"{kind} {period} 作品 {key} 必要欄位缺漏")
                works[key] = work
        return list(works.values())
