// DEV ONLY: how the reminder will pop up. Slides out of the Quick card, under the reminder box,
// once you start writing; tap a choice and it tucks itself away again.
// Small live previews: the new slide-up sheet, or the newspaper front page.
import { cn } from "@/lib/utils";
import { newsHeadline, type PopupStyle } from "@/lib/popupStyle";

export function PopupStylePicker({ value, onChange, text, open }: { value: PopupStyle; onChange: (v: PopupStyle) => void; text: string; open: boolean }) {
  const t = text?.trim();
  return (
    <div className={cn("rr-sty-drawer", open && "rr-sty-drawer-open")} aria-hidden={!open}>
      <div className="rr-sty-drawer-inner">
        <div className="rr-sty" role="radiogroup" aria-label="How it pops up (dev only)">
          <button type="button" role="radio" tabIndex={open ? 0 : -1} aria-checked={value === "popup"} className={cn("rr-sty-op", value === "popup" && "rr-sty-on")} onClick={() => onChange("popup")}>
            <span className="rr-sty-sheet"><span className="rr-sty-sheet-head" /><span className="rr-sty-sheet-tx">{t || "Your reminder"}</span></span>
            <span className="rr-sty-lab">POP-UP</span>
          </button>
          <button type="button" role="radio" tabIndex={open ? 0 : -1} aria-checked={value === "newspaper"} className={cn("rr-sty-op", value === "newspaper" && "rr-sty-on")} onClick={() => onChange("newspaper")}>
            <span className="rr-sty-news"><span className="rr-sty-mast">THE BOLD BOX TIMES</span><span className="rr-sty-hl">{t ? newsHeadline(t) : "Local hero gets it done"}</span></span>
            <span className="rr-sty-lab">NEWSPAPER · DEV</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default PopupStylePicker;
