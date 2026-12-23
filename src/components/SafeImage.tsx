import React, { useEffect, useState } from 'react';
import { Layers } from 'lucide-react';
import { getImageProxyUrl, resolveAssetUrl } from '../lib/api';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  onLoadStatusChange?: (status: 'empty' | 'loading' | 'loaded' | 'error') => void;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  onLoadStatusChange,
}) => {
  const resolvedSrc = resolveAssetUrl(src);
  const proxySrc = getImageProxyUrl(resolvedSrc);
  const [stage, setStage] = useState<'direct' | 'proxy' | 'failed'>('direct');

  useEffect(() => {
    if (!resolvedSrc) {
      setStage('failed');
      onLoadStatusChange?.('empty');
      return;
    }
    setStage('direct');
    onLoadStatusChange?.('loading');
  }, [resolvedSrc]);

  const activeSrc = stage === 'direct' ? resolvedSrc : stage === 'proxy' ? proxySrc : '';

  if (!resolvedSrc || stage === 'failed' || !activeSrc) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-sky-50 to-blue-100 text-slate-600 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-7 h-7 text-sky-500 mb-2" strokeWidth={1.5} />
        <span className="text-xs font-medium text-slate-700 line-clamp-2 max-w-[18ch]">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={() => onLoadStatusChange?.('loaded')}
      onError={() => {
        if (stage === 'direct' && proxySrc && proxySrc !== resolvedSrc) {
          setStage('proxy');
          return;
        }
        setStage('failed');
        onLoadStatusChange?.('error');
      }}
      className={className}
    />
  );
};
