<?php

use App\Storefront\ProductFileFormats;
use Common\Files\Actions\FileUploadValidator;

test('uploaded extension and MIME must both match when policy declares both', function (): void {
    $validator = new FileUploadValidator(accept: ['pdf', 'application/pdf']);

    expect($validator->validate(1024, 'pdf', 'application/pdf'))->toBeNull();
    expect($validator->validate(1024, 'pdf', 'image/png'))->not->toBeNull();
    expect($validator->validate(1024, 'png', 'application/pdf'))->not->toBeNull();
});

test('MIME-only policies still match MIME and reject unrelated types', function (): void {
    $validator = new FileUploadValidator(accept: ['image/*']);
    expect($validator->validate(1024, 'png', 'image/png'))->toBeNull();
    expect($validator->validate(1024, 'pdf', 'application/pdf'))->not->toBeNull();
});

test('supported product upload MIME aliases pass server validation', function (): void {
    $validator = new FileUploadValidator(accept: ProductFileFormats::uploadMimes());

    foreach ([
        ['zip', 'application/x-zip-compressed'],
        ['zip', 'application/x-zip'],
        ['mp3', 'audio/mp3'],
        ['m4a', 'audio/x-m4a'],
        ['wav', 'audio/wave'],
        ['wav', 'audio/vnd.wave'],
        ['epub', 'application/x-epub+zip'],
    ] as [$extension, $mime]) {
        expect($validator->validate(1024, $extension, $mime))->toBeNull();
    }

    expect($validator->validate(1024, 'zip', 'application/x-msdownload'))->not->toBeNull();
});

test('extension-only policies preserve extension matching', function (): void {
    $validator = new FileUploadValidator(accept: ['pdf']);
    expect($validator->validate(1024, 'pdf', 'application/pdf'))->toBeNull();
    expect($validator->validate(1024, 'exe', 'application/pdf'))->not->toBeNull();
});
