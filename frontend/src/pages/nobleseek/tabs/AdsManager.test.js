import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AdsManager from './AdsManager';

const DEFAULTS = {
  adsense_enabled: true,
  adsterra_enabled: true,
  hilltop_enabled: false,
  placement_article_top: true,
  placement_news_popup: true,
  news_popup_enabled: true,
  news_popup_delay_seconds: 30,
  news_popup_frequency: 'session',
};

function Harness({ initial = DEFAULTS, onSave = () => {} }) {
  const [adCfg, setAdCfg] = useState(initial);
  return <AdsManager adCfg={adCfg} setAdCfg={setAdCfg} onSave={onSave} saving={false} />;
}

test('no longer exposes the retired HilltopAds controls', () => {
  render(<Harness />);
  expect(screen.queryByRole('checkbox', { name: /HilltopAds/ })).not.toBeInTheDocument();
  expect(screen.queryByText('HilltopAds ফরম্যাট')).not.toBeInTheDocument();
  expect(screen.getByText(/HilltopAds অবসরপ্রাপ্ত/)).toBeInTheDocument();
});

test('shows the news popup controls with the current dwell and frequency', () => {
  render(<Harness />);
  expect(screen.getByRole('checkbox', { name: /^পপআপ চালু/ })).toBeChecked();
  expect(screen.getByLabelText('Dwell before popup (seconds)')).toHaveValue(30);
  expect(screen.getByLabelText('Frequency cap')).toHaveTextContent('Once per browser session');
  expect(screen.getByText('নিউজ পপআপ: চালু')).toBeInTheDocument();
});

test('turning Adsterra off updates the status chip immediately', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('checkbox', { name: /^Adsterra/ }));
  expect(screen.getByText('Adsterra: বন্ধ')).toBeInTheDocument();
});

test('placement, popup and network toggles write through to the draft config', () => {
  const onSave = jest.fn();
  render(<Harness onSave={onSave} />);
  fireEvent.click(screen.getByRole('checkbox', { name: /^Top leaderboard/ }));
  expect(screen.getByRole('checkbox', { name: /^Top leaderboard/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole('checkbox', { name: /^পপআপ চালু/ }));
  expect(screen.getByText('নিউজ পপআপ: বন্ধ')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /সংরক্ষণ করুন/ }));
  expect(onSave).toHaveBeenCalledTimes(1);
});
