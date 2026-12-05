import type { CSSProperties } from 'react';
import type { ProductKey } from '@/lib/changelog';

/**
 * El punto de color de un producto. Una entrega de dos productos lleva los
 * dos colores, mitad y mitad. Los colores viven en `globals.css` (`--product-*`).
 */
export function ProductDot({ products }: { products: readonly ProductKey[] }) {
  const [first, second = first] = products;
  const style = {
    '--dot-a': `var(--product-${first})`,
    '--dot-b': `var(--product-${second})`,
  } as CSSProperties;
  return <span className="product-dot" style={style} aria-hidden />;
}
