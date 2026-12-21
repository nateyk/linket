<?php

namespace App\Links\Controllers;

use App\Biolinks\Models\Biolink;
use App\Folders\Models\Folder;
use App\Links\Actions\StorefrontPasswordAccess;
use App\Links\Models\Link;
use App\QrCodes\Models\QrCode;
use App\Stores\Models\Store;
use Common\API\ExcludeRoutesFromPublicDocs;
use Common\Auth\Validators\PasswordIsValid;
use Dedoc\Scramble\Attributes\Parameter;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

/**
 * @tags Links
 */
#[ExcludeRoutesFromPublicDocs]
class LinkPasswordController extends Controller
{
    /**
     * Validate link password.
     *
     * Check if given password for link is valid.
     *
     * @operationId validateLinkPassword
     */
    #[Parameter('body', 'password', type: 'string', required: true)]
    public function __invoke(Request $request)
    {
        $data = $request->validate([
            'linkeableType' => 'required|string|in:link,biolink,store,folder,qrCode',
            'linkeableId' => 'required|int',
        ]);

        $namespace = match ($data['linkeableType']) {
            Link::MODEL_TYPE => Link::class,
            Biolink::MODEL_TYPE => Biolink::class,
            Store::MODEL_TYPE => Store::class,
            Folder::MODEL_TYPE => Folder::class,
            QrCode::MODEL_TYPE => QrCode::class,
        };
        $model = $namespace::find($data['linkeableId']);
        abort_unless($model?->password, 404);

        $request->validate([
            'password' => ['required', new PasswordIsValid($model->password)],
        ]);

        if ($model instanceof Biolink || $model instanceof Store) {
            app(StorefrontPasswordAccess::class)->remember($model);
        }

        return response()->json(['matches' => true]);
    }
}
