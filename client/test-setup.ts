import { Window } from "happy-dom";

const window = new Window();

// Set globals before any other imports
Object.defineProperty(globalThis, "window", { value: window, writable: true });
Object.defineProperty(globalThis, "document", { value: window.document, writable: true });
Object.defineProperty(globalThis, "navigator", { value: window.navigator, writable: true });
Object.defineProperty(globalThis, "HTMLElement", { value: window.HTMLElement, writable: true });
Object.defineProperty(globalThis, "DocumentFragment", { value: window.DocumentFragment, writable: true });
Object.defineProperty(globalThis, "Event", { value: window.Event, writable: true });
Object.defineProperty(globalThis, "CustomEvent", { value: window.CustomEvent, writable: true });
Object.defineProperty(globalThis, "Node", { value: window.Node, writable: true });
Object.defineProperty(globalThis, "Text", { value: window.Text, writable: true });
Object.defineProperty(globalThis, "MutationObserver", { value: window.MutationObserver, writable: true });
Object.defineProperty(globalThis, "getComputedStyle", { value: window.getComputedStyle.bind(window), writable: true });
Object.defineProperty(globalThis, "requestAnimationFrame", { value: (cb: FrameRequestCallback) => setTimeout(cb, 0), writable: true });
Object.defineProperty(globalThis, "cancelAnimationFrame", { value: (id: number) => clearTimeout(id), writable: true });
Object.defineProperty(globalThis, "requestIdleCallback", { value: (cb: IdleRequestCallback) => setTimeout(() => cb({ didTimeout: false, timeRemaining: () => 50 } as IdleDeadline), 0), writable: true });
Object.defineProperty(globalThis, "cancelIdleCallback", { value: (id: number) => clearTimeout(id), writable: true });
