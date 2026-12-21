import Dexie from 'dexie';

export const offlineDb = new Dexie('SarvKhataDB');

offlineDb.version(6).stores({
  shops: 'id, owner_id, shop_type',
  items: 'id, shop_id, name, sku_barcode, batch_no, is_active',
  item_batches: 'id, shop_id, item_id, batch_no, expiry_date',
  parties: 'id, shop_id, name, party_type, phone',
  invoices: 'id, shop_id, party_id, invoice_no, invoice_date',
  invoice_items: 'id, shop_id, invoice_id, item_id',
  khata_ledger: 'id, shop_id, party_id, invoice_id, entry_date',
  milk_collections: 'id, shop_id, farmer_id, collection_date, shift, is_settled',
  vouchers: 'id, shop_id, party_id, voucher_no, voucher_type, voucher_date',
  offline_queue: '++id, shop_id, action_type, created_at',
});

export async function cacheShop(shop) {
  if (!shop) return;
  await offlineDb.shops.put(shop);
}

export async function getCachedShopByOwner(ownerId) {
  if (!ownerId) return null;
  return await offlineDb.shops.where('owner_id').equals(ownerId).first();
}

export async function cacheItems(shopId, items) {
  if (!shopId || !Array.isArray(items)) return;
  await offlineDb.transaction('rw', offlineDb.items, async () => {
    await offlineDb.items.where('shop_id').equals(shopId).delete();
    if (items.length > 0) {
      await offlineDb.items.bulkPut(items);
    }
  });
}

export async function getCachedItems(shopId) {
  if (!shopId) return [];
  return await offlineDb.items
    .where('shop_id')
    .equals(shopId)
    .filter((item) => item.is_active !== false)
    .toArray();
}

export async function upsertCachedItem(item) {
  if (!item) return;
  await offlineDb.items.put(item);
}

export async function removeCachedItem(itemId) {
  if (!itemId) return;
  await offlineDb.items.delete(itemId);
}

export async function cacheItemBatches(shopId, batches) {
  if (!shopId || !Array.isArray(batches)) return;
  await offlineDb.transaction('rw', offlineDb.item_batches, async () => {
    await offlineDb.item_batches.where('shop_id').equals(shopId).delete();
    if (batches.length > 0) {
      await offlineDb.item_batches.bulkPut(batches);
    }
  });
}

export async function getCachedItemBatches(shopId, itemId = null) {
  if (!shopId) return [];
  const rows = await offlineDb.item_batches.where('shop_id').equals(shopId).toArray();
  return itemId ? rows.filter((b) => b.item_id === itemId) : rows;
}

export async function upsertCachedItemBatch(batch) {
  if (!batch) return;
  await offlineDb.item_batches.put(batch);
}

export async function cacheParties(shopId, parties) {
  if (!shopId || !Array.isArray(parties)) return;
  await offlineDb.transaction('rw', offlineDb.parties, async () => {
    await offlineDb.parties.where('shop_id').equals(shopId).delete();
    if (parties.length > 0) {
      await offlineDb.parties.bulkPut(parties);
    }
  });
}

export async function getCachedParties(shopId) {
  if (!shopId) return [];
  return await offlineDb.parties.where('shop_id').equals(shopId).toArray();
}

export async function upsertCachedParty(party) {
  if (!party) return;
  await offlineDb.parties.put(party);
}

export async function cacheInvoices(shopId, invoices) {
  if (!shopId || !Array.isArray(invoices)) return;
  await offlineDb.transaction('rw', offlineDb.invoices, offlineDb.invoice_items, async () => {
    await offlineDb.invoices.where('shop_id').equals(shopId).delete();
    await offlineDb.invoice_items.where('shop_id').equals(shopId).delete();
    if (invoices.length > 0) {
      const invRows = invoices.map(({ invoice_items, ...rest }) => rest);
      const itemRows = invoices.flatMap((inv) => inv.invoice_items || []);
      await offlineDb.invoices.bulkPut(invRows);
      if (itemRows.length > 0) {
        await offlineDb.invoice_items.bulkPut(itemRows);
      }
    }
  });
}

export async function getCachedInvoices(shopId) {
  if (!shopId) return [];
  const invs = await offlineDb.invoices.where('shop_id').equals(shopId).toArray();
  const allItems = await offlineDb.invoice_items.where('shop_id').equals(shopId).toArray();
  const itemsByInv = {};
  for (const it of allItems) {
    if (!itemsByInv[it.invoice_id]) itemsByInv[it.invoice_id] = [];
    itemsByInv[it.invoice_id].push(it);
  }
  return invs
    .map((inv) => ({ ...inv, invoice_items: itemsByInv[inv.id] || [] }))
    .sort((a, b) => new Date(b.invoice_date) - new Date(a.invoice_date));
}

export async function upsertCachedInvoice(invoice, items = []) {
  if (!invoice) return;
  await offlineDb.invoices.put(invoice);
  if (items.length > 0) {
    await offlineDb.invoice_items.bulkPut(items);
  }
}

export async function cacheKhataEntries(shopId, partyId, entries) {
  if (!shopId || !partyId || !Array.isArray(entries)) return;
  await offlineDb.transaction('rw', offlineDb.khata_ledger, async () => {
    await offlineDb.khata_ledger
      .where('shop_id')
      .equals(shopId)
      .filter((e) => e.party_id === partyId)
      .delete();
    if (entries.length > 0) {
      await offlineDb.khata_ledger.bulkPut(entries);
    }
  });
}

export async function getCachedKhataEntries(shopId, partyId) {
  if (!shopId || !partyId) return [];
  const rows = await offlineDb.khata_ledger
    .where('shop_id')
    .equals(shopId)
    .filter((e) => e.party_id === partyId)
    .toArray();
  return rows.sort((a, b) => new Date(a.entry_date) - new Date(b.entry_date));
}

export async function upsertCachedKhataEntry(entry) {
  if (!entry) return;
  await offlineDb.khata_ledger.put(entry);
}

export async function cacheMilkCollections(shopId, rows) {
  if (!shopId || !Array.isArray(rows)) return;
  await offlineDb.transaction('rw', offlineDb.milk_collections, async () => {
    await offlineDb.milk_collections.where('shop_id').equals(shopId).delete();
    if (rows.length > 0) {
      await offlineDb.milk_collections.bulkPut(rows);
    }
  });
}

export async function getCachedMilkCollections(shopId) {
  if (!shopId) return [];
  const rows = await offlineDb.milk_collections
    .where('shop_id')
    .equals(shopId)
    .toArray();
  return rows.sort((a, b) => new Date(b.collection_date) - new Date(a.collection_date));
}

export async function upsertCachedMilkCollection(row) {
  if (!row) return;
  await offlineDb.milk_collections.put(row);
}

export async function removeCachedMilkCollection(id) {
  if (!id) return;
  await offlineDb.milk_collections.delete(id);
}

export async function cacheVouchers(shopId, rows) {
  if (!shopId || !Array.isArray(rows)) return;
  await offlineDb.transaction('rw', offlineDb.vouchers, async () => {
    await offlineDb.vouchers.where('shop_id').equals(shopId).delete();
    if (rows.length > 0) {
      await offlineDb.vouchers.bulkPut(rows);
    }
  });
}

export async function getCachedVouchers(shopId) {
  if (!shopId) return [];
  const rows = await offlineDb.vouchers.where('shop_id').equals(shopId).toArray();
  return rows.sort((a, b) => new Date(b.voucher_date) - new Date(a.voucher_date));
}

export async function upsertCachedVoucher(row) {
  if (!row) return;
  await offlineDb.vouchers.put(row);
}

export async function enqueueOfflineAction(shopId, actionType, payload) {
  await offlineDb.offline_queue.add({
    shop_id: shopId,
    action_type: actionType,
    payload,
    created_at: new Date().toISOString(),
  });
}

export async function getOfflineQueue(shopId) {
  if (!shopId) return [];
  return await offlineDb.offline_queue.where('shop_id').equals(shopId).toArray();
}

export async function removeOfflineQueueItem(id) {
  await offlineDb.offline_queue.delete(id);
}

export async function clearOfflineCache() {
  await offlineDb.shops.clear();
  await offlineDb.items.clear();
  await offlineDb.item_batches.clear();
  await offlineDb.parties.clear();
  await offlineDb.invoices.clear();
  await offlineDb.invoice_items.clear();
  await offlineDb.khata_ledger.clear();
  await offlineDb.milk_collections.clear();
  await offlineDb.vouchers.clear();
  await offlineDb.offline_queue.clear();
}
