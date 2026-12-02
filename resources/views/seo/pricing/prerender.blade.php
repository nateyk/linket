@extends ('common::prerender.base')

@section ('head')
  {!! $seoTags !!}
@endsection

@section ('body')
  @include ('seo.pricing.content')
@endsection
