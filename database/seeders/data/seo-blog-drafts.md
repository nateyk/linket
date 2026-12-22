# Editorial draft payloads

`seo-blog-drafts.json` contains the five English articles. `seo-blog-drafts-am.json` contains their Amharic drafts for native review. The blog currently has no translation-pair field, so review these as separate drafts before deciding how to present them.

Each entry follows the admin article request format. Select an existing category in the target environment and add its `blog_category_id` to each payload before using the authenticated admin article endpoint. Category IDs are environment-specific. Check for existing slugs first. Both files set `status` to `draft` and `published_at` to null. Nothing imports automatically.
