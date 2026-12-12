/**
 * Receipts (POS-09): 80 mm and 58 mm thermal rolls and A4, English, Urdu or both. Built as a small self-contained HTML
 * page and printed from a hidden frame, so the page size, margins and fonts are exactly the receipt's and the app's
 * own screen never prints. The cash drawer opens through the receipt printer ("open drawer on print" in the printer
 * driver), which is how RJ11 drawers work with every common thermal printer.
 */
import JsBarcode from "jsbarcode";
import type { Schemas } from "@/lib/api/client";
import { BRAND } from "@/lib/brand";
import { date, dateTime, money, qty } from "@/lib/format";
import { addMoney } from "@/lib/money";

export type ReceiptView = Schemas["ReceiptView"];
export type ReceiptSize = "MM80" | "MM58" | "A4";

const esc = (s: string | null | undefined) =>
  (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const UR: Record<string, string> = {
  invoice: "رسید",
  item: "آئٹم",
  qty: "تعداد",
  amount: "رقم",
  subtotal: "کل",
  discount: "رعایت",
  tax: "ٹیکس",
  total: "کل رقم",
  paid: "ادا شدہ",
  change: "بقایا واپس",
  due: "باقی",
  savings: "آپ کی بچت",
  thanks: "شکریہ",
  cashier: "کیشیئر",
  customer: "گاہک",
};

function label(lang: string, en: string, key: keyof typeof UR) {
  if (lang === "UR") return `<span class="ur">${UR[key]}</span>`;
  if (lang === "BOTH") return `${en} <span class="ur">${UR[key]}</span>`;
  return en;
}

const METHOD: Record<string, string> = {
  CASH: "Cash",
  CARD: "Card",
  JAZZCASH: "JazzCash",
  EASYPAISA: "Easypaisa",
  BANK: "Bank transfer",
  CREDIT_NOTE: "Credit note",
  ACCOUNT: "On account",
  POINTS: "Loyalty points",
  ADVANCE: "Advance paid",
  EXCHANGE: "Exchange",
  CHEQUE: "Cheque",
};

/** Real Code 128 bars for the bill number; plain text where there is no DOM (tests). */
function barcode(value: string, small: boolean) {
  if (typeof document === "undefined") return esc(value);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svg, value, { format: "CODE128", width: small ? 1 : 1.4, height: 34, fontSize: 11, margin: 0 });
  svg.setAttribute("style", "max-width:100%;height:auto");
  return svg.outerHTML;
}

export function receiptHtml(r: ReceiptView, sizeOverride?: ReceiptSize, copy?: string): string {
  const size = (sizeOverride ?? r.size ?? "MM80") as ReceiptSize;
  const lang = r.language ?? "EN";
  const s = r.sale;
  const a4 = size === "A4";
  const small = size === "MM58";
  const roll = small ? "58" : "80";
  const L = (en: string, key: keyof typeof UR) => label(lang, en, key);
  const lines = s.lines
    .map((l, i) => {
      const name = esc(l.productName);
      const meta = [l.serial ? `IMEI ${esc(l.serial)}` : "", l.batchNo ? `Batch ${esc(l.batchNo)}${l.expiry ? " exp " + esc(date(l.expiry)) : ""}` : "", l.warrantyUntil ? `Warranty till ${esc(date(l.warrantyUntil))}` : ""]
        .filter(Boolean)
        .join(" · ");
      const disc = l.discount && l.discount !== "0.00" ? `<div class="muted">Discount −${money(l.discount, false)}</div>` : "";
      const info = (meta ? `<div class="muted">${meta}</div>` : "") + disc;
      const numbers = `<td class="r">${money(l.price, false)}</td><td class="r">${money(l.total, false)}</td>`;
      if (a4) return `<tr><td>${i + 1}</td><td>${name}${info}</td><td class="r">${qty(l.qty)} ${esc(l.unitName)}</td>${numbers}</tr>`;
      return `<tr><td colspan="3" class="name">${name}${info}</td></tr><tr class="nums"><td>${qty(l.qty)} ${esc(l.unitName)} ×</td>${numbers}</tr>`;
    })
    .join("");
  const row = (k: string, v: string, cls = "") => `<tr class="${cls}"><td>${k}</td><td class="r">${v}</td></tr>`;
  const payments = s.payments
    .filter((p) => p.kind !== "REFUND")
    .map((p) => row(esc(METHOD[p.method] ?? p.method) + (p.reference ? ` <span class="muted">${esc(p.reference)}</span>` : ""), money(p.tendered ?? p.amount, false)))
    .join("");
  const discount = s.lineDiscount !== "0.00" || s.billDiscount !== "0.00";
  const totalDiscount = addMoney(s.lineDiscount, s.billDiscount);

  const logo = r.logoFileId ? `<img class="logo" src="/api/v1/files/${r.logoFileId}" alt="">` : "";
  const shop = [
    `<h1>${esc(r.businessName)}</h1>`,
    r.urduName && lang !== "EN" ? `<div class="ur urname">${esc(r.urduName)}</div>` : "",
    r.address ? `<div>${esc(r.address)}</div>` : "",
    r.phones ? `<div>Ph: ${esc(r.phones)}</div>` : "",
    r.ntn ? `<div>NTN ${esc(r.ntn)}${r.strn ? ` · STRN ${esc(r.strn)}` : ""}</div>` : "",
    r.header ? `<div class="note">${esc(r.header)}</div>` : "",
  ].join("");
  const token = s.tokenNo
    ? `<div class="token">Token #${s.tokenNo}<small>${esc(s.orderType === "DINE_IN" ? `Dine-in · Table ${s.tableNo ?? ""}` : s.orderType === "DELIVERY" ? "Delivery" : "Takeaway")}</small></div>`
    : "";
  const meta = `<table class="meta">
${row(L("Invoice", "invoice"), `<b>${esc(s.number)}</b>`)}
${row("Date", esc(`${date(s.at)}, ${new Date(s.at).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" })}`))}
${row(L("Cashier", "cashier"), esc(s.cashierName))}
${s.customerName ? row(L("Customer", "customer"), esc(s.customerName) + (s.customerPhone ? `<br>${esc(s.customerPhone)}` : "")) : ""}
${s.branchName ? row("Branch", esc(s.branchName)) : ""}
</table>`;
  const stamps = [copy ? esc(copy) : "", s.status === "CANCELLED" ? "CANCELLED" : ""].filter(Boolean).map((t) => `<div class="stamp">${t}</div>`).join("");
  const head = a4
    ? `<tr><th>#</th><th>${L("Item", "item")}</th><th class="r">${L("Qty", "qty")}</th><th class="r">Rate</th><th class="r">${L("Amount", "amount")}</th></tr>`
    : `<tr><th>${L("Item", "item")} / ${L("Qty", "qty")}</th><th class="r">Rate</th><th class="r">${L("Amount", "amount")}</th></tr>`;
  const items = `<table class="items"><thead>${head}</thead><tbody>${lines}</tbody></table>`;
  const totals = `<table class="totals">
${row("Items", String(s.lines.length))}
${row(L("Subtotal", "subtotal"), money(s.subtotal, false))}
${discount ? row(L("Discount", "discount"), "−" + money(totalDiscount, false)) : ""}
${r.showTax && s.tax !== "0.00" ? row(L("Tax", "tax"), money(s.tax, false)) : ""}
${row(L("Total", "total"), money(s.total), "grand")}
${payments}
${s.change !== "0.00" ? row(L("Change", "change"), money(s.change, false), "strong") : ""}
${s.due !== "0.00" ? row(L("Due", "due"), money(s.due, false), "strong") : ""}
${s.promoDiscount && s.promoDiscount !== "0.00" ? row("Offers" + (s.couponCode ? ` (${esc(s.couponCode)})` : ""), "−" + money(s.promoDiscount, false)) : ""}
${s.pointsUsed ? row("Points used", String(s.pointsUsed)) : ""}
${s.pointsEarned ? row("Points earned", String(s.pointsEarned)) : ""}
</table>`;
  const foot = `<div class="foot">
${r.showSavings && r.savings && r.savings !== "0.00" ? `<div class="saved">${L("You saved", "savings")} ${money(r.savings)}</div>` : ""}
${r.returnPolicy ? `<div class="muted">${esc(r.returnPolicy)}</div>` : ""}
<div class="thanks">${r.footer ? esc(r.footer) : L("Thank you", "thanks")}</div>
${r.showBarcode ? `<div class="bars">${barcode(s.number, small)}</div>` : ""}
<div class="muted">${esc(BRAND.product)}</div>
</div>`;

  const body = a4
    ? `<header><div class="shop">${logo}${shop}</div><div class="doc"><h2>INVOICE</h2>${meta}</div></header>${stamps}${token}${items}${totals}${foot}`
    : `<div class="shop">${logo}${shop}</div>${token}<div class="band">SALES RECEIPT</div>${meta}${stamps}${items}${totals}${foot}`;

  const css = a4
    ? `@page { size: A4; margin: 12mm; }
.receipt { width: 186mm; margin: 0 auto; }
header { display: flex; justify-content: space-between; gap: 10mm; border-bottom: 2px solid #000; padding-bottom: 4mm; }
.doc { min-width: 70mm; } h2 { margin: 0 0 2mm; font-size: 24px; letter-spacing: 3px; text-align: right; }
.items { margin-top: 6mm; } .items th { background: #eee; border-bottom: 1px solid #000; padding: 6px; } .items td { padding: 6px; border-bottom: 1px solid #ddd; }
.items tr { break-inside: avoid; }
.totals { width: 75mm; margin: 4mm 0 0 auto; break-inside: avoid; } .totals td { padding: 2px 6px; }
.foot { text-align: center; margin-top: 10mm; border-top: 1px solid #ccc; padding-top: 3mm; }`
    : `@page { size: ${roll}mm 297mm; margin: 0; }
.receipt { width: ${small ? "50mm" : "72mm"}; margin: 0 auto; padding: 2mm 0; }
.shop, .foot { text-align: center; }
.band { text-align: center; font-weight: 700; letter-spacing: 2px; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 2px 0; margin: 5px 0 3px; }
.items { margin-top: 4px; } .items th { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 2px 0; }
.items .name { font-weight: 700; padding-top: 3px; } .items .r { padding-left: 4px; }
.totals { border-top: 1px dashed #000; margin-top: 4px; }
.foot { border-top: 1px dashed #000; margin-top: 5px; padding-top: 4px; }`;

  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(s.number)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;700&display=swap">
<style>
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: ${small ? "10px" : a4 ? "12px" : "11.5px"}/1.4 Arial, Helvetica, sans-serif; font-variant-numeric: tabular-nums; color: #000; background: #fff; }
h1 { font-size: ${small ? "14px" : a4 ? "22px" : "18px"}; margin: 0 0 2px; text-transform: uppercase; letter-spacing: 0.5px; }
table { width: 100%; border-collapse: collapse; } td, th { padding: 1px 0; vertical-align: top; text-align: left; }
.r { text-align: right; white-space: nowrap; } .muted { color: #333; font-size: 0.9em; font-weight: 400; }
.ur { font-family: "Noto Nastaliq Urdu", serif; direction: rtl; line-height: 1.9; } .urname { font-size: 1.2em; }
.note { margin-top: 3px; }
.stamp { text-align: center; font-weight: 700; border: 1px solid #000; margin: 4px 0; letter-spacing: 1px; }
.token { text-align: center; font-size: 22px; font-weight: 700; margin-top: 4px; } .token small { display: block; font-size: 11px; font-weight: 400; }
.totals .grand td { font-size: 1.4em; font-weight: 700; border-top: 2px solid #000; border-bottom: 2px solid #000; padding-top: 4px; padding-bottom: 4px; }
.totals .strong td { font-weight: 700; }
.saved, .thanks { font-weight: 700; margin: 3px 0; } .bars { margin: 5px 0 3px; }
img.logo { display: block; max-width: 40mm; max-height: 18mm; margin: ${a4 ? "0 0 3mm" : "0 auto 4px"}; }
${css}
</style></head><body${a4 ? "" : ` data-roll="${roll}"`}><div class="receipt">${body}</div></body></html>`;
}

/** A roll has no fixed height and CSS cannot say so, so the page is sized to what was actually laid out. */
export function fitRollPage(doc: Document) {
  const roll = doc.body.dataset.roll;
  if (!roll) return;
  const height = Math.ceil((doc.body.scrollHeight * 25.4) / 96) + 3;
  const style = doc.createElement("style");
  style.textContent = `@page { size: ${roll}mm ${height}mm; margin: 0; }`;
  doc.head.appendChild(style);
}

/** Prints an HTML page from a hidden frame (waits for the logo and the Urdu font). */
export function printHtml(html: string): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:210mm;height:0;border:0;visibility:hidden";
    document.body.appendChild(frame);
    const done = () => {
      setTimeout(() => frame.remove(), 1000);
      resolve();
    };
    frame.onload = async () => {
      const w = frame.contentWindow;
      if (!w) return done();
      try {
        await Promise.race([w.document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
      }
      catch {
        // Print with the fallback font.
      }
      fitRollPage(w.document);
      // "Save as PDF" takes its file name from the page title.
      const title = document.title;
      document.title = w.document.title || title;
      w.focus();
      w.print();
      document.title = title;
      done();
    };
    frame.srcdoc = html;
  });
}

/** Z-report (till closing) on the receipt printer. */
export function zReportHtml(z: Schemas["ZReport"], shopName: string, size: ReceiptSize = "MM80"): string {
  const s = z.session;
  const width = size === "A4" ? "120mm" : size === "MM58" ? "48mm" : "72mm";
  const row = (k: string, v: string | null | undefined, strong = false) =>
    `<tr${strong ? ' style="font-weight:700"' : ""}><td>${esc(k)}</td><td style="text-align:right">${v == null ? "—" : esc(v)}</td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>Z report</title><style>
@page { size: ${size === "A4" ? "A4" : size === "MM58" ? "58mm auto" : "80mm auto"}; margin: 3mm; }
body { margin: 0; font: 11px/1.4 ui-monospace, Consolas, monospace; color: #000; }
.r { width: ${width}; margin: 0 auto; } h1 { font-size: 14px; text-align: center; margin: 0 0 2px; }
table { width: 100%; border-collapse: collapse; } hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
</style></head><body${size === "A4" ? "" : ` data-roll="${size === "MM58" ? "58" : "80"}"`}><div class="r">
<h1>${esc(shopName)}</h1><div style="text-align:center">Z REPORT · ${esc(s.tillName)} · ${esc(s.branchName)}</div><hr>
<table>${row("Cashier", s.userName)}${row("Opened", dateTime(s.openedAt))}${row("Closed", s.closedAt ? dateTime(s.closedAt) : "still open")}</table><hr>
<table>${row("Sales", String(z.sales))}${row("Gross sales", money(z.grossSales, false))}${row("Discounts", money(z.discounts, false))}${row("Returns (" + z.returns + ")", money(z.returnsValue, false))}${row("Cancelled bills", String(z.cancelled))}${row("Tax", money(z.tax, false))}${row("Net sales", money(z.netSales, false), true)}</table><hr>
<table>${z.payments.map((p) => row(METHOD[p.method] ?? p.method, money(p.amount, false))).join("")}</table><hr>
<table>${row("Opening float", money(z.openingFloat, false))}${row("+ Cash sales", money(z.cashSales, false))}${row("+ Cash received", money(z.cashReceipts, false))}${row("+ Cash in", money(z.cashIn, false))}${row("− Cash refunds", money(z.cashRefunds, false))}${row("− Cash out", money(z.cashOut, false))}${row("− Expenses", money(z.cashExpenses, false))}${row("− Used phones bought", money(z.cashBuybacks, false))}${row("Expected cash", money(z.expectedCash, false), true)}${row("Counted cash", z.countedCash ? money(z.countedCash, false) : null, true)}${row("Difference", z.difference ? money(z.difference, false) : null, true)}</table><hr>
<div style="text-align:center">Signature ____________________</div>
</div></body></html>`;
}
