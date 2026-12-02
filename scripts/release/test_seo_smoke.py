"""Offline regression checks for the release SEO checker."""
import importlib.util
from email.message import Message
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch

PATH = Path(__file__).with_name("seo-smoke.py")
SPEC = importlib.util.spec_from_file_location("seo_smoke", PATH)
SMOKE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(SMOKE)
ORIGIN = "https://linket.example.test"
ENGLISH = "/features/courses"
AMHARIC = "/am/features/courses"


def headers(mime):
    message = Message()
    message["Content-Type"] = mime
    return message


def guide(path, language, alternate=AMHARIC):
    return f"""<!doctype html><html lang="{language}"><head>
    <link rel="canonical" href="{ORIGIN}{path}">
    <meta property="og:url" content="{ORIGIN}{path}">
    <link rel="alternate" hreflang="en" href="{ORIGIN}{ENGLISH}">
    <link rel="alternate" hreflang="am" href="{ORIGIN}{alternate}">
    </head><body></body></html>""".encode()


class SeoSmokeTest(TestCase):
    def test_language_pairs_require_both_pages_to_link_back(self):
        html = headers("text/html")
        pair = [(html, guide(ENGLISH, "en")), (html, guide(AMHARIC, "am"))]
        with patch.object(SMOKE, "fetch", side_effect=pair):
            SMOKE.check_localized_guide(ORIGIN, ENGLISH)

        mismatch = [(html, guide(ENGLISH, "en")), (html, guide(AMHARIC, "am", ENGLISH))]
        with patch.object(SMOKE, "fetch", side_effect=mismatch):
            with self.assertRaisesRegex(ValueError, "wrong am alternate"):
                SMOKE.check_localized_guide(ORIGIN, ENGLISH)

    def test_robots_and_static_sitemap_use_canonical_origin(self):
        robots = f"User-agent: *\nSitemap: {ORIGIN}/sitemap.xml\n"
        with patch.object(SMOKE, "fetch", return_value=(headers("text/plain"), robots.encode())):
            SMOKE.check_robots(ORIGIN)

        xml = f"""<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
        <url><loc>{ORIGIN}/</loc></url></urlset>""".encode()
        with patch.object(SMOKE, "fetch", return_value=(headers("application/xml"), xml)):
            SMOKE.check_static_shard(ORIGIN, ("/",))
            with self.assertRaisesRegex(ValueError, "static sitemap is missing"):
                SMOKE.check_static_shard(ORIGIN, ("/", AMHARIC))

    def test_portal_noindex_is_accepted_from_header_or_meta(self):
        plain = headers("text/html")
        noindex = headers("text/html")
        noindex["X-Robots-Tag"] = "noindex, nofollow"
        shell = b"<html><head></head><body></body></html>"
        tagged = b'<html><head><meta name="robots" content="noindex"></head></html>'
        with patch.object(SMOKE, "fetch", return_value=(plain, shell)):
            with self.assertRaisesRegex(ValueError, "missing noindex"):
                SMOKE.check_protected_page(ORIGIN, "/my-portal")

        for response in [(plain, tagged), (noindex, shell)]:
            with self.subTest(response=response):
                with patch.object(SMOKE, "fetch", return_value=response):
                    SMOKE.check_protected_page(ORIGIN, "/my-portal")
