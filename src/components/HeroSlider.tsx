import React, { useEffect, useState } from 'react';
import { SafeImage } from './SafeImage';
import type { Banner } from '../types';

interface HeroSliderProps {
  banners: Banner[];
}

export const HeroSlider: React.FC<HeroSliderProps> = ({ banners }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % banners.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [banners.length]);

  useEffect(() => {
    if (index >= banners.length) {
      setIndex(0);
    }
  }, [banners.length, index]);

  if (banners.length === 0) {
    return null;
  }

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-5 pb-3 sm:pb-4">
      <div className="relative overflow-hidden rounded-xl sm:rounded-2xl shadow-sm">
        {banners.map((banner, i) => {
          const isActive = i === index;
          return (
            <div
              key={banner.id}
              aria-hidden={!isActive}
              className={`w-full transition-opacity duration-700 ease-in-out ${
                isActive
                  ? 'relative z-10 opacity-100'
                  : 'absolute inset-0 z-0 opacity-0 pointer-events-none overflow-hidden'
              }`}
            >
              <SafeImage
                src={banner.image_url}
                alt={banner.title || `Promotional Banner ${i + 1}`}
                className="w-full h-auto block"
              />
            </div>
          );
        })}

        {banners.length > 1 && (
          <div className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-black/30 backdrop-blur-xs px-2.5 py-1">
            {banners.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show banner ${i + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? 'w-5 bg-white shadow-sm' : 'w-1.5 bg-white/60 hover:bg-white/90'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
