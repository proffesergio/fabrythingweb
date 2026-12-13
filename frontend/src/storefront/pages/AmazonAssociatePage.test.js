import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AmazonAssociatePage, { AMAZON_ASSOCIATE_TAG } from './AmazonAssociatePage';

const mockCallApi = jest.fn();

jest.mock('../../hooks/APIHandler', () => () => ({ callApi: mockCallApi }));

const CIDER = {
  id: 1,
  asin: 'B0HF7D3XN5',
  slug: 'cider-fleece-pajama-set',
  title: "CIDER Women's 2 Piece Fleece Pajama Set",
  brand: 'CIDER',
  description: 'A two-piece fleece pajama set.',
  bullets: ['Lightweight fleece fabric', 'Contrast red piping accents', 'Relaxed lounge fit'],
  specs: { 'Fabric type': '100% Polyester' },
  category: 'Clothing, Shoes & Jewelry › Women › Sets',
  image: 'https://api.example.com/api/media/cider/',
  gallery: [],
  price: '39.99',
  rating: '4.20',
  review_count: 28,
  detail_path: '/amazon/cider-fleece-pajama-set',
  affiliate_url: 'https://www.amazon.com/dp/B0HF7D3XN5/?tag=fabrything-20',
};

function renderPage() {
  return render(
    <MemoryRouter>
      <AmazonAssociatePage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockCallApi.mockReset();
  mockCallApi.mockResolvedValue({ data: { data: [CIDER] } });
});

test('uses the Fabrything associate tag', () => {
  expect(AMAZON_ASSOCIATE_TAG).toBe('fabrything-20');
});

test('renders the API pick with its real image, price and bullets', async () => {
  renderPage();

  expect(await screen.findByText(CIDER.title)).toBeInTheDocument();
  expect(screen.getByRole('img', { name: CIDER.title })).toHaveAttribute('src', CIDER.image);
  expect(screen.getByText('$39.99')).toBeInTheDocument();
  expect(screen.getByText('Lightweight fleece fabric')).toBeInTheDocument();
  expect(mockCallApi).toHaveBeenCalledWith(expect.objectContaining({ url: 'store/amazon-picks/' }));
});

test('links each card to its local detail page and the tagged Amazon listing', async () => {
  renderPage();

  const details = await screen.findAllByRole('link', { name: /details/i });
  expect(details[0]).toHaveAttribute('href', '/amazon/cider-fleece-pajama-set');

  const outbound = screen.getByRole('link', { name: /check price on amazon/i });
  expect(outbound).toHaveAttribute('href', CIDER.affiliate_url);
  expect(outbound).toHaveAttribute('target', '_blank');
  expect(outbound.getAttribute('rel')).toContain('sponsored');
  expect(outbound.getAttribute('rel')).toContain('noopener');
  expect(outbound.getAttribute('href')).toContain('tag=fabrything-20');
});

test('keeps the affiliate disclosure subtle instead of a hero badge', async () => {
  renderPage();

  expect(await screen.findByText(/As an Amazon Associate, Fabrything earns/i)).toBeInTheDocument();
  expect(screen.queryByText(/Amazon Associate picks/i)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /affiliate disclosure/i }))
    .toHaveAttribute('href', '/disclosure');
});

test('shows a retry state when the shelf cannot load', async () => {
  mockCallApi.mockResolvedValue(null);
  renderPage();

  expect(await screen.findByText(/shelf could not load/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
});
