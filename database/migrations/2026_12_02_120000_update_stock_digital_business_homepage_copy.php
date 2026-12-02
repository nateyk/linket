<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const TEXT_FIELDS = ['title', 'description', 'badge', 'label', 'question', 'answer'];

    private const JSON_FLAGS = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;

    private const COPY = [
        'hero-split-with-screenshot' => [
            'Sell digital products in Ethiopia' => 'Build a storefront for your digital business',
            'Create your storefront for ebooks, digital downloads, courses and services. Share your link and manage your creator business without coding.' => 'Sell digital products, teach online courses, and offer services from your own storefront. Set up your shop without code and share it wherever your customers are.',
            'Made for creators in Ethiopia' => 'Built for Ethiopia',
            'Create your free storefront' => 'Create your storefront',
            'Create your storefront. Sell what you make.' => 'Build a storefront for your digital business',
            'Give your ebooks, digital downloads, courses, and services one home. Share your link and manage your creator business without coding.' => 'Sell digital products, teach online courses, and offer services from your own storefront. Set up your shop without code and share it wherever your customers are.',
        ],
        'features-grid' => [
            'Three simple steps to bring your digital work online and reach your next customer.' => 'Start with one offer and give people a place to buy it or ask about your services.',
            'Create your storefront' => 'Publish your first offer',
            'Set up your page, add your products, and make it yours.' => 'Set up your storefront and add a product, course, or service.',
            'Share your link' => 'Bring customers to your store',
            'Let people discover your products from social media, Telegram, or anywhere.' => 'Share your storefront on social media, in Telegram, or with customers directly.',
            'Eligible buyers check out with Chapa. Follow confirmed sales and orders in one place.' => 'Track orders in your dashboard. Buyers can pay for eligible digital products through Chapa.',
            'Sell more than just downloads' => 'What you can sell and offer',
            'Ebooks, digital downloads, courses, and creative services—all from your own storefront.' => 'Start with something you already make or know how to do.',
            'What you can sell' => 'Products and services',
            'Publish useful guides and digital reading materials.' => 'Publish an original recipe ebook, revision guide, or workbook.',
            'Offer templates, files, and creative resources.' => 'Sell useful files such as budget templates, design assets, or sewing patterns.',
            'Courses and learning' => 'Online courses',
            'Share your knowledge with course content and lessons.' => 'Turn your expertise into lessons customers can follow online.',
            'Creator services' => 'Services',
            'Let customers discover your skills and request your services.' => 'List tutoring, photography, consulting, or other services and receive inquiries.',
            'Everything you need to create and grow' => 'Run your storefront from one dashboard',
            'Your storefront is the beginning. Keep the everyday tools for running your creator business together.' => 'Update your offers, track sales, and see how visitors engage with your storefront.',
            'Creator business tools' => 'Business tools',
            'Design your profile, organize links, and showcase your work.' => 'Customize your profile and decide how customers discover your offers.',
            'Short links and QR codes' => 'Storefront sharing',
            'Share products and content across online and offline channels.' => 'Use shareable links and QR codes to bring people to your storefront and products.',
        ],
        'feature-with-screenshot' => [
            'Not just a bio page. Your own corner of the internet.' => 'Give your business a home online',
            'Build a storefront that reflects your brand, looks great on mobile, and gives your audience one place to explore your products and connect with you.' => 'Show customers who you are, what you offer, and how to get in touch from a storefront you can make your own.',
            'A storefront that\'s yours' => 'Your storefront',
            'Keep your products alongside your profile and links instead of sending buyers away.' => 'Display products, courses, services, and your profile together.',
        ],
        'pricing' => [
            'Compare Free and Pro features, publishing limits, and current subscription prices. Eligible paid digital products use Chapa checkout.' => 'Compare Free and Pro features, publishing limits, and current subscription prices.',
        ],
        'faq' => [
            'A few useful details about selling with Linket.' => 'Learn what you can offer, how payments work, and how to start.',
            'What can I sell on Linket?' => 'What can I sell or offer on Linket?',
            'Publish eligible ebooks, guides, templates, courses, digital downloads, and creator services from your storefront.' => 'Sell eligible digital products such as ebooks, templates, downloads, and courses. List services separately so customers can send you an inquiry.',
            'Yes. The Free plan lets you begin publishing. Current product and storefront limits are shown in the pricing comparison.' => 'Yes. You can start with the Free plan and no upfront subscription fee. Check the pricing page for current limits and fees.',
        ],
        'cta-simple-centered' => [
            'Make something worth sharing. We\'ll help you sell it.' => 'Open your storefront',
            'Give your next customer one simple place to find everything you create.' => 'Start with a product, a course, or a service you already know how to deliver.',
        ],
    ];

    public function up(): void
    {
        $updated = DB::transaction(function (): bool {
            $setting = DB::table('settings')->where('name', 'landingPage')->lockForUpdate();
            $value = $setting->value('value');
            $page = is_string($value) ? json_decode($value) : null;

            if (! is_array($page->sections ?? null)) {
                return false;
            }

            $original = json_encode($page, self::JSON_FLAGS);
            foreach ($page->sections as $section) {
                $this->updateSection($section);
            }
            $updated = json_encode($page, self::JSON_FLAGS);

            if ($updated === $original) {
                return false;
            }

            $setting->update(['value' => $updated]);

            return true;
        });

        if ($updated) {
            Cache::forget('settings.public');
        }
    }

    private function updateSection(mixed $section): void
    {
        $name = $section->name ?? null;
        $copy = is_string($name) ? self::COPY[$name] ?? null : null;

        if ($copy === null) {
            return;
        }

        $this->replaceText($section, $copy);
        foreach (['buttons', 'features', 'questions'] as $group) {
            foreach ((array) ($section->{$group} ?? []) as $item) {
                if ($item instanceof stdClass) {
                    $this->replaceText($item, $copy);
                }
            }
        }
    }

    /** @param array<string, string> $copy */
    private function replaceText(stdClass $item, array $copy): void
    {
        foreach (self::TEXT_FIELDS as $key) {
            $value = $item->{$key} ?? null;
            if (is_string($value) && isset($copy[$value])) {
                $item->{$key} = $copy[$value];
            }
        }
    }

    public function down(): void
    {
        // Restoring old text could overwrite later edits in the homepage editor.
    }
};
