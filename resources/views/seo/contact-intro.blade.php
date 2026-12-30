<div class="flex min-h-screen flex-col bg-muted" data-contact-preview>
    <div class="h-16 shrink-0 border-b border-border bg-background" aria-hidden="true"></div>
    <main class="flex w-full flex-auto items-start justify-center p-6 md:p-10">
        <div class="flex w-full max-w-155 flex-col gap-6 overflow-hidden rounded-card bg-card py-6 text-sm text-card-foreground ring-1 ring-foreground/10">
            <div class="grid gap-1 px-6">
                <h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">{{ __('Contact us') }}</h1>
                <p class="text-sm text-muted-foreground">{{ __("Please use the form below to send us a message and we'll get back to you as soon as possible.") }}</p>
            </div>
            <noscript class="px-6">{{ __('JavaScript is required to send a message.') }}</noscript>
        </div>
    </main>
</div>
