import { Printer, X } from 'lucide-react';
import { formatINR } from '../utils/formatters';

export default function MilkBillPrintModal({ mode, data, shop, paperSize = '58mm', onClose }) {
  if (!data) return null;

  const dairyName = shop?.shop_name || 'Milk Dairy';
  const dairyAddress = shop?.address || '';
  const dairyPhone = shop?.phone || '';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:bg-white print:p-0 print:static">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col print:shadow-none print:max-h-none print:rounded-none">
        {/* Toolbar (hidden on print) */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 print:hidden">
          <h3 className="font-bold text-slate-900 text-sm">
            {mode === 'passbook'
              ? 'Member Passbook Report (A4 Print / PDF)'
              : mode === 'sale'
              ? `Sales Thermal Slip (${paperSize})`
              : `Milk Collection Slip (${paperSize})`}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
            >
              <Printer className="h-4 w-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Body */}
        <div id="invoice-print-area" className="p-5 overflow-y-auto print:p-0 print:overflow-visible">
          {mode === 'passbook' ? (
            <PassbookBody
              data={data}
              dairyName={dairyName}
              dairyAddress={dairyAddress}
              dairyPhone={dairyPhone}
            />
          ) : (
            <ThermalSlipBody
              mode={mode}
              data={data}
              paperSize={paperSize}
              dairyName={dairyName}
              dairyAddress={dairyAddress}
              dairyPhone={dairyPhone}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ThermalSlipBody({ mode, data, paperSize, dairyName, dairyAddress, dairyPhone }) {
  const widthClass = paperSize === '80mm' ? 'max-w-[300px]' : 'max-w-[220px]';

  return (
    <div
      className={`mx-auto ${widthClass} bg-white border border-dashed border-slate-300 print:border-none p-4 font-mono text-[11px] leading-snug text-black`}
    >
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        <div className="font-bold text-sm uppercase">{dairyName}</div>
        {dairyAddress && <div className="text-[10px]">{dairyAddress}</div>}
        {dairyPhone && <div className="text-[10px]">Ph: {dairyPhone}</div>}
      </div>

      {mode === 'test' ? (
        <div className="text-center py-4 space-y-1">
          <div className="font-bold">*** TEST RECEIPT ({paperSize}) ***</div>
          <div>Printer is Working!</div>
          <div className="text-[10px]">{new Date().toLocaleString()}</div>
        </div>
      ) : mode === 'sale' ? (
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{data.date}</span>
          </div>
          <div className="flex justify-between border-b border-dashed border-black pb-1">
            <span>To:</span>
            <span className="text-right font-bold">{data.farmer_name}</span>
          </div>
          <div className="flex justify-between">
            <span>Item:</span>
            <span>{data.item_name}</span>
          </div>
          <div className="flex justify-between">
            <span>Qty:</span>
            <span>{data.qty}</span>
          </div>
          <div className="flex justify-between">
            <span>Rate:</span>
            <span>{Number(data.rate || 0).toFixed(2)}</span>
          </div>
          {Number(data.discount || 0) > 0 && (
            <div className="flex justify-between">
              <span>Disc:</span>
              <span>-{Number(data.discount).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-xs border-t border-dashed border-black pt-1 mt-1">
            <span>NET TOTAL:</span>
            <span>₹ {Number(data.amount || 0).toFixed(2)}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>{data.collection_date}</span>
            <span className="uppercase font-bold">{data.shift}</span>
          </div>
          <div className="border-b border-dashed border-black pb-1 font-bold">
            {data.farmer_code ? `${data.farmer_code}-` : ''}
            {data.farmer_name}
          </div>
          <div className="flex justify-between">
            <span>Weight:</span>
            <span>{Number(data.qty_litres || 0).toFixed(2)} L</span>
          </div>
          <div className="flex justify-between">
            <span>FAT:</span>
            <span>{data.fat != null ? `${Number(data.fat).toFixed(1)} %` : '-'}</span>
          </div>
          <div className="flex justify-between">
            <span>SNF:</span>
            <span>{data.snf != null ? Number(data.snf).toFixed(1) : '-'}</span>
          </div>
          <div className="flex justify-between">
            <span>Rate:</span>
            <span>₹ {Number(data.rate_per_litre || 0).toFixed(2)}/L</span>
          </div>
          <div className="flex justify-between font-bold text-xs border-t border-dashed border-black pt-1 mt-1">
            <span>TOTAL:</span>
            <span>₹ {Number(data.total_amount || 0).toFixed(2)}</span>
          </div>
          {data.balance != null && (
            <div className="flex justify-between font-bold text-xs border-t border-dashed border-black pt-1 mt-1">
              <span>BALANCE:</span>
              <span>₹ {Number(data.balance).toFixed(2)}</span>
            </div>
          )}
        </div>
      )}

      <div className="text-center border-t border-dashed border-black mt-2 pt-2 text-[10px]">
        Thank You!
      </div>
    </div>
  );
}

function PassbookBody({ data, dairyName, dairyAddress, dairyPhone }) {
  const {
    farmerName,
    farmerCode,
    startDate,
    endDate,
    mergedRows,
    totals,
    deductions,
    payments,
  } = data;

  const subtotal = Number(totals.billAmt) - Number(totals.paidInRange);

  return (
    <div className="text-black text-[11px] space-y-4">
      {/* Header */}
      <div className="text-center border-b-2 border-black pb-3">
        <h1 className="text-xl font-bold uppercase tracking-wide">{dairyName}</h1>
        {dairyAddress && <div className="text-xs text-slate-700">{dairyAddress}</div>}
        {dairyPhone && <div className="text-xs text-slate-700">Ph: {dairyPhone}</div>}
        <div className="italic text-xs mt-1">Member Passbook Report</div>
        <div className="text-xs font-medium mt-0.5">
          {startDate} to {endDate}
        </div>
        <div className="font-bold text-sm mt-1">
          Name: {farmerName} {farmerCode ? `(Code: ${farmerCode})` : ''}
        </div>
      </div>

      {/* Double-level Morning/Evening Table */}
      <table className="w-full border-collapse border border-black text-center text-[10px]">
        <thead>
          <tr className="bg-slate-200 font-bold">
            <th rowSpan={2} className="border border-black px-1.5 py-1 text-left">
              Date
            </th>
            <th colSpan={5} className="border border-black px-1 py-1">
              Morning Shift
            </th>
            <th colSpan={5} className="border border-black px-1 py-1">
              Evening Shift
            </th>
            <th colSpan={2} className="border border-black px-1 py-1">
              Total
            </th>
          </tr>
          <tr className="bg-slate-100 font-semibold">
            {['Qty', 'Fat', 'SNF', 'Rate', 'Amt', 'Qty', 'Fat', 'SNF', 'Rate', 'Amt', 'Qty', 'Amt'].map(
              (h, idx) => (
                <th key={idx} className="border border-black px-1 py-1">
                  {h}
                </th>
              )
            )}
          </tr>
        </thead>
        <tbody>
          {mergedRows.map((row) => {
            const m = row.morning;
            const e = row.evening;
            const dayQty = Number(m?.qty_litres || 0) + Number(e?.qty_litres || 0);
            const dayAmt = Number(m?.total_amount || 0) + Number(e?.total_amount || 0);
            return (
              <tr key={row.date} className="even:bg-slate-50">
                <td className="border border-black px-1.5 py-0.5 text-left whitespace-nowrap">
                  {row.date}
                </td>
                <td className="border border-black px-1 py-0.5">{m ? Number(m.qty_litres).toFixed(1) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{m?.fat != null ? Number(m.fat).toFixed(1) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{m?.snf != null ? Number(m.snf).toFixed(1) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{m ? Number(m.rate_per_litre).toFixed(2) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{m ? Number(m.total_amount).toFixed(2) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{e ? Number(e.qty_litres).toFixed(1) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{e?.fat != null ? Number(e.fat).toFixed(1) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{e?.snf != null ? Number(e.snf).toFixed(1) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{e ? Number(e.rate_per_litre).toFixed(2) : '-'}</td>
                <td className="border border-black px-1 py-0.5">{e ? Number(e.total_amount).toFixed(2) : '-'}</td>
                <td className="border border-black px-1 py-0.5 font-semibold">{dayQty.toFixed(1)}</td>
                <td className="border border-black px-1 py-0.5 font-semibold">{dayAmt.toFixed(2)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Averages */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold border-y border-black py-2">
        <div>Total Qty: {totals.totalQty.toFixed(2)} L</div>
        <div>Avg Fat: {totals.avgFat.toFixed(2)} %</div>
        <div>Avg SNF: {totals.avgSnf.toFixed(2)} %</div>
        <div className="sm:text-right">Avg Rate: ₹ {totals.avgRate.toFixed(2)}</div>
      </div>

      {/* PAYABLE & DEDUCTIONS Boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="border border-black">
          <div className="bg-slate-800 text-white font-bold px-2.5 py-1 text-[10px] uppercase">
            Payable
          </div>
          <table className="w-full text-[11px]">
            <tbody>
              <tr className="border-b border-slate-300">
                <td className="px-2.5 py-1">Total Milk Amount</td>
                <td className="px-2.5 py-1 text-right font-medium">{formatINR(totals.billAmt)}</td>
              </tr>
              <tr className="border-b border-slate-300 bg-slate-50">
                <td className="px-2.5 py-1">Received (Payments in Period)</td>
                <td className="px-2.5 py-1 text-right font-medium">{formatINR(totals.paidInRange)}</td>
              </tr>
              <tr className="font-bold">
                <td className="px-2.5 py-1">Subtotal</td>
                <td className="px-2.5 py-1 text-right">{formatINR(subtotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="border border-black">
          <div className="bg-slate-800 text-white font-bold px-2.5 py-1 text-[10px] uppercase">
            Deductions (Advance / Feed / Sales)
          </div>
          <table className="w-full text-[11px]">
            <tbody>
              {deductions.length === 0 ? (
                <tr className="border-b border-slate-300 text-slate-400">
                  <td className="px-2.5 py-1" colSpan={2}>
                    No deductions
                  </td>
                </tr>
              ) : (
                deductions.map((d) => (
                  <tr key={d.id} className="border-b border-slate-300">
                    <td className="px-2.5 py-1">
                      {d.date} {d.item_name}
                    </td>
                    <td className="px-2.5 py-1 text-right">{formatINR(d.amount)}</td>
                  </tr>
                ))
              )}
              <tr className="font-bold">
                <td className="px-2.5 py-1">Total Deductions</td>
                <td className="px-2.5 py-1 text-right">{formatINR(totals.totalDeductions)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Payments to Farmer detail (if any) */}
      {payments.length > 0 && (
        <div className="border border-black">
          <div className="bg-slate-200 font-bold px-2.5 py-1 text-[10px] uppercase">
            Payments Given to Farmer in Period
          </div>
          <table className="w-full text-[11px]">
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-t border-slate-300">
                  <td className="px-2.5 py-1">{p.payment_date}</td>
                  <td className="px-2.5 py-1">{p.payment_mode || 'Cash'}</td>
                  <td className="px-2.5 py-1 text-right font-medium">{formatINR(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* NET PAYABLE Highlight Box */}
      <div className="flex justify-center pt-1">
        <div className="bg-slate-900 text-white rounded-lg px-10 py-3 text-center">
          <div className="text-[10px] uppercase tracking-wider opacity-80">Net Payable</div>
          <div className="text-xl font-bold">{formatINR(totals.netPayable)}</div>
        </div>
      </div>

      <div className="text-center italic text-[10px] text-slate-600 pt-1">
        Have a nice day!
      </div>
    </div>
  );
}

