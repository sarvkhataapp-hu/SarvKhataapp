import { getShopInvoices } from './invoiceService';
import { getShopItems } from './itemService';

export async function getSalesReport(shopId, startDateStr, endDateStr) {
  const [invoices, items] = await Promise.all([
    getShopInvoices(shopId),
    getShopItems(shopId),
  ]);

  const itemCostMap = {};
  for (const it of items) {
    itemCostMap[it.id] = Number(it.purchase_price || 0);
  }

  const start = new Date(startDateStr);
  start.setHours(0, 0, 0, 0);
  const end = new Date(endDateStr);
  end.setHours(23, 59, 59, 999);

  const filtered = invoices.filter((inv) => {
    if (inv.status === 'cancelled') return false;
    const d = new Date(inv.invoice_date);
    return d >= start && d <= end;
  });

  let totalSales = 0;
  let cashUpiCollected = 0;
  let udhaarGiven = 0;
  let totalGst = 0;
  let estimatedProfit = 0;

  const paymentBreakup = {
    cash: 0,
    upi: 0,
    card: 0,
    udhaar: 0,
    mixed: 0,
  };

  const itemSalesMap = {};

  for (const inv of filtered) {
    const grand = Number(inv.grand_total || 0);
    const paid = Number(inv.paid_amount || 0);
    const due = Math.max(0, grand - paid);

    totalSales += grand;
    cashUpiCollected += paid;
    udhaarGiven += due;
    totalGst += Number(inv.tax_amount || 0);

    const mode = inv.payment_mode || 'cash';
    if (paymentBreakup[mode] !== undefined) {
      paymentBreakup[mode] += grand;
    }

    for (const line of inv.invoice_items || []) {
      const qty = Number(line.qty || 0);
      const rate = Number(line.rate || 0);
      const cost = line.item_id ? itemCostMap[line.item_id] || 0 : 0;
      if (cost > 0) {
        estimatedProfit += (rate - cost) * qty;
      }

      const key = line.item_name || 'Unknown';
      if (!itemSalesMap[key]) {
        itemSalesMap[key] = { name: key, qty: 0, revenue: 0 };
      }
      itemSalesMap[key].qty += qty;
      itemSalesMap[key].revenue += Number(line.total || 0);
    }
  }

  const topItems = Object.values(itemSalesMap)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  return {
    invoiceCount: filtered.length,
    totalSales,
    cashUpiCollected,
    udhaarGiven,
    totalGst,
    estimatedProfit,
    paymentBreakup,
    topItems,
    invoices: filtered,
  };
}

