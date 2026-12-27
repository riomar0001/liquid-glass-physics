const SKIP_SECONDS = 15;
/** A press this long opens the menu under the finger, which can then slide to an item and let go. */
const HOLD_MS = 160;
/** The furthest an open menu gives when dragged, in px, and the drag at which it has given half of that. */
const MAX_PULL_PX = 16;
const HALF_PULL_AT_PX = 90;

/** How far a menu follows a drag: less and less, so it feels held by its corner. */
export function menuPull(dragged: number): number {
  if (!Number.isFinite(dragged)) throw new RangeError(`menuPull: distance must be finite, got ${dragged}`);
  return (MAX_PULL_PX * dragged) / (Math.abs(dragged) + HALF_PULL_AT_PX);
}

function formatValue(input: HTMLInputElement): string {
  const v = Number(input.value);
  switch (input.dataset.format) {
    case "percent":
      return `${v}%`;
    case "degrees":
      return `${v}°`;
    case "time":
      return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
    default:
      throw new Error(`gallery: #${input.id} has unknown format "${input.dataset.format}"`);
  }
}

function find<T extends Element>(host: Element, selector: string, type: new () => T): T {
  const el = host.querySelector(selector);
  if (!(el instanceof type)) throw new Error(`gallery: ${selector} missing or not a ${type.name}`);
  return el;
}

/** Plays the picture: data-seconds holds the exact time for drawing, the scrubber the same time in whole seconds. */
function wireMedia(media: HTMLElement): void {
  const play = find(media, ".play", HTMLButtonElement);
  const position = find(media, ".scrubber", HTMLInputElement);
  const length = Number(position.max);
  let seconds = Number(position.value);
  let last = 0;

  const show = () => {
    media.dataset.seconds = String(seconds);
    position.value = String(Math.floor(seconds));
    // The input event tells the surface to redraw and the gallery to update the time shown.
    position.dispatchEvent(new CustomEvent("input", { bubbles: true, detail: "playback" }));
  };
  const playing = () => "playing" in media.dataset;
  const tick = (now: number) => {
    if (!playing()) return;
    seconds = Math.min(length, seconds + (now - last) / 1000);
    last = now;
    show();
    if (seconds >= length) setPlaying(false);
    else requestAnimationFrame(tick);
  };
  const setPlaying = (on: boolean) => {
    if (on === playing()) return;
    play.setAttribute("aria-label", on ? "Pause" : "Play");
    if (!on) {
      delete media.dataset.playing;
      return;
    }
    if (seconds >= length) seconds = 0;
    media.dataset.playing = "";
    last = performance.now();
    requestAnimationFrame(tick);
  };

  media.dataset.seconds = String(seconds);
  play.addEventListener("click", () => setPlaying(!playing()));
  for (const button of media.querySelectorAll<HTMLButtonElement>("[data-skip]")) {
    button.addEventListener("click", () => {
      seconds = Math.min(length, Math.max(0, seconds + Number(button.dataset.skip) * SKIP_SECONDS));
      show();
    });
  }
  position.addEventListener("input", (e) => {
    if (e instanceof CustomEvent) return;
    seconds = Number(position.value);
    media.dataset.seconds = position.value;
  });
  new IntersectionObserver(([entry]) => {
    if (entry && !entry.isIntersecting) setPlaying(false);
  }).observe(media);
}

/** Opens the bubble into its menu and back. The closed half is inert, so focus only meets what can be seen. */
function wireMenu(morph: HTMLElement): void {
  const trigger = find(morph, ".morph-trigger", HTMLButtonElement);
  const list = find(morph, ".morph-menu", HTMLElement);
  const screen = morph.parentElement;
  if (!screen) throw new Error("gallery: .morph has no parent");
  const items = [...list.querySelectorAll("button")];

  const isOpen = () => "open" in morph.dataset;
  const setOpen = (open: boolean, focus: boolean) => {
    if (open === isOpen()) return;
    if (open) morph.dataset.open = "";
    else delete morph.dataset.open;
    // Closing plays an animation of its own, which must not run when the page first loads.
    morph.classList.toggle("closing", !open);
    trigger.setAttribute("aria-expanded", String(open));
    list.inert = !open;
    trigger.inert = open;
    if (focus) (open ? (items.find((b) => b.getAttribute("aria-current") === "true") ?? items[0]) : trigger)?.focus();
  };
  // The morph captures the pointer, so clicks reach these buttons only from a keyboard or assistive technology.
  trigger.addEventListener("click", () => setOpen(true, true));
  let press: { id: number; x: number; y: number; hold: number } | null = null;
  const itemAt = (e: PointerEvent) => items.find((b) => b.contains(document.elementFromPoint(e.clientX, e.clientY)));
  const mark = (item: HTMLButtonElement | undefined) =>
    items.forEach((b) => b.classList.toggle("under-finger", b === item));
  const release = () => {
    if (press) clearTimeout(press.hold);
    press = null;
    mark(undefined);
    morph.classList.remove("pulled");
    morph.style.removeProperty("--pull-x");
    morph.style.removeProperty("--pull-y");
  };
  morph.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    release();
    press = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      hold: window.setTimeout(() => setOpen(true, true), HOLD_MS),
    };
    morph.setPointerCapture(e.pointerId);
    if (isOpen()) mark(itemAt(e));
  });
  morph.addEventListener("pointermove", (e) => {
    if (e.pointerId !== press?.id || !isOpen()) return;
    mark(itemAt(e));
    morph.classList.add("pulled");
    morph.style.setProperty("--pull-x", menuPull(e.clientX - press.x).toFixed(2));
    morph.style.setProperty("--pull-y", menuPull(e.clientY - press.y).toFixed(2));
  });
  morph.addEventListener("pointerup", (e) => {
    if (e.pointerId !== press?.id) return;
    const wasOpen = isOpen();
    const item = wasOpen ? itemAt(e) : undefined;
    release();
    if (item) item.click();
    else if (!wasOpen) setOpen(true, true);
  });
  morph.addEventListener("pointercancel", release);
  morph.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setOpen(false, true);
  });
  morph.addEventListener("focusout", (e) => {
    if (e.relatedTarget instanceof Node && !morph.contains(e.relatedTarget)) setOpen(false, false);
  });
  document.addEventListener("pointerdown", (e) => {
    if (e.target instanceof Node && !morph.contains(e.target)) setOpen(false, false);
  });
  for (const item of items) {
    item.addEventListener("click", () => {
      for (const b of items) b.setAttribute("aria-current", String(b === item));
      const icon = find(item, "use", SVGUseElement).getAttribute("href") ?? "";
      for (const use of [find(trigger, "use", SVGUseElement), find(screen, ".screen-shape use", SVGUseElement)])
        use.setAttribute("href", icon);
      find(trigger, "span", HTMLSpanElement).textContent = item.textContent.trim();
      setOpen(false, true);
    });
  }
}

/** Makes the sample components work: the picture plays, the menu opens, toggles toggle, the stepper counts. */
export function wireGallery(host: HTMLElement): void {
  wireMedia(find(host, ".media", HTMLElement));
  wireMenu(find(host, ".morph", HTMLElement));
  host.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    const button = e.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("aria-pressed")) {
      button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
      return;
    }
    const stepper = button.closest<HTMLElement>(".stepper");
    const count = stepper?.querySelector("output");
    if (!stepper || !count) return;
    const next = Number(count.value) + Number(button.dataset.step);
    const [min, max] = [Number(stepper.dataset.min), Number(stepper.dataset.max)];
    if (!(next >= min && next <= max)) return;
    count.value = String(next);
    // aria-disabled, not disabled: a disabled button would drop keyboard focus at the end of the range.
    for (const b of stepper.querySelectorAll("button")) {
      const after = next + Number(b.dataset.step);
      b.setAttribute("aria-disabled", String(after < min || after > max));
    }
  });
  host.addEventListener("input", (e) => {
    if (!(e.target instanceof HTMLInputElement) || e.target.type !== "range") return;
    const text = formatValue(e.target);
    e.target.setAttribute("aria-valuetext", text);
    e.target.style.setProperty("--played", String(Number(e.target.value) / Number(e.target.max)));
    const out = host.querySelector<HTMLOutputElement>(`output[for="${e.target.id}"]`);
    if (out) out.value = text;
  });
}
