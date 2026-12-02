#!/usr/bin/env python3
"""Check Linket's public SEO responses after a release."""
import argparse
from html.parser import HTMLParser
import json
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

AGENTS = ("Mozilla/5.0", "Googlebot/2.1", "bingbot/2.0", "OAI-SearchBot/1.0", "facebookexternalhit/1.1")
PLATFORM_PAGES = ("/", "/pricing", "/features/about-linket", "/features/courses", "/features/downloads")
MAX_BYTES = 2 * 1024 * 1024
TIMEOUT = 15


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.canonicals = []
        self.meta = {}
        self.schema = []
        self.titles = []
        self._capture = None

    def handle_starttag(self, tag, attrs):
        if tag == "head":
            self.in_head = True
        if not self.in_head:
            return
        attrs = dict(attrs)
        if tag == "link" and attrs.get("rel", "").lower() == "canonical":
            self.canonicals.append(attrs.get("href"))
        if tag == "meta":
            key = attrs.get("property") or attrs.get("name")
            if key:
                self.meta.setdefault(key.lower(), []).append(attrs.get("content") or "")
        if tag == "title" or (tag == "script" and attrs.get("type") == "application/ld+json"):
            self._capture = (tag, [])

    def handle_data(self, data):
        if self._capture:
            self._capture[1].append(data)

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if self._capture and self._capture[0] == tag:
            value = "".join(self._capture[1]).strip()
            (self.titles if tag == "title" else self.schema).append(value)
            self._capture = None


def fetch(url, agent):
    with urlopen(Request(url, headers={"User-Agent": agent}), timeout=TIMEOUT) as response:
        if response.status != 200:
            raise ValueError(f"expected HTTP 200, got {response.status}")
        if response.geturl().rstrip("/") != url.rstrip("/"):
            raise ValueError(f"unexpected redirect to {response.geturl()}")
        return response.headers, response.read(MAX_BYTES + 1)


def check_page(origin, path, headers, body):
    if headers.get_content_type() != "text/html":
        raise ValueError("expected text/html")
    if len(body) > MAX_BYTES:
        raise ValueError("HTML exceeds the 2 MiB inspection limit")

    page = Page()
    page.feed(body.decode("utf-8"))
    if len(page.titles) != 1 or not page.titles[0]:
        raise ValueError("expected one nonempty title")
    canonical = origin + ("" if path == "/" else path)
    if len(page.canonicals) != 1 or (page.canonicals[0] or "").rstrip("/") != canonical:
        raise ValueError(f"expected one canonical for {canonical}; got {page.canonicals}")
    robots = ",".join(page.meta.get("robots", []) + headers.get_all("X-Robots-Tag", []))
    if "noindex" in robots.lower():
        raise ValueError("indexable sample contains noindex")
    for name in ("description", "og:title", "og:description", "og:url"):
        values = page.meta.get(name, [])
        if len(values) != 1 or not values[0].strip():
            raise ValueError(f"expected one nonempty {name} tag")
    if page.meta["og:url"][0].rstrip("/") != canonical:
        raise ValueError("og:url differs from the canonical URL")

    for raw in page.schema:
        document = json.loads(raw)
        if not isinstance(document, (dict, list)):
            raise ValueError("JSON-LD must contain an object or array")
    if path == "/" and not page.schema:
        raise ValueError("homepage JSON-LD is missing")

    image = next(iter(page.meta.get("og:image", [])), "")
    if image and (urlsplit(image).scheme != "https" or not urlsplit(image).hostname):
        raise ValueError("og:image must be an absolute HTTPS URL")
    return page.titles[0], page.meta["description"][0], image


def check_sitemap(origin, headers, body):
    if "xml" not in headers.get_content_type() or len(body) > MAX_BYTES:
        raise ValueError("expected an XML sitemap index within the 2 MiB inspection limit")
    root = ElementTree.fromstring(body)
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    if root.tag != ns + "sitemapindex":
        raise ValueError("expected a platform sitemap index")
    locations = [node.text for node in root.findall(f"{ns}sitemap/{ns}loc")]
    if not locations or urljoin(origin, "/sitemap-static-urls-sitemap.xml") not in locations:
        raise ValueError("sitemap index does not list its static URLs shard")
    if any(not loc or not loc.startswith(origin + "/") for loc in locations):
        raise ValueError("sitemap index contains a nonplatform URL")
    return len(locations)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="platform origin, such as https://link.et")
    parser.add_argument("--page", action="append", default=[], help="additional public path, repeatable")
    args = parser.parse_args()
    origin = args.origin.rstrip("/")
    parts = urlsplit(origin)
    if parts.scheme != "https" or not parts.hostname or parts.username or parts.password or parts.path or parts.query or parts.fragment:
        parser.error("origin must be an HTTPS origin without a path or credentials")
    if any(not p.startswith("/") or p.startswith("//") or "?" in p or "#" in p for p in args.page):
        parser.error("--page must be a root-relative path without a query or fragment")

    failures = 0
    for path in dict.fromkeys((*PLATFORM_PAGES, *args.page)):
        expected = None
        for agent in AGENTS:
            try:
                metadata = check_page(origin, path, *fetch(origin + path, agent))
                if expected is not None and expected != metadata:
                    raise ValueError("title, description or share image differs from the first successful response")
                expected = metadata
                print(f"PASS {path} {agent}")
            except (ValueError, OSError) as exc:
                print(f"FAIL {path} {agent}: {exc}")
                failures += 1

    try:
        count = check_sitemap(origin, *fetch(origin + "/sitemap.xml", AGENTS[1]))
        print(f"PASS /sitemap.xml ({count} shards)")
    except (ValueError, OSError, ElementTree.ParseError) as exc:
        print(f"FAIL /sitemap.xml: {exc}")
        failures += 1

    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
