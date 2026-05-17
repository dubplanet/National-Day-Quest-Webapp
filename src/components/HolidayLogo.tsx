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
  const avifDesktop = `${baseLogoPath}.avif`;
  const webpMobile = `${baseLogoPath}_mobile.webp`;
  const webpDesktop = `${baseLogoPath}.webp`;

  return (
    <div className={`${sizeClasses} bg-white border border-slate-100 flex items-center justify-center p-0.5 overflow-hidden flex-shrink-0 shadow-sm group-hover:scale-105 transition-transform duration-300`}>
      <picture className="w-full h-full object-cover rounded-[inherit]">
        <source type="image/avif" media="(max-width: 480px)" srcSet={avifMobile} />
        <source type="image/avif" srcSet={avifDesktop} />
        <source type="image/webp" media="(max-width: 480px)" srcSet={webpMobile} />
        <source type="image/webp" srcSet={webpDesktop} />
        <img 
          src={logoPath} 
          alt="National Day Quest" 
          className="w-full h-full object-cover rounded-[inherit]"
          fetchPriority="high"
        />
      </picture>
    </div>
  );
};
