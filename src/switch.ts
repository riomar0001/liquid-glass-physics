/** A press that moves less than this is a click. */
const DRAG_THRESHOLD_PX = 4;
/** How far past its ends a thumb gives, as a share of its travel, however far it is pulled. */
const MAX_OVERPULL = 0.35;

/** Follows the finger between the ends and yields ever less past them. */
export function rubberBand(at: number): number {
  if (!Number.isFinite(at)) throw new RangeError(`rubberBand: position must be finite, got ${at}`);
  const past = at < 0 ? at : Math.max(0, at - 1);
  return at - past + Math.sign(past) * MAX_OVERPULL * (1 - Math.exp(-Math.abs(past) / MAX_OVERPULL));
}

/** Lets every .switch inside host be dragged across as well as clicked. --at places the thumb, 0 to 1. */
export function wireSwitches(host: HTMLElement): void {
  for (const knob of host.querySelectorAll<HTMLElement>(".switch")) wireSwitch(knob);
}

function wireSwitch(knob: HTMLElement): void {
  const input = knob.querySelector("input");
  const thumb = knob.querySelector<HTMLElement>(".switch-thumb");
  if (!input || !thumb) throw new Error("switch: a .switch needs an input and a .switch-thumb");
  let press: { id: number; x: number; from: number; at: number; dragging: boolean } | null = null;
  let ignoreClick = false;

  const release = () => {
    press = null;
    knob.classList.remove("held", "dragging");
    knob.style.removeProperty("--at");
    delete knob.dataset.side;
  };
  knob.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || input.disabled) return;
    ignoreClick = false;
    const from = input.checked ? 1 : 0;
    press = { id: e.pointerId, x: e.clientX, from, at: from, dragging: false };
    knob.setPointerCapture(e.pointerId);
    knob.classList.add("held");
  });
  knob.addEventListener("pointermove", (e) => {
    if (e.pointerId !== press?.id) return;
    const moved = e.clientX - press.x;
    if (!press.dragging && Math.abs(moved) < DRAG_THRESHOLD_PX) return;
    press.dragging = true;
    const travel = knob.offsetWidth - thumb.offsetWidth - 2 * thumb.offsetLeft;
    press.at = rubberBand(press.from + moved / Math.max(1, travel));
    // The colour turns as the thumb crosses the middle, before it is let go.
    knob.dataset.side = press.at >= 0.5 ? "on" : "off";
    knob.classList.add("dragging");
    knob.style.setProperty("--at", press.at.toFixed(3));
    // Redraws the surface even when the thumb is held at one end.
    knob.dispatchEvent(new CustomEvent("transitionrun", { bubbles: true }));
  });
  knob.addEventListener("pointerup", (e) => {
    if (e.pointerId !== press?.id) return;
    const { dragging, at } = press;
    if (dragging && at >= 0.5 !== input.checked) input.click();
    release();
    if (!dragging) return;
    // The browser sends its own click after a drag, which would toggle the switch back.
    ignoreClick = true;
  });
  knob.addEventListener("pointercancel", (e) => {
    if (e.pointerId === press?.id) release();
  });
  knob.addEventListener(
    "click",
    (e) => {
      if (!ignoreClick) return;
      ignoreClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    { capture: true },
  );
}
