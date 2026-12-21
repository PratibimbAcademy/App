import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { normalizeImageUrl } from '../lib/driveLinks';
import { isSafeMediaUrl } from '../lib/sanitize';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const rawNormalized = normalizeImageUrl(src);
  const normalizedSrc = rawNormalized.startsWith('/src/assets/')
    ? `${import.meta.env.BASE_URL}${rawNormalized.slice(1)}`
    : rawNormalized;
  const [failed, setFailed] = useState(false);

  // Reset error state whenever Admin updates the image URL
  useEffect(() => {
    setFailed(false);
  }, [normalizedSrc]);

  const valid = isSafeMediaUrl(normalizedSrc) && !failed;

  if (!valid) {
    return (
      <div
        className={`bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-200 flex flex-col items-center justify-center p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-8 h-8 text-blue-900/50 mb-2" />
        {fallbackTitle && (
          <span className="text-xs font-semibold text-slate-700 line-clamp-2">{fallbackTitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
