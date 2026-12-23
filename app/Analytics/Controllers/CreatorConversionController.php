<?php

namespace App\Analytics\Controllers;

use App\Storefront\Models\DigitalProduct;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CreatorConversionController
{
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'product_ids' => ['required', 'array', 'min:1', 'max:20'],
            'product_ids.*' => ['required', 'integer', 'distinct', 'min:1'],
        ]);

        $creatorId = $request->user()->id;
        $products = DigitalProduct::query()
            ->where('user_id', $creatorId)
            ->whereKey($data['product_ids'])
            ->get(['id', 'status']);
        $listed = DigitalProduct::query()->publiclyListed()
            ->where('user_id', $creatorId)
            ->whereKey($products->modelKeys())
            ->pluck('id');
        $first = $listed->isEmpty() ? null : DigitalProduct::withTrashed()
            ->where('user_id', $creatorId)
            ->whereNotNull('approved_at')
            ->orderBy('approved_at')->orderBy('id')
            ->value('id');

        $statuses = [];
        foreach ($products as $product) {
            $statuses[$product->id] = $listed->contains($product->id)
                ? ((int) $first === (int) $product->id ? 'first' : 'other')
                : (in_array($product->status, ['pending_approval', 'approved'], true) ? 'pending' : 'other');
        }

        return response()->json(['statuses' => (object) $statuses])
            ->header('Cache-Control', 'private, no-store');
    }
}
