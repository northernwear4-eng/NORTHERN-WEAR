/**
 * Paystack's inline popup, loaded only when someone is about to pay.
 * The popup's "success" callback is never trusted: the confirmation page waits
 * for the server, which only marks a payment paid after Paystack's signed webhook.
 */
let loading = null;

function loadScript() {
  if (window.PaystackPop) return Promise.resolve(window.PaystackPop);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://js.paystack.co/v2/inline.js';
      s.async = true;
      s.onload = () => resolve(window.PaystackPop);
      s.onerror = () => {
        loading = null;
        reject(new Error('We couldn’t load the payment window. Check your connection and try again.'));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** Warm the script on intent (hovering Pay), so the popup opens instantly. */
export const preloadPaystack = () => loadScript().catch(() => {});

/** Resolves 'paid' or 'closed'. */
export async function openPaystack({ accessCode }) {
  const Pop = await loadScript();
  return new Promise((resolve, reject) => {
    try {
      const popup = new Pop();
      popup.resumeTransaction(accessCode, {
        onSuccess: () => resolve('paid'),
        onCancel: () => resolve('closed'),
        onError: (e) => reject(new Error(e?.message || 'The payment window ran into a problem. Please try again.')),
      });
    } catch (e) {
      reject(e);
    }
  });
}
