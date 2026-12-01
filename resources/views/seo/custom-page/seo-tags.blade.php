@php
    $page = $data;
    $description = trim(preg_replace('/\s+/u', ' ', html_entity_decode(strip_tags($page['body'] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?? '');
    $description = $description !== '' ? \Illuminate\Support\Str::limit($description, 160) : $page['title'].' - '.settings('branding.site_name');
    $slug = $page['slug'] ?: (string) $page['id'];
@endphp

@include('seo.partials.public-meta', [
    'title' => $page['title'].' - '.settings('branding.site_name'),
    'description' => $description,
    'canonical' => app(\App\Core\Seo\CanonicalUrl::class)->platform('pages/'.rawurlencode($slug)),
    'image' => null,
])
