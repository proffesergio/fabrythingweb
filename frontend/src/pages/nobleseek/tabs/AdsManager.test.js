import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import AdsManager from './AdsManager';

const DEFAULTS = {
  adsense_enabled: true,
  adsterra_enabled: true,
  hilltop_enabled: true,
  placement_article_top: true,
  hilltop_multibanner_enabled: true,
  hilltop_inpage_enabled: true,
  hilltop_video_enabled: true,
  hilltop_popup_enabled: true,
  hilltop_popup_frequency: 'session',
};

function Harness({ initial = DEFAULTS, onSave = () => {} }) {
  const [adCfg, setAdCfg] = useState(initial);
  return <AdsManager adCfg={adCfg} setAdCfg={setAdCfg} onSave={onSave} saving={false} />;
}

test('reports Adsterra as running alongside HilltopAds', () => {
  render(<Harness />);
  expect(screen.getByText('Adsterra is running alongside HilltopAds')).toBeInTheDocument();
  expect(screen.getByText(/Adsterra disabled নয়/)).toBeInTheDocument();
});

test('turning a network off updates the status immediately', () => {
  render(<Harness />);
  fireEvent.click(screen.getByRole('checkbox', { name: /^Adsterra/ }));
  expect(screen.getByText('HilltopAds only (Adsterra off)')).toBeInTheDocument();
  expect(screen.getByText(/HilltopAds চলছে, কিন্তু Adsterra বন্ধ আছে/)).toBeInTheDocument();
});

test('renders every HilltopAds format switch, URL and delay', () => {
  render(<Harness />);
  for (const name of [/^Multibanner/, /^In-page push/, /^Video slider/, /^Popup \/ direct link/]) {
    expect(screen.getByRole('checkbox', { name })).toBeInTheDocument();
  }
  expect(screen.getByLabelText('In-page push zone URL')).toBeInTheDocument();
  expect(screen.getByLabelText('Video slider zone URL')).toBeInTheDocument();
  expect(screen.getByLabelText('Popup / direct link zone URL')).toBeInTheDocument();
  expect(screen.getAllByLabelText('Delay (ms)')).toHaveLength(2);
  expect(screen.getByLabelText('Frequency')).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: /Also run on \/blog/ })).toBeInTheDocument();
});

test('placement and network toggles write through to the draft config', () => {
  const onSave = jest.fn();
  render(<Harness onSave={onSave} />);
  fireEvent.click(screen.getByRole('checkbox', { name: /^Top leaderboard/ }));
  expect(screen.getByRole('checkbox', { name: /^Top leaderboard/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: /সংরক্ষণ করুন/ }));
  expect(onSave).toHaveBeenCalledTimes(1);
});
