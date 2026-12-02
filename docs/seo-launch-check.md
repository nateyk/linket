# Linket SEO launch check

Use the current test host to check a deployed test build before the production cutover.

```sh
python3 scripts/release/seo-smoke.py https://linket.agrigebeya.com
```

Point the same command at the primary domain after it serves Linket and its sitemap refresh completes.

```sh
python3 scripts/release/seo-smoke.py https://link.et
```

Use repeated `--page` arguments for actual public storefront, product, course or service paths. After the Amharic guides ship, add `--page /am/features/courses --page /am/features/downloads`.

The command checks anonymous HTML with browser, search and social user agents. It checks status, title, canonical, metadata parity, noindex, JSON-LD syntax and the sitemap index. Use public examples whose pages should be indexable. Run Search Console Rich Results and share-card checks separately. This command checks image URL format in the HTML. Fetch the actual image anonymously to verify its status, content type and dimensions.

Save the output with the origin, date and release SHA in the SEO tracker. An older test build can legitimately lack routes or assets added in a later release. Treat each missing item as a version or rollout check before opening a new code issue. Submit only the intended production sitemap to webmaster tools. A hosting placeholder or a failed check is a failed baseline. A pass is evidence of an HTTP check at the time of the run.
