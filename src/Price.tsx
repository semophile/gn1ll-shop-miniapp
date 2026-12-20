import { effectivePrice, formatPrice, hasSale, type PricedProduct } from './pricing';
export default function Price({product,className=''}:{product:PricedProduct;className?:string}) {
  const sale = hasSale(product);
  return <span className={'product-price '+className}>{sale?<del>{formatPrice(Number(product.price))}</del>:null}<span className={sale?'sale-price':''}>{formatPrice(effectivePrice(product))}</span></span>;
}
