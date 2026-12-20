export type PricedProduct = { price: number; salePrice?: number | null };
export const formatPrice = (price: number) => new Intl.NumberFormat('ru-RU').format(price) + ' ₽';
export function hasSale(product: PricedProduct): boolean {
  return typeof product.salePrice === 'number' && Number.isFinite(product.salePrice) && product.salePrice >= 0 && product.salePrice < Number(product.price);
}
export function effectivePrice(product: PricedProduct): number {
  return hasSale(product) ? product.salePrice! : Number(product.price);
}
