import { useState, useMemo } from 'react';
import { X, Printer, MessageCircle } from 'lucide-react';
import { formatINR } from '../utils/formatters';

function formatExpMmYy(isoDate) {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length < 2) return isoDate;
  return `${parseInt(parts[1], 10)}/${parts[0].slice(-2)}`;
}

export default function InvoicePrintModal({ shop, invoice, onClose }) {
  const [format, setFormat] = useState('a4'); // 'thermal' | 'a4'

  const isMedical = shop?.shop_type === 'medical';
  const items = invoice?.invoice_items || [];
  const dueAmount = Math.max(
    0,
    Number(invoice?.grand_total || 0) - Number(invoice?.paid_amount || 0)
  );

  const formattedDate = invoice
    ? new Date(invoice.invoice_date).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : '';

  const gstSlabs = useMemo(() => {
    const slabs = {
      5: { label: 'GST 5.00', taxable: 0, tax: 0 },
      12: { label: 'GST 12.00', taxable: 0, tax: 0 },
      18: { label: 'GST 18.00', taxable: 0, tax: 0 },
      0: { label: 'EXEMPT', taxable: 0, tax: 0 },
    };
    for (const it of items) {
      const rate = Number(it.gst_rate || 0);
      const key = slabs[rate] ? rate : 0;
      const tax = Number(it.tax_amount || 0);
      const taxable =
        Number(it.taxable_amount || 0) ||
        Math.max(0, Number(it.total || 0) - tax);
      slabs[key].taxable += taxable;
      slabs[key].tax += tax;
    }
    return slabs;
  }, [items]);

  if (!invoice) return null;

  const totalQty = items.reduce((s, it) => s + Number(it.qty || 0), 0);
  const totalTax = Number(invoice.tax_amount || 0);
  const cgst = Number(invoice.cgst_amount ?? totalTax / 2);
  const sgst = Number(invoice.sgst_amount ?? totalTax / 2);

  const handleWhatsAppShare = () => {
    const lines = [
      `*${shop?.shop_name || 'SarvKhata'}*`,
      `Bill No: ${invoice.invoice_no}`,
      `Date: ${formattedDate}`,
      `Customer: ${invoice.customer_name || 'Walk-in'}`,
      `----------------`,
      ...items.map(
        (it) =>
          `${it.item_name} (${it.qty} ${it.unit}) - ${formatINR(it.total)}`
      ),
      `----------------`,
      `*Grand Total: ${formatINR(invoice.grand_total)}*`,
      `Paid: ${formatINR(invoice.paid_amount)}`,
    ];
    if (dueAmount > 0) {
      lines.push(`*Udhaar Due: ${formatINR(dueAmount)}*`);
    }
    lines.push(`Thank you for shopping with us!`);

    const text = encodeURIComponent(lines.join('\n'));
    const phone = invoice.customer_phone?.replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${text}`
      : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setFormat('thermal')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                format === 'thermal'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Thermal (80mm)
            </button>
            <button
              type="button"
              onClick={() => setFormat('a4')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                format === 'a4'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              A4 GST Invoice
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition"
            >
              <Printer className="h-4 w-4" />
              <span>Print Bill</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Printable Preview Area */}
        <div className="p-3 sm:p-5 overflow-y-auto bg-slate-100 flex justify-center items-start">
          {format === 'thermal' ? (
            <div
              id="invoice-print-area"
              className="bg-white text-slate-900 shadow-sm border border-slate-200 w-[300px] p-4 text-[11px] font-mono"
            >
              {invoice.status === 'cancelled' && (
                <div className="text-center font-bold text-red-600 border-2 border-red-600 py-1 mb-2 uppercase tracking-widest">
                  CANCELLED
                </div>
              )}
              <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
                <div className="font-bold uppercase text-sm">
                  {shop?.shop_name}
                </div>
                {shop?.address && (
                  <div className="text-slate-600 mt-0.5">{shop.address}</div>
                )}
                {shop?.phone && (
                  <div className="text-slate-600">Ph: {shop.phone}</div>
                )}
                {shop?.gstin && (
                  <div className="text-slate-600">GSTIN: {shop.gstin}</div>
                )}
                {isMedical && shop?.drug_license_no && (
                  <div className="text-slate-600">
                    DL No: {shop.drug_license_no}
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-2 border-b border-dashed border-slate-300 pb-2 mb-2">
                <div>
                  <div>
                    <span className="font-semibold">Bill:</span>{' '}
                    {invoice.invoice_no}
                  </div>
                  <div>
                    <span className="font-semibold">To:</span>{' '}
                    {invoice.customer_name || 'Walk-in'}
                  </div>
                  {isMedical && invoice.patient_name && (
                    <div>
                      Pt: {invoice.patient_name}
                      {invoice.patient_age ? ` (${invoice.patient_age})` : ''}
                    </div>
                  )}
                  {isMedical && invoice.doctor_name && (
                    <div>Dr: {invoice.doctor_name}</div>
                  )}
                </div>
                <div className="text-right">
                  <div>{formattedDate}</div>
                  <div className="uppercase font-semibold">
                    {invoice.payment_mode}
                  </div>
                </div>
              </div>

              <table className="w-full border-collapse mb-3">
                <thead>
                  <tr className="border-b border-slate-300 text-left">
                    <th className="py-1">Item</th>
                    <th className="py-1 text-right">Qty</th>
                    <th className="py-1 text-right">Rate</th>
                    <th className="py-1 text-right">Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => (
                    <tr key={it.id || idx} className="border-b border-slate-100">
                      <td className="py-1 pr-1">
                        <div className="font-medium">{it.item_name}</div>
                        {isMedical && (
                          <div className="text-[9px] text-slate-500">
                            {it.batch_no ? `B:${it.batch_no} ` : ''}
                            {it.expiry_date
                              ? `E:${formatExpMmYy(it.expiry_date)} `
                              : ''}
                            {Number(it.mrp) > 0 ? `MRP:${it.mrp}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-1 text-right whitespace-nowrap">
                        {it.qty}{' '}
                        {isMedical && it.sell_mode === 'loose'
                          ? 'Tab'
                          : it.unit}
                      </td>
                      <td className="py-1 text-right">
                        {Number(it.rate).toFixed(2)}
                      </td>
                      <td className="py-1 text-right font-semibold">
                        {Number(it.total).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(invoice.subtotal)}</span>
                </div>
                {Number(invoice.discount_amount) > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>-{formatINR(invoice.discount_amount)}</span>
                  </div>
                )}
                {totalTax > 0 && (
                  <div className="flex justify-between">
                    <span>GST Tax</span>
                    <span>{formatINR(totalTax)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1">
                  <span>Grand Total</span>
                  <span>{formatINR(invoice.grand_total)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid</span>
                  <span>{formatINR(invoice.paid_amount)}</span>
                </div>
                {invoice.payment_split && (
                  <div className="text-[9px] text-slate-600 flex justify-between">
                    <span>
                      Cash:{Number(invoice.payment_split.cash || 0)} UPI:
                      {Number(invoice.payment_split.upi || 0)} Card:
                      {Number(invoice.payment_split.card || 0)}
                    </span>
                  </div>
                )}
                {dueAmount > 0 && (
                  <div className="flex justify-between font-bold text-red-600">
                    <span>Udhaar Due</span>
                    <span>{formatINR(dueAmount)}</span>
                  </div>
                )}
              </div>

              <div className="text-center text-slate-500 mt-4 pt-2 border-t border-dashed border-slate-300">
                Dhanyawad! Visit Again.
              </div>
            </div>
          ) : (
            /* Classic Indian Wholesale / Medical A4 GST Invoice */
            <div
              id="invoice-print-area"
              className="bg-white text-slate-900 w-full border border-slate-800 text-[11px] leading-tight"
            >
              {invoice.status === 'cancelled' && (
                <div className="bg-red-50 text-red-700 font-bold text-center py-1.5 border-b border-red-600 tracking-widest uppercase">
                  *** CANCELLED INVOICE ***
                </div>
              )}
              {/* Top Shop Header */}
              <div className="grid grid-cols-3 items-start border-b border-slate-800 p-2.5">
                <div className="text-[10px] space-y-0.5">
                  {shop?.gstin && (
                    <div>
                      <strong>GSTIN:</strong> {shop.gstin}
                    </div>
                  )}
                  {isMedical && shop?.drug_license_no && (
                    <div>
                      <strong>D.L. No.:</strong> {shop.drug_license_no}
                    </div>
                  )}
                </div>

                <div className="text-center">
                  <div className="text-[9px] text-slate-500 tracking-wider">
                    || SHRI GANESHAI NAMAH ||
                  </div>
                  <div className="text-base font-extrabold uppercase tracking-wide">
                    {shop?.shop_name}
                  </div>
                  {shop?.address && (
                    <div className="text-[10px] text-slate-700">
                      {shop.address}
                    </div>
                  )}
                </div>

                <div className="text-right text-[10px] space-y-0.5">
                  <div className="italic text-slate-600">Original for Buyer</div>
                  {shop?.phone && (
                    <div>
                      <strong>Phone:</strong> {shop.phone}
                    </div>
                  )}
                </div>
              </div>

              {/* Buyer & Invoice Meta */}
              <div className="grid grid-cols-2 border-b border-slate-800">
                <div className="p-2 border-r border-slate-800 space-y-0.5">
                  <div className="font-bold text-xs uppercase">
                    M/s {invoice.customer_name || 'Walk-in Customer'}
                  </div>
                  {invoice.customer_phone && (
                    <div>Ph.No.: {invoice.customer_phone}</div>
                  )}
                  {isMedical && invoice.patient_name && (
                    <div>
                      Patient: {invoice.patient_name}
                      {invoice.patient_age ? ` (${invoice.patient_age})` : ''}
                    </div>
                  )}
                  {isMedical && invoice.doctor_name && (
                    <div>Doctor: {invoice.doctor_name}</div>
                  )}
                </div>

                <div className="p-2 bg-slate-50/70 space-y-1">
                  <div className="text-center font-bold border-b border-slate-300 pb-0.5 uppercase">
                    GST INVOICE - {invoice.payment_mode || 'CASH'}
                  </div>
                  <div className="flex justify-between">
                    <span>
                      <strong>Invoice No.:</strong> {invoice.invoice_no}
                    </span>
                    <span>
                      <strong>Date:</strong> {formattedDate}
                    </span>
                  </div>
                  {invoice.due_date && (
                    <div className="text-right text-[10px]">
                      <strong>Due Date:</strong>{' '}
                      {new Date(invoice.due_date).toLocaleDateString('en-IN')}
                    </div>
                  )}
                </div>
              </div>

              {/* Bordered Items Table */}
              <table className="w-full border-collapse text-[10px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-800 text-left">
                    <th className="p-1 border-r border-slate-300 w-7">Sn.</th>
                    <th className="p-1 border-r border-slate-300 text-right w-10">
                      Qty.
                    </th>
                    <th className="p-1 border-r border-slate-300 text-right w-9">
                      Free
                    </th>
                    <th className="p-1 border-r border-slate-300 w-14">Pack</th>
                    <th className="p-1 border-r border-slate-300">Product</th>
                    <th className="p-1 border-r border-slate-300 w-20">
                      Batch
                    </th>
                    <th className="p-1 border-r border-slate-300 w-11">Exp.</th>
                    <th className="p-1 border-r border-slate-300 w-14">HSN</th>
                    <th className="p-1 border-r border-slate-300 text-right w-14">
                      Mrp
                    </th>
                    <th className="p-1 border-r border-slate-300 text-right w-14">
                      Rate
                    </th>
                    <th className="p-1 border-r border-slate-300 text-right w-10">
                      Sch%
                    </th>
                    <th className="p-1 border-r border-slate-300 text-right w-10">
                      Dis%
                    </th>
                    <th className="p-1 border-r border-slate-300 text-right w-10">
                      GST%
                    </th>
                    <th className="p-1 text-right w-16">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, idx) => (
                    <tr
                      key={it.id || idx}
                      className="border-b border-slate-200"
                    >
                      <td className="p-1 border-r border-slate-200">
                        {idx + 1}.
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {it.qty}
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {it.free_qty || 0}
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        {it.pack_label || it.unit || '-'}
                      </td>
                      <td className="p-1 border-r border-slate-200 font-semibold">
                        {it.item_name}
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        {it.batch_no || '-'}
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        {formatExpMmYy(it.expiry_date)}
                      </td>
                      <td className="p-1 border-r border-slate-200">
                        {it.hsn_code || '-'}
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {Number(it.mrp) > 0 ? Number(it.mrp).toFixed(2) : '-'}
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {Number(it.rate).toFixed(2)}
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {Number(it.scheme_pct || 0).toFixed(2)}
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {Number(it.discount_pct || 0).toFixed(2)}
                      </td>
                      <td className="p-1 border-r border-slate-200 text-right">
                        {Number(it.gst_rate || 0).toFixed(1)}%
                      </td>
                      <td className="p-1 text-right font-semibold">
                        {Number(it.total).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Cash Received / Balance Strip */}
              <div className="flex flex-wrap justify-between px-2 py-1.5 border-t border-b border-slate-800 bg-slate-50 font-semibold text-[10px]">
                <span>
                  PAID: {Number(invoice.paid_amount || 0).toFixed(2)}
                  {invoice.payment_split
                    ? ` (Cash: ${Number(invoice.payment_split.cash || 0)}, UPI: ${Number(invoice.payment_split.upi || 0)}, Card: ${Number(invoice.payment_split.card || 0)})`
                    : ''}
                </span>
                <span>CURR. BILL: {Number(invoice.grand_total || 0).toFixed(2)}</span>
                <span>BALANCE DUE: {dueAmount.toFixed(2)}</span>
              </div>

              {/* Bottom 3-Column Summary */}
              <div className="grid grid-cols-12 border-b border-slate-800 text-[10px]">
                {/* GST Slab Table */}
                <div className="col-span-5 border-r border-slate-800 p-1.5">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr className="border-b border-slate-300 text-left">
                        <th className="py-0.5">GST%</th>
                        <th className="py-0.5 text-right">TAXABLE AMT.</th>
                        <th className="py-0.5 text-right">TAX AMT.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[5, 12, 18, 0].map((rate) => (
                        <tr key={rate}>
                          <td className="py-0.5">{gstSlabs[rate].label}</td>
                          <td className="py-0.5 text-right">
                            {gstSlabs[rate].taxable.toFixed(2)}
                          </td>
                          <td className="py-0.5 text-right">
                            {gstSlabs[rate].tax.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                      <tr className="border-t border-slate-300 font-bold">
                        <td className="py-0.5">TOTAL</td>
                        <td className="py-0.5 text-right">
                          {Object.values(gstSlabs)
                            .reduce((s, x) => s + x.taxable, 0)
                            .toFixed(2)}
                        </td>
                        <td className="py-0.5 text-right">
                          {totalTax.toFixed(2)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Middle Item/Qty Count */}
                <div className="col-span-3 border-r border-slate-800 p-2 space-y-1">
                  <div className="flex justify-between">
                    <span>Total Items :-</span>
                    <strong>{items.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Qty :-</span>
                    <strong>{totalQty}</strong>
                  </div>
                </div>

                {/* Right Totals */}
                <div className="col-span-4 p-2 space-y-0.5">
                  <div className="flex justify-between">
                    <span>SUB TOTAL</span>
                    <span>{Number(invoice.subtotal || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>DISCOUNT</span>
                    <span>
                      {Number(invoice.discount_amount || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>CGST PAYABLE</span>
                    <span>{cgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>SGST PAYABLE</span>
                    <span>{sgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>ROUND OFF</span>
                    <span>{Number(invoice.round_off || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-xs border-t border-slate-400 pt-1 mt-1">
                    <span>GRAND TOTAL</span>
                    <span>{Number(invoice.grand_total || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="grid grid-cols-2 p-2 text-[10px]">
                <div>
                  <div className="font-bold underline">Terms &amp; Conditions</div>
                  <div className="text-slate-600">
                    Goods once sold will not be taken back or exchanged.
                  </div>
                </div>
                <div className="text-right flex flex-col justify-between">
                  <div className="font-bold uppercase">
                    For {shop?.shop_name}
                  </div>
                  <div className="mt-4 text-slate-600">Auth. Sign.</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
