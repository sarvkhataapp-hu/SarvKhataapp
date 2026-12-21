import { getOfflineQueue, removeOfflineQueueItem } from '../db/offlineDb';
import { createInvoice } from './invoiceService';
import { addKhataEntry } from './khataService';
import { addMilkCollection } from './milkService';
import { createPurchaseInvoice } from './purchaseService';
import { createVoucher } from './voucherService';

export async function getPendingSyncCount(shopId) {
  if (!shopId) return 0;
  const queue = await getOfflineQueue(shopId);
  return queue.length;
}

export async function syncOfflineQueue(shopId) {
  if (!shopId || !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }

  const queue = await getOfflineQueue(shopId);
  let synced = 0;
  let failed = 0;

  for (const item of queue) {
    try {
      if (item.action_type === 'create_invoice') {
        await createInvoice(
          shopId,
          item.payload.invoicePayload,
          item.payload.cartItems
        );
      } else if (item.action_type === 'khata_entry') {
        await addKhataEntry(shopId, item.payload);
      } else if (item.action_type === 'milk_collection') {
        await addMilkCollection(shopId, item.payload);
      } else if (item.action_type === 'create_purchase') {
        await createPurchaseInvoice(
          shopId,
          item.payload.purchasePayload,
          item.payload.lineItems
        );
      } else if (item.action_type === 'create_voucher') {
        await createVoucher(shopId, item.payload);
      }
      await removeOfflineQueueItem(item.id);
      synced += 1;
    } catch (err) {
      console.error('Sync failed for queue item:', item.id, err);
      failed += 1;
    }
  }

  return { synced, failed };
}

