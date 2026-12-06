import React, { useEffect, useState } from 'react';
import { getImageProxyUrl, resolveAssetUrl } from '../lib/api';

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
  const effectiveSrc = resolveAssetUrl(logoUrl || '/src/assets/images/opay_logo.jpg');
  const proxySrc = getImageProxyUrl(effectiveSrc);
  const [stage, setStage] = useState<'direct' | 'proxy' | 'failed'>('direct');

  useEffect(() => {
    setStage('direct');
  }, [effectiveSrc]);

  const sizeClass =
    size === 'footer'
      ? 'h-20 w-20 sm:h-24 sm:w-24 rounded-full object-cover border border-slate-200 shadow-xs'
      : 'h-11 w-11 sm:h-12 sm:w-12 rounded-full object-cover border border-slate-200 shadow-xs';

  const activeSrc = stage === 'direct' ? effectiveSrc : stage === 'proxy' ? proxySrc : '';

  if (activeSrc && stage !== 'failed') {
    return (
      <span className="inline-flex items-center whitespace-nowrap shrink-0 select-none">
        <img
          src={activeSrc}
          alt={storeName}
          referrerPolicy="no-referrer"
          onError={() => {
            if (stage === 'direct' && proxySrc && proxySrc !== effectiveSrc) {
              setStage('proxy');
              return;
            }
            setStage('failed');
          }}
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
