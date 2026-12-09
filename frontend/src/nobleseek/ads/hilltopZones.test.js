import {
  __resetHilltopAds, armHilltopPopup, HILLTOP_POPUP_URL, HILLTOP_ZONES,
  isHilltopEligible, loadHilltopZone,
} from './hilltopZones';

afterEach(() => {
  __resetHilltopAds();
  document.body.innerHTML = '';
  jest.restoreAllMocks();
});

test('Hilltop formats only load on editorial NobleSeek pages', () => {
  expect(isHilltopEligible('/nobleseek')).toBe(true);
  expect(isHilltopEligible('/nobleseek/')).toBe(true);
  expect(isHilltopEligible('/nobleseek/report-slug')).toBe(true);
  expect(isHilltopEligible('/nobleseek/report-slug', '?utm_source=facebook')).toBe(true);
  expect(isHilltopEligible('/nobleseek/about')).toBe(false);
  expect(isHilltopEligible('/nobleseek/privacy/')).toBe(false);
  expect(isHilltopEligible('/nobleseek/report-slug', '?amp=1')).toBe(false);
  expect(isHilltopEligible('/product/phone')).toBe(false);
  expect(isHilltopEligible('/blog')).toBe(false);
});

test('each zone is appended once with the settings object its loader expects', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const first = loadHilltopZone('multibanner', host);
  const second = loadHilltopZone('multibanner', host);
  expect(first).toBeInstanceOf(HTMLScriptElement);
  expect(second).toBeNull();
  expect(host.querySelectorAll('script[data-ns-hilltop="multibanner"]')).toHaveLength(1);
  expect(first.src).toBe(HILLTOP_ZONES.multibanner);
  expect(first.async).toBe(true);
  expect(first.referrerPolicy).toBe('no-referrer-when-downgrade');
  expect(first.settings).toEqual({});
});

test('overlay zones default to the body and ignore unknown zone names', () => {
  expect(loadHilltopZone('video')).toBeInstanceOf(HTMLScriptElement);
  expect(document.body.querySelector('script[data-ns-hilltop="video"]')).toBeInTheDocument();
  expect(loadHilltopZone('unknown')).toBeNull();
});

test('the popup opens once, from the first real page click', () => {
  const open = jest.spyOn(window, 'open').mockImplementation(() => null);
  armHilltopPopup();
  document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(HILLTOP_POPUP_URL, '_blank', 'noopener,noreferrer');
});

test('the popup does not fire for clicks inside an ad or with an opt-out', () => {
  const open = jest.spyOn(window, 'open').mockImplementation(() => null);
  armHilltopPopup();
  const ad = document.createElement('div');
  ad.setAttribute('data-ns-ad', 'hilltop');
  const child = document.createElement('span');
  ad.appendChild(child);
  document.body.appendChild(ad);
  child.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(open).not.toHaveBeenCalled();
  document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(open).toHaveBeenCalledTimes(1);
});
