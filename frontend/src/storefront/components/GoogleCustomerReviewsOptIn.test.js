import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import GoogleCustomerReviewsOptIn, {
  countryCode, estimatedDeliveryDate, GCR_MERCHANT_ID,
} from './GoogleCustomerReviewsOptIn';

const ORDER = {
  order_number: 'ORD-GCR12345',
  contact_email: 'buyer@example.com',
  delivery_country: 'Bangladesh',
  estimated_delivery_date: '2026-12-13',
};

function mockGapi() {
  const renderSurvey = jest.fn();
  window.gapi = {
    load: jest.fn((moduleName, callback) => callback()),
    surveyoptin: { render: renderSurvey },
  };
  return renderSurvey;
}

afterEach(() => {
  cleanup();
  delete window.gapi;
  delete window.renderOptIn;
  document.querySelectorAll('script[data-ns-gcr]').forEach((node) => node.remove());
});

test('renders nothing and injects no script without an email', () => {
  render(<GoogleCustomerReviewsOptIn order={{ ...ORDER, contact_email: '' }} />);
  expect(document.querySelector('script[data-ns-gcr]')).toBeNull();
  expect(window.renderOptIn).toBeUndefined();
});

test('renders nothing without an order', () => {
  render(<GoogleCustomerReviewsOptIn />);
  expect(document.querySelector('script[data-ns-gcr]')).toBeNull();
});

test('submits the required GCR fields for the confirmation order', () => {
  const renderSurvey = mockGapi();
  render(<GoogleCustomerReviewsOptIn order={ORDER} />);

  const script = document.querySelector('script[data-ns-gcr]');
  expect(script).not.toBeNull();
  expect(script.src).toBe('https://apis.google.com/js/platform.js?onload=renderOptIn');
  expect(typeof window.renderOptIn).toBe('function');

  act(() => { window.renderOptIn(); });
  expect(window.gapi.load).toHaveBeenCalledWith('surveyoptin', expect.any(Function));
  expect(renderSurvey).toHaveBeenCalledWith({
    merchant_id: GCR_MERCHANT_ID,
    order_id: 'ORD-GCR12345',
    email: 'buyer@example.com',
    delivery_country: 'BD',
    estimated_delivery_date: '2026-12-13',
  });
  expect(GCR_MERCHANT_ID).toBe(5916968202);
});

test('the same order is only opted in once', () => {
  const order = { ...ORDER, order_number: 'ORD-DEDUPE9' };
  const renderSurvey = mockGapi();
  render(<GoogleCustomerReviewsOptIn order={order} />);
  act(() => { window.renderOptIn(); });
  act(() => { window.renderOptIn(); });
  expect(renderSurvey).toHaveBeenCalledTimes(1);

  // A remount of the confirmation page for the same order must not opt in
  // again: Google accepts one survey per order.
  window.gapi.load.mockClear();
  render(<GoogleCustomerReviewsOptIn order={order} />);
  expect(window.gapi.load).not.toHaveBeenCalled();
});

test('maps country names to ISO alpha-2 codes and keeps existing codes', () => {
  expect(countryCode('Bangladesh')).toBe('BD');
  expect(countryCode('united states')).toBe('US');
  expect(countryCode('bd')).toBe('BD');
  expect(countryCode('Atlantis')).toBe('');
});

test('uses the backend estimate and falls back to a YYYY-MM-DD date', () => {
  expect(estimatedDeliveryDate(ORDER)).toBe('2026-12-13');
  expect(estimatedDeliveryDate({ delivery_zone: 'inside_dhaka' }))
    .toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(estimatedDeliveryDate({ shipping_address: { delivery_zone: 'outside_dhaka' } }))
    .toMatch(/^\d{4}-\d{2}-\d{2}$/);
});
