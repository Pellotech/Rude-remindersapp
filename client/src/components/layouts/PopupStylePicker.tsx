// Two small tiles under the reminder box: how it will pop up (normal card or newspaper).
// DEV ONLY for now. Each tile is a live mini preview of the reminder being typed.
import { cn } from "@/lib/utils";
import { newsHeadline, type PopupStyle } from "@/lib/popupStyle";

export function PopupStylePicker({ value, onChange, text }: { value: PopupStyle; onChange: (v: PopupStyle) => void; text: string }) {
  const t = text?.trim() || "Your reminder";
  return (
    <div className="rr-sty" role="radiogroup" aria-label="How it pops up (dev only)">
      <button type="button" role="radio" aria-checked={value === "popup"} className={cn("rr-sty-op", value === "popup" && "rr-sty-on")} onClick={() => onChange("popup")}>
        <span className="rr-sty-pop"><span className="rr-sty-logo">BB</span><span className="rr-sty-tx">{t}</span></span>
        <span className="rr-sty-lab">POP-UP</span>
        {value === "popup" && <span className="rr-sty-ok" aria-hidden="true">✓</span>}
      </button>
      <button type="button" role="radio" aria-checked={value === "newspaper"} className={cn("rr-sty-op", value === "newspaper" && "rr-sty-on")} onClick={() => onChange("newspaper")}>
        <span className="rr-sty-news"><span className="rr-sty-mast">THE BOLD BOX TIMES</span><span className="rr-sty-hl">{newsHeadline(t)}</span></span>
        <span className="rr-sty-lab">NEWSPAPER · DEV</span>
        {value === "newspaper" && <span className="rr-sty-ok" aria-hidden="true">✓</span>}
      </button>
    </div>
  );
}

export default PopupStylePicker;
