<?php

namespace Common\Core\Install;

use Common\Pages\CustomPage;

class CreateDefaultCustomPages
{
    public function execute(): void
    {
        $hadPages = CustomPage::withTrashed()->exists();

        $this->ensurePolicyPage(
            'privacy-policy',
            'Privacy Policy',
            'Example Privacy Policy',
            'privacy-policy.html',
        );
        $this->ensurePolicyPage(
            'terms-of-service',
            'Terms of Service',
            'Example Terms of Service',
            'terms-of-service.html',
        );

        if (
            !$hadPages &&
            !CustomPage::withTrashed()->where('slug', 'about-us')->exists()
        ) {
            CustomPage::create([
                'title' => 'Example About Us',
                'slug' => 'about-us',
                'body' => file_get_contents(
                    app('path.common') . '/resources/defaults/lorem.html',
                ),
                'type' => 'default',
            ]);
        }
    }

    private function ensurePolicyPage(
        string $slug,
        string $title,
        string $exampleTitle,
        string $fileName,
    ): void {
        $body = $this->replacePlaceholders(
            file_get_contents(
                app('path.common') . '/resources/defaults/' . $fileName,
            ),
        );
        $page = CustomPage::withTrashed()->where('slug', $slug)->first();

        if (!$page) {
            CustomPage::create([
                'title' => $title,
                'slug' => $slug,
                'body' => $body,
                'type' => 'default',
                'workspace_id' => 0,
            ]);
            return;
        }

        if ($page->trashed()) {
            $page->restore();
        }

        if (
            $page->type === 'default' &&
            ($page->title === $exampleTitle ||
                str_contains($page->body, '[Website Name]'))
        ) {
            $page->fill([
                'title' => $title,
                'body' => $body,
            ])->save();
        }
    }

    protected function replacePlaceholders(string $text): string
    {
        return str_replace(
            [
                '[Website Name]',
                '[Website URL]',
                '[Contact Email]',
                '[Your Country/State]',
            ],
            [
                config('app.name'),
                url('/'),
                'support@link.et',
                'Ethiopia',
            ],
            $text,
        );
    }
}
