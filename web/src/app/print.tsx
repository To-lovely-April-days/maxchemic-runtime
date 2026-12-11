import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * 打印成 PDF：把报告放到页面最外层，交给浏览器打印（「另存为 PDF」），打印完（或取消）拿掉。
 * 和实验报告用的是同一个办法（pages/history/Report.tsx）；动力学报告、DOE 报告用这一个。
 */
const PRINT_CSS = `
#mc-print { display: none; }
@media print {
  body.mc-printing > *:not(#mc-print) { display: none !important; }
  body.mc-printing #mc-print { display: block; }
  @page { size: A4; margin: 14mm 14mm 16mm; }
}
`;

export function PrintPortal({ children, onDone, delayMs = 600 }: { children: ReactNode; onDone: () => void; delayMs?: number }) {
  const [host] = useState(() => { const el = document.createElement("div"); el.id = "mc-print"; return el; });
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = PRINT_CSS;
    document.head.appendChild(style);
    document.body.appendChild(host);
    document.body.classList.add("mc-printing");
    const after = () => { document.body.classList.remove("mc-printing"); onDone(); };
    window.addEventListener("afterprint", after, { once: true });
    const t = setTimeout(() => window.print(), delayMs);   // 等曲线量好宽度、画好
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", after);
      document.body.classList.remove("mc-printing");
      host.remove();
      style.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(children, host);
}
