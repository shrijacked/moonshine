/* The words of the pages are sized for a laptop, so a phone held upright draws the whole page larger. The browser does it, by the
   page's viewport, so what the app measures stays true. */

/** How much larger, by the width of the screen: 12% at most, and never so much that a page has under 348 px, the least that all of
    them fit. A tablet, a laptop and a phone on its side, where height is short, draw the page as it is. */
export const scaleOf = (width: number) => (width > 480 ? 1 : Math.min(1.12, Math.max(1, width / 348)));

export function sizeForPhone() {
  const view = document.querySelector('meta[name="viewport"]'),
    upright = matchMedia("(orientation: portrait)"),
    plain = view?.getAttribute("content") ?? "";
  const size = () => {
    const scale = upright.matches ? scaleOf(Math.min(screen.width, screen.height)) : 1;
    /* no width beside it: the browser then lays the page out at the width of the screen over the scale */
    view?.setAttribute("content", scale > 1 ? `initial-scale=${scale}` : plain);
  };
  size();
  upright.addEventListener("change", size);
}
