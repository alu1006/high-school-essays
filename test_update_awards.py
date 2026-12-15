import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, Mock

from update_awards import refresh, sync


def work(number, period="1150310"):
    return {"id": str(number), "competition_period": period, "ranking": "特優",
            "title": "作品 " + str(number), "category": "資訊類", "region": "新北"}


class RefreshTest(unittest.TestCase):
    def test_reading_fills_missing_period_and_keeps_old_periods(self):
        old = [work(1, "1130310"), work(2, "1150310"), work(3, "1140310"), work(4, "1141009")]
        source = Mock()
        source.periods.return_value = ["1151008", "1150310", "1141009", "1140310", "1131008", "1130310"]
        source.fetch_period.side_effect = lambda kind, period: {
            "1151008": [], "1150310": [work(2)], "1141009": [work(4, period)],
            "1140310": [work(3, period)], "1131008": [work(5, period)],
        }[period]
        result = refresh(source, "reading", old)
        self.assertEqual([row["id"] for row in result], ["2", "4", "3", "5", "1"])

    def test_rejects_lost_rows_or_duplicate_ids(self):
        source = Mock()
        source.periods.return_value = ["1150310"]
        old = [work(i) for i in range(10)]
        for rows in [[], old[:8], old + [old[0]], [work(i+10) for i in range(10)]]:
            with self.subTest(count=len(rows)), self.assertRaises(RuntimeError):
                source.fetch_period.return_value = rows
                refresh(source, "essay", old)

    def test_handles_minor_official_corrections_and_no_longer_listed_periods(self):
        source = Mock()
        source.periods.return_value = ["1150310"]
        old = [work(i) for i in range(100)]
        source.fetch_period.return_value = old[1:] + [work(102)]
        result = refresh(source, "essay", old + [work(103, "1020310")])
        self.assertEqual(result, old[1:] + [work(102), work(103, "1020310")])

    def test_one_empty_area_cannot_remove_a_small_region(self):
        source = Mock()
        source.periods.return_value = ["1150310"]
        old = [dict(work(i), region="新北") for i in range(100)]
        source.fetch_period.return_value = old
        with self.assertRaisesRegex(RuntimeError, "嘉義"):
            refresh(source, "reading", old + [dict(work(101), region="嘉義")])


class SyncTest(unittest.IsolatedAsyncioTestCase):
    async def test_independent_lists_and_check_dates(self):
        for kind in ("reading", "essay"):
            with self.subTest(kind=kind), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                previous = {"essay_checked_on": "2025-11-25", "reading_checked_on": "2025-11-15",
                            "essays": 5, "reading": 7, "full_texts": 3}
                path = root / "sync-status.json"
                path.write_text(json.dumps(previous), encoding="utf-8")
                # The other list is deliberately absent. It must not be read or written.
                name, key = ("reading", "works") if kind == "reading" else ("essays", "essays")
                (root / f"{name}_data.json").write_text(json.dumps({key: [work(1)]}), encoding="utf-8")
                source = Mock()
                source.periods.return_value = ["1150310"]
                source.fetch_period.return_value = [work(1), work(2)]

                async def download(works, output):
                    self.assertEqual(kind, "reading")
                    for row in works:
                        row["content_available"] = True
                    return len(works)

                await sync(root, source, kind=kind, download=download)
                source.periods.assert_called_once_with(kind)
                source.fetch_period.assert_called_once_with(kind, "1150310")
                status = json.loads(path.read_text(encoding="utf-8"))
                self.assertEqual(status[name], 2)
                self.assertNotEqual(status[f"{kind}_checked_on"], previous[f"{kind}_checked_on"])
                other, other_key = ("essay", "essays") if kind == "reading" else ("reading", "reading")
                self.assertEqual(status[f"{other}_checked_on"], previous[f"{other}_checked_on"])
                self.assertEqual(status[other_key], previous[other_key])
                self.assertEqual(status["full_texts"], 2 if kind == "reading" else 3)
                self.assertFalse((root / f"{other_key}_data.json").exists())
                self.assertFalse((root / f"shs_{other_key}_complete.xlsx").exists())
                self.assertTrue((root / f"shs_{name}_complete.xlsx").is_file())

    async def test_failure_before_publication_and_idempotent_refresh(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = Mock()
            source.periods.return_value = ["1150310"]
            source.fetch_period.side_effect = lambda kind, period: [work(1), work(2)]
            for path, key in (("reading_data.json", "works"), ("essays_data.json", "essays")):
                (root / path).write_text(json.dumps({key: [work(1)]}), encoding="utf-8")
            original = {p.name: p.read_bytes() for p in root.iterdir()}
            content = AsyncMock(side_effect=RuntimeError("中斷"))
            with self.assertRaises(RuntimeError):
                await sync(root, source, download=content)
            self.assertEqual(original, {p.name: p.read_bytes() for p in root.iterdir()})

            async def download(works, output):
                for w in works:
                    w["content_available"] = True
                return len(works)

            await sync(root, source, download=download)
            essays = json.loads((root / "essays_data.json").read_text(encoding="utf-8"))
            self.assertEqual(essays["metadata"]["categories"], {"資訊類": 2})
            self.assertEqual(essays["metadata"]["total_essays"], 2)
            self.assertTrue((root / "shs_reading_complete.xlsx").is_file())
            self.assertTrue((root / "shs_essays_complete.xlsx").is_file())
            before = {p.name: p.stat().st_mtime_ns for p in root.iterdir()}
            await sync(root, source, download=download)
            self.assertEqual(before, {p.name: p.stat().st_mtime_ns for p in root.iterdir()})
