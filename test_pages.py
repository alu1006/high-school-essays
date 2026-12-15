import unittest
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

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "body": self.body = attrs
        if tag == "a":
            self.links.append(attrs.get("href"))
            if attrs.get("aria-current") == "page": self.current.append(attrs.get("href"))
        if tag == "script" and attrs.get("src"): self.scripts.append(attrs["src"])
        if tag == "link" and attrs.get("rel") == "stylesheet": self.styles.append(attrs.get("href"))
        if attrs.get("id") == "status-panel": self.status.append(attrs)


class AwardPagesTest(unittest.TestCase):
    def test_every_award_page_links_back_to_the_tool_directory(self):
        for filename in ("index.html", "reading.html", "reading-detail.html"):
            with self.subTest(page=filename):
                parser = PageParser()
                parser.feed(Path(filename).read_text(encoding="utf-8"))
                self.assertIn("https://codinglu.tw/resources#high-school-essays", parser.links)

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
        self.assert_page("index.html", "essays_data.json", "essay", "index.html", "reading.html")

    def test_reading_page_configuration(self):
        self.assert_page("reading.html", "reading_data.json", "reading", "reading.html", "index.html")


if __name__ == "__main__":
    unittest.main()
