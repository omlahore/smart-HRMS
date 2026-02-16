// Optimized image component with lazy loading and WebP support
import { useState, useEffect, useRef, ImgHTMLAttributes } from 'react';

const supportsWebP = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  return canvas.toDataURL('image/webp').indexOf('data:image/webp') === 0;
};

const getOptimizedSrc = (originalSrc: string): string => {
  if (!originalSrc || originalSrc.startsWith('data:') || originalSrc.startsWith('blob:')) {
    return originalSrc;
  }

  if (
    originalSrc.includes('.avif') ||
    originalSrc.includes('.webp') ||
    originalSrc.startsWith('http') ||
    originalSrc.startsWith('//')
  ) {
    return originalSrc;
  }

  if (supportsWebP() && (originalSrc.includes('.png') || originalSrc.includes('.jpg') || originalSrc.includes('.jpeg'))) {
    return originalSrc.replace(/\.(png|jpg|jpeg)$/i, '.webp');
  }

  return originalSrc;
};

interface LazyImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'loading'> {
  src: string;
  fallback?: string;
  alt: string;
  className?: string;
  onError?: (e: React.SyntheticEvent<HTMLImageElement, Event>) => void;
}

export default function LazyImage({ 
  src, 
  fallback = '/user.png', 
  alt, 
  className = '',
  onError,
  ...props 
}: LazyImageProps) {
  const [imageSrc, setImageSrc] = useState<string>(src);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    setImageSrc(getOptimizedSrc(src));
    setHasError(false);
    setIsLoaded(false);
  }, [src]);

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    if (imageSrc !== fallback && !hasError) {
      // Try fallback
      setHasError(true);
      setImageSrc(fallback);
      return;
    }
    
    // If fallback also fails, use default
    if (imageSrc !== '/user.png') {
      setImageSrc('/user.png');
    }
    
    onError?.(e);
  };

  const handleLoad = () => {
    setIsLoaded(true);
  };

  return (
    <img
      ref={imgRef}
      src={imageSrc}
      alt={alt}
      className={`${className} ${!isLoaded ? 'opacity-0 transition-opacity duration-300' : 'opacity-100'}`}
      loading="lazy"
      decoding="async"
      onError={handleError}
      onLoad={handleLoad}
      {...props}
    />
  );
}

