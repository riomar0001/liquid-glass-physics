import katex from "katex";
import "katex/dist/katex.min.css";

/** Typesets every [data-tex] element in LaTeX style; an element keeps its plain-text fallback if its TeX fails. */
export function typesetMath(root: ParentNode): void {
  for (const el of root.querySelectorAll<HTMLElement>("[data-tex]")) {
    const tex = el.dataset.tex;
    if (!tex) throw new Error(`math: empty data-tex on <${el.tagName.toLowerCase()} class="${el.className}">`);
    try {
      katex.render(tex, el, { displayMode: el.classList.contains("eq"), throwOnError: true });
    } catch (err) {
      if (!(err instanceof katex.ParseError)) throw err;
      // The element still shows its plain-text version, so the reader loses styling, not the formula.
      console.error("[math] TeX did not parse; showing the plain-text fallback:", err.message);
    }
  }
}
