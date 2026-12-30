<?php

namespace App\Http\Controllers;

use App\Analytics\Actions\GetMonthlyClicks;
use App\Biolinks\Models\Biolink;
use App\Entitlements\CreatorPrivateStorage;
use App\Folders\Models\Folder;
use App\Links\Models\Link;
use App\LinkOverlays\Models\LinkOverlay;
use App\LinkPages\Models\LinkPage;
use App\QrCodes\Models\QrCode;
use App\Storefront\ProductQuota;
use App\Storefront\StorefrontBenefits;
use App\Stores\Models\Store;
use App\TrackingPixels\Models\TrackingPixel;
use Common\Core\Policies\PolicyFailReason;
use Common\Domains\CustomDomain;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Common\API\ExcludeRoutesFromPublicDocs;
use Illuminate\Auth\Access\Response;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

/**
 * @tags Account
 */
#[ExcludeRoutesFromPublicDocs]
class UsageController extends Controller
{
    const CREATE_ACTION = 'create';
    const UPDATE_ACTION = 'update';
    const DELETE_ACTION = 'delete';

    public function __construct()
    {
        $this->middleware('auth');
    }

    /**
     * Get link usage for the current user.
     *
     * @operationId getUsage
     */
    public function __invoke()
    {
        $owner = ActiveWorkspace::get()->getOwnerUser();
        $storefrontBenefits = app(StorefrontBenefits::class);
        $benefits = $storefrontBenefits->forCreator($owner);
        $workspaceId = ActiveWorkspace::get()->id;
        $quota = app(ProductQuota::class);

        $clickMaxCount = $owner->getRestrictionValue(
            'links.create',
            'click_count',
        );

        $digitalProducts = $quota->publishedDigitalProductsQuery($owner->id, $workspaceId)
            ->get(['id', 'price_cents']);
        $draftProductsUsed = $quota->draftProductsQuery($owner->id, $workspaceId)->count();
        $draftProductsLimit = max(0, (int) config('store.max_draft_products', 5));
        $draftSlotsAvailable = $draftProductsUsed < $draftProductsLimit;
        $publishedCoursesUsed = $quota->publishedCoursesQuery($owner->id, $workspaceId)->count();

        $freeProductsUsed = $digitalProducts->where('price_cents', '<=', 0)->count();
        $paidProductsUsed = $digitalProducts->where('price_cents', '>', 0)->count();

        $storageUsed = DB::transaction(
            fn (): int => app(CreatorPrivateStorage::class)->usageBytes($owner),
        );

        $storesUsed = $storefrontBenefits->storefrontCount($owner);

        // Alias for BC: storefronts and biolinks counts are same as stores
        $storefrontsUsed = $storesUsed;

        $workspacesUsed = Workspace::where('owner_id', $owner->id)->count();

        $storesUsage = $this->getUsage(Store::class);
        $storesUsage['used'] = $storesUsed;
        $storefrontLimit = $benefits['max_storefronts'];
        if ($storefrontLimit !== null) {
            $storesUsage['total'] = $storesUsage['total'] === null
                ? $storefrontLimit
                : min($storefrontLimit, $storesUsage['total']);
            if ($storesUsed >= $storefrontLimit && $storesUsage['create']['allowed']) {
                $storesUsage['create'] = ['allowed' => false, 'reason' => PolicyFailReason::OVER_QUOTA];
            }
        }

        return response()->json([
            'data' => [
                'links' => $this->getLinksUsage(),
                'qr_codes' => $this->getQrCodesUsage(),
                'folders' => $this->getUsage(Folder::class),
                'link_pages' => $this->getLinkPagesUsage(),
                'stores' => $storesUsage,
                'biolinks' => $storesUsage,
                'link_overlays' => $this->getUsage(LinkOverlay::class),
                'tracking_pixels' => $this->getUsage(TrackingPixel::class),
                'custom_domains' => $this->getUsage(CustomDomain::class),
                'tracked_events' => [
                    'used' => (new GetMonthlyClicks())->forUser($owner),
                    /** @var int|null */
                    'total' => is_int($clickMaxCount) ? $clickMaxCount : null,
                ],
                'digital_products' => [
                    'used' => $digitalProducts->count(),
                    /** @var int|null */
                    'total' => $benefits['max_products'] ?? null,
                    'create' => ['allowed' => $draftSlotsAvailable],
                    'delete' => ['allowed' => true],
                    'update' => ['allowed' => true],
                ],
                'draft_products' => [
                    'used' => $draftProductsUsed,
                    'total' => $draftProductsLimit,
                    'create' => ['allowed' => $draftSlotsAvailable],
                ],
                'courses' => [
                    'used' => $publishedCoursesUsed,
                    /** @var int|null */
                    'total' => $benefits['max_courses'] ?? null,
                    'create' => [
                        'allowed' => $draftSlotsAvailable && (bool) $benefits['course_creation_enabled'],
                    ],
                ],
                'free_products' => [
                    'used' => $freeProductsUsed,
                    /** @var int|null */
                    'total' => $benefits['max_free_products'] ?? null,
                ],
                'paid_products' => [
                    'used' => $paidProductsUsed,
                    /** @var int|null */
                    'total' => $benefits['max_paid_products'] ?? null,
                ],
                'storage' => [
                    'used' => $storageUsed,
                    /** @var int|null */
                    'total' => $benefits['max_private_storage_bytes'] ?? null,
                ],
                'storefronts' => [
                    'used' => $storefrontsUsed,
                    /** @var int|null */
                    'total' => $benefits['max_storefronts'],
                ],
                'workspaces' => [
                    'used' => $workspacesUsed,
                    /** @var int|null */
                    'total' => $benefits['max_workspaces'] ?? null,
                ],
            ],
        ]);
    }

    protected function getLinksUsage(): array
    {
        $owner = ActiveWorkspace::get()->getOwnerUser();
        $default = $owner->hasPermission('admin');

        return [
            ...$this->getUsage(Link::class),
            'back_half' =>
                (bool) ($owner->getRestrictionValue(
                    'links.create',
                    'back_half',
                ) ?? $default),
            'password' =>
                (bool) ($owner->getRestrictionValue(
                    'links.create',
                    'password',
                ) ?? $default),
            'expiration' =>
                (bool) ($owner->getRestrictionValue(
                    'links.create',
                    'expiration',
                ) ?? $default),
            'utm' =>
                (bool) ($owner->getRestrictionValue('links.create', 'utm') ??
                    $default),
            'retargeting' =>
                (bool) ($owner->getRestrictionValue(
                    'links.create',
                    'retargeting',
                ) ?? $default),
        ];
    }

    protected function getQrCodesUsage(): array
    {
        $owner = ActiveWorkspace::get()->getOwnerUser();
        $default = $owner->hasPermission('admin');

        return [
            ...$this->getUsage(QrCode::class),
            'style' =>
                (bool) ($owner->getRestrictionValue(
                    'qr_codes.create',
                    'style',
                ) ?? $default),
        ];
    }

    protected function getLinkPagesUsage(): array
    {
        $owner = ActiveWorkspace::get()->getOwnerUser();
        $default = $owner->hasPermission('admin');

        return [
            ...$this->getUsage(LinkPage::class),
            'options' =>
                (bool) ($owner->getRestrictionValue(
                    'link_pages.create',
                    'options',
                ) ?? $default),
        ];
    }

    protected function getUsage(string $resource): array
    {
        $owner = ActiveWorkspace::get()->getOwnerUser();

        $name = match ($resource::MODEL_TYPE) {
            'store' => 'stores',
            'biolink' => 'biolinks',
            default => (string) Str::of($resource::MODEL_TYPE)->snake()->plural(),
        };
        $relationName = Str::camel($name);
        $countName = $name . '_count';

        // Resolve count with fallback to alias relation if needed (stores <-> biolinks)
        $count = $owner->$countName;
        if (is_null($count)) {
            // Try alias count name for BC
            $aliasName = $name === 'stores' ? 'biolinks' : ($name === 'biolinks' ? 'stores' : null);
            $aliasCountName = $aliasName ? $aliasName . '_count' : null;
            $aliasRelation = $aliasName ? Str::camel($aliasName) : null;
            if ($aliasCountName && !is_null($owner->$aliasCountName)) {
                $count = $owner->$aliasCountName;
            } elseif (method_exists($owner, $relationName)) {
                $count = $owner->loadCount($relationName)->$countName;
                // If still null and alias exists, try alias relation
                if (is_null($count) && $aliasRelation && method_exists($owner, $aliasRelation)) {
                    $count = $owner->loadCount($aliasRelation)->$aliasCountName;
                }
            } elseif ($aliasRelation && method_exists($owner, $aliasRelation)) {
                $count = $owner->loadCount($aliasRelation)->$aliasCountName;
                // Also try to populate original countName for consistency
                if (is_null($count)) {
                    $count = 0;
                }
            } else {
                $count = 0;
            }
        }
        if (is_null($count)) {
            $count = 0;
        }

        $maxCount = $owner->getRestrictionValue("$name.create", 'count');
        // Fallback to alias permission for BC
        if (!is_int($maxCount)) {
            $aliasPermission = $name === 'stores' ? 'biolinks.create' : ($name === 'biolinks' ? 'stores.create' : null);
            if ($aliasPermission) {
                $aliasMax = $owner->getRestrictionValue($aliasPermission, 'count');
                if (is_int($aliasMax)) {
                    $maxCount = $aliasMax;
                }
            }
        }

        $store = Gate::inspect('store', $resource);

        return [
            /** @var int */
            'used' => $count,
            /** @var int|null */
            'total' => is_int($maxCount) ? $maxCount : null,
            'create' => $this->getPolicyCheckResult(
                $store,
                self::CREATE_ACTION,
            ),
            'delete' => $this->getPolicyCheckResult(
                Gate::inspect('destroy', $resource),
                self::DELETE_ACTION,
            ),
            'update' => $this->getPolicyCheckResult(
                Gate::inspect(
                    'update',
                    new $resource([
                        'workspace_id' => ActiveWorkspace::get()->id,
                    ]),
                ),
                self::UPDATE_ACTION,
            ),
        ];
    }

    protected function getPolicyCheckResult(
        Response $response,
        string $action,
    ): array {
        $owner = ActiveWorkspace::get()->getOwnerUser();

        if ($response->allowed() || $owner->hasPermission('admin')) {
            return ['allowed' => true];
        }

        if (
            $action === self::CREATE_ACTION &&
            $response->code() === PolicyFailReason::OVER_QUOTA
        ) {
            return [
                'allowed' => false,
                'reason' => PolicyFailReason::OVER_QUOTA,
            ];
        } elseif (
            $response->code() === PolicyFailReason::NO_WORKSPACE_PERMISSION
        ) {
            return [
                'allowed' => false,
                'reason' => PolicyFailReason::NO_WORKSPACE_PERMISSION,
            ];
        } else {
            return [
                'allowed' => false,
                'reason' => PolicyFailReason::NO_PERMISSION,
            ];
        }
    }
}
