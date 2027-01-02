<?php

namespace App\TelegramAccess;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\TelegramAccess\Bot\TelegramChatHealth;
use Common\Workspaces\Models\Workspace;
use DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

final class TelegramOfferService
{
    public function __construct(private readonly TelegramChatHealth $health) {}

    public function verifyNewOffer(User $creator, int $workspaceId, array $data): void
    {
        $this->assertCreateAllowed($creator, $workspaceId, $data);
        $this->verifyHealth((int) $data['telegram_chat_record_id']);
    }

    public function assertCreateAllowed(User $creator, int $workspaceId, array $data): void
    {
        if (($data['type'] ?? null) !== TelegramAccessGrantService::PRODUCT_TYPE) {
            return;
        }
        abort_unless(config('telegram-access.ui_enabled') && config('telegram-access.membership_enabled'), 422, __('Telegram access is not yet available.'));
        $this->assertEligibleOwner($creator, $workspaceId);
        $this->assertNoFilesOrFreePrice($data);
        abort_unless(isset($data['telegram_duration_days']) && AccessTerm::tryFrom((int) $data['telegram_duration_days']) !== null, 422, __('Choose a supported access duration.'));
        $this->assertChat((int) ($data['telegram_chat_record_id'] ?? 0), $workspaceId);
    }

    public function createTerms(DigitalProduct $product, array $data): void
    {
        if (!$product->isTelegramAccess()) {
            return;
        }
        DB::table('telegram_access_offers')->insert([
            'digital_product_id' => $product->id,
            'telegram_access_chat_id' => (int) $data['telegram_chat_record_id'],
            'duration_days' => (int) $data['telegram_duration_days'],
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function assertUpdateAllowed(DigitalProduct $product, array $data): void
    {
        if (!$product->isTelegramAccess()) {
            return;
        }
        abort_unless(config('telegram-access.ui_enabled'), 422, __('Telegram access is not yet available.'));
        abort_if(array_key_exists('telegram_chat_record_id', $data) || array_key_exists('telegram_duration_days', $data), 422, __('A Telegram offer’s chat and access duration are immutable. Create a new offer to change them.'));
        $this->assertNoFilesOrFreePrice($data + ['price_cents' => $product->price_cents]);
    }

    public function verifySubmission(DigitalProduct $product): void
    {
        if ($product->isTelegramAccess()) {
            abort_unless(config('telegram-access.ui_enabled') && config('telegram-access.membership_enabled'), 422, __('Telegram access is not yet available.'));
            $this->verifyProduct($product);
        }
    }

    public function verifyProduct(DigitalProduct $product): void
    {
        if (!$product->isTelegramAccess()) {
            return;
        }
        $offer = $this->terms($product);
        if ($offer === null) {
            throw ValidationException::withMessages(['product' => __('Telegram access terms are missing.')]);
        }
        $this->verifyHealth((int) $offer->telegram_access_chat_id);
    }

    public function assertReady(DigitalProduct $product): void
    {
        abort_unless(config('telegram-access.ui_enabled') && config('telegram-access.membership_enabled'), 422, __('Telegram access is not yet available.'));
        abort_unless($product->price_cents >= 100 && filled($product->title), 422, __('A paid price and product title are required.'));
        abort_if($product->files()->exists() || $product->samples()->exists(), 422, __('Telegram access does not include downloadable files.'));
        $offer = $this->terms($product);
        abort_unless($offer && AccessTerm::tryFrom((int) $offer->duration_days) !== null, 422, __('Telegram access terms are missing.'));
        $this->assertChat((int) $offer->telegram_access_chat_id, $product->workspace_id);
    }

    public function assertModerationReady(DigitalProduct $product, bool $approve): void
    {
        if ($approve && $product->isTelegramAccess()) {
            $this->assertReady($product);
        }
    }

    public function terms(DigitalProduct $product): ?object
    {
        return DB::table('telegram_access_offers')->where('digital_product_id', $product->id)->first();
    }

    public function creatorTerms(DigitalProduct $product): ?array
    {
        $offer = $this->terms($product);

        return $offer ? ['chat_record_id' => (int) $offer->telegram_access_chat_id, 'duration_days' => (int) $offer->duration_days] : null;
    }

    public function adminTerms(DigitalProduct $product): ?array
    {
        $offer = DB::table('telegram_access_offers as offer')->join('telegram_access_chats as chat', 'chat.id', '=', 'offer.telegram_access_chat_id')
            ->where('offer.digital_product_id', $product->id)
            ->first(['offer.duration_days', 'chat.chat_type', 'chat.verified_at', 'chat.disconnected_at']);
        if (!$offer) {
            return null;
        }

        return ['duration_days' => (int) $offer->duration_days, 'chat_type' => $offer->chat_type,
            'connected' => $offer->verified_at !== null && $offer->disconnected_at === null,
            'listing_enabled' => TelegramOfferVisibility::enabled()];
    }

    private function verifyHealth(int $chatId): void
    {
        try {
            $this->health->verify($chatId);
        } catch (DomainException) {
            throw ValidationException::withMessages(['product' => __('This Telegram access offer is temporarily unavailable. Check the private chat and bot permissions.')]);
        }
    }

    private function assertEligibleOwner(User $creator, int $workspaceId): void
    {
        abort_unless($creator->email_verified_at !== null && !$creator->isBanned(), 403);
        abort_unless(Workspace::query()->whereKey($workspaceId)->where('owner_id', $creator->id)->exists(), 403);
    }

    private function assertNoFilesOrFreePrice(array $data): void
    {
        abort_unless((int) ($data['price_cents'] ?? 0) >= 100, 422, __('Telegram access requires a paid price.'));
        abort_if(!empty($data['file_ids']) || !empty($data['sample_file_ids']), 422, __('Telegram access cannot include downloadable files.'));
    }

    private function assertChat(int $id, int $workspaceId): void
    {
        $query = DB::table('telegram_access_chats')->where('id', $id)->where('workspace_id', $workspaceId)
            ->whereNotNull('verified_at')->whereNull('disconnected_at')->whereNotNull('telegram_owner_user_id')
            ->whereIn('chat_type', ['supergroup', 'channel']);
        if (DB::transactionLevel() > 0) {
            $query->lockForUpdate();
        }
        abort_unless($query->first() !== null, 422, __('Choose a verified private Telegram chat owned by your workspace.'));
    }
}
