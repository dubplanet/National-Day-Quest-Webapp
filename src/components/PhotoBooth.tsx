import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { doc, updateDoc, increment } from 'firebase/firestore';
import { Camera, Upload, RotateCw, ZoomIn, ZoomOut, Download, Coins, Sparkles, Image as ImageIcon, Lock } from 'lucide-react';
import { triggerConfetti } from '../lib/utils';

interface FrameTemplate {
  id: string;
  name: string;
  isPremium: boolean;
  cost: number;
  description: string;
}

const FRAMES: FrameTemplate[] = [
  { id: 'polaroid', name: 'Vintage Polaroid', isPremium: false, cost: 0, description: 'Classic white polaroid frame with bottom caption margin.' },
  { id: 'quest', name: 'Quest Alliance', isPremium: false, cost: 0, description: 'Sleek dark-indigo border with gold highlights and branding.' },
  { id: 'neon', name: 'Neon Cyberpunk', isPremium: true, cost: 20, description: 'Glow neon cyan & pink gradient border with a retro cyber look.' },
  { id: 'gold', name: 'Classic Gold', isPremium: true, cost: 20, description: 'Luxury double-inset metallic gold border layout.' }
];

export const PhotoBooth: React.FC = () => {
  const { user, profile, isAdmin } = useAuth();
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [holidayName, setHolidayName] = useState('');
  const [selectedFrame, setSelectedFrame] = useState('polaroid');
  const [zoom, setZoom] = useState(1.0);
  const [rotation, setRotation] = useState(0); // in degrees
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0 });

  if (!user || !profile) return null;

  const currentCoins = profile.coins !== undefined ? profile.coins : 100;
  const activeFrameObj = FRAMES.find(f => f.id === selectedFrame) || FRAMES[0];
  const canAfford = !activeFrameObj.isPremium || isAdmin || currentCoins >= activeFrameObj.cost;

  // Handle image selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setImageSrc(reader.result as string);
      setZoom(1.0);
      setRotation(0);
      setPan({ x: 0, y: 0 });
    };
    reader.readAsDataURL(file);
  };

  // Drag to pan image
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!imageSrc) return;
    isDragging.current = true;
    dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    setPan({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    });
  };

  const handleMouseUpOrLeave = () => {
    isDragging.current = false;
  };

  // Touch support for mobile dragging
  const handleTouchStart = (e: React.TouchEvent) => {
    if (!imageSrc) return;
    isDragging.current = true;
    const touch = e.touches[0];
    dragStart.current = { x: touch.clientX - pan.x, y: touch.clientY - pan.y };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return;
    const touch = e.touches[0];
    setPan({
      x: touch.clientX - dragStart.current.x,
      y: touch.clientY - dragStart.current.y
    });
  };

  // Draw the final high-res merged image on canvas
  const handleDownload = async () => {
    if (!imageSrc) {
      setError('Please select or capture a photo first.');
      return;
    }

    if (!canAfford) {
      setError(`Insufficient coins. You need ${activeFrameObj.cost} coins to download with this premium frame.`);
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const img = new Image();
      img.src = imageSrc;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to initialize canvas context');

      // Square output size (ideal for sharing)
      const size = 1080;
      canvas.width = size;
      canvas.height = size;

      // 1. Draw the user's photo with zoom, rotation, and panning
      ctx.save();
      
      // Setup clipping region to ensure photo stays inside canvas
      ctx.beginPath();
      ctx.rect(0, 0, size, size);
      ctx.clip();

      // Translate to center to apply rotation & zoom from center
      ctx.translate(size / 2 + pan.x * (size / 350), size / 2 + pan.y * (size / 350));
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(zoom, zoom);

      // Draw image cover-style
      const imgRatio = img.naturalWidth / img.naturalHeight;
      let drawW = size;
      let drawH = size;

      if (imgRatio > 1) {
        drawW = size * imgRatio;
      } else {
        drawH = size / imgRatio;
      }

      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      // 2. Draw Frame Overlay
      if (selectedFrame === 'polaroid') {
        // Draw vintage polaroid white borders
        ctx.fillStyle = '#ffffff';
        // Left border
        ctx.fillRect(0, 0, 60, size);
        // Right border
        ctx.fillRect(size - 60, 0, 60, size);
        // Top border
        ctx.fillRect(0, 0, size, 60);
        // Large bottom border for caption
        ctx.fillRect(0, size - 200, size, 200);

        // Draw vintage inner border shadow
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 4;
        ctx.strokeRect(60, 60, size - 120, size - 260);

        // Draw Text Overlay
        if (holidayName.trim()) {
          ctx.font = 'bold 36px "Georgia", serif';
          ctx.fillStyle = '#1e293b';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(holidayName.toUpperCase(), size / 2, size - 100);
        }
      } 
      else if (selectedFrame === 'quest') {
        // Sleek dark indigo frame with gold lining
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 50, size); // Left
        ctx.fillRect(size - 50, 0, 50, size); // Right
        ctx.fillRect(0, 0, size, 50); // Top
        ctx.fillRect(0, size - 140, size, 140); // Bottom

        // Gold Inset Lining
        const grad = ctx.createLinearGradient(0, 0, size, size);
        grad.addColorStop(0, '#bf953f');
        grad.addColorStop(0.25, '#fcf6ba');
        grad.addColorStop(0.5, '#b38728');
        grad.addColorStop(0.75, '#fbf5b7');
        grad.addColorStop(1, '#aa771c');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 4;
        ctx.strokeRect(50, 50, size - 100, size - 190);

        // Branding
        ctx.font = 'bold 22px "Montserrat", sans-serif';
        ctx.fillStyle = grad;
        ctx.textAlign = 'center';
        ctx.fillText('NATIONAL DAY QUEST ALLIANCE', size / 2, 33);

        // Holiday Title
        if (holidayName.trim()) {
          ctx.font = '900 44px "Outfit", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(holidayName.toUpperCase(), size / 2, size - 70);
        }
      } 
      else if (selectedFrame === 'neon') {
        // Neon Cyberpunk frame
        // Dark outer masking
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 32;
        ctx.strokeRect(16, 16, size - 32, size - 32);

        // Draw double glowing borders
        ctx.shadowColor = '#00ffff';
        ctx.shadowBlur = 15;
        ctx.strokeStyle = '#00ffff';
        ctx.lineWidth = 6;
        ctx.strokeRect(32, 32, size - 64, size - 64);

        ctx.shadowColor = '#ff007f';
        ctx.shadowBlur = 25;
        ctx.strokeStyle = '#ff007f';
        ctx.lineWidth = 4;
        ctx.strokeRect(44, 44, size - 88, size - 88);

        // Reset shadow
        ctx.shadowBlur = 0;

        // Overlay a dark screen (15%)
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(44, 44, size - 88, size - 88);

        // Draw Text
        if (holidayName.trim()) {
          ctx.font = '900 52px "Montserrat", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          // Multi-shadow text
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = '#ff007f';
          ctx.shadowBlur = 20;
          ctx.fillText(holidayName.toUpperCase(), size / 2, size - 120);
          
          ctx.shadowColor = '#00ffff';
          ctx.shadowBlur = 10;
          ctx.fillText(holidayName.toUpperCase(), size / 2, size - 120);

          ctx.shadowBlur = 0;
        }
      } 
      else if (selectedFrame === 'gold') {
        // Classic luxury gold border
        const goldGrad = ctx.createLinearGradient(0, 0, size, size);
        goldGrad.addColorStop(0, '#bf953f');
        goldGrad.addColorStop(0.2, '#fcf6ba');
        goldGrad.addColorStop(0.4, '#b38728');
        goldGrad.addColorStop(0.6, '#fbf5b7');
        goldGrad.addColorStop(0.8, '#aa771c');
        goldGrad.addColorStop(1, '#bf953f');

        // Thick gold outer border
        ctx.fillStyle = goldGrad;
        ctx.fillRect(0, 0, 60, size);
        ctx.fillRect(size - 60, 0, 60, size);
        ctx.fillRect(0, 0, size, 60);
        ctx.fillRect(0, size - 60, size, 60);

        // Dark inner lining
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(60, 60, 10, size - 120);
        ctx.fillRect(size - 70, 60, 10, size - 120);
        ctx.fillRect(60, 60, size - 120, 10);
        ctx.fillRect(60, size - 70, size - 120, 10);

        // Thin gold inset line
        ctx.strokeStyle = goldGrad;
        ctx.lineWidth = 4;
        ctx.strokeRect(80, 80, size - 160, size - 160);

        // Overlay a dark screen (15%)
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ctx.fillRect(70, 70, size - 140, size - 140);

        // Draw Text
        if (holidayName.trim()) {
          ctx.font = 'bold italic 48px "Playfair Display", serif';
          ctx.textAlign = 'center';
          
          // Double shadow
          ctx.shadowColor = 'rgba(0,0,0,0.9)';
          ctx.shadowBlur = 12;
          ctx.shadowOffsetY = 4;
          ctx.fillStyle = '#ffffff';
          ctx.fillText(holidayName, size / 2, size - 140);

          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;
        }
      }

      // 3. Deduct coins in Firestore if it is premium
      if (activeFrameObj.isPremium && !isAdmin) {
        const userRef = doc(db, 'users', user.uid);
        await updateDoc(userRef, {
          coins: increment(-activeFrameObj.cost)
        });
        window.dispatchEvent(new Event('local_profile_updated'));
        triggerConfetti();
      }

      // 4. Download file
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `quest-booth-${holidayName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'photo'}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      triggerConfetti();
    } catch (err: any) {
      setError(err.message || 'An error occurred during photo merging.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bento-card p-6 sm:p-8 bg-white border-2 border-slate-900/5 relative overflow-hidden rounded-[2rem] shadow-sm mt-8">
      <div className="absolute top-0 right-0 w-64 h-64 bg-rose-500/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2" />
      
      <div className="mb-6 relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5 uppercase">
            <Camera className="w-7 h-7 text-rose-500 animate-pulse" />
            National Day Photo Booth
          </h2>
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
            Snapshot your celebrations with custom branded photo frames
          </p>
        </div>

        {/* Coins display */}
        <div className="flex items-center gap-3 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-100 self-start">
          <div className="flex items-center gap-1.5 text-yellow-600">
            <Coins className="w-4 h-4" />
            <span className="text-xs font-black">{currentCoins} Coins</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 relative z-10">
        {/* Left column: Setup controls */}
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-4">
            <div>
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                Holiday Celebration Name
              </label>
              <input
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                placeholder="E.g., National Pizza Day"
                className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-3.5 text-xs font-bold focus:ring-2 focus:ring-rose-500 outline-none transition-all"
              />
            </div>

            <div>
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 block">
                Select Photo Frame template
              </label>
              <div className="grid grid-cols-2 gap-3">
                {FRAMES.map((frame) => {
                  const isSelected = selectedFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      onClick={() => {
                        setSelectedFrame(frame.id);
                        setError(null);
                      }}
                      className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                        isSelected 
                          ? 'border-rose-500 bg-rose-50/20' 
                          : 'border-slate-100 bg-slate-50/50 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-slate-900">{frame.name}</span>
                        {frame.isPremium && (
                          <div className="flex items-center gap-1 bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded-md text-[8px] font-black">
                            <Lock className="w-2.5 h-2.5" />
                            {frame.cost}
                          </div>
                        )}
                      </div>
                      <p className="text-[9px] text-slate-400 font-bold mt-1 leading-tight">{frame.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Adjustments (Only visible when image is loaded) */}
            {imageSrc && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Adjust Image Placement</h4>
                
                {/* Zoom control */}
                <div>
                  <div className="flex justify-between text-[9px] font-black text-slate-500 mb-1">
                    <span className="uppercase tracking-widest">Zoom Level</span>
                    <span>{Math.round(zoom * 100)}%</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <ZoomOut className="w-4 h-4 text-slate-400" />
                    <input
                      type="range"
                      min={0.5}
                      max={3.0}
                      step={0.05}
                      value={zoom}
                      onChange={(e) => setZoom(parseFloat(e.target.value))}
                      className="flex-grow cursor-pointer accent-rose-500"
                    />
                    <ZoomIn className="w-4 h-4 text-slate-400" />
                  </div>
                </div>

                {/* Rotation control */}
                <div>
                  <div className="flex justify-between text-[9px] font-black text-slate-500 mb-1">
                    <span className="uppercase tracking-widest">Rotation</span>
                    <span>{rotation}°</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <RotateCw className="w-4 h-4 text-slate-400" />
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={rotation}
                      onChange={(e) => setRotation(parseInt(e.target.value))}
                      className="flex-grow cursor-pointer accent-rose-500"
                    />
                  </div>
                </div>

                <div className="text-[9px] text-slate-400 font-bold text-center italic mt-1">
                  💡 Drag or swipe the image directly in the preview to reposition!
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="p-4 bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl text-xs font-bold">
              {error}
            </div>
          )}

          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            className="hidden"
          />

          {!imageSrc ? (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-14 bg-slate-900 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-slate-900/10 hover:bg-slate-800 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              Upload Celebration Photo
            </button>
          ) : (
            <div className="flex gap-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 h-14 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-2xl font-black text-xs uppercase tracking-widest active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                Change Photo
              </button>
              <button
                onClick={handleDownload}
                disabled={isProcessing}
                className="flex-[2] h-14 bg-rose-500 hover:brightness-110 text-white rounded-2xl font-black text-xs uppercase tracking-widest shadow-lg shadow-rose-500/20 active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    {activeFrameObj.isPremium ? <Coins className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                    Download {activeFrameObj.isPremium ? `Frame for ${activeFrameObj.cost} Coins` : 'Free Frame'}
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right column: Interactive Preview Area */}
        <div className="lg:col-span-7 flex flex-col justify-center items-center">
          <div 
            ref={previewContainerRef}
            className="w-full max-w-[420px] aspect-square bg-slate-50 rounded-[2.5rem] border-2 border-dashed border-slate-200 flex flex-col items-center justify-center relative overflow-hidden select-none"
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleMouseUpOrLeave}
          >
            {imageSrc ? (
              <>
                {/* User Image Layer */}
                <div 
                  className="absolute inset-0 transition-transform duration-75 origin-center pointer-events-none"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom})`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <img 
                    src={imageSrc} 
                    className="max-w-none w-full h-full object-cover" 
                    alt="Uploaded" 
                    draggable={false}
                  />
                </div>

                {/* Frame Overlays mapped exactly to canvas designs */}
                {selectedFrame === 'polaroid' && (
                  <div className="absolute inset-0 border-[24px] border-white border-b-[80px] pointer-events-none shadow-inner flex flex-col justify-end items-center">
                    <div className="absolute inset-[24px] inset-b-[80px] border border-slate-100 pointer-events-none" />
                    <span className="absolute bottom-[24px] text-slate-800 font-bold text-[14px] uppercase tracking-wide text-center truncate max-w-[80%] font-serif">
                      {holidayName || 'YOUR CAPTION'}
                    </span>
                  </div>
                )}

                {selectedFrame === 'quest' && (
                  <div className="absolute inset-0 border-[20px] border-[#0f172a] border-b-[56px] pointer-events-none flex flex-col justify-between items-center py-3">
                    <span className="text-[#bf953f] font-black text-[9px] uppercase tracking-wider">
                      NATIONAL DAY QUEST ALLIANCE
                    </span>
                    <div className="absolute inset-[20px] inset-b-[56px] border border-[#bf953f]/30 pointer-events-none" />
                    <span className="absolute bottom-[16px] text-white font-black text-[16px] uppercase tracking-tight text-center truncate max-w-[80%] font-sans">
                      {holidayName || 'QUEST ACTIVE'}
                    </span>
                  </div>
                )}

                {selectedFrame === 'neon' && (
                  <div className="absolute inset-0 bg-black/15 border-[12px] border-black pointer-events-none flex flex-col justify-end items-center pb-8 p-4">
                    <div className="absolute inset-[12px] border border-[#00ffff] shadow-[0_0_8px_#00ffff,inset_0_0_8px_#00ffff] pointer-events-none" />
                    <div className="absolute inset-[16px] border border-[#ff007f] shadow-[0_0_12px_#ff007f,inset_0_0_12px_#ff007f] pointer-events-none" />
                    {holidayName && (
                      <span className="text-white font-black text-[18px] uppercase tracking-wide text-center font-sans drop-shadow-[0_0_6px_#ff007f] drop-shadow-[0_0_3px_#00ffff]">
                        {holidayName}
                      </span>
                    )}
                  </div>
                )}

                {selectedFrame === 'gold' && (
                  <div className="absolute inset-0 bg-black/15 border-[24px] border-amber-600/40 pointer-events-none flex flex-col justify-end items-center pb-10 p-4">
                    {/* Emulate Gold Gradient Border using simple gold border styles */}
                    <div className="absolute inset-0 border-[20px] border-amber-500 pointer-events-none" />
                    <div className="absolute inset-[20px] border-[4px] border-slate-900 pointer-events-none" />
                    <div className="absolute inset-[28px] border border-amber-500 pointer-events-none" />
                    {holidayName && (
                      <span className="text-white font-black italic text-[16px] text-center font-serif drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]">
                        {holidayName}
                      </span>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="text-center p-8 text-slate-300 pointer-events-none">
                <ImageIcon className="w-16 h-16 mx-auto mb-3 opacity-50 text-rose-300" />
                <p className="font-black text-xs uppercase tracking-wider text-slate-400">Photo Booth Preview</p>
                <p className="text-[10px] font-bold text-slate-400 mt-1 max-w-xs mx-auto">
                  Upload a photo of your holiday celebration to snap it inside custom frames and templates.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
