import fs from 'node:fs';
import path from 'node:path';
import {describe, expect, test} from 'vitest';
import {
  aspectFitCropSize,
  coverZoomForCrop,
  cropZoomPercent,
} from '@shadcn/image-crop/image-crop';

describe('crop window math', () => {
  test('aspectFitCropSize fills the inset stage for landscape ratios', () => {
    // 4px inset on each side → 732×452 available inside 740×460
    expect(aspectFitCropSize(740, 460, 16 / 9)).toEqual({
      width: 732,
      height: 732 / (16 / 9),
    });
  });
  test('aspectFitCropSize fits height when the ratio is taller than the stage', () => {
    expect(aspectFitCropSize(740, 200, 16 / 9)).toEqual({
      width: 192 * (16 / 9),
      height: 192,
    });
  });
  test('aspectFitCropSize can skip the inset when callers pass 0', () => {
    expect(aspectFitCropSize(740, 460, 16 / 9, 0)).toEqual({
      width: 740,
      height: 740 / (16 / 9),
    });
  });
  test('coverZoomForCrop pre-zooms both portrait and ultra-wide media to fill the crop box', () => {
    const portraitZoom = coverZoomForCrop(900, 1600, 740, 460, 740, 460);
    expect(portraitZoom).toBeGreaterThan(1);
    expect(portraitZoom).toBeLessThanOrEqual(3);

    const ultraWideZoom = coverZoomForCrop(2400, 600, 740, 250, 732, 244);
    expect(ultraWideZoom).toBeGreaterThan(1);
    expect(ultraWideZoom).toBeLessThanOrEqual(3);
  });
  test('coverZoomForCrop stays at 1 for landscape media', () => {
    expect(coverZoomForCrop(1600, 900, 740, 460, 740)).toBe(1);
  });
  test('coverZoomForCrop guards empty inputs', () => {
    expect(coverZoomForCrop(0, 0, 0, 0, 0)).toBe(1);
  });
});

describe('reusable image crop composer', () => {
  test('exposes aspect-aware crop primitives matching kibo sample', () => {
    const candidatePaths = [
      'common/foundation/resources/client/shadcn/image-crop/image-crop.tsx',
      'common/foundation/resources/client/ui/image-crop/image-crop.tsx',
    ];
    const existing = candidatePaths.find(p => fs.existsSync(path.resolve(p)));
    expect(existing, 'image-crop component file should exist').toBeDefined();
    const source = fs.readFileSync(path.resolve(existing!), 'utf8');
    expect(source).toContain('ImageCrop');
    expect(source).toContain('ImageCropContent');
    expect(source).toContain('ImageCropApply');
    expect(source).toContain('ImageCropReset');
    expect(source).toContain('aspect');
    expect(source).toContain('onCrop');
    expect(source).toContain('react-easy-crop');
    expect(source).toContain('getCroppedImage');
    expect(source).toContain('encodeCanvasToImageFile');
  });

  test('supports avatar, course cover and product card ratios', () => {
    const source = fs.readFileSync(
      path.resolve(
        'common/foundation/resources/client/shadcn/image-crop/image-crop.tsx',
      ),
      'utf8',
    );
    // default aspect 1 and ability to pass any number (checked via aspect prop)
    expect(source).toMatch(/aspect\s*\??\s*:\s*number/);
    expect(source).toContain('aspect = 1,');
    // pan-the-image engine with a locked aspect window
    expect(source).toContain('<Cropper');
    expect(source).toContain('onCropComplete');
    expect(source).toContain('lockedAspect');
    expect(source).toContain('Number.isFinite(aspect)');
    // aspect is fixed by the caller: no switch UI, no free-form path
    expect(source).not.toContain('CROP_ASPECT_OPTIONS');
    expect(source).not.toContain('ImageCropAspectSelect');
    expect(source).not.toContain('setAspect');
  });

  test('uses viewport-safe sizing with a single selector dialog tree', () => {
    const cropSource = fs.readFileSync(
      path.resolve(
        'common/foundation/resources/client/shadcn/image-crop/image-crop.tsx',
      ),
      'utf8',
    );
    const selectorSource = fs.readFileSync(
      path.resolve(
        'common/foundation/resources/client/uploads/components/cropped-image-selector.tsx',
      ),
      'utf8',
    );

    // Stage height follows the crop aspect and width shrinks with maxHeight * aspect
    expect(cropSource).toContain('cropStageBoxStyle');
    expect(cropSource).toContain('aspectRatio');
    expect(cropSource).toContain('image-crop-stage');
    expect(cropSource).not.toContain('h-[min(36dvh,360px)]');
    expect(cropSource).not.toContain('sm:h-[min(44dvh,440px)]');
    expect(cropSource).toContain('cropDialogWidthClass');
    expect(fs.readFileSync(path.resolve('common/foundation/resources/client/shadcn/image-crop/crop-dialog-width.ts'), 'utf8')).toContain('sm:max-w-2xl');
    expect(selectorSource).toContain('cropDialogWidthClass');
    expect(cropSource).not.toContain('sm:h-[460px]');
    expect(cropSource).not.toContain('min-h-[320px]');
    // fixed window, no scroll: the image pans under it to reach any region
    expect(cropSource).toContain('overflow-hidden');
    expect(cropSource).not.toContain('overflow-auto');
    // window measured from the stage, portrait media opens pre-zoomed to cover
    expect(cropSource).toContain('ResizeObserver');
    expect(cropSource).toContain('cropSize={cropSize}');
    expect(cropSource).toContain('onMediaLoaded');
    expect(cropSource).toContain('coverZoomForCrop');
    expect(cropSource).toContain('aspectFitCropSize');
    expect(cropSource).toContain('minZoom={minZoom}');
    expect(cropSource).toContain('showGrid');
    // observer re-attaches when the stage mounts (imageUrl), never stuck on null ref
    expect(cropSource).toContain('stageSizeRef');
    expect(cropSource).toContain('}, [imageUrl]);');
    // Tight stack: stage → zoom; footer stays outside in the dialog
    expect(cropSource).toContain('flex min-h-0 w-full flex-col gap-2');
    expect(cropSource).toContain('aria-describedby={cropInstructionsId}');
    expect(cropSource).toContain('focus-visible:outline-2');
    expect(cropSource).toContain('setCrop(previous =>');
    // shared zoom controls with noticeable zoom-in / zoom-out buttons & themed slider
    expect(cropSource).toContain('ImageCropZoomControls');
    expect(cropSource).toContain('ZoomOutIcon');
    expect(cropSource).toContain('ZoomInIcon');
    expect(cropSource).toContain('<Slider');
    expect(cropSource).toContain('size-5 border-[3px]');
    expect(cropSource).toContain('bg-primary');
    expect(cropSource).toContain('Math.min(maxZoom');
    // ratio always locked to the caller aspect, remount is keyed to the
    // measured window so the engine starts from final values
    expect(cropSource).toContain('lockedAspect');
    expect(cropSource).toContain('Number.isFinite(aspect)');
    expect(cropSource).toContain('cropperKey');
    expect(cropSource).not.toContain("'free'");
    expect(selectorSource.match(/<Dialog\.Root/g)).toHaveLength(1);
    expect(selectorSource).toContain('Dialog.Footer className=');
    expect(selectorSource).toContain('flex-row flex-wrap items-center');
    expect(selectorSource).not.toContain('flex items-center justify-end');
  });
});

describe('crop stage box style', () => {
  test('gives covers and avatars spacious stage dimensions without empty side gutters', async () => {
    const {cropStageBoxStyle} = await import('@shadcn/image-crop/image-crop');
    const cover = cropStageBoxStyle(3);
    expect(cover.aspectRatio).toBe('3');
    expect(String(cover.maxHeight)).toContain('240px');
    expect(String(cover.width)).toContain('min(100%');

    const avatar = cropStageBoxStyle(1);
    expect(avatar.aspectRatio).toBe('1');
    expect(avatar.maxWidth).toBe('100%');
    expect(String(avatar.maxHeight)).toContain('384px');
    expect(String(avatar.width)).toContain('min(100%');
  });
});

describe('zoom slider isolation', () => {
  test('Zoom slider clears HookForm field context so it never binds the image URL', () => {
    const cropSource = fs.readFileSync(
      path.resolve(
        'common/foundation/resources/client/shadcn/image-crop/image-crop.tsx',
      ),
      'utf8',
    );
    expect(cropSource).toContain('HookForm.FieldContext.Provider');
    expect(cropSource).toContain('value={undefined}');
    expect(cropSource).toContain('Number.isFinite(zoom)');
  });
});

test('the fitted crop reads 100% even for portrait photos in a wide cover', () => {
  expect(cropZoomPercent(2.06, 2.06)).toBe(100);
  expect(cropZoomPercent(3, 2)).toBe(150);
});
