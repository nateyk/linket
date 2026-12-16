<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
<head>
    <meta charset="utf-8">
    <title>{{ $title }} {{ $reference }}</title>
    <style>
        @font-face {
            font-family: Noto Sans Ethiopic;
            src: url("{{ resource_path('fonts/NotoSansEthiopic-Regular.ttf') }}") format("truetype");
        }
        @page { margin: 42pt 45pt; }
        body { color: #172033; font-family: DejaVu Sans, Noto Sans Ethiopic, sans-serif; font-size: 10pt; line-height: 1.45; }
        table { width: 100%; border-collapse: collapse; }
        td, th { vertical-align: top; }
        h1 { margin: 0 0 6pt; font-size: 22pt; line-height: 1.15; }
        h2 { font-size: 10pt; margin: 0 0 5pt; }
        p { margin: 0; }
        .header { border-bottom: 2pt solid #0049cc; }
        .header td { padding: 0 0 15pt; }
        .logo { width: 88pt; height: 32pt; }
        .muted { color: #4b5568; }
        .wrap { overflow-wrap: break-word; }
        .amount { text-align: right; white-space: nowrap; }
        .parties { table-layout: fixed; margin: 20pt 0; }
        .parties td { width: 50%; padding: 10pt 12pt; background: #f3f6fb; }
        .items thead { display: table-header-group; }
        .items tr { page-break-inside: avoid; }
        .items th { padding: 9pt 8pt; background: #0049cc; color: #fff; text-align: left; }
        .items td { padding: 10pt 8pt; border-bottom: 1pt solid #dbe2ed; }
        .items th.amount { text-align: right; }
        .totals { margin-top: 12pt; page-break-inside: avoid; }
        .totals td { padding: 10pt 8pt; background: #f3f6fb; font-size: 12pt; font-weight: bold; }
        .details { margin-top: 18pt; table-layout: fixed; }
        .details th, .details td { padding: 4pt 8pt; text-align: left; }
        .details th { width: 32%; font-weight: normal; }
        .note { margin-top: 20pt; border-top: 1pt solid #dbe2ed; padding-top: 9pt; font-size: 9pt; }
    </style>
</head>
<body>
    @php($money = fn (int $cents) => $currency . ' ' . number_format($cents / 100, 2))
    <table class="header" role="presentation">
        <tr>
            <td>
                <h1>{{ $title }}</h1>
                <p class="muted wrap">{{ $reference }}</p>
                @if($date)
                    <p class="muted">{{ $date }}</p>
                @endif
            </td>
            <td class="amount">
                <img class="logo" src="data:image/svg+xml;base64,{{ $logo }}" alt="Linket">
            </td>
        </tr>
    </table>

    <table class="parties" role="presentation">
        <tr>
            <td class="wrap">
                <h2>{{ __('Buyer') }}</h2>
                @if($buyerName)
                    <p>{{ $buyerName }}</p>
                @endif
                <p class="muted">{{ $buyerEmail }}</p>
            </td>
            <td class="wrap">
                <h2>{{ __('Seller') }}</h2>
                <p>{{ $sellerName }}</p>
                @if(!empty($sellerAddress))
                    <p class="muted">{{ $sellerAddress }}</p>
                @endif
            </td>
        </tr>
    </table>

    <table class="items">
        <thead>
            <tr>
                <th scope="col" style="width: 49%">{{ __('Description') }}</th>
                <th scope="col" class="amount">{{ __('Qty') }}</th>
                <th scope="col" class="amount">{{ __('Unit price') }}</th>
                <th scope="col" class="amount">{{ __('Amount') }}</th>
            </tr>
        </thead>
        <tbody>
            @foreach($items as $item)
                <tr>
                    <td class="wrap">{{ $item['description'] }}</td>
                    <td class="amount">{{ $item['quantity'] }}</td>
                    <td class="amount">{{ $money($item['unitAmount']) }}</td>
                    <td class="amount">{{ $money($item['unitAmount'] * $item['quantity']) }}</td>
                </tr>
            @endforeach
        </tbody>
    </table>

    <table class="totals" role="presentation">
        <tr><td>{{ $totalLabel }}</td><td class="amount">{{ $money($total) }}</td></tr>
    </table>

    @if(!empty($paymentMethod) || !empty($paymentReference))
        <table class="details">
            @if(!empty($paymentMethod))
                <tr><th scope="row" class="muted">{{ __('Payment method') }}</th><td>{{ $paymentMethod }}</td></tr>
            @endif
            @if(!empty($paymentReference))
                <tr><th scope="row" class="muted">{{ __('Payment reference') }}</th><td class="wrap">{{ $paymentReference }}</td></tr>
            @endif
        </table>
    @endif

    @if($note)
        <p class="note muted">{{ $note }}</p>
    @endif
</body>
</html>
