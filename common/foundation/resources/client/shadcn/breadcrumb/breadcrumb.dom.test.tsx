/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {Breadcrumb} from './breadcrumb';

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}

function Trail() {
  return (
    <MemoryRouter>
      <Breadcrumb.Root>
        <Breadcrumb.Item>
          <Breadcrumb.Link to="/folders">Folders</Breadcrumb.Link>
        </Breadcrumb.Item>
        <Breadcrumb.Separator />
        <Breadcrumb.Item>
          <Breadcrumb.Link to="/folders/1">Projects</Breadcrumb.Link>
        </Breadcrumb.Item>
        <Breadcrumb.Separator />
        <Breadcrumb.Item>
          <Breadcrumb.Page>Links</Breadcrumb.Page>
        </Breadcrumb.Item>
      </Breadcrumb.Root>
    </MemoryRouter>
  );
}

test('collapses whole ancestors and restores the trail when space returns', async () => {
  const user = userEvent.setup();
  const {rerender} = render(<Trail />);
  const list = screen.getByRole('list');
  let width = 120;
  Object.defineProperty(list, 'clientWidth', {get: () => width});
  for (const item of list.children) {
    const rect = new DOMRect(0, 0, 40, 24);
    vi.spyOn(item, 'getClientRects').mockReturnValue([rect] as unknown as DOMRectList);
    vi.spyOn(item, 'getBoundingClientRect').mockReturnValue(rect);
  }
  rerender(<Trail />);
  expect(list.children).toHaveLength(2);
  expect(list.querySelector('[aria-current="page"]')?.textContent).toBe('Links');
  expect(list.querySelector('[data-slot="breadcrumb-separator"]')).toBeNull();
  await user.click(screen.getByRole('button', {name: 'More breadcrumbs'}));
  expect(await screen.findByRole('menuitem', {name: 'Folders'})).toHaveProperty('pathname', '/folders');
  expect(screen.getByRole('menuitem', {name: 'Projects'})).toHaveProperty('pathname', '/folders/1');
  await user.keyboard('{Escape}');
  width = 500;
  rerender(<Trail />);
  expect(list.children).toHaveLength(5);
  expect(screen.queryByRole('button', {name: 'More breadcrumbs'})).toBeNull();
});
