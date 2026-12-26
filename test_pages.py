import json
import unittest
import re
import xml.etree.ElementTree as ET
from urllib.parse import parse_qs, urlsplit
from html.parser import HTMLParser
from pathlib import Path


class PageParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.body = {}
        self.links = []
        self.scripts = []
        self.styles = []
        self.current = []
        self.status = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs: self.ids.add(attrs["id"])
        if tag == "body": self.body = attrs
        if tag == "a":
            self.links.append(attrs.get("href"))
            if attrs.get("aria-current") == "page": self.current.append(attrs.get("href"))
        if tag == "script" and attrs.get("src"): self.scripts.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "stylesheet": self.styles.append(attrs.get("href"))
        if attrs.get("id") == "status-panel": self.status.append(attrs)


class AwardPagesTest(unittest.TestCase):
    def test_every_page_links_to_the_tool_directory_and_all_tabs(self):
        for filename in ("index.html", "reading.html", "reading-detail.html", "writing.html", "reading-guide.html"):
            with self.subTest(page=filename):
                parser = PageParser()
                parser.feed(Path(filename).read_text(encoding="utf-8"))
                self.assertIn("https://codinglu.tw/resources#high-school-essays", parser.links)
                self.assertIn("https://codinglu.tw/member-client.js?v=ga1", parser.scripts)
                self.assertIn("https://codinglu.tw/account", parser.links)
                self.assertIn("codinglu-login", parser.ids)
                self.assertEqual(parser.scripts.count("https://codinglu.tw/member-client.js?v=ga1"), 1)
                if filename in ("writing.html", "reading-guide.html"):
                    self.assertLess(parser.scripts.index("https://codinglu.tw/member-client.js?v=ga1"),
                                    parser.scripts.index("assets/writing.js"))
                self.assertTrue({"/", "reading.html", "writing.html", "reading-guide.html"} <= set(parser.links))
                current = {"index.html": "/", "reading-detail.html": "reading.html"}.get(filename, filename)
                self.assertEqual(parser.current, [current])

    def test_public_collections_and_guides_have_consistent_search_metadata(self):
        base = "https://high-school-essays.codinglu.tw/"
        urls = [loc.text for loc in ET.parse("sitemap.xml").findall(".//{*}loc")]
        self.assertCountEqual(urls, [base + name for name in ("", "reading.html", "writing.html", "reading-guide.html")])
        self.assertIn("Sitemap: " + base + "sitemap.xml", Path("robots.txt").read_text())
        titles, descriptions = set(), set()
        for url in urls:
            name = urlsplit(url).path[1:] or "index.html"
            html = Path(name).read_text()
            self.assertIn(f'<link rel="canonical" href="{url}">', html)
            self.assertIn(f'<meta property="og:url" content="{url}">', html)
            self.assertNotIn("noindex", html)
            graph = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', html, re.S)[1])["@graph"]
            page = next(node for node in graph if node["@id"] == url + "#page")
            self.assertEqual(page["url"], url)
            self.assertIn(f'<title>{page["name"]}</title>', html)
            self.assertIn(f'<meta name="description" content="{page["description"]}">', html)
            titles.add(page["name"])
            descriptions.add(page["description"])
        self.assertEqual(len(titles), 4)
        self.assertEqual(len(descriptions), 4)
        self.assertIn('name="robots" content="noindex, nosnippet"', Path("reading-detail.html").read_text())

    def test_collections_link_directly_to_three_worked_examples(self):
        for source, target in (("index.html", "writing.html"), ("reading.html", "reading-guide.html")):
            listing, guide = PageParser(), PageParser()
            listing.feed(Path(source).read_text())
            guide.feed(Path(target).read_text())
            anchors = {urlsplit(link).fragment for link in listing.links if link.startswith(target + "#")}
            self.assertIn("practice", anchors)
            self.assertGreaterEqual(len(anchors - {"practice"}), 3)
            self.assertTrue(anchors <= guide.ids)

    def test_reading_guide_links_to_all_four_parts_of_actual_winners(self):
        parser = PageParser()
        parser.feed(Path("reading-guide.html").read_text(encoding="utf-8"))
        self.assertIn("#mistakes", parser.links)
        self.assertIn("https://www.shs.edu.tw/Customer/Information/DownloadMessageFile/641", parser.links)
        winners = json.loads(Path("reading_data.json").read_text(encoding="utf-8"))["works"]
        ids = {(w["competition_period"], w["id"]) for w in winners if w["ranking"] == "特優"}
        sections = {}
        for href in parser.links:
            url = urlsplit(href)
            if url.path != "reading-detail.html": continue
            query = parse_qs(url.query)
            key = (query["period"][0], query["id"][0])
            self.assertIn(key, ids)
            sections.setdefault(key, set()).add(url.fragment)
        self.assertGreaterEqual(len(sections), 3)
        for (period, work_id), links in sections.items():
            self.assertEqual(links, {"book-info", "abstract", "content", "discussion"})
            content = json.loads(Path(f"reading_content/{period}.json").read_text(encoding="utf-8"))
            work = content["works"][work_id]
            self.assertTrue(all(work[name] for name in ("book_info", "abstract", "content", "discussion")))

    def test_guide_sources_and_award_examples(self):
        parser = PageParser()
        parser.feed(Path("writing.html").read_text(encoding="utf-8"))
        self.assertIn("#mistakes", parser.links)
        for link in parser.links:
            if link.startswith("#"):
                self.assertIn(link[1:], parser.ids)
        for source in ("21", "23", "13"):
            self.assertIn("https://www.shs.edu.tw/Customer/Information/DownloadLinkFile/" + source, parser.links)
        works = json.loads(Path("essays_data.json").read_text(encoding="utf-8"))["essays"]
        winners = {work["pdf_link"] for work in works if work["ranking"] == "特優"}
        examples = {link.split("#")[0] for link in parser.links if "/ShowWorkEssay?" in link}
        self.assertGreaterEqual(len(examples), 3)
        self.assertFalse(examples - winners)

    def assert_page(self, filename, data_source, work_type, current_href, other_href):
        parser = PageParser()
        parser.feed(Path(filename).read_text(encoding="utf-8"))
        self.assertEqual(parser.body.get("data-source"), data_source)
        self.assertEqual(parser.body.get("data-work-type"), work_type)
        self.assertIn("assets/site.css", parser.styles)
        self.assertIn("assets/works.js", parser.scripts)
        self.assertEqual(parser.current, [current_href])
        self.assertIn(other_href, parser.links)
        self.assertEqual(len(parser.status), 1)
        self.assertIn("pagination", Path(filename).read_text(encoding="utf-8"))

    def test_essay_page_configuration(self):
        self.assert_page("index.html", "essays_data.json", "essay", "/", "reading.html")

    def test_reading_page_configuration(self):
        self.assert_page("reading.html", "reading_data.json", "reading", "reading.html", "/")


if __name__ == "__main__":
    unittest.main()
