function formatValue(input: HTMLInputElement): string {
  const v = Number(input.value);
  switch (input.dataset.format) {
    case "percent":
      return `${v}%`;
    case "time":
      return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
    default:
      throw new Error(`gallery: #${input.id} has unknown format "${input.dataset.format}"`);
  }
}

/** Makes the sample components work: toggles toggle, the stepper counts and sliders report their value. */
export function wireGallery(host: HTMLElement): void {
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
