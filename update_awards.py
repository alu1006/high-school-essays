"""Refresh selected SHS award lists and publish only a complete snapshot."""

import argparse
import asyncio
import filecmp
import json
import shutil
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory

from shs_awards_source import AwardsSource
from shs_crawler_full import SHSCrawlerFull
from shs_reading_content_crawler import ReadingContentCrawler
from shs_reading_crawler import SHSReadingCrawler


def refresh(source, kind, existing):
    """Keep archived periods. Recheck all essays, new periods and recent reading lists."""
    groups = defaultdict(list)
    for work in existing:
        groups[work["competition_period"]].append(work)
    periods = source.periods(kind)
    if not groups or not periods or max(groups) not in periods:
        raise RuntimeError(f"{kind} 無法核對最新已收錄梯次，停止更新")
    recent = set(sorted(groups, reverse=True)[:3])
    for period in periods:
        if kind == "reading" and period in groups and period not in recent:
            continue
        rows = source.fetch_period(kind, period)
        old = {work["id"] for work in groups.get(period, [])}
        new = {work["id"] for work in rows}
        # A new period may appear before winners are published. Existing results
        # should change only slightly, even if other winners were added later.
        if len(old - new) > len(old) * 0.05:
            raise RuntimeError(f"{kind} {period} 原有 {len(old)} 篇中有 {len(old - new)} 篇消失，停止更新")
        if kind == "reading" and old:
            # A small area returning zero can slip under the period-wide threshold.
            missing = {w["region"] for w in groups[period]} - {w["region"] for w in rows}
            if missing:
                raise RuntimeError(f"{period} 原有分區缺少資料，停止更新：{'、'.join(sorted(missing))}")
        if rows:
            groups[period] = rows
        print(f"{kind} {period} 共有 {len(rows)} 篇，新增 {len(new - old)} 篇，移除 {len(old - new)} 篇")
    merged = [work for period in sorted(groups, reverse=True) for work in groups[period]]
    if len({w["id"] for w in merged}) != len(merged):
        raise RuntimeError(f"{kind} 作品編號重複，停止更新")
    return merged


async def download_content(works, output):
    return await ReadingContentCrawler(output_dir=output, concurrency=3).sync(works)


async def sync(root, source, download=download_content, *, kind="both"):
    if kind not in ("essay", "reading", "both"):
        raise ValueError(f"未知作品種類 {kind}")
    status_path = root / "sync-status.json"
    status = json.loads(status_path.read_text(encoding="utf-8")) if status_path.exists() else {}
    today = datetime.now(timezone(timedelta(hours=8))).date().isoformat()

    with TemporaryDirectory(dir=root) as tmp:
        stage = Path(tmp)
        if kind in ("essay", "both"):
            old_essays = json.loads((root / "essays_data.json").read_text(encoding="utf-8"))["essays"]
            essays = refresh(source, "essay", old_essays)
            if essays != old_essays:
                crawler = SHSCrawlerFull()
                crawler.save_to_json(essays, stage / "essays_data.json")
                crawler.save_to_excel(essays, stage / "shs_essays_complete.xlsx")
            status.update(essay_checked_on=today, essays=len(essays))

        if kind in ("reading", "both"):
            old_works = json.loads((root / "reading_data.json").read_text(encoding="utf-8"))["works"]
            works = refresh(source, "reading", [row.copy() for row in old_works])
            content = stage / "reading_content"
            if (root / "reading_content").exists():
                shutil.copytree(root / "reading_content", content)
            full_count = await download(works, content)
            recent = ReadingContentCrawler.recent_periods(works)
            if any(not w.get("content_available") for w in works if w["competition_period"] in recent):
                raise RuntimeError("近期閱讀心得全文尚未下載完成")
            if works != old_works:
                crawler = SHSReadingCrawler()
                crawler.save_to_json(works, stage / "reading_data.json")
                crawler.save_to_excel(works, stage / "shs_reading_complete.xlsx")
            status.update(reading_checked_on=today, reading=len(works), full_texts=full_count)

        (stage / "sync-status.json").write_text(json.dumps(status, indent=2) + "\n", encoding="utf-8")
        for path in stage.rglob("*"):
            if not path.is_file():
                continue
            target = root / path.relative_to(stage)
            if target.exists() and filecmp.cmp(path, target, shallow=False):
                continue
            target.parent.mkdir(exist_ok=True)
            path.replace(target)
    print(f"完成核對 {kind}，{status}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--kind", choices=("essay", "reading", "both"), default="both")
    args = parser.parse_args()
    client = AwardsSource()
    try:
        asyncio.run(sync(Path(__file__).resolve().parent, client, kind=args.kind))
    finally:
        client.session.close()
