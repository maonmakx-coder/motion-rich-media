/**
 * Phones show the timetable as cards; the full table used for print and PDF stays in the page
 * at desktop width, out of sight.
 */
export const OFFSCREEN_SHEET_STYLE = { position: "absolute", top: 0, left: "-10000px", width: "1000px", pointerEvents: "none" } as const;

const skipped = (node: Node) => node instanceof HTMLElement && node.dataset["pdfSkip"] !== undefined;

/**
 * Saves an element of the page as an A4 landscape PDF. The browser draws the element
 * (so Arabic text keeps its shaping) and the picture is split across pages when long.
 * Elements marked with `data-pdf-skip` (buttons, video links) are left out.
 */
export async function downloadElementAsPdf(element: HTMLElement, fileName: string) {
  const [{ toCanvas }, { jsPDF }] = await Promise.all([import("html-to-image"), import("jspdf")]);
  const canvas = await toCanvas(element, { pixelRatio: 2, backgroundColor: "#ffffff", filter: (node) => !skipped(node) });
  const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  const margin = 24;
  const pageWidth = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight() - margin * 2;
  const scale = pageWidth / canvas.width;
  const sliceHeight = Math.max(1, Math.floor(pageHeight / scale));
  for (let top = 0, page = 0; top < canvas.height; top += sliceHeight, page += 1) {
    const height = Math.min(sliceHeight, canvas.height - top);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = height;
    const context = slice.getContext("2d");
    if (context) {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, slice.width, slice.height);
      context.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
    }
    if (page > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", margin, margin, pageWidth, height * scale);
  }
  pdf.save(fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`);
}

/**
 * Prints only the given element: it is copied, with the page's styles, into a hidden frame
 * (A4 landscape), so the site's header, menus and buttons stay out of the printout.
 */
export function printElement(element: HTMLElement, title: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0;";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const view = frame.contentWindow;
  if (!doc || !view) {
    frame.remove();
    window.print();
    return;
  }
  const clone = element.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("[data-pdf-skip]").forEach((node) => node.remove());
  const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((node) => node.outerHTML).join("");
  doc.open();
  doc.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title></title>${styles}<style>@page{size:A4 landscape;margin:10mm}html,body{background:#fff!important}body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style></head><body></body></html>`);
  doc.close();
  doc.title = title;
  doc.body.appendChild(doc.importNode(clone, true));
  const cleanup = () => setTimeout(() => frame.remove(), 500);
  const run = () => {
    view.focus();
    view.addEventListener("afterprint", cleanup, { once: true });
    view.print();
    setTimeout(cleanup, 60_000);
  };
  // Give the copied stylesheets and fonts a moment to load before printing.
  const ready = doc.fonts?.ready ?? Promise.resolve();
  void Promise.race([ready, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => setTimeout(run, 150));
}
