/** @vitest-environment jsdom */
import {render, screen} from '@testing-library/react';
import {beforeEach, describe, expect, it, vi, type Mock} from 'vitest';
import {apiClient, queryClient} from '@common/http/query-client';
import {ServicesSection} from './services-section';

vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {apiClient: {get: vi.fn()}, queryClient: new QueryClient()};
});

beforeEach(() => {
  queryClient.clear();
  vi.mocked(apiClient.get).mockReset();
});

const biolink = {
  id: 2,
  back_half: 'natee',
  short_url: 'https://nate.test',
  public_service_count: 1,
} as never;

const services = [
  {
    id: 1,
    slug: 'brand-identity',
    title: 'Brand identity sprint',
    category: 'Design',
    short_description: 'A complete identity for your business.',
    skills: [],
    cover: {url: 'https://cdn.test/cover.jpg'},
    packages_count: 1,
    starting_price_cents: 29900,
    currency: 'ETB',
    public_url: 'https://nate.test/services/brand-identity',
  },
];

describe('services section', () => {
  it('shares an in-flight catalog request and removes both skeletons on success', async () => {
    let resolveResponse!: (value: {data: {data: typeof services}}) => void;
    (apiClient.get as Mock).mockReturnValue(
      new Promise(resolve => { resolveResponse = resolve; }),
    );
    const {container} = render(
      <>
        <ServicesSection biolink={biolink} appearance={null} />
        <ServicesSection biolink={biolink} appearance={null} />
      </>,
    );
    expect(container.querySelectorAll('[data-slot="storefront-card-skeleton"]')).toHaveLength(2);
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    resolveResponse({data: {data: services}});
    expect(await screen.findAllByText('Brand identity sprint')).toHaveLength(2);
    expect(container.querySelector('[data-slot="storefront-card-skeleton"]')).toBeNull();
  });

  it('reuses a fresh mobile service list on remount but preview keeps a fresh request', async () => {
    (apiClient.get as Mock).mockResolvedValue({data: {data: services}});
    const first = render(<ServicesSection biolink={biolink} appearance={null} reuseCatalog />);
    expect(await screen.findByText('Brand identity sprint')).toBeTruthy();
    first.unmount();
    const second = render(<ServicesSection biolink={biolink} appearance={null} reuseCatalog />);
    expect(await screen.findByText('Brand identity sprint')).toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    second.unmount();
    render(<ServicesSection biolink={biolink} appearance={null} />);
    expect(await screen.findByText('Brand identity sprint')).toBeTruthy();
    expect(apiClient.get).toHaveBeenCalledTimes(2);
  });

  it('renders the cards once the list arrives', async () => {
    (apiClient.get as Mock).mockResolvedValue({data: {data: services}});

    render(<ServicesSection biolink={biolink} appearance={null} />);

    expect(await screen.findByText('Brand identity sprint')).toBeTruthy();
    expect(screen.getByText('Starting at')).toBeTruthy();
    expect(screen.getByRole('link', {name: 'View service: Brand identity sprint'})).toBeTruthy();
    expect(screen.queryByText('1 package')).toBeNull();
  });

  it('reports a failed load instead of claiming there are no services', async () => {
    (apiClient.get as Mock).mockRejectedValue(new Error('network down'));

    render(<ServicesSection biolink={biolink} appearance={null} />);

    expect(await screen.findByText("Couldn't load services")).toBeTruthy();
    expect(screen.queryByText('No services yet')).toBeNull();
  });

  it('shows the empty state when the creator has none', async () => {
    (apiClient.get as Mock).mockResolvedValue({data: {data: []}});

    render(<ServicesSection biolink={biolink} appearance={null} />);

    expect(await screen.findByText('No services yet')).toBeTruthy();
    expect(screen.queryByText("Couldn't load services")).toBeNull();
  });
});