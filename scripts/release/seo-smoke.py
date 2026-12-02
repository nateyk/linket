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
        handler = {
            "link": self._read_link,
            "meta": self._read_meta,
            "script": self._read_script,
            "title": self._read_title,
        }.get(tag)
        if handler:
            handler(dict(attrs))

    def _read_link(self, attrs):
        if (attrs.get("rel") or "").lower() == "canonical":
            self.canonicals.append(attrs.get("href"))

    def _read_meta(self, attrs):
        key = attrs.get("property") or attrs.get("name")
        if key:
            self.meta.setdefault(key.lower(), []).append(attrs.get("content") or "")

    def _read_script(self, attrs):
        if attrs.get("type") == "application/ld+json":
            self._capture = ("script", [])

    def _read_title(self, _attrs):
        self._capture = ("title", [])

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


def require(condition, message):
    if not condition:
        raise ValueError(message)


def one_value(values, label):
    require(len(values) == 1, f"expected one {label}")
    require(bool(values[0] and values[0].strip()), f"expected a nonempty {label}")
    return values[0]


def parse_page(headers, body):
    require(headers.get_content_type() == "text/html", "expected text/html")
    require(len(body) <= MAX_BYTES, "HTML exceeds the 2 MiB inspection limit")
    page = Page()
    page.feed(body.decode("utf-8"))
    return page


def validate_canonical(page, url):
    actual = one_value(page.canonicals, "canonical URL")
    require(actual.rstrip("/") == url, f"canonical {actual} differs from {url}")
    og_url = one_value(page.meta.get("og:url", []), "og:url")
    require(og_url.rstrip("/") == url, "og:url differs from the canonical URL")


def validate_indexability(page, headers):
    robots = ",".join(page.meta.get("robots", []) + headers.get_all("X-Robots-Tag", []))
    require("noindex" not in robots.lower(), "indexable sample contains noindex")


def validate_schema(page, path):
    if path == "/":
        require(bool(page.schema), "homepage JSON-LD is missing")
    for raw in page.schema:
        document = json.loads(raw)
        require(isinstance(document, (dict, list)), "JSON-LD must contain an object or array")


def read_image_url(page):
    image = next(iter(page.meta.get("og:image", [])), "")
    if image:
        parts = urlsplit(image)
        require(parts.scheme == "https" and bool(parts.hostname), "og:image must be an absolute HTTPS URL")
    return image


def check_page(origin, path, headers, body):
    page = parse_page(headers, body)
    validate_canonical(page, (origin + path).rstrip("/"))
    validate_indexability(page, headers)
    validate_schema(page, path)
    one_value(page.meta.get("og:title", []), "og:title")
    one_value(page.meta.get("og:description", []), "og:description")
    return (
        one_value(page.titles, "title"),
        one_value(page.meta.get("description", []), "description"),
        read_image_url(page),
    )


def check_sitemap(origin, headers, body):
    require("xml" in headers.get_content_type(), "expected an XML response")
    require(len(body) <= MAX_BYTES, "sitemap exceeds the 2 MiB inspection limit")
    root = ElementTree.fromstring(body)
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    require(root.tag == ns + "sitemapindex", "expected a platform sitemap index")
    locations = [node.text or "" for node in root.findall(f"{ns}sitemap/{ns}loc")]
    require(urljoin(origin, "/sitemap-static-urls-sitemap.xml") in locations, "sitemap is missing the static URLs shard")
    require(all(loc.startswith(origin + "/") for loc in locations), "sitemap index contains a nonplatform URL")
    return len(locations)


def https_origin(value):
    origin = value.rstrip("/")
    parts = urlsplit(origin)
    if parts.scheme != "https":
        raise argparse.ArgumentTypeError("origin must use HTTPS")
    if not parts.hostname or any((parts.username, parts.password, parts.path, parts.query, parts.fragment)):
        raise argparse.ArgumentTypeError("origin must omit the path and credentials")
    return origin


def root_relative_path(path):
    parts = urlsplit(path)
    if not path.startswith("/"):
        raise argparse.ArgumentTypeError("use a root-relative path")
    if any((parts.netloc, parts.query, parts.fragment)):
        raise argparse.ArgumentTypeError("omit the host, query and fragment")
    return path


def check_agents(origin, path):
    expected = None
    failures = 0
    for agent in AGENTS:
        try:
            metadata = check_page(origin, path, *fetch(origin + path, agent))
            require(expected in (None, metadata), "title, description or share image differs between agents")
            expected = metadata
            print(f"PASS {path} {agent}")
        except (ValueError, OSError) as exc:
            print(f"FAIL {path} {agent}: {exc}")
            failures += 1
    return failures


def check_platform_sitemap(origin):
    try:
        count = check_sitemap(origin, *fetch(origin + "/sitemap.xml", AGENTS[1]))
        print(f"PASS /sitemap.xml ({count} shards)")
    except (ValueError, OSError, ElementTree.ParseError) as exc:
        print(f"FAIL /sitemap.xml: {exc}")
        return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", type=https_origin, help="platform origin, such as https://link.et")
    parser.add_argument("--page", action="append", type=root_relative_path, default=[], help="additional public path, repeatable")
    args = parser.parse_args()
    pages = dict.fromkeys((*PLATFORM_PAGES, *args.page))
    failures = sum(check_agents(args.origin, path) for path in pages)
    failures += check_platform_sitemap(args.origin)
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
