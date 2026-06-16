import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Sparkles, Coins, Download, Image as ImageIcon, Lock, ArrowRight } from 'lucide-react';

export const BannerMaker: React.FC = () => {
  const { user, profile, isAdmin } = useAuth();
  const [holidayName, setHolidayName] = useState('');
  const [scenePrompt, setScenePrompt] = useState('');
  const [fontStyle, setFontStyle] = useState('Modern');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [exportFormat, setExportFormat] = useState<'jpeg' | 'png'>('jpeg');
  const [exportQuality, setExportQuality] = useState(0.8);
  const [isGenerating, setIsGenerating] = useState(false);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user || !profile) return null;

  const generationsCount = profile.bannerGenerationsCount || 0;
  const currentCoins = profile.coins !== undefined ? profile.coins : 100;
  const isFree = isAdmin || generationsCount < 3;
  const cost = 20;
  const hasCredits = isFree || currentCoins >= cost;

  const handleGenerate = async () => {
    if (!holidayName.trim() && !scenePrompt.trim()) {
      setError('Please fill in either the banner text or the scene description.');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setResultImage(null);

    try {
      const response = await fetch('/api/generate-banner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.uid,
          holidayName,
          scenePrompt,
          fontStyle,
          aspectRatio,
          exportFormat,
          exportQuality
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate banner.');
      }

      setResultImage(`data:${data.mimeType};base64,${data.base64}`);
      
      // Dispatch event to refresh user profile data (XP, coins, etc.)
      window.dispatchEvent(new Event('local_profile_updated'));
    } catch (err: any) {
      setError(err.message || 'An error occurred during banner generation.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = () => {
    if (!resultImage) return;

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = img.naturalWidth;
      const height = img.naturalHeight;
      canvas.width = width;
      canvas.height = height;

      // Draw background
      ctx.drawImage(img, 0, 0, width, height);

      // Merge text
      if (holidayName && holidayName.trim()) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.fillRect(0, 0, width, height);

        const fontName = 
          fontStyle === 'Modern' ? '"Outfit", "Inter", sans-serif' :
          fontStyle === 'Elegant' ? '"Playfair Display", Georgia, serif' :
          fontStyle === 'Impact' ? '"Bebas Neue", "Montserrat", "Arial Black", sans-serif' :
          fontStyle === 'Festive' ? '"Pacifico", cursive' :
          fontStyle === 'Classic' ? '"Cinzel", Georgia, serif' :
          fontStyle === 'Playful' ? '"Fredoka", "Comic Sans MS", sans-serif' : 'sans-serif';

        const baseFontSize = width === 1024 ? 72 : 54;
        
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const weight = 
          fontStyle === 'Modern' ? '900' :
          fontStyle === 'Elegant' ? 'bold italic' :
          fontStyle === 'Impact' ? '900' :
          fontStyle === 'Festive' ? 'normal' :
          fontStyle === 'Classic' ? 'bold' :
          fontStyle === 'Playful' ? '800' : 'normal';

        ctx.font = `${weight} ${baseFontSize}px ${fontName}`;

        let textToDraw = holidayName;
        if (fontStyle === 'Modern' || fontStyle === 'Impact' || fontStyle === 'Classic') {
          textToDraw = textToDraw.toUpperCase();
        }

        const maxTextWidth = width * 0.85;
        const words = textToDraw.split(' ');
        const lines: string[] = [];
        let currentLine = '';

        for (let n = 0; n < words.length; n++) {
          const testLine = currentLine + words[n] + ' ';
          const metrics = ctx.measureText(testLine);
          const testWidth = metrics.width;
          if (testWidth > maxTextWidth && n > 0) {
            lines.push(currentLine.trim());
            currentLine = words[n] + ' ';
          } else {
            currentLine = testLine;
          }
        }
        lines.push(currentLine.trim());

        const lineHeight = baseFontSize * 1.15;
        const totalHeight = lines.length * lineHeight;
        let y = (height - totalHeight) / 2 + lineHeight / 2;

        lines.forEach((line) => {
          ctx.fillStyle = '#ffffff';
          
          ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
          ctx.shadowBlur = 24;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 8;
          ctx.fillText(line, width / 2, y);

          ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 4;
          ctx.fillText(line, width / 2, y);

          ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
          ctx.shadowBlur = 4;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 2;
          ctx.fillText(line, width / 2, y);

          ctx.shadowColor = 'transparent';
          ctx.shadowBlur = 0;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
          ctx.fillStyle = '#ffffff';
          ctx.fillText(line, width / 2, y);

          y += lineHeight;
        });
      }

      const mime = exportFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
      const quality = exportFormat === 'jpeg' ? exportQuality : undefined;
      const dataUrl = canvas.toDataURL(mime, quality);

      const link = document.createElement('a');
      link.href = dataUrl;
      const ext = exportFormat === 'jpeg' ? 'jpg' : 'png';
      link.download = `${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'banner'}-${aspectRatio.replace(':', '_')}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };
    img.src = resultImage;
  };

  return (
    <div className="bento-card p-6 sm:p-8 bg-white border-2 border-slate-900/5 relative overflow-hidden rounded-[2rem] shadow-sm mt-8">
      <div className="absolute top-0 right-0 w-64 h-64 bg-indigo-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />
      
      <div className="mb-6 relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5 uppercase">
            <Sparkles className="w-7 h-7 text-indigo-600 animate-pulse" />
            National Day Banner Pro Maker
          </h2>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
            Design high-quality custom banners powered by FLUX.1
          </p>
        </div>

        {/* Status indicator */}
        <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-100">
          <div className="text-right leading-none">
            <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Free Generations</div>
            <div className="text-xs font-black text-slate-900 mt-0.5">{generationsCount} / 3 used</div>
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div className="flex items-center gap-1.5 text-indigo-600">
            <Coins className="w-4 h-4" />
            <span className="text-xs font-black">{currentCoins} Coins</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 relative z-10">
        {/* Controls Column */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-4">
            <div>
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                Banner text overlay
              </label>
              <input
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="E.g., HAPPY NATIONAL PIZZA DAY"
                className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-3.5 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
              />
            </div>

            <div>
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                Scene description
              </label>
              <textarea
                value={scenePrompt}
                onChange={(e) => setScenePrompt(e.target.value)}
                placeholder="Describe the background (e.g., freshly baked pepperoni pizza steaming on a rustic wooden table with ingredients scattered around)"
                rows={3}
                className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-3.5 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                  Typography Mood
                </label>
                <select
                  value={fontStyle}
                  onChange={(e) => setFontStyle(e.target.value)}
                  className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-4 py-3.5 text-xs font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all cursor-pointer"
                >
                  {['Modern', 'Elegant', 'Impact', 'Festive', 'Classic', 'Playful'].map(mood => (
                    <option key={mood} value={mood}>{mood}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                  Aspect Ratio
                </label>
                <div className="flex bg-slate-50 border border-slate-100 p-1 rounded-2xl">
                  <button
                    onClick={() => setAspectRatio('16:9')}
                    className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      aspectRatio === '16:9' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                    }`}
                  >
                    16:9
                  </button>
                  <button
                    onClick={() => setAspectRatio('9:16')}
                    className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      aspectRatio === '9:16' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                    }`}
                  >
                    9:16
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                    Export Format
                  </label>
                  <div className="flex bg-slate-50 border border-slate-100 p-1 rounded-2xl">
                    <button
                      onClick={() => setExportFormat('jpeg')}
                      className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                        exportFormat === 'jpeg' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                      }`}
                    >
                      JPEG
                    </button>
                    <button
                      onClick={() => setExportFormat('png')}
                      className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                        exportFormat === 'png' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400'
                      }`}
                    >
                      PNG
                    </button>
                  </div>
                </div>

                {exportFormat === 'jpeg' && (
                  <div>
                    <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                      JPEG Quality ({Math.round(exportQuality * 100)}%)
                    </label>
                    <div className="py-2.5 px-1 flex items-center">
                      <input
                        type="range"
                        min={0.1}
                        max={1.0}
                        step={0.05}
                        value={exportQuality}
                        onChange={(e) => setExportQuality(parseFloat(e.target.value))}
                        className="w-full cursor-pointer accent-indigo-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold">
              {error}
            </div>
          )}

          {/* Paywall vs Generate Block */}
          {!hasCredits ? (
            <div className="p-5 bg-amber-50 border border-amber-100 rounded-3xl flex flex-col gap-3">
              <div className="flex gap-2 text-amber-800">
                <Lock className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="text-xs font-bold leading-normal font-sans">
                  You have used all 3 free banner generations. Future generations cost <span className="font-black text-amber-900">20 coins</span>.
                </div>
              </div>
              <div className="text-[10px] font-black text-amber-500 uppercase tracking-widest flex items-center gap-1.5 mt-1">
                Get more coins from the coin shop above! <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          ) : (
            <button
              onClick={handleGenerate}
              disabled={isGenerating}
              className="w-full h-14 bg-indigo-600 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-indigo-600/20 hover:brightness-110 active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {isGenerating ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Generating Banner...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate {isFree ? 'Free Banner' : 'with 20 Coins'}
                </>
              )}
            </button>
          )}
        </div>

        {/* Preview Column */}
        <div className="lg:col-span-7 flex flex-col justify-center items-center">
          <div className="w-full h-full min-h-[350px] bg-slate-50 rounded-3xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center p-6 relative overflow-hidden">
            {isGenerating ? (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                <div>
                  <p className="text-slate-900 font-black text-xs uppercase tracking-wider">Dreaming up your backdrop...</p>
                  <p className="text-slate-400 font-bold text-[10px] uppercase mt-1">FLUX.1 is drawing the visual layout</p>
                </div>
              </div>
            ) : resultImage ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-6">
                <div className={`relative overflow-hidden rounded-2xl border border-slate-200 shadow-md ${
                  aspectRatio === '9:16' ? 'h-[400px] aspect-[9/16]' : 'w-full aspect-[16/9]'
                }`}>
                  <img src={resultImage} className="w-full h-full object-cover" alt="Generated Banner" />
                  {/* Dynamic Typography Overlay */}
                  {holidayName && holidayName.trim() && (
                    <div className="absolute inset-0 bg-black/20 flex items-center justify-center p-6 text-center select-none pointer-events-none">
                      <div 
                        className="text-white drop-shadow-[0_8px_24px_rgba(0,0,0,0.9)] drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)] drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)] leading-tight max-w-[90%]"
                        style={{
                          fontSize: aspectRatio === '9:16' ? '1.8rem' : '2.5rem',
                          fontFamily: 
                            fontStyle === 'Modern' ? '"Outfit", "Inter", sans-serif' :
                            fontStyle === 'Elegant' ? '"Playfair Display", Georgia, serif' :
                            fontStyle === 'Impact' ? '"Bebas Neue", "Montserrat", sans-serif' :
                            fontStyle === 'Festive' ? '"Pacifico", cursive' :
                            fontStyle === 'Classic' ? '"Cinzel", Georgia, serif' :
                            fontStyle === 'Playful' ? '"Fredoka", "Comic Sans MS", sans-serif' : 'sans-serif',
                          fontWeight: 
                            fontStyle === 'Modern' ? 900 :
                            fontStyle === 'Elegant' ? 700 :
                            fontStyle === 'Impact' ? 900 :
                            fontStyle === 'Festive' ? 400 :
                            fontStyle === 'Classic' ? 700 :
                            fontStyle === 'Playful' ? 800 : 'normal',
                          fontStyle: fontStyle === 'Elegant' ? 'italic' : 'normal',
                          textTransform: (fontStyle === 'Modern' || fontStyle === 'Impact' || fontStyle === 'Classic') ? 'uppercase' : 'none',
                          letterSpacing: 
                            fontStyle === 'Modern' ? '0.05em' :
                            fontStyle === 'Impact' ? '0.02em' :
                            fontStyle === 'Classic' ? '0.1em' : 'normal',
                        }}
                      >
                        {holidayName}
                      </div>
                    </div>
                  )}
                </div>
                <button
                  onClick={handleDownload}
                  className="px-6 h-12 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-black text-[10px] uppercase tracking-widest transition-all shadow-md flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download Banner
                </button>
              </div>
            ) : (
              <div className="text-center p-8 text-slate-300">
                <ImageIcon className="w-16 h-16 mx-auto mb-3 opacity-50" />
                <p className="font-black text-xs uppercase tracking-wider text-slate-400">Describe a scene to begin</p>
                <p className="text-[10px] font-bold text-slate-400 mt-1 max-w-xs mx-auto">
                  Type banner text, a prompt, and select options on the left to generate your custom celebration graphics.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
