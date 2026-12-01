<?php

namespace Common\Core\Prerender;

/**
 * Serialize JSON-LD for an HTML script element, not just for a JSON response.
 */
final class SafeJsonLd
{
    public static function encode(mixed $value): ?string
    {
        if (is_string($value)) {
            $value = json_decode($value, flags: JSON_INVALID_UTF8_SUBSTITUTE);
        }

        if (!is_array($value) && !is_object($value)) {
            return null;
        }

        $json = json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
            | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
            | JSON_INVALID_UTF8_SUBSTITUTE);

        return $json === false ? null : $json;
    }
}
