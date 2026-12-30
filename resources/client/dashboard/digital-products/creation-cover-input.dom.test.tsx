/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {expect, test, vi} from 'vitest';
import {CreationCoverInput} from './creation-cover-input';

vi.mock('@common/uploads/components/cropped-image-selector', () => ({
  CroppedCover: ({
    label,
    descriptionId,
    className,
    aspect,
    uploadType,
    onChange,
    showHint,
    placeholderVariant,
  }: {
    label: string;
    descriptionId: string;
    className: string;
    aspect: number;
    uploadType: string;
    onChange: (url: string, entry?: {id: number}) => void;
    showHint: boolean;
    placeholderVariant: string;
  }) => (
    <button
      aria-label={label}
      aria-describedby={descriptionId}
      className={className}
      data-aspect={aspect}
      data-upload-type={uploadType}
      data-hint={String(showHint)}
      data-placeholder={placeholderVariant}
      onClick={() => onChange('/cover.webp', {id: 42})}
    />
  ),
}));

test.each(['Cover image', 'Book cover', 'Cover artwork'])(
  '%s uses the same compact picker, limits and existing upload callback',
  async label => {
    const onChange = vi.fn();
    render(<CreationCoverInput label={label} value="" onChange={onChange} />);
    const picker = screen.getByRole('button', {name: label});
    expect(picker.className).toContain('[&:is(button)]:h-28');
    expect(picker.dataset.aspect).toBe(String(16 / 9));
    expect(picker.dataset.uploadType).toBe('linkImages');
    expect(picker.dataset.hint).toBe('false');
    expect(picker.dataset.placeholder).toBe('text');
    const hint = document.getElementById(
      picker.getAttribute('aria-describedby')!,
    );
    expect(hint?.textContent).toContain('16:9');
    expect(hint?.textContent).toContain('after crop');
    await userEvent.click(picker);
    expect(onChange).toHaveBeenCalledWith('/cover.webp', {id: 42});
  },
);
