<?php

namespace Common\Billing\Invoices;

use App\Payments\Documents\BillingDocument;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Gate;

class InvoiceController extends Controller
{
    public function show(string $uuid): Response
    {
        $invoice = Invoice::query()
            ->where('uuid', $uuid)
            ->with('subscription.product', 'subscription.user', 'subscription.price')
            ->firstOrFail();

        Gate::authorize('show', $invoice);

        $subscription = $invoice->subscription;
        $isPaid = $invoice->status === Invoice::STATUS_PAID;
        $amount = $isPaid && $invoice->amount_paid !== null
            ? $invoice->amount_paid
            : (int) round($subscription->price->amount * 100);

        return BillingDocument::pdf([
            'title' => __('Subscription invoice'),
            'reference' => (string) $invoice->id,
            'date' => $invoice->created_at->toDateString(),
            'buyerName' => $subscription->user->name,
            'buyerEmail' => $subscription->user->email,
            'sellerName' => config('app.name'),
            'sellerAddress' => settings('billing.invoice.address'),
            'items' => [[
                'description' => __(':name subscription dues', ['name' => $subscription->product->name]),
                'quantity' => 1,
                'unitAmount' => $amount,
            ]],
            'total' => $amount,
            'totalLabel' => $isPaid ? __('Amount paid') : __('Invoice total'),
            'currency' => strtoupper($invoice->currency ?: $subscription->price->currency),
            'note' => settings('billing.invoice.notes'),
        ], "linket-invoice-{$invoice->id}.pdf", inline: true);
    }
}
