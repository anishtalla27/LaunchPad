import "@testing-library/jest-dom/vitest";

// jsdom does not implement layout/scrolling APIs.
if (!window.HTMLElement.prototype.scrollIntoView) {
  window.HTMLElement.prototype.scrollIntoView = () => {};
}
