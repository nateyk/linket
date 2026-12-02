# Linket SEO launch check

Run after the primary domain starts serving Linket and the sitemap refresh completes.

```sh
python3 scripts/release/seo-smoke.py https://link.et
```

Use repeated `--page` arguments for actual public storefront, product, course or service paths. After the Amharic guides ship, add `--page /am/features/courses --page /am/features/downloads`.

The command checks anonymous HTML with browser, search and social user agents. It checks status, title, canonical, metadata parity, noindex, JSON-LD syntax and the sitemap index. Use public examples whose pages should be indexable. Run Search Console Rich Results and share-card checks separately. This command checks image URL format in the HTML. Fetch the actual image anonymously to verify its status, content type and dimensions.

Save the output against the release SHA in the SEO tracker. A hosting placeholder or a failed check is a failed baseline. A pass is evidence of an HTTP check at the time of the run.
