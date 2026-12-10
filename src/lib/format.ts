export function inr(paise: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(paise) / 100);
}

/** ₹1.2L / ₹45,000 style short amounts for dense UI. */
export function inrShort(paise: number): string {
  const rupees = Math.round(paise) / 100;
  if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(rupees % 10000000 === 0 ? 0 : 1)}Cr`;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(rupees % 100000 === 0 ? 0 : 1)}L`;
  return `₹${rupees.toLocaleString('en-IN')}`;
}

export function rupeesToPaise(value: string | number): number {
  const numeric = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  return Math.round(numeric * 100);
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

const longDate = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const shortDate = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

export function formatDate(value?: string | null): string {
  if (!value) return 'Date to be announced';
  const date = new Date(value.length <= 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return 'Date to be announced';
  return longDate.format(date);
}

export function formatDateShort(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value.length <= 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return '—';
  return shortDate.format(date);
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return `${shortDate.format(date)} ${date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function daysUntil(value?: string | null): number | null {
  if (!value) return null;
  const target = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((target.getTime() - start) / 86_400_000);
}

export function timeAgo(value?: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function titleCase(value: string): string {
  return value.replace(/(^|\s|\/)([a-z])/g, (_match, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`);
}

export const categoryMeta: Record<
  string,
  { label: string; short: string; blurb: string }
> = {
  physical: {
    label: 'Physical gifts',
    short: 'Physical',
    blurb: 'Furniture, appliances and home essentials',
  },
  experience: {
    label: 'Experiences',
    short: 'Experience',
    blurb: 'Honeymoon, travel, dining and adventures',
  },
  goal: {
    label: 'Personal goals',
    short: 'Goal',
    blurb: 'Savings, home funds and milestones',
  },
};

export function categoryLabel(category: string): string {
  return categoryMeta[category]?.label ?? titleCase(category);
}

export function progressLabel(progress: number): string {
  if (progress >= 100) return 'Fully funded';
  if (progress >= 75) return 'Almost there';
  if (progress > 0) return 'In progress';
  return 'Awaiting first gift';
}
