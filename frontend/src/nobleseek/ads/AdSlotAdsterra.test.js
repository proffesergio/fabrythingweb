import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdSlotAdsterra from './AdSlotAdsterra';
import { useAdConfig } from './adsConfig';

jest.mock('./adsConfig', () => ({
  ...jest.requireActual('./adsConfig'),
  useAdConfig: jest.fn(),
}));

const KEY = 'e639f47accf63dd3b14aa9a2a8a031a3';
const MOBILE_KEY = '1ed617b57226cc19541c9a99c7ef127f';
const WRAPPER_ORIGIN = 'https://fabrythingapi.vercel.app';

function setMobile(matches) {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches, media: query, onchange: null,
    addEventListener: jest.fn(), removeEventListener: jest.fn(),
    addListener: jest.fn(), removeListener: jest.fn(), dispatchEvent: jest.fn(),
  }));
}

function sendAdMessage(type, size, origin = WRAPPER_ORIGIN) {
  const event = new MessageEvent('message', { data: { source: 'ns-adsterra', type, size } });
  Object.defineProperty(event, 'origin', { value: origin });
  act(() => { window.dispatchEvent(event); });
}

const at = (path, props = {}) => render(<MemoryRouter initialEntries={[path]}><AdSlotAdsterra {...props} /></MemoryRouter>);

beforeEach(() => { useAdConfig.mockReturnValue({}); });
afterEach(() => { delete window.matchMedia; });

test('embeds the cross-origin wrapper for a configured key', () => {
  setMobile(false);
  at('/nobleseek/story', { slotId: KEY, size: '728x90', placement: 'leaderboard', label: 'Article Top Leaderboard' });
  const frame = screen.getByTitle(/article top leaderboard advertisement/i);
  const src = frame.getAttribute('src');
  expect(src).toBe(`${WRAPPER_ORIGIN}/api/store/nobleseek/ad-frame/?key=${KEY}&size=728x90`);
  expect(frame.getAttribute('srcdoc')).toBeNull();
  expect(frame.getAttribute('sandbox')).toContain('allow-same-origin');
});

test('accepts a legacy size token as the slot value', () => {
  setMobile(false);
  at('/nobleseek', { slotId: '300x250', size: '300x250', placement: 'in-article' });
  expect(screen.getByTitle(/advertisement/i).getAttribute('src')).toContain('a5ba0d56ccdea18ff008288cc691ee56');
});

test('never renders on storefront pages', () => {
  setMobile(false);
  at('/product/phone', { slotId: KEY, size: '728x90', placement: 'leaderboard' });
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('uses the mobile banner for leaderboards when one is configured', () => {
  setMobile(true);
  at('/nobleseek', { slotId: KEY, mobileSlotId: MOBILE_KEY, size: '728x90', placement: 'leaderboard' });
  const src = screen.getByTitle(/advertisement/i).getAttribute('src');
  expect(src).toContain(MOBILE_KEY);
  expect(src).toContain('size=320x50');
});

test('hides a wide placement on mobile without a mobile key', () => {
  setMobile(true);
  at('/nobleseek', { slotId: KEY, size: '728x90', placement: 'leaderboard' });
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('hides the sidebar unit on mobile', () => {
  setMobile(true);
  at('/nobleseek', { slotId: KEY, size: '160x600', placement: 'sidebar' });
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('obeys the Adsterra master switch and placement switch', () => {
  setMobile(false);
  useAdConfig.mockReturnValue({ adsterra_enabled: false });
  at('/nobleseek', { slotId: KEY, size: '728x90', placement: 'leaderboard' });
  expect(screen.queryByRole('complementary')).toBeNull();

  useAdConfig.mockReturnValue({ placement_article_top: false });
  at('/nobleseek', {
    slotId: KEY, size: '728x90', placement: 'leaderboard',
    placementKey: 'article_top', label: 'Article Top Leaderboard',
  });
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('uses an admin override for the wrapper URL', () => {
  setMobile(false);
  const override = 'https://ads.example.test/wrapper/';
  useAdConfig.mockReturnValue({ adsterra_frame_url: override });
  at('/nobleseek', { slotId: KEY, size: '728x90', placement: 'leaderboard' });
  expect(screen.getByTitle(/advertisement/i).getAttribute('src'))
    .toBe(`${override}?key=${KEY}&size=728x90`);
});

test('renders nothing when no key is configured', () => {
  setMobile(false);
  at('/nobleseek', { placement: 'leaderboard', size: '728x90', label: 'Section Leaderboard' });
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('collapses the slot when the wrapper reports no fill', () => {
  setMobile(false);
  at('/nobleseek', { slotId: KEY, size: '728x90', placement: 'leaderboard', label: 'Section Leaderboard' });
  expect(screen.getByRole('complementary', { name: 'Section Leaderboard' })).toBeInTheDocument();
  sendAdMessage('empty', '728x90');
  expect(screen.queryByRole('complementary')).toBeNull();
});

test('shows the caption once the wrapper confirms a fill', () => {
  setMobile(false);
  at('/nobleseek', { slotId: KEY, size: '728x90', placement: 'leaderboard', label: 'Section Leaderboard' });
  expect(screen.queryByText('Advertisement')).toBeNull();
  sendAdMessage('filled', '728x90');
  expect(screen.getByText('Advertisement')).toBeInTheDocument();
  expect(screen.getByTitle(/advertisement/i)).toBeInTheDocument();
});

test('ignores fill messages from other origins', () => {
  setMobile(false);
  at('/nobleseek', { slotId: KEY, size: '728x90', placement: 'leaderboard', label: 'Section Leaderboard' });
  sendAdMessage('empty', '728x90', 'https://evil.example');
  expect(screen.getByRole('complementary', { name: 'Section Leaderboard' })).toBeInTheDocument();
});
