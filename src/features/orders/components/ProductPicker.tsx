import { useState, type RefObject } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { Input, Label } from '@/src/components/ui/FormControls';
import { formatMoney } from '@/src/lib/utils';
import type { ProductView } from '@/src/types/domain';

export function ProductPicker({
  products,
  quantities,
  onAdd,
  searchRef,
  error,
}: {
  products: ProductView[];
  /** How many of each product are on the order already. */
  quantities: Map<string, number>;
  onAdd: (product: ProductView) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  error?: string;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));

  return (
    <div>
      <Label htmlFor="product-search">Find a product</Label>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <Input
          ref={searchRef}
          id="product-search"
          type="search"
          className="pl-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name or code"
          hasError={Boolean(error)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'product-error' : undefined}
        />
      </div>
      {error && (
        <p id="product-error" className="mt-1.5 text-xs font-semibold text-danger">
          {error}
        </p>
      )}
      {matches.length === 0 ? (
        <p className="mt-3 text-sm text-slate-600">No products match.</p>
      ) : (
        <ul aria-label="Products" className="mt-3 max-h-80 divide-y divide-slate-200 overflow-y-auto rounded-md border border-slate-200">
          {matches.map((product) => (
            <li key={product.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{product.name}</p>
                <p className="text-xs text-slate-600">
                  {product.packSize}, {formatMoney(product.listPrice)}, {product.available === 0 ? <strong className="text-warning">out of stock</strong> : `${product.available} in stock`}
                </p>
              </div>
              <Button variant="secondary" size="lg" className="px-3" onClick={() => onAdd(product)} aria-label={`Add ${product.name}${quantities.has(product.id) ? `, ${quantities.get(product.id)} added` : ''}`}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {quantities.has(product.id) ? <span className="tabular-nums">{quantities.get(product.id)} added</span> : 'Add'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
