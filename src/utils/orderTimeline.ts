/**
 * Shared delivery ETA helpers.
 * For configured ranges (for example "2–3 Days"), the countdown uses the
 * upper end as a conservative estimated-ready target. It is informational,
 * not an automatic order-completion or shipping event.
 */
export function getDeliveryDurationMs(label?: string): number | null {
  if (!label) return null;
  const value = label.toLowerCase().replace(/,/g, ' ').trim();
  const range = value.match(/(\d+)\s*(?:-|–|—|to)\s*(\d+)\s*(hours?|hrs?|days?|weeks?)/i);
  const single = value.match(/(\d+)\s*(hours?|hrs?|days?|weeks?)/i);
  const amount = range ? Number(range[2]) : single ? Number(single[1]) : NaN;
  const unit = (range?.[3] || single?.[2] || '').toLowerCase();
  if (!Number.isFinite(amount) || amount < 0 || !unit) return null;

  const multiplier = unit.startsWith('week')
    ? 7 * 24 * 60 * 60 * 1000
    : unit.startsWith('day')
      ? 24 * 60 * 60 * 1000
      : 60 * 60 * 1000;

  return amount * multiplier;
}

export function getOrderDeliveryEta(order: {
  deliveryEtaAt?: string;
  verifiedAt?: string;
  deliveryTime?: string;
}): Date | null {
  if (order.deliveryEtaAt) {
    const saved = new Date(order.deliveryEtaAt);
    if (!Number.isNaN(saved.getTime())) return saved;
  }

  if (!order.verifiedAt) return null;
  const duration = getDeliveryDurationMs(order.deliveryTime);
  if (duration === null) return null;

  const verifiedAt = new Date(order.verifiedAt);
  if (Number.isNaN(verifiedAt.getTime())) return null;
  return new Date(verifiedAt.getTime() + duration);
}

export function formatCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');

  return days > 0
    ? `${days}d ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}
