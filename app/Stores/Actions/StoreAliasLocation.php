<?php

namespace App\Stores\Actions;

use Common\Core\AppUrl;

/** The exact historical path and the public domain namespaces of this request. */
final readonly class StoreAliasLocation
{
    /** @param int[] $scopes */
    private function __construct(public string $slug, public array $scopes) {}

    public static function forRequest(string $slug): self
    {
        if (!in_array(request()->method(), ['GET', 'HEAD'], true) || request()->boolean('preview')) {
            return new self($slug, []);
        }

        return new self($slug, self::requestScopes());
    }

    /** @return int[] */
    private static function requestScopes(): array
    {
        $appUrl = app(AppUrl::class);
        $default = settings('custom_domains.default_host') ?: $appUrl->originalAppUrl;
        $scopes = [];
        if ($appUrl->matchedCustomDomain) {
            $scopes[] = (int) $appUrl->matchedCustomDomain->id;
        }
        if ($appUrl->requestHostMatches($default)) {
            $scopes[] = 0;
        }
        return $scopes;
    }
}
