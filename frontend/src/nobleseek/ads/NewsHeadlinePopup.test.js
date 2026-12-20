import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NewsHeadlinePopup from './NewsHeadlinePopup';
import { useAdConfig } from './adsConfig';
import { fetchLatestStrip } from '../api';

jest.mock('./adsConfig', () => ({
  ...jest.requireActual('./adsConfig'),
  useAdConfig: jest.fn(),
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  fetchLatestStrip: jest.fn(),
}));

const CONFIG = {
  __ready: true,
  adsterra_enabled: true,
  adsterra_frame_url: 'https://ads.example.test/frame/',
  news_popup_enabled: true,
  news_popup_delay_seconds: 30,
  news_popup_frequency: 'session',
  placement_news_popup: true,
  slot_adsterra_300x250: '',
};

const ARTICLE = { slug: 'latest-story', headline_bn: 'সর্বশেষ শিরোনাম', headline: 'Latest headline' };

function renderAt(path = '/nobleseek') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NewsHeadlinePopup />
    </MemoryRouter>,
  );
}

describe('NewsHeadlinePopup', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    sessionStorage.clear();
    localStorage.clear();
    useAdConfig.mockReturnValue(CONFIG);
    fetchLatestStrip.mockResolvedValue([ARTICLE]);
    jest.spyOn(document, 'hasFocus').mockReturnValue(true);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('waits for the configured active dwell before opening', async () => {
    renderAt();
    await act(async () => { await Promise.resolve(); });
    expect(fetchLatestStrip).toHaveBeenCalled();

    act(() => { jest.advanceTimersByTime(29000); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => { jest.advanceTimersByTime(1000); });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('সর্বশেষ শিরোনাম')).toBeInTheDocument();
    expect(screen.getByText(/বিজ্ঞাপন \/ Advertisement/)).toBeInTheDocument();
  });

  test('does not open off the editorial surfaces', async () => {
    renderAt('/shop');
    await act(async () => { await Promise.resolve(); });
    act(() => { jest.advanceTimersByTime(60000); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('respects the admin master switch', async () => {
    useAdConfig.mockReturnValue({ ...CONFIG, news_popup_enabled: false });
    renderAt();
    await act(async () => { await Promise.resolve(); });
    act(() => { jest.advanceTimersByTime(60000); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('dismisses and stays closed for the session cap', async () => {
    const first = renderAt();
    await act(async () => { await Promise.resolve(); });
    act(() => { jest.advanceTimersByTime(30000); });
    fireEvent.click(screen.getByRole('button', { name: /বিজ্ঞাপন বন্ধ করুন/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    first.unmount();

    renderAt();
    await act(async () => { await Promise.resolve(); });
    act(() => { jest.advanceTimersByTime(60000); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
