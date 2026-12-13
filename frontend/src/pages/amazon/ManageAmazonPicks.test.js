import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ManageAmazonPicks from './ManageAmazonPicks';

const mockCallApi = jest.fn();

jest.mock('../../hooks/APIHandler', () => () => ({ callApi: mockCallApi }));

const PICK = {
  id: 1,
  asin: 'B0HF7D3XN5',
  slug: 'cider-fleece-pajama-set',
  title: "CIDER Women's 2 Piece Fleece Pajama Set",
  brand: 'CIDER',
  description: 'A two-piece fleece pajama set.',
  bullets: ['Lightweight fleece fabric'],
  specs: { 'Fabric type': '100% Polyester' },
  category: 'Women › Sets',
  image: 'https://api.example.com/api/media/cider/',
  gallery: [],
  price: '39.99',
  currency: 'USD',
  rating: '4.20',
  review_count: 28,
  is_active: true,
  detail_path: '/amazon/cider-fleece-pajama-set',
  last_fetched_at: '2026-12-10T00:00:00Z',
};

beforeEach(() => {
  mockCallApi.mockReset();
  mockCallApi.mockResolvedValue({ status: 200, data: { data: { picks: [PICK] } } });
});

test('lists picks from the staff endpoint with real data', async () => {
  render(<ManageAmazonPicks />);

  expect(await screen.findByText(PICK.title)).toBeInTheDocument();
  expect(screen.getByText(/\$39\.99/)).toBeInTheDocument();
  expect(screen.getByText(/28 reviews/i)).toBeInTheDocument();
  expect(screen.getByText(/B0HF7D3XN5/)).toBeInTheDocument();
  expect(mockCallApi).toHaveBeenCalledWith(
    expect.objectContaining({ url: 'store/admin/amazon-picks/' }),
  );
});

test('opens the edit dialog with bullets and specs intact', async () => {
  render(<ManageAmazonPicks />);

  await screen.findByText(PICK.title);
  fireEvent.click(screen.getByRole('button', { name: /edit/i }));

  expect(screen.getByText('Edit Amazon Pick')).toBeInTheDocument();
  expect(screen.getByDisplayValue(PICK.bullets[0])).toBeInTheDocument();
  expect(screen.getByDisplayValue('Fabric type: 100% Polyester')).toBeInTheDocument();
  expect(screen.getByDisplayValue(PICK.title)).toBeInTheDocument();
});
