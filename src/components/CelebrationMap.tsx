import React, { useState, useEffect } from 'react';
import { APIProvider, Map, AdvancedMarker, Pin, InfoWindow, useAdvancedMarkerRef } from '@vis.gl/react-google-maps';
import { db } from '../lib/firebase';
import { collection, query, limit, onSnapshot } from 'firebase/firestore';
import { MapPin, PartyPopper } from 'lucide-react';

const API_KEY = process.env.GOOGLE_MAPS_PLATFORM_KEY || '';
const hasValidKey = Boolean(API_KEY) && API_KEY !== 'YOUR_API_KEY';

interface LocationMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  type: string;
}

export default function CelebrationMap() {
  const [markers, setMarkers] = useState<LocationMarker[]>([]);
  const [selectedPoint, setSelectedPoint] = useState<LocationMarker | null>(null);
  const [markerRef, marker] = useAdvancedMarkerRef();

  useEffect(() => {
    // Generate some mock locations based on community activity or use real data
    // For now, let's just use some sample points around a city
    const samples = [
      { id: '1', lat: 27.9506, lng: -82.4572, title: 'Tampa Birthday Bash', type: 'birthday' },
      { id: '2', lat: 27.9606, lng: -82.4672, title: 'Pizza Festival', type: 'food' },
      { id: '3', lat: 27.9406, lng: -82.4472, title: 'Community Parade', type: 'event' },
    ];
    setMarkers(samples);
  }, []);

  if (!hasValidKey) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] bg-slate-50 rounded-3xl p-8 text-center border-2 border-dashed border-slate-200">
        <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mb-6">
          <MapPin className="w-8 h-8 text-indigo-600" />
        </div>
        <h2 className="text-2xl font-black text-slate-900 mb-4">Google Maps API Key Required</h2>
        <p className="text-slate-600 max-w-md mb-8">
          To enable the discovery map, please add your Google Maps Platform API key in the AI Studio Secrets.
        </p>
        <div className="bg-white p-6 rounded-2xl shadow-sm text-left w-full max-w-md">
          <h3 className="font-bold text-slate-900 mb-3">Setup Instructions:</h3>
          <ol className="text-sm text-slate-600 space-y-3 list-decimal pl-4">
            <li>Open <strong>Settings</strong> (⚙️ icon, top-right)</li>
            <li>Go to <strong>Secrets</strong></li>
            <li>Add <code>GOOGLE_MAPS_PLATFORM_KEY</code></li>
            <li>Paste your key and save</li>
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-black text-slate-900 tracking-tight">Discovery Map</h2>
          <p className="text-slate-500 font-medium">Find celebrations and deals near you</p>
        </div>
        <div className="flex gap-2">
           <span className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-600 rounded-full text-xs font-bold border border-rose-100">
             <div className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
             Live Celebrations
           </span>
        </div>
      </div>

      <div className="h-[500px] w-full rounded-3xl overflow-hidden border-4 border-white shadow-xl relative">
        <APIProvider apiKey={API_KEY} version="weekly">
          <Map
            defaultCenter={{ lat: 27.9506, lng: -82.4572 }}
            defaultZoom={13}
            mapId="DAYQUEST_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            gestureHandling={'greedy'}
            disableDefaultUI={true}
          >
            {markers.map((m) => (
              <AdvancedMarker
                key={m.id}
                position={{ lat: m.lat, lng: m.lng }}
                onClick={() => setSelectedPoint(m)}
                title={m.title}
              >
                <div className="p-2 bg-indigo-600 rounded-full shadow-lg border-2 border-white transform hover:scale-110 transition-transform">
                  <PartyPopper className="w-5 h-5 text-white" />
                </div>
              </AdvancedMarker>
            ))}

            {selectedPoint && (
              <InfoWindow
                position={{ lat: selectedPoint.lat, lng: selectedPoint.lng }}
                onCloseClick={() => setSelectedPoint(null)}
              >
                <div className="p-2">
                  <h4 className="font-bold text-slate-900">{selectedPoint.title}</h4>
                  <p className="text-xs text-slate-500 capitalize">{selectedPoint.type}</p>
                </div>
              </InfoWindow>
            )}
          </Map>
        </APIProvider>
      </div>
    </div>
  );
}
