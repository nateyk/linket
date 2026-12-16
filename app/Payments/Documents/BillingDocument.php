<?php

declare(strict_types=1);

namespace App\Payments\Documents;

use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;

final class BillingDocument
{
    /**
     * @param array{
     *     title: string,
     *     reference: string,
     *     date: string|null,
     *     buyerName: string|null,
     *     buyerEmail: string,
     *     sellerName: string,
     *     sellerAddress?: string|null,
     *     paymentReference?: string|null,
     *     paymentMethod?: string|null,
     *     items: list<array{description: string, quantity: int, unitAmount: int}>,
     *     total: int,
     *     totalLabel: string,
     *     currency: string,
     *     note: string|null
     * } $document
     */
    public static function pdf(array $document, string $filename, bool $inline = false): Response
    {
        $logo = base64_encode(file_get_contents(base_path('brand/color/linket-color-light-small.svg')));
        $fontCache = storage_path('fonts');
        File::ensureDirectoryExists($fontCache);

        $pdf = Pdf::setOption([
            'isRemoteEnabled' => false,
            'isPhpEnabled' => false,
            'isJavascriptEnabled' => false,
            'isFontSubsettingEnabled' => true,
        ])->loadView('payments.billing-document', $document + ['logo' => $logo])->setPaper('a4');

        return ($inline ? $pdf->stream($filename) : $pdf->download($filename))
            ->header('Cache-Control', 'no-store, private');
    }
}
