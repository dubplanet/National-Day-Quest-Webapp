import React from 'react';
import { getHolidayLogo } from '../lib/artwork';

interface HolidayLogoProps {
  name: string;
  categories?: string[];
  size?: 'sm' | 'lg';
}

export const HolidayLogo: React.FC<HolidayLogoProps> = ({
  name,
  categories = [],
  size = 'lg',
}) => {
  const logoPath = getHolidayLogo(name, categories);
  
  const sizeClasses = size === 'lg' ? 'w-16 h-16 rounded-[24px]' : 'w-10 h-10 rounded-xl';
  
  const baseLogoPath = logoPath.replace('.png', '');
  const avifMobile = `${baseLogoPath}_mobile.avif`;
  const avifDesktop = size === 'sm' ? `${baseLogoPath}_mobile.avif` : `${baseLogoPath}.avif`;
  const webpMobile = `${baseLogoPath}_mobile.webp`;
  const webpDesktop = size === 'sm' ? `${baseLogoPath}_mobile.webp` : `${baseLogoPath}.webp`;
  const dimension = size === 'lg' ? 64 : 40;

  return (
    <div className={`${sizeClasses} bg-white border border-slate-100 flex items-center justify-center p-0.5 overflow-hidden flex-shrink-0 shadow-sm group-hover:scale-105 transition-transform duration-300`}>
      <picture className="w-full h-full object-cover rounded-[inherit]">
        <source type="image/avif" media="(max-width: 480px)" srcSet={avifMobile} />
        <source type="image/avif" srcSet={avifDesktop} />
        <source type="image/webp" media="(max-width: 480px)" srcSet={webpMobile} />
        <source type="image/webp" srcSet={webpDesktop} />
        <img 
          src={size === 'sm' ? `${baseLogoPath}_mobile.webp` : logoPath} 
          alt="National Day Quest" 
          className="w-full h-full object-cover rounded-[inherit]"
          width={dimension}
          height={dimension}
          fetchPriority={size === 'lg' ? 'high' : 'low'}
        />
      </picture>
    </div>
  );
};
