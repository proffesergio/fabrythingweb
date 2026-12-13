import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AmazonPickDetail from './AmazonPickDetail';

const mockCallApi = jest.fn();

jest.mock('../../hooks/APIHandler', () => () => ({ callApi: mockCallApi }));

const SONY = {
  id: 2,
  asin: 'B09YKYJX7Y',
  slug: 'sony-wi-c100-wireless-headphones',
  title: 'Sony WI-C100 Wireless in-Ear Bluetooth Headphones with Built-in Mic, White',
  brand: 'Sony',
  description: 'The Sony WI-C100 is a wireless in-ear neckband headphone.',
  bullets: ['Long battery life of up to 25 hours', 'Splash-proof and sweat-proof with an IPX4 rating'],
  specs: { Brand: 'Sony', Color: 'White', Impedance: '35 ohm' },
  category: 'Electronics › Headphones & Earbuds › Earbud Headphones',
  image: 'https://api.example.com/api/media/sony-main/',
  gallery: ['https://api.example.com/api/media/sony-two/'],
  price: null,
  rating: '4.10',
  review_count: 15515,
  detail_path: '/amazon/sony-wi-c100-wireless-headphones',
  affiliate_url: 'https://www.amazon.com/dp/B09YKYJX7Y/?tag=fabrything-20',
};

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/amazon/sony-wi-c100-wireless-headphones']}>
      <Routes>
        <Route path="/amazon/:slug" element={<AmazonPickDetail />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  mockCallApi.mockReset();
  mockCallApi.mockResolvedValue({ data: { data: SONY } });
});

test('renders real photos, specifications and review data', async () => {
  renderDetail();

  expect(await screen.findByRole('heading', { name: SONY.title })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: SONY.title })).toHaveAttribute('src', SONY.image);
  expect(screen.getByText('Specifications')).toBeInTheDocument();
  expect(screen.getByText('35 ohm')).toBeInTheDocument();
  expect(screen.getByText('15,515 ratings')).toBeInTheDocument();
  expect(screen.getByText(/Splash-proof and sweat-proof/i)).toBeInTheDocument();
  expect(mockCallApi).toHaveBeenCalledWith(
    expect.objectContaining({ url: 'store/amazon-picks/sony-wi-c100-wireless-headphones/' }),
  );
});

test('sends the outbound button through the tagged, sponsored Amazon URL', async () => {
  renderDetail();

  const outbound = await screen.findByRole('link', { name: /check price on amazon/i });
  expect(outbound).toHaveAttribute('href', SONY.affiliate_url);
  expect(outbound).toHaveAttribute('target', '_blank');
  expect(outbound.getAttribute('rel')).toContain('sponsored');
  expect(outbound.getAttribute('href')).toContain('tag=fabrything-20');
});

test('shows a friendly missing state for an inactive or deleted pick', async () => {
  mockCallApi.mockResolvedValue({ status: 404, data: { message: 'Not found' } });
  renderDetail();

  expect(await screen.findByText(/no longer on the shelf/i)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /back to the shelf/i })).toHaveAttribute('href', '/amazon');
});
