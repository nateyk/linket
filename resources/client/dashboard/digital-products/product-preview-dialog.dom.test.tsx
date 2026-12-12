/**
 * @vitest-environment jsdom
 */
import {useState} from 'react';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, test} from 'vitest';
import {Button} from '@shadcn/button/button';
import {ProductPreviewDialog} from './product-preview-dialog';
import {previewDescriptionText} from './product-preview';

function PreviewHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Preview</Button>
      <ProductPreviewDialog open={open} onOpenChange={setOpen}>
        <p>Sample buyer-facing information</p>
      </ProductPreviewDialog>
    </>
  );
}

describe('on-demand Product preview dialog', () => {
  test('decodes entities and separates pasted rich-text blocks without rendering markup', () => {
    expect(previewDescriptionText('<p>Live preview &amp; safe area</p><p>Pending</p><p>File upload</p>')).toBe('Live preview & safe area Pending File upload');
    expect(previewDescriptionText('<p>&lt;b&gt;literal&lt;/b&gt;</p><script>ignored()</script><p>Next<br>line</p>')).toBe('<b>literal</b> Next line');
  });
  test('does not display buyer content until Preview opens', async () => {
    const user = userEvent.setup();
    render(<PreviewHarness />);
    expect(screen.queryByText('Sample buyer-facing information')).toBeNull();
    await user.click(screen.getByRole('button', {name: 'Preview'}));
    expect(screen.getByRole('dialog', {name: 'Customer preview'})).not.toBeNull();
    expect(screen.getByText('Sample buyer-facing information')).not.toBeNull();
    expect(screen.getByText(/Buying and downloading are unavailable/)).not.toBeNull();
  });

  test('Escape closes the dialog and returns focus to Preview', async () => {
    const user = userEvent.setup();
    render(<PreviewHarness />);
    const openButton = screen.getByRole('button', {name: 'Preview'});
    await user.click(openButton);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', {name: 'Customer preview'})).toBeNull();
    expect(document.activeElement).toBe(openButton);
  });
});
