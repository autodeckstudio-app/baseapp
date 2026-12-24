import type { Service } from '@autodeck/core';
/** Customer collection estimate, deliberately separate from internal bay minutes. */
export function customerTurnaround(service: Pick<Service, 'category' | 'priceOnRequest' | 'estimatedDurationMinutes'>) {
  if (service.priceOnRequest) return { value: 'Visit', label: 'studio first', accessible: 'Studio inspection' };
  if (service.category === 'ceramic' || service.category === 'ppf') return { value: '2 days', label: 'at the studio', accessible: 'Stays 2 days at the studio' };
  return { value: `${service.estimatedDurationMinutes / 60}h`, label: 'working time', accessible: `${service.estimatedDurationMinutes / 60}h working time` };
}
