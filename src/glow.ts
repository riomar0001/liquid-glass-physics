import type { Glow } from "./glass";

/**
 * Lights the glass inside host from under the pointer while it presses a [data-glass] element, other than a .segments
 * bar, which answers with its lens. style.css fades the registered --glow property in and out with the .touched class;
 * the returned function reads the glow of this frame.
 */
export function trackGlow(host: HTMLElement, onChange: () => void): () => Glow {
  const at = { x: 0, y: 0 };
  let pointer: number | null = null;

  const follow = (e: PointerEvent) => {
    const box = host.getBoundingClientRect();
    at.x = e.clientX - box.left;
    at.y = e.clientY - box.top;
    onChange();
  };
  host.addEventListener("pointerdown", (e) => {
    if (!(e.target instanceof Element) || !e.target.closest("[data-glass]:not(.segments)")) return;
    pointer = e.pointerId;
    host.classList.add("touched");
    follow(e);
  });
  window.addEventListener("pointermove", (e) => {
    if (e.pointerId === pointer) follow(e);
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    host.classList.remove("touched");
    onChange();
  };
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);

  return () => ({ ...at, strength: Number(getComputedStyle(host).getPropertyValue("--glow")) || 0 });
}
