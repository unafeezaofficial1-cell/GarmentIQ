import '@testing-library/jest-dom/vitest'

class ResizeObserverStub implements ResizeObserver {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element) {
    const entry = {
      target,
      contentRect: { width: 800, height: 220, top: 0, left: 0, right: 800, bottom: 220, x: 0, y: 0, toJSON: () => ({}) },
    } as ResizeObserverEntry
    this.callback([entry], this)
  }
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverStub
