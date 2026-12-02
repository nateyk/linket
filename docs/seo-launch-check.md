# Linket SEO launch check

## Run the test-host audit in GitHub

From the active release directory on the test host, refresh the sitemap using the site's PHP CLI.

```sh
php artisan sitemap:generate
```

The scheduled refresh runs daily at 02:30. Running the command after deployment includes new guide URLs before acceptance. Then open **Actions → Linket SEO test-host acceptance → Run workflow** on `main`. The workflow runs offline checker fixtures first, then audits `linket.agrigebeya.com` with the localized guides and anonymous My Portal checks enabled. Enter optional catalog paths separated by spaces, such as `/novalife /novalife/products/1 /novalife/services/logo-design`, if those are appropriate public samples.

The hosted audit retains its log when the deployed site fails a check. A passing fixture job confirms that the checker works. A passing test-host job confirms that its HTTP checks passed on the deployed site. Record the deployed release SHA alongside the result.

## Run from a terminal

Use the current test host to check a deployed test build before the production cutover.

```sh
python3 scripts/release/seo-smoke.py https://linket.agrigebeya.com
```

Point the same command at the primary domain after it serves Linket and its sitemap refresh completes.

```sh
python3 scripts/release/seo-smoke.py https://link.et
```

Use repeated `--page` arguments for actual public storefront, product, course or service paths. After the Amharic guides ship, add `--localized-guides` to check both language versions, reciprocal alternates and sitemap entries. Add `--noindex-page /myportal` to verify that the anonymous portal shell sends a noindex directive.

Run the checker fixtures without network access.

```sh
python3 -m unittest discover -s scripts/release -p test_seo_smoke.py
```

The command checks anonymous HTML with browser, search and social user agents. It checks status, title, canonical, metadata parity, noindex, JSON-LD syntax, the sitemap index, its static URL list, and the sitemap reference in robots.txt. Use public examples whose pages should be indexable. Run Search Console Rich Results and share-card checks separately. This command checks image URL format in the HTML. Fetch the actual image anonymously to verify its status, content type and dimensions.

Save the output with the origin, date and release SHA in the SEO tracker. An older test build can legitimately lack routes or assets added in a later release. Treat each missing item as a version or rollout check before opening a new code issue. Submit only the intended production sitemap to webmaster tools. A hosting placeholder or a failed check is a failed baseline. A pass is evidence of an HTTP check at the time of the run.
