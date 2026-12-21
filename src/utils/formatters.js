export function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(num);
}

export const SHOP_TYPE_META = {
  kiryana: {
    label: 'Kiryana',
    fullName: 'Kiryana / General Store',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-200',
  },
  medical: {
    label: 'Medical',
    fullName: 'Medical / Pharmacy Store',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  dairy: {
    label: 'Milk Dairy',
    fullName: 'Milk Dairy',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
};

