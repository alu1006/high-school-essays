# Reading Awards Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a second static website page for all reading-reflection special-award records, plus a resumable crawler that collects those records from the official SHS site.

**Architecture:** Keep the two official-source crawlers separate because their query controls and result schemas differ. Extract the existing inline website styles and behaviors into shared static assets, with page-level data attributes configuring titles, JSON sources, searchable fields, optional category filters, and card fields. Store only reading-reflection metadata in JSON; do not store full reflection text.

**Tech Stack:** Python 3.8+, Playwright, pandas, openpyxl, unittest, HTML5, CSS3, vanilla JavaScript, Node.js built-in test runner, GitHub Pages.

---

## File map

- Create `shs_reading_crawler.py`: crawl reading-reflection special-award metadata and write checkpoint, Excel, and JSON outputs.
- Create `test_reading_crawler.py`: unit tests for option filtering, result normalization, deduplication, and metadata.
- Create `assets/site.css`: shared visual system and responsive navigation/card layout.
- Create `assets/works.js`: shared data loading, filtering, escaping, and card rendering.
- Create `tests/works.test.js`: Node tests for shared front-end pure functions.
- Create `reading.html`: reading-reflection listing page configured for `reading_data.json`.
- Create `test_pages.py`: structural tests for independent URLs, navigation, and page configuration.
- Modify `index.html`: use shared assets and configure the existing essay listing.
- Modify `.gitignore`: ignore Python caches, crawler checkpoints, and runtime logs.
- Create `reading_data.json`: generated reading-reflection metadata for GitHub Pages.
- Create `shs_reading_complete.xlsx`: generated spreadsheet export of the same records.
- Modify `README.md`: document the second page and reading crawler commands.

### Task 1: Protect generated runtime files

**Files:**
- Create: `.gitignore`

- [ ] **Step 1: Add ignore rules**

```gitignore
__pycache__/
*.py[cod]
*.log
crawler_checkpoint.json
reading_crawler_checkpoint.json
```

- [ ] **Step 2: Verify tracked source files remain visible**

Run: `git status --short`

Expected: cached bytecode and untracked log files disappear from the status output; the already tracked `crawler.log` may remain modified until it is separately removed from tracking in a future cleanup.

- [ ] **Step 3: Commit**

```powershell
git add .gitignore
git commit -m "chore: ignore crawler runtime files"
```

### Task 2: Define reading crawler data behavior with failing tests

**Files:**
- Create: `test_reading_crawler.py`
- Create: `shs_reading_crawler.py`

- [ ] **Step 1: Write tests for selectable options and record normalization**

```python
import unittest

from shs_reading_crawler import SHSReadingCrawler


class ReadingCrawlerTest(unittest.TestCase):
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
                "id": "123",
                "region": "新北",
                "district": "新北市",
                "school": "板橋高中",
                "grade": "二",
                "class_name": "02",
                "author": "王小明",
                "supervisor": "林老師",
                "title": "閱讀讓我看見世界",
                "book_name": "書名",
                "ranking": "特優",
                "competition_period": "1150310",
            },
        )

    def test_deduplicate_keeps_one_record_per_id(self):
        records = [{"id": "1", "title": "A"}, {"id": "1", "title": "A"}, {"id": "2", "title": "B"}]
        self.assertEqual(
            SHSReadingCrawler.deduplicate(records),
            [{"id": "1", "title": "A"}, {"id": "2", "title": "B"}],
        )


if __name__ == "__main__":
    unittest.main()
```

- [ ] **Step 2: Add only an empty class shell, then run tests to verify RED**

```python
class SHSReadingCrawler:
    pass
```

Run: `python -m unittest test_reading_crawler.py -v`

Expected: three failures reporting missing `selectable_options`, `normalize_row`, and `deduplicate` attributes.

- [ ] **Step 3: Implement the minimal pure helpers**

Add static methods that:

```python
GRADE_LABELS = {"1": "一", "2": "二", "3": "三"}
RANKING_LABELS = {1: "特優", 2: "優等", 3: "甲等"}

@staticmethod
def selectable_options(options):
    return [option for option in options if option.get("value") and option.get("text")]

@staticmethod
def normalize_row(row, period):
    teachers = "  ".join(
        value.strip()
        for value in [row.get("HistoryOverTeacherName1", ""), row.get("HistoryOverTeacherName2", "")]
        if value and value.strip()
    )
    grade = str(row.get("HistoryOverUserGrade", ""))
    return {
        "id": str(row.get("Id", "")),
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
        unique.setdefault(record["id"], record)
    return list(unique.values())
```

- [ ] **Step 4: Run tests to verify GREEN**

Run: `python -m unittest test_reading_crawler.py -v`

Expected: `Ran 3 tests ... OK`.

- [ ] **Step 5: Commit**

```powershell
git add shs_reading_crawler.py test_reading_crawler.py
git commit -m "test: define reading award record mapping"
```

### Task 3: Implement the resumable reading crawler

**Files:**
- Modify: `test_reading_crawler.py`
- Modify: `shs_reading_crawler.py`

- [ ] **Step 1: Add failing metadata and checkpoint tests**

Add tests using `tempfile.TemporaryDirectory` that assert:

```python
metadata = SHSReadingCrawler.build_json_payload([
    {"id": "1", "competition_period": "1150310"},
    {"id": "2", "competition_period": "1141009"},
])
self.assertEqual(metadata["metadata"]["total_works"], 2)
self.assertEqual(metadata["metadata"]["periods_covered"], 2)
self.assertEqual(len(metadata["works"]), 2)
```

Also verify a saved checkpoint round-trips `completed` area/period keys and collected `works`.

- [ ] **Step 2: Run the new tests to verify RED**

Run: `python -m unittest test_reading_crawler.py -v`

Expected: failures for missing `build_json_payload`, `save_checkpoint`, and `load_checkpoint` behavior.

- [ ] **Step 3: Implement crawler orchestration**

Implement `SHSReadingCrawler` with:

- `base_url = "https://www.shs.edu.tw/Customer/Winning/OverIndex"`
- selectors `#contest-no`, `#area-id`, `#ranking`, `#btnSearch`, and `#tableWinningOver`
- `checkpoint_file = "reading_crawler_checkpoint.json"`
- Playwright extraction of all non-empty period and area options
- `#ranking` fixed to value `1`
- one period/area combination per checkpoint key
- DataTables page-length selection followed by pagination until the disabled next button is reached
- row extraction from the displayed table, including the hidden record ID supplied by DataTables
- retry up to the configured maximum and a one-second delay between combinations
- final deduplication by record ID
- JSON output keys `metadata` and `works`
- Excel output sheet `全部資料` plus `按梯次統計`
- CLI options `--no-headless`, `--no-resume`, and `--retries`

`build_json_payload` must return:

```python
{
    "metadata": {
        "total_works": len(works),
        "last_updated": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "periods_covered": len({work["competition_period"] for work in works}),
    },
    "works": works,
}
```

- [ ] **Step 4: Run all Python unit tests**

Run: `python -m unittest test_category_selection.py test_reading_crawler.py -v`

Expected: all category and reading crawler unit tests pass.

- [ ] **Step 5: Run a bounded live smoke crawl**

Add CLI options `--limit-periods` and `--limit-areas` for verification, then run:

`python shs_reading_crawler.py --limit-periods 1 --limit-areas 1 --no-resume`

Expected: at least one completed combination, only `ranking: 特優` in the generated sample, and valid `reading_data.json`/`shs_reading_complete.xlsx` files. Remove the temporary checkpoint after success.

- [ ] **Step 6: Commit**

```powershell
git add shs_reading_crawler.py test_reading_crawler.py
git commit -m "feat: crawl reading reflection awards"
```

### Task 4: Define shared front-end filtering with failing tests

**Files:**
- Create: `tests/works.test.js`
- Create: `assets/works.js`

- [ ] **Step 1: Write Node tests for filtering and escaping**

```javascript
const test = require('node:test');
const assert = require('node:assert/strict');
const { filterWorks, escapeHtml } = require('../assets/works.js');

const works = [
  { title: '作品 A', author: '王小明', school: '板橋高中', book_name: '書甲', competition_period: '1150310' },
  { title: '作品 B', author: '李小華', school: '嘉義高工', book_name: '書乙', competition_period: '1141009' },
];

test('reading search includes the book name', () => {
  assert.deepEqual(filterWorks(works, '書甲', '', '', ['title', 'author', 'school', 'book_name']), [works[0]]);
});

test('period filter compares normalized strings', () => {
  assert.deepEqual(filterWorks(works, '', 1141009, '', ['title']), [works[1]]);
});

test('HTML values are escaped before card rendering', () => {
  assert.equal(escapeHtml('<script>'), '&lt;script&gt;');
});
```

- [ ] **Step 2: Add an export shell and run tests to verify RED**

```javascript
if (typeof module !== 'undefined') module.exports = {};
```

Run: `node --test tests/works.test.js`

Expected: failures because `filterWorks` and `escapeHtml` are undefined.

- [ ] **Step 3: Implement minimal pure functions**

Implement `escapeHtml(value)` and `filterWorks(works, query, period, category, searchFields)` without DOM dependencies. Export them through `module.exports` and attach the browser app through `window.WorksApp`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `node --test tests/works.test.js`

Expected: three passing tests.

- [ ] **Step 5: Commit**

```powershell
git add assets/works.js tests/works.test.js
git commit -m "test: define shared work filtering"
```

### Task 5: Build the shared page renderer and visual system

**Files:**
- Modify: `tests/works.test.js`
- Modify: `assets/works.js`
- Create: `assets/site.css`

- [ ] **Step 1: Add failing renderer tests**

Test that `renderCard`:

- escapes all source strings
- renders category only for essay records
- renders book name for reading records
- omits empty supervisor and book fields
- adds `rel="noopener noreferrer"` to essay PDF links
- does not render a per-work link for reading records

- [ ] **Step 2: Run renderer tests to verify RED**

Run: `node --test tests/works.test.js`

Expected: failures for missing `renderCard`.

- [ ] **Step 3: Implement the DOM application**

Implement:

- `renderCard(work, type)`
- fetch validation using `response.ok`
- support for essay payload key `essays` and reading payload key `works`
- metadata counters
- period and optional category filters
- debounced-free immediate text filtering matching current behavior
- loading, error, results, and empty states
- initialization from `document.body.dataset` values

- [ ] **Step 4: Extract and refine the shared CSS**

Move the existing inline CSS to `assets/site.css` and add:

- a persistent two-item `.work-type-nav`
- clear active state and `:focus-visible` treatment
- horizontal overflow on narrow screens instead of hiding navigation
- a book-name metadata treatment for reading cards
- an accessible `.status-panel` used for loading, errors, and empty results
- existing blue/green visual identity and responsive card layout
- reduced-motion handling for hover transitions

- [ ] **Step 5: Run JS tests**

Run: `node --test tests/works.test.js`

Expected: all filter and renderer tests pass.

- [ ] **Step 6: Commit**

```powershell
git add assets/site.css assets/works.js tests/works.test.js
git commit -m "feat: share award listing UI"
```

### Task 6: Create two independently addressable pages

**Files:**
- Create: `test_pages.py`
- Modify: `index.html`
- Create: `reading.html`

- [ ] **Step 1: Write failing structural tests**

Use `html.parser.HTMLParser` to assert:

```python
self.assert_page(
    "index.html",
    data_source="essays_data.json",
    work_type="essay",
    current_href="index.html",
    other_href="reading.html",
)
self.assert_page(
    "reading.html",
    data_source="reading_data.json",
    work_type="reading",
    current_href="reading.html",
    other_href="index.html",
)
```

Each page must reference `assets/site.css`, `assets/works.js`, contain exactly one `aria-current="page"`, and include a non-empty loading/error status region.

- [ ] **Step 2: Run page tests to verify RED**

Run: `python -m unittest test_pages.py -v`

Expected: failures because `reading.html` and the shared page configuration do not exist.

- [ ] **Step 3: Rebuild `index.html` around shared assets**

Set body configuration equivalent to:

```html
<body data-source="essays_data.json"
      data-work-type="essay"
      data-items-key="essays"
      data-search-fields="title,author,school,supervisor">
```

Keep the current essay title, subtitle, category filters, PDF actions, official source link, and GitHub link. Add both page links and mark the essay link with `aria-current="page"`.

- [ ] **Step 4: Create `reading.html`**

Set body configuration equivalent to:

```html
<body data-source="reading_data.json"
      data-work-type="reading"
      data-items-key="works"
      data-search-fields="title,author,school,book_name">
```

Use reading-specific title, subtitle, search placeholder, metadata labels, and official source URL `https://www.shs.edu.tw/Customer/Winning/OverIndex`. Do not include category controls or a per-work full-text button. Mark the reading link with `aria-current="page"`.

- [ ] **Step 5: Run structural and JS tests**

Run: `python -m unittest test_pages.py -v`

Run: `node --test tests/works.test.js`

Expected: all tests pass.

- [ ] **Step 6: Commit**

```powershell
git add index.html reading.html test_pages.py
git commit -m "feat: add reading awards page navigation"
```

### Task 7: Crawl all reading special-award metadata

**Files:**
- Create: `reading_data.json`
- Create: `shs_reading_complete.xlsx`

- [ ] **Step 1: Run the complete crawl**

Run: `python shs_reading_crawler.py --no-resume`

Expected: every period/area combination completes or is explicitly reported after retries; output contains special-award records only.

- [ ] **Step 2: Validate generated data**

Run a read-only validation that asserts:

- `metadata.total_works == len(works)`
- all IDs are non-empty and unique
- all rankings equal `特優`
- every record has period, title, author, and school
- `metadata.periods_covered` equals the number of distinct period values
- the Excel row count equals the JSON work count

Expected: validation exits with code 0 and prints record/period totals.

- [ ] **Step 3: Commit generated data**

```powershell
git add reading_data.json shs_reading_complete.xlsx
git commit -m "data: add reading reflection award records"
```

### Task 8: Document and verify the complete feature

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Update documentation**

Document:

- the two independent page URLs
- reading metadata fields and the absence of copied full text
- `python shs_reading_crawler.py` and resume/no-resume options
- generated reading JSON and Excel files
- shared front-end asset structure

Correct the README counts using the current generated metadata rather than retaining the old 718/three-category values.

- [ ] **Step 2: Run the complete automated suite**

Run:

```powershell
python -m unittest test_category_selection.py test_reading_crawler.py test_pages.py -v
node --test tests/works.test.js
```

Expected: all Python and JavaScript tests pass with no failures.

- [ ] **Step 3: Run local browser verification**

Start: `python -m http.server 8000`

Verify `http://localhost:8000/index.html` and `http://localhost:8000/reading.html` at desktop and mobile widths:

- navigation switches URLs and highlights the current page
- both JSON files load without console errors
- keyword and period filters update results
- essay category filters and PDF links still work
- reading cards display book names and no broken full-text link
- empty search and missing-data errors are readable

- [ ] **Step 4: Check the final diff**

Run: `git status --short` and `git diff master...HEAD --check`

Expected: only intended source, tests, docs, and generated data are included; no logs, checkpoints, or bytecode are staged.

- [ ] **Step 5: Commit documentation**

```powershell
git add README.md
git commit -m "docs: document reading awards collection"
```

