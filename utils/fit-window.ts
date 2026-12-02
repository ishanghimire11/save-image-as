// Keeps this popup window sized to its content, so there's no empty space at the bottom
// and nothing gets cut off when "Saving…" or an error message appears.
export function fitWindowToContent(): void {
  let windowId: number | undefined;
  const fit = async () => {
    windowId ??= (await browser.windows.getCurrent()).id;
    if (windowId === undefined) return;
    const frame = window.outerHeight - window.innerHeight; // title bar + borders
    const height = Math.ceil(document.body.getBoundingClientRect().height + frame + 8);
    if (Math.abs(window.outerHeight - height) > 2) await browser.windows.update(windowId, { height });
  };
  // Runs once when the page first renders, then again whenever the content grows or shrinks.
  new ResizeObserver(() => void fit()).observe(document.body);
}