import React from 'react';
import { render, screen } from '@testing-library/react';
import AmazonAssociatePage, {
  AMAZON_ASSOCIATE_TAG, AMAZON_PICKS,
} from './AmazonAssociatePage';

test('uses the Fabrything associate tag on both sample links', () => {
  expect(AMAZON_ASSOCIATE_TAG).toBe('fabrything-20');
  expect(AMAZON_PICKS.map((pick) => pick.url)).toEqual([
    'https://link.amazon/B0cYT2ZUl',
    'https://link.amazon/B08xvHeuw',
  ]);
});

test('renders a sponsored, new-tab link for each pick', () => {
  render(<AmazonAssociatePage />);

  const links = screen.getAllByRole('link', { name: /check price on amazon/i });
  expect(links).toHaveLength(2);
  for (const [index, link] of links.entries()) {
    expect(link).toHaveAttribute('href', AMAZON_PICKS[index].url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('sponsored');
    expect(link.getAttribute('rel')).toContain('noopener');
  }
});

test('states the Amazon Associates relationship and tag', () => {
  render(<AmazonAssociatePage />);
  expect(screen.getByText(/participant in the Amazon Services LLC Associates Program/i))
    .toBeInTheDocument();
  expect(screen.getAllByText(/fabrything-20/).length).toBeGreaterThan(0);
  expect(screen.getByRole('link', { name: /affiliate disclosure/i }))
    .toHaveAttribute('href', '/disclosure');
});
