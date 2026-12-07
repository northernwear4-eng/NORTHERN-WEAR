/**
 * True while the visitor is still on the page they arrived on, when that page came
 * prerendered from the build (see build/prerender.js and main.jsx).
 *
 * Such a page is already on screen before any JavaScript runs, so components must not
 * start it from an "about to animate in" state: that would hide what people are
 * already reading. The flag clears on the first navigation, after which pages
 * animate as usual.
 */
let fromHtml = false;

export const landedFromHtml = () => fromHtml;

export function setLandedFromHtml(value) {
  fromHtml = Boolean(value);
}
