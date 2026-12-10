import { useEffect } from 'react';

export const GCR_MERCHANT_ID = 5916968202;

const COUNTRY_CODES = {
  bangladesh: 'BD',
  india: 'IN',
  usa: 'US',
  'united states': 'US',
  'united states of america': 'US',
  uk: 'GB',
  'united kingdom': 'GB',
  australia: 'AU',
  canada: 'CA',
  germany: 'DE',
  france: 'FR',
  italy: 'IT',
  japan: 'JP',
  china: 'CN',
  russia: 'RU',
  brazil: 'BR',
  'south africa': 'ZA',
  nigeria: 'NG',
  mexico: 'MX',
};

export function countryCode(value) {
  const raw = String(value || '').trim();
  if (/^[a-z]{2}$/i.test(raw)) return raw.toUpperCase();
  return COUNTRY_CODES[raw.toLowerCase()] || '';
}

export function estimatedDeliveryDate(order) {
  if (order?.estimated_delivery_date) return order.estimated_delivery_date;
  const zone = order?.delivery_zone || order?.shipping_address?.delivery_zone;
  const days = zone === 'inside_dhaka' ? 3 : 5;
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

// Remembers the last order rendered so a React StrictMode remount (or a
// second confirmation render) cannot submit the same survey twice. Google
// accepts one opt-in per order.
let lastRenderedOrder = '';

/**
 * Google Customer Reviews opt-in. The merchant id is the store's GCR id;
 * order_id/email/delivery_country/estimated_delivery_date all come from the
 * order the backend just created. Renders nothing — the Google module shows
 * the actual opt-in UI at the bottom of the confirmation page.
 */
export default function GoogleCustomerReviewsOptIn({ order }) {
  useEffect(() => {
    const orderId = String(order?.order_number || '').trim();
    const email = String(order?.contact_email || '').trim();
    const deliveryCountry = countryCode(
      order?.delivery_country || order?.shipping_address?.country || 'Bangladesh',
    );
    if (!orderId || !email || !deliveryCountry) return undefined;
    if (lastRenderedOrder === orderId) return undefined;

    window.renderOptIn = function renderOptIn() {
      if (lastRenderedOrder === orderId) return;
      try {
        window.gapi.load('surveyoptin', function onSurveyOptin() {
          window.gapi.surveyoptin.render({
            merchant_id: GCR_MERCHANT_ID,
            order_id: orderId,
            email,
            delivery_country: deliveryCountry,
            estimated_delivery_date: estimatedDeliveryDate(order),
          });
          lastRenderedOrder = orderId;
        });
      } catch { /* Google script blocked or still loading — fail quietly */ }
    };

    let script = document.querySelector('script[data-ns-gcr]');
    const created = !script;
    if (!script) {
      script = document.createElement('script');
      script.src = 'https://apis.google.com/js/platform.js?onload=renderOptIn';
      script.async = true;
      script.defer = true;
      script.setAttribute('data-ns-gcr', '1');
      document.body.appendChild(script);
    } else if (window.gapi?.load) {
      window.renderOptIn();
    }

    return () => {
      if (created && script?.parentNode) script.parentNode.removeChild(script);
      if (window.renderOptIn) delete window.renderOptIn;
    };
    // The order object is created once per confirmation; JSON key keeps the
    // effect stable when the parent re-renders for an unrelated reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.order_number, order?.contact_email, order?.delivery_country,
    order?.estimated_delivery_date]);

  return null;
}
