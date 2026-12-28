import React from 'react';
import { SafeImage } from './SafeImage';
import type { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group w-full flex flex-col rounded-xl border border-slate-200/90 bg-white p-2.5 sm:p-3 shadow-xs hover:shadow-md hover:border-sky-300 transition-all duration-200 hover:-translate-y-0.5 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    >
      {/* Compact Square Thumbnail */}
      <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-slate-100">
        <SafeImage
          src={product.image_url}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
      </div>

      {/* Product Name Only */}
      <div className="pt-2.5 px-1 flex-1 flex items-center justify-center">
        <h3 className="text-xs sm:text-[13px] font-semibold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 leading-snug min-h-[2.2rem] flex items-center justify-center">
          {product.name}
        </h3>
      </div>
    </button>
  );
};
