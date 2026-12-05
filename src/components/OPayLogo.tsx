import React, { useState } from 'react';

interface OPayLogoProps {
  storeName?: string;
  logoUrl?: string;
  size?: 'header' | 'footer';
}

export const OPayLogo: React.FC<OPayLogoProps> = ({
  storeName = 'O-Pay',
  logoUrl = '/src/assets/images/opay_logo.jpg',
  size = 'header',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const effectiveSrc = logoUrl || '/src/assets/images/opay_logo.jpg';
  const sizeClass =
    size === 'footer'
      ? 'h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover border border-slate-200 shadow-xs'
      : 'h-11 w-11 sm:h-12 sm:w-12 rounded-full object-cover border border-slate-200 shadow-xs';

  if (effectiveSrc && !imgFailed) {
    return (
      <span className="inline-flex items-center whitespace-nowrap shrink-0 select-none">
        <img
          src={effectiveSrc}
          alt={storeName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={sizeClass}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center whitespace-nowrap shrink-0 select-none text-lg font-bold tracking-tight text-slate-900">
      {storeName}
    </span>
  );
};
