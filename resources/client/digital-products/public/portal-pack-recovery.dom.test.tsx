/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {MemoryRouter, Route, Routes} from 'react-router';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import {Component as AudioPlayer} from './portal-audio-player-page';
import {Component as DownloadDetail} from './portal-download-detail-page';

const {get, requestUrl, download, resend, copy} = vi.hoisted(() => ({
  get: vi.fn(),
  requestUrl: vi.fn(),
  download: vi.fn(),
  resend: vi.fn(),
  copy: vi.fn(),
}));
vi.mock('copy-to-clipboard', () => ({default: copy}));
vi.mock('@common/http/query-client', () => ({apiClient: {get}}));
vi.mock('./portal-pack-actions', () => ({
  requestPackDownloadUrl: requestUrl,
  downloadPackFile: download,
  resendPackReceipt: resend,
}));
vi.mock('./my-portal-shell', () => ({
  MyPortalShell: ({children}: {children: React.ReactNode}) => <>{children}</>,
}));

const tracks = ['Intro.mp3', 'Practice.mp3'].map((name, i) => ({
  id: i + 1,
  name,
  available: true,
  remaining_downloads: 2,
  expires_at: null,
}));
const pack = {id: '1', product_title: 'Practice pack', downloads: tracks};

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

test('retry loads file metadata without issuing a protected download', async () => {
  get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    data: {orders: [{...pack, product_type: 'digital'}]},
  });
  render(
    <MemoryRouter initialEntries={['/downloads/1']}>
      <Routes>
        <Route path="/downloads/:orderId" element={<DownloadDetail />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByText('Unable to load this download.');
  fireEvent.click(screen.getByRole('button', {name: 'Try again'}));
  await screen.findByText('Intro.mp3');
  expect(get).toHaveBeenCalledTimes(2);
  expect(requestUrl).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
});

test('download details prioritize available files and keep full reference, limits and receipt actions', async () => {
  const id = '11111111-2222-4333-8444-555555abcdef';
  const order = {
    ...pack,
    id,
    product_type: 'download',
    product_cover: '/cover.jpg',
    downloads: [
      ...tracks,
      {
        id: 3,
        name: 'Unavailable.pdf',
        available: false,
        remaining_downloads: 0,
        expires_at: null,
      },
    ],
  };
  get.mockResolvedValue({data: {orders: [order]}});
  download.mockResolvedValue(undefined);
  resend.mockResolvedValue(undefined);
  copy.mockReturnValue(true);
  const previousUrl = window.location.href;
  const path = `/account/purchases/downloads/${id}`;
  window.history.replaceState({}, '', path);
  try {
    render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/account/purchases/downloads/:orderId"
            element={<DownloadDetail />}
          />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByRole('heading', {name: 'Practice pack'});
    expect(get).toHaveBeenCalledWith(
      '/api/v1/account/purchases/library',
      expect.anything(),
    );
    expect(
      screen.getByRole('link', {name: 'Downloads'}).getAttribute('href'),
    ).toBe('/account/purchases?section=downloads');
    expect(screen.getByRole('heading', {name: 'Your files'})).toBeTruthy();
    expect(screen.getByText('2 files')).toBeTruthy();
    expect(screen.queryByText('Unavailable.pdf')).toBeNull();
    expect(screen.getAllByText('2 left')).toHaveLength(2);
    expect(screen.getByText('4')).toBeTruthy();
    const copyButton = screen.getByRole('button', {
      name: 'Copy order reference',
    });
    expect(copyButton.textContent).toBe('#55abcdef');
    expect(copyButton.getAttribute('title')).toBe(id);
    fireEvent.click(copyButton);
    expect(copy).toHaveBeenCalledWith(id);
    await screen.findByText('Copied to clipboard');
    fireEvent.click(screen.getByRole('button', {name: 'Download Intro.mp3'}));
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(order, tracks[0]),
    );
    fireEvent.click(screen.getByRole('button', {name: 'Download all'}));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(3));
    expect(download).toHaveBeenLastCalledWith(order, tracks[1]);
    fireEvent.click(screen.getByRole('button', {name: 'Resend receipt'}));
    await waitFor(() => expect(resend).toHaveBeenCalledWith(order));
  } finally {
    window.history.replaceState({}, '', previousUrl);
  }
});

test('selects the current audio track and avoids another download after failed playback', async () => {
  get.mockResolvedValue({data: {orders: [{...pack, product_type: 'audio'}]}});
  requestUrl.mockResolvedValue('/audio/test.mp3');
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(
    new Error('offline'),
  );
  render(
    <MemoryRouter initialEntries={['/audio/1']}>
      <Routes>
        <Route path="/audio/:orderId" element={<AudioPlayer />} />
      </Routes>
    </MemoryRouter>,
  );
  const next = await screen.findByRole('button', {
    name: /^(?!Download).*Practice[.]mp3$/,
  });
  fireEvent.click(next);
  expect(next.getAttribute('aria-current')).toBe('true');
  fireEvent.click(screen.getByRole('button', {name: 'Play'}));
  await screen.findByText('Playback failed. Try again or download the track.');
  expect(requestUrl).toHaveBeenCalledTimes(1);
  expect(download).not.toHaveBeenCalled();
  await waitFor(() =>
    expect(
      screen.getByRole('button', {name: 'Play'}).hasAttribute('disabled'),
    ).toBe(false),
  );
});
