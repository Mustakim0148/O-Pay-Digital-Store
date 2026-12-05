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
    <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-4">
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-100 shadow-sm">
        <div className="relative w-full h-[180px] sm:h-[260px] md:h-[320px] lg:h-[360px] overflow-hidden">
          {banners.map((banner, i) => (
            <div
              key={banner.id}
              aria-hidden={i !== index}
              className={`absolute inset-0 w-full h-full transition-opacity duration-700 ease-in-out ${
                i === index ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
            >
              <SafeImage
                src={banner.image_url}
                alt={banner.title || `Promotional Banner ${i + 1}`}
                className="w-full h-full object-cover"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
