#!/usr/bin/env python3
"""Check Linket's public SEO responses after a release."""
import argparse
from html.parser import HTMLParser
import json
from urllib.parse import urljoin, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree

BROWSER_AGENT = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
AGENTS = (BROWSER_AGENT, "Googlebot/2.1", "bingbot/2.0", "OAI-SearchBot/1.0", "facebookexternalhit/1.1")
PLATFORM_PAGES = ("/", "/pricing", "/features/about-linket", "/features/courses", "/features/downloads")
LOCALIZED_GUIDES = ("/features/courses", "/features/downloads")
MAX_BYTES = 2 * 1024 * 1024
TIMEOUT = 15


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.canonicals = []
        self.alternates = {}
        self.language = ""
        self.meta = {}
        self.schema = []
        self.titles = []
        self._capture = None

    def handle_starttag(self, tag, attrs):
        if tag == "html":
            self.language = dict(attrs).get("lang") or ""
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
        kinds = (attrs.get("rel") or "").lower().split()
        if "canonical" in kinds:
            self.canonicals.append(attrs.get("href"))
        if "alternate" in kinds:
            language = attrs.get("hreflang")
            self.alternates.setdefault(language, []).append(attrs.get("href"))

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


def has_noindex(page, headers):
    robots = ",".join(page.meta.get("robots", []) + headers.get_all("X-Robots-Tag", []))
    return "noindex" in robots.lower()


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
    require(not has_noindex(page, headers), "indexable sample contains noindex")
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
    return locations


def check_robots(origin):
    headers, body = fetch(origin + "/robots.txt", AGENTS[1])
    require(headers.get_content_type() == "text/plain", "expected robots.txt as plain text")
    require(len(body) <= MAX_BYTES, "robots.txt exceeds the inspection limit")
    expected = "Sitemap: " + origin + "/sitemap.xml"
    directives = {line.strip() for line in body.decode("utf-8").splitlines()}
    require(expected in directives, "robots.txt is missing the canonical sitemap")


def check_static_shard(origin, pages):
    url = origin + "/sitemap-static-urls-sitemap.xml"
    headers, body = fetch(url, AGENTS[1])
    require("xml" in headers.get_content_type(), "expected an XML static sitemap")
    require(len(body) <= MAX_BYTES, "static sitemap exceeds the inspection limit")
    root = ElementTree.fromstring(body)
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    require(root.tag == ns + "urlset", "expected a static sitemap URL set")
    locations = {(node.text or "").rstrip("/") for node in root.findall(f"{ns}url/{ns}loc")}
    required = {(origin + path).rstrip("/") for path in pages}
    require(required <= locations, f"static sitemap is missing {sorted(required - locations)}")


def check_localized_guide(origin, english_path):
    alternates = {"en": origin + english_path, "am": origin + "/am" + english_path}
    for language, url in alternates.items():
        page = parse_page(*fetch(url, AGENTS[1]))
        require(page.language == language, f"{url} declares lang={page.language}")
        validate_canonical(page, url)
        for alternate_language, alternate_url in alternates.items():
            actual = one_value(page.alternates.get(alternate_language, []), alternate_language + " alternate")
            require(actual == alternate_url, f"{url} links to the wrong {alternate_language} alternate")


def check_protected_page(origin, path):
    headers, body = fetch(origin + path, AGENTS[1])
    page = parse_page(headers, body)
    require(has_noindex(page, headers), "protected sample is missing noindex")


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
        count = len(check_sitemap(origin, *fetch(origin + "/sitemap.xml", AGENTS[1])))
        print(f"PASS /sitemap.xml ({count} shards)")
    except (ValueError, OSError, ElementTree.ParseError) as exc:
        print(f"FAIL /sitemap.xml: {exc}")
        return 1
    return 0


def report(label, check, *args):
    try:
        check(*args)
        print(f"PASS {label}")
    except (ValueError, OSError, ElementTree.ParseError) as exc:
        print(f"FAIL {label}: {exc}")
        return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", type=https_origin, help="platform origin, such as https://link.et")
    parser.add_argument("--page", action="append", type=root_relative_path, default=[], help="additional public path, repeatable")
    parser.add_argument("--localized-guides", action="store_true", help="validate the English and Amharic guide pairs")
    parser.add_argument("--noindex-page", action="append", type=root_relative_path, default=[], help="expected noindex with HTTP 200, repeatable")
    args = parser.parse_args()
    localized = tuple("/am" + path for path in LOCALIZED_GUIDES) if args.localized_guides else ()
    pages = dict.fromkeys((*PLATFORM_PAGES, *localized, *args.page))
    failures = sum(check_agents(args.origin, path) for path in pages)
    failures += check_platform_sitemap(args.origin)
    failures += report("/robots.txt", check_robots, args.origin)
    failures += report("static sitemap", check_static_shard, args.origin, (*PLATFORM_PAGES, *localized))
    if args.localized_guides:
        failures += sum(report("language pair " + path, check_localized_guide, args.origin, path) for path in LOCALIZED_GUIDES)
    failures += sum(report("noindex " + path, check_protected_page, args.origin, path) for path in args.noindex_page)
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
