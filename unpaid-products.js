export function unpaidProductAmount(order) {
  if (!order || ['annulee', 'refusee'].includes(order.status)) return 0;
  if (['paye', 'a_rembourser', 'rembourse', 'annule'].includes(order.payment_status)) return 0;
  return ['shoes_total', 'socks_total', 'laces_total']
    .reduce((sum, key) => sum + Math.max(0, Number(order[key]) || 0), 0);
}

export function unpaidProductsTotal(orders) {
  return (orders || []).reduce((sum, order) => sum + unpaidProductAmount(order), 0);
}
