<?php namespace App\HelpCenter\Controllers;

use App\HelpCenter\Actions\HcLandingPageLoader;
use App\Core\Seo\HelpCenterMetadata;
use Common\Core\BaseController;

class HcLandingPageController extends BaseController
{
    public function __invoke()
    {
        $data = (new HcLandingPageLoader())->loadData(
            HcLandingPageLoader::landingOptions(),
        );

        $seoTags = app(HelpCenterMetadata::class)->landing();
        if ($seoTags !== null) {
            $data['seoTags'] = $seoTags;
        }

        return $this->renderClientOrApi([
            'data' => $data,
            'pageName' => 'hc-landing-page',
        ]);
    }
}
