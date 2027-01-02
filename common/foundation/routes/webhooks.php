<?php

use Common\Billing\Gateways\Paypal\PaypalWebhookController;
use Common\Billing\Gateways\Stripe\StripeWebhookController;
use App\Payments\Controllers\ChapaWebhookController;
use App\Payments\Controllers\ChapaCallbackController;
use Illuminate\Support\Facades\Route;
use App\Storefront\Controllers\ChapaStorefrontReturnController;
use App\Storefront\Controllers\DownloadController;
use App\Storefront\Controllers\StorefrontCheckoutController;
use App\Telegram\Controllers\TelegramWebhookController;

// PAYPAL
Route::post('billing/paypal/webhook', [
    PaypalWebhookController::class,
    'handleWebhook',
]);

// STRIPE
Route::post('billing/stripe/webhook', [
    StripeWebhookController::class,
    'handleWebhook',
]);

Route::post('billing/chapa/webhook', [
    ChapaWebhookController::class,
    'handle',
])->middleware('throttle:120,1');

Route::post('integrations/telegram/webhook', [TelegramWebhookController::class, 'handle']);
Route::post('integrations/telegram-access/webhook', [\App\TelegramAccess\Bot\TelegramAccessWebhookController::class, 'handle'])->middleware('throttle:120,1');
Route::match(['get', 'post'], 'billing/chapa/callback/{txRef}', [
    ChapaCallbackController::class,
    'handle',
])->middleware('throttle:60,1');
Route::match(['get', 'post'], 'storefront/chapa/return/{txRef}', [
    ChapaStorefrontReturnController::class,
    'handle',
])->middleware('throttle:60,1')->name('storefront.chapa.return');
Route::match(['get', 'post'], 'storefront/chapa/callback/{txRef}', [
    ChapaStorefrontReturnController::class,
    'callback',
])->middleware('throttle:60,1')->name('storefront.chapa.callback');

Route::get('storefront/downloads/{token}', [DownloadController::class, 'show'])->name('storefront.download');
Route::get('storefront/orders/{order}/success', [StorefrontCheckoutController::class, 'success'])->name('storefront.order.success');
