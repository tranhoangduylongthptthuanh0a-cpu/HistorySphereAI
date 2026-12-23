import React, { useState, useEffect, Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { Globe } from './components/Globe';
import { ChatAssistant } from './components/ChatAssistant';
import { 
  getHistoricalData, 
  HistoricalEvent, 
  resolveLocation,
  generateHistoricalImage,
  generateHistoricalSimulation
} from './services/historyService';
import { 
  History, 
  Search, 
  Calendar, 
  ChevronRight, 
  Loader2, 
  Globe as GlobeIcon,
  BookOpen,
  Layers,
  Info,
  MapPin,
  Play,
  Image as ImageIcon,
  Video,
  Sparkles,
  X
} from 'lucide-react';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';

import { MiniGlobeLogo } from './components/MiniGlobeLogo';
import { getCountryDisplayName, LanguageCode, getEnglishName, UI_TRANSLATIONS } from './utils/countryNames';

export default function App() {
  const [selectedYear, setSelectedYear] = useState(1945);
  const [tempYear, setTempYear] = useState(1945);
  const [yearInput, setYearInput] = useState("1945");
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [eventData, setEventData] = useState<HistoricalEvent | null>(null);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [targetCoords, setTargetCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [showSimulation, setShowSimulation] = useState(false);
  const [searchHistory, setSearchHistory] = useState<{ country: string; year: number }[]>([]);
  const [resetKey, setResetKey] = useState(0);
  const [language, setLanguage] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('app_lang');
    return (saved as LanguageCode) || 'vi';
  });
  const [langSelectorOpen, setLangSelectorOpen] = useState(false);

  const t = UI_TRANSLATIONS[language];

  // Handle language change instantly
  const handleLanguageChange = (newLang: LanguageCode) => {
    localStorage.setItem('app_lang', newLang);
    
    // Translate selected country if one is active
    if (selectedCountry) {
      const englishName = getEnglishName(selectedCountry, language);
      const translatedName = getCountryDisplayName(englishName, newLang);
      setSelectedCountry(translatedName);
    }
    
    setLanguage(newLang);
    setLangSelectorOpen(false);
  };

  useEffect(() => {
    // Check for WebGL support
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl') || canvas.getContext('webgl2');
      if (!gl) {
        setWebglSupported(false);
      }
    } catch (e) {
      setWebglSupported(false);
    }
  }, []);

  useEffect(() => {
    if (selectedCountry) {
      setSidebarOpen(true);
      // Reset event data when country changes but year hasn't been confirmed yet
      setEventData(null);
    } else {
      setSidebarOpen(false);
      setTargetCoords(null);
    }
  }, [selectedCountry]);

  const handleSearch = async (query: string) => {
    if (!query.trim()) return;
    setSearching(true);
    const location = await resolveLocation(query, language);
    if (location) {
      const normalizedCountry = getCountryDisplayName(location.country, language);
      setSelectedCountry(normalizedCountry);
      setTargetCoords({ lat: location.lat, lng: location.lng });
    }
    setSearching(false);
  };

  const handleReset = () => {
    setSelectedCountry(null);
    setTargetCoords(null);
    setEventData(null);
    setSidebarOpen(false);
    setShowSimulation(false);
    setResetKey(prev => prev + 1);
  };

  const getSafeExternalUrl = (uri: string): string | null => {
    try {
      const parsed = new URL(uri);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  };

  const fetchHistory = async (eventTitle?: string, eventYear?: number, targetCountry?: string) => {
    const countryToFetch = targetCountry || selectedCountry;
    if (!countryToFetch) return;
    
    const yearToFetch = eventYear !== undefined ? eventYear : tempYear;
    if (eventYear !== undefined) {
      setTempYear(eventYear);
      setYearInput(Math.abs(eventYear).toString());
      setSelectedYear(eventYear);
    } else {
      setSelectedYear(tempYear);
    }

    setLoading(true);
    const data = await getHistoricalData(countryToFetch, yearToFetch, language, eventTitle);
    setEventData(data);
    setLoading(false);

    // Add to search history
    setSearchHistory(prev => {
      const exists = prev.some(h => h.country === countryToFetch && h.year === yearToFetch);
      if (exists) return prev;
      return [{ country: countryToFetch, year: yearToFetch }, ...prev].slice(0, 10);
    });

    // Auto-generate image if prompt exists
    if (data.visualPrompt) {
      setGeneratingImage(true);
      const img = await generateHistoricalImage(data.visualPrompt);
      if (img) {
        setEventData(prev => prev ? { ...prev, imageUrl: img } : null);
      }
      setGeneratingImage(false);
    }
  };

  const handleStartSimulation = async () => {
    if (!eventData?.simulationPrompt) return;
    
    setGeneratingVideo(true);
    
    const video = await generateHistoricalSimulation(eventData.simulationPrompt);
    
    if (video) {
      setEventData(prev => prev ? { ...prev, videoUrl: video } : null);
      setShowSimulation(true);
    } else {
      // Fallback: if no video found, we can show a message or just not open
      alert(t.noVideo);
    }
    setGeneratingVideo(false);
  };

  if (!webglSupported) {
    return (
      <div className="flex flex-col items-center justify-center h-screen bg-[#050505] text-white p-8 text-center">
        <div className="p-8 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl max-w-md">
          <GlobeIcon size={64} className="mx-auto mb-6 text-white/20" />
          <h1 className="text-2xl font-bold mb-4">{t.webglError}</h1>
          <p className="text-white/60 mb-6 leading-relaxed">
            {t.webglDesc}
          </p>
          <div className="space-y-3 text-left text-sm text-white/40">
            <p>• {t.webglStep1}</p>
            <p>• {t.webglStep2}</p>
            <p>• {t.webglStep3}</p>
          </div>
          <button 
            onClick={() => window.location.reload()}
            className="mt-8 w-full py-3 bg-white text-black font-bold rounded-xl hover:bg-white/90 transition-colors"
          >
            {t.reloadBtn}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-screen bg-[#0a0a12] text-white overflow-hidden font-sans">
      {/* Header */}
      <header className="absolute top-0 left-0 w-full z-20 p-6 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
        <button 
          onClick={handleReset}
          className="flex items-center gap-3 hover:opacity-80 transition-opacity text-left"
        >
          <MiniGlobeLogo />
          <div>
            <h1 className="text-2xl font-bold tracking-tighter uppercase italic">HistorySphere AI</h1>
            <p className="text-[10px] text-emerald-400 font-mono tracking-widest uppercase opacity-70">{t.tagline}</p>
          </div>
        </button>
        
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-full backdrop-blur-md focus-within:border-emerald-500/50 transition-all">
            {searching ? <Loader2 size={16} className="text-emerald-500 animate-spin" /> : <Search size={16} className="text-white/40" />}
            <input 
              type="text" 
              placeholder={t.searchPlaceholder} 
              className="bg-transparent border-none outline-none text-sm w-64 placeholder:text-white/20"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleSearch((e.target as HTMLInputElement).value);
                }
              }}
            />
          </div>
          <button 
            onClick={() => setMenuOpen(true)}
            className="p-2 bg-white/5 border border-white/10 rounded-full hover:bg-white/10 transition-colors flex items-center gap-2 px-4"
          >
            <BookOpen size={20} />
            <span className="text-xs font-bold uppercase tracking-widest hidden sm:inline">{t.menuTitle}</span>
          </button>
        </div>
      </header>

      {/* Main 3D View */}
      <div className="absolute inset-0 z-0">
        {!webglSupported ? null : (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            {loading && (
              <div className="flex flex-col items-center gap-4 bg-black/40 backdrop-blur-xl p-8 rounded-3xl border border-white/10">
                <Loader2 size={48} className="text-emerald-500 animate-spin" />
                <p className="text-white/60 font-medium tracking-widest uppercase text-xs">{t.loadingHistory}</p>
              </div>
            )}
          </div>
        )}
        <Canvas 
          shadows 
          gl={{ 
            antialias: true, 
            alpha: true, 
            powerPreference: 'high-performance',
            failIfMajorPerformanceCaveat: false
          }}
        >
          <PerspectiveCamera key={`cam-${resetKey}`} makeDefault position={[0, 0, 8]} />
          <Suspense fallback={null}>
            <Globe 
              onCountryClick={(country) => setSelectedCountry(country)} 
              selectedCountry={selectedCountry} 
              targetCoords={targetCoords}
              isSimulating={showSimulation}
              markers={eventData?.markers || []}
              language={language}
            />
          </Suspense>
          <OrbitControls 
            key={`ctrl-${resetKey}`}
            makeDefault
            enabled={!showSimulation}
            enablePan={false} 
            minDistance={4} 
            maxDistance={12}
            autoRotate={false}
          />
        </Canvas>
      </div>

      {/* Sidebar / Info Panel */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute top-0 right-0 w-full md:w-[450px] h-full z-30 bg-[#0f0f1a]/95 backdrop-blur-xl border-l border-white/10 shadow-2xl flex flex-col"
          >
            <div className="p-6 border-b border-white/10 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <GlobeIcon size={18} className="text-emerald-400" />
                <span className="font-mono text-xs uppercase tracking-widest text-emerald-400/70">{t.exploreHistory}</span>
              </div>
              <button 
                onClick={() => setSidebarOpen(false)}
                className="p-2 hover:bg-white/5 rounded-full transition-colors"
              >
                <ChevronRight size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
              {/* Year Selection Area */}
              <div className="p-6 bg-white/5 rounded-2xl border border-white/10 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-white/60">{t.selectTime}</h3>
                  <div className="flex items-center gap-2">
                    <div className="flex bg-white/5 rounded-lg border border-white/10 p-0.5">
                      <button 
                        onClick={() => {
                          const currentVal = Math.abs(parseInt(yearInput) || 0);
                          setTempYear(-currentVal);
                        }}
                        className={`px-2 py-1 text-[10px] font-bold rounded transition-all ${tempYear < 0 ? 'bg-emerald-500 text-black shadow-[0_0_10px_rgba(16,185,129,0.4)]' : 'text-white/40 hover:text-white'}`}
                      >
                        {t.bcSuffix}
                      </button>
                      <button 
                        onClick={() => {
                          const currentVal = Math.abs(parseInt(yearInput) || 0);
                          setTempYear(currentVal);
                        }}
                        className={`px-2 py-1 text-[10px] font-bold rounded transition-all ${tempYear >= 0 ? 'bg-emerald-500 text-black shadow-[0_0_10px_rgba(16,185,129,0.4)]' : 'text-white/40 hover:text-white'}`}
                      >
                        {t.adSuffix}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 bg-white/5 px-3 py-1 rounded-lg border border-white/10 focus-within:border-emerald-500/50 transition-colors">
                      <input 
                        type="text" 
                        inputMode="numeric"
                        value={yearInput}
                        onChange={(e) => {
                          const valStr = e.target.value.replace(/[^0-9]/g, '');
                          setYearInput(valStr);
                          const valNum = parseInt(valStr);
                          if (!isNaN(valNum)) {
                            setTempYear(tempYear < 0 ? -valNum : valNum);
                          }
                        }}
                        className="bg-transparent border-none outline-none text-xl font-black text-emerald-400 italic w-20 text-right"
                        placeholder={t.yearPrefix}
                      />
                    </div>
                  </div>
                </div>
                <input 
                  type="range" 
                  min="-3000" 
                  max="2025" 
                  value={tempYear} 
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    setTempYear(val);
                    setYearInput(Math.abs(val).toString());
                  }}
                  className="w-full h-1 bg-white/10 rounded-lg appearance-none cursor-pointer accent-emerald-500 hover:accent-emerald-400 transition-all"
                />
                <div className="flex justify-between text-[10px] font-mono text-white/20 uppercase">
                  <span>{t.bcLabel}</span>
                  <span>{t.presentLabel}</span>
                </div>
                <button 
                  onClick={() => fetchHistory()}
                  disabled={loading || !selectedCountry}
                  className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold rounded-xl transition-all shadow-[0_0_20px_rgba(16,185,129,0.2)] flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="animate-spin" size={18} /> : <Search size={18} />}
                  {loading ? t.analyzing : `${t.explore} ${selectedCountry || ''}`}
                </button>
              </div>

              {loading ? (
                <div className="py-20 flex flex-col items-center justify-center space-y-4">
                  <Loader2 className="animate-spin text-emerald-500" size={48} />
                  <p className="text-sm font-mono text-white/40 animate-pulse text-center">{t.fetchingWiki}</p>
                </div>
              ) : eventData ? (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-8"
                >
                  <header>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 text-[10px] font-bold rounded border border-emerald-500/30 uppercase">
                        {selectedCountry}
                      </span>
                      <span className="px-2 py-0.5 bg-white/5 text-white/50 text-[10px] font-bold rounded border border-white/10 uppercase">
                        {selectedYear < 0 ? `${Math.abs(selectedYear)} ${t.bcSuffix}` : `${selectedYear} ${t.adSuffix}`}
                      </span>
                    </div>
                    <h2 className="text-3xl font-bold leading-tight">{eventData.title}</h2>
                  </header>

                  {/* Media Section */}
                  <section className="space-y-4">
                    {/* Generated Image */}
                    <div className="relative aspect-video rounded-2xl overflow-hidden bg-white/5 border border-white/10 group">
                      {generatingImage ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
                          <Loader2 size={24} className="animate-spin text-emerald-500" />
                          <span className="text-[10px] font-mono text-white/40 uppercase tracking-widest">{t.aiReconstruction}...</span>
                        </div>
                      ) : eventData.imageUrl ? (
                        <img 
                          src={eventData.imageUrl} 
                          alt={eventData.title}
                          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 opacity-20">
                          <ImageIcon size={32} />
                          <span className="text-[10px] font-mono uppercase tracking-widest">{t.noImage}</span>
                        </div>
                      )}
                      <div className="absolute top-3 left-3 px-2 py-1 bg-black/60 backdrop-blur-md rounded border border-white/10 flex items-center gap-1.5">
                        <Sparkles size={10} className="text-emerald-400" />
                        <span className="text-[8px] font-bold text-white/80 uppercase tracking-tighter">{t.aiReconstruction}</span>
                      </div>
                    </div>

                    {/* Simulation Button */}
                    <button 
                      onClick={handleStartSimulation}
                      disabled={generatingVideo || !eventData.simulationPrompt}
                      className="w-full py-4 bg-white text-black font-black rounded-2xl flex items-center justify-center gap-3 hover:bg-emerald-400 hover:scale-[1.02] transition-all shadow-xl disabled:opacity-50 group overflow-hidden relative"
                    >
                      <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/0 via-emerald-500/20 to-emerald-500/0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                      {generatingVideo ? (
                        <Loader2 size={20} className="animate-spin" />
                      ) : (
                        <Play size={20} fill="currentColor" />
                      )}
                      <span className="uppercase tracking-tighter">
                        {generatingVideo ? '...' : t.simulationBtn}
                      </span>
                    </button>
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center gap-2 text-white/40 text-[10px] font-bold uppercase tracking-widest">
                      <BookOpen size={14} />
                      <span>{t.relatedEvents}</span>
                    </div>
                    <p className="text-white/80 leading-relaxed text-sm bg-white/5 p-4 rounded-xl border border-white/5">
                      {eventData.summary}
                    </p>
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center gap-2 text-white/40 text-[10px] font-bold uppercase tracking-widest">
                      <Layers size={14} />
                      <span>{t.analysis}</span>
                    </div>
                    <div className="prose prose-invert prose-sm max-w-none text-white/70 leading-relaxed">
                      <Markdown>{eventData.analysis}</Markdown>
                    </div>
                  </section>

                  <section className="space-y-3">
                    <div className="flex items-center gap-2 text-white/40 text-[10px] font-bold uppercase tracking-widest">
                      <History size={14} />
                      <span>{t.consequences}</span>
                    </div>
                    <p className="text-white/70 italic text-sm border-l-2 border-emerald-500/50 pl-4 py-1">
                      {eventData.consequences}
                    </p>
                  </section>

                  {eventData.relatedEvents && eventData.relatedEvents.length > 0 && (
                    <section className="space-y-3">
                      <div className="text-white/40 text-[10px] font-bold uppercase tracking-widest">{t.relatedEvents}</div>
                      <div className="flex flex-wrap gap-2">
                        {eventData.relatedEvents.map((event, idx) => (
                          <button 
                            key={idx} 
                            onClick={() => fetchHistory(event.title, event.year)}
                            className="px-3 py-1 bg-white/5 hover:bg-emerald-500/20 hover:border-emerald-500/50 rounded-full text-xs text-white/60 hover:text-emerald-400 border border-white/10 transition-all text-left"
                          >
                            {event.title} ({event.year < 0 ? `${Math.abs(event.year)} ${t.bcSuffix}` : event.year})
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {eventData.sources && eventData.sources.length > 0 && (
                    <section className="space-y-3 pt-4 border-t border-white/10">
                      <div className="text-white/40 text-[10px] font-bold uppercase tracking-widest">{t.sources}</div>
                      <div className="space-y-3">
                        {eventData.sources.map((source, idx) => {
                          const safeUri = getSafeExternalUrl(source.uri);
                          if (!safeUri) return null;
                          return (
                            <div key={idx} className="group p-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 transition-all">
                              <a 
                                href={safeUri} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="block font-bold text-xs text-emerald-400 mb-1 hover:underline"
                              >
                                {source.title}
                              </a>
                              <p className="text-[10px] text-white/50 leading-relaxed">
                                {source.description}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </motion.div>
              ) : (
                <div className="py-20 flex flex-col items-center justify-center text-center space-y-4 opacity-30">
                  <GlobeIcon size={64} />
                  <p className="text-sm">{t.noHistory}</p>
                </div>
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Mini Map Overlay */}
      <div className="absolute bottom-10 right-10 z-20 hidden lg:block">
        <div className="bg-[#0f0f1a]/60 backdrop-blur-md border border-white/10 rounded-xl p-2 shadow-xl overflow-hidden group">
          <div className="text-[10px] font-mono text-white/40 mb-2 uppercase tracking-widest flex justify-between items-center">
            <span>{t.globalOverview}</span>
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
          </div>
          <div className="relative w-64 h-32 rounded-lg overflow-hidden border border-white/5">
            <img 
              src="https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg" 
              alt="Mini World Map"
              className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity duration-500"
              referrerPolicy="no-referrer"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0f0f1a] to-transparent opacity-40"></div>
            {/* Scanline effect */}
            <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%]"></div>
          </div>
        </div>
      </div>

      {/* Menu / Table of Contents Overlay */}
      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60]"
            />
            <motion.div 
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed top-0 right-0 h-full w-full max-w-sm bg-[#0a0a12]/95 backdrop-blur-2xl border-l border-white/10 z-[70] p-8 flex flex-col shadow-2xl"
            >
              <div className="flex justify-between items-center mb-12">
                <div className="flex items-center gap-3">
                  <BookOpen size={24} className="text-emerald-500" />
                  <h2 className="text-2xl font-black uppercase italic tracking-tighter">{t.menuTitle}</h2>
                </div>
                <button 
                  onClick={() => setMenuOpen(false)}
                  className="p-2 hover:bg-white/5 rounded-full transition-colors"
                >
                  <X size={24} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-12">
                {/* Language Section - Compact / Collapsible */}
                <section>
                  <h3 className="text-[10px] font-mono text-emerald-400 uppercase tracking-[0.3em] mb-4 flex items-center gap-2">
                    <GlobeIcon size={12} />
                    {t.languageTitle}
                  </h3>
                  
                  <div className="space-y-2">
                    <button 
                      onClick={() => setLangSelectorOpen(!langSelectorOpen)}
                      className="w-full px-4 py-4 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between hover:bg-white/10 transition-all group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold text-xs border border-emerald-500/30">
                          {language.toUpperCase()}
                        </div>
                        <span className="text-sm font-bold text-white/80 group-hover:text-white">
                          {language === 'vi' ? 'Tiếng Việt' : 
                           language === 'en' ? 'English' : 
                           language === 'fr' ? 'Français' : 
                           language === 'de' ? 'Deutsch' : 
                           language === 'es' ? 'Español' : 
                           language === 'zh' ? '中文' : '日本語'}
                        </span>
                      </div>
                      <motion.div
                        animate={{ rotate: langSelectorOpen ? 180 : 0 }}
                        transition={{ type: 'spring', damping: 20 }}
                      >
                        <ChevronRight size={16} className="text-white/20" />
                      </motion.div>
                    </button>

                    <AnimatePresence>
                      {langSelectorOpen && (
                        <motion.div 
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden bg-white/5 rounded-2xl border border-white/5"
                        >
                          <div className="p-2 grid grid-cols-1 gap-1">
                            {(['vi', 'en', 'fr', 'de', 'es', 'zh', 'ja'] as LanguageCode[]).map((lang) => (
                              <button 
                                key={lang}
                                onClick={() => handleLanguageChange(lang)}
                                className={`px-4 py-3 rounded-xl text-xs font-bold transition-all flex items-center justify-between ${
                                  language === lang 
                                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' 
                                    : 'text-white/40 hover:bg-white/10 hover:text-white/80'
                                }`}
                              >
                                <span>
                                  {lang === 'vi' ? 'Tiếng Việt' : 
                                   lang === 'en' ? 'English' : 
                                   lang === 'fr' ? 'Français' : 
                                   lang === 'de' ? 'Deutsch' : 
                                   lang === 'es' ? 'Español' : 
                                   lang === 'zh' ? '中文' : '日本語'}
                                </span>
                                <span className="text-[10px] opacity-40 uppercase">{lang}</span>
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </section>

                {/* History Section */}
                <section>
                  <h3 className="text-[10px] font-mono text-emerald-400 uppercase tracking-[0.3em] mb-6 flex items-center gap-2">
                    <History size={12} />
                    {t.historyTitle}
                  </h3>
                  <div className="space-y-2">
                    {searchHistory.length > 0 ? (
                      searchHistory.map((item, idx) => (
                        <button 
                          key={`${item.country}-${item.year}-${idx}`}
                          onClick={() => {
                            setSelectedCountry(item.country);
                            setSelectedYear(item.year);
                            setTempYear(item.year);
                            setYearInput(Math.abs(item.year).toString());
                            setSidebarOpen(true);
                            setMenuOpen(false);
                            fetchHistory(undefined, item.year, item.country);
                          }}
                          className="w-full p-4 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 hover:border-white/10 transition-all text-left group"
                        >
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-bold text-white/80 group-hover:text-white truncate pr-2">{item.country}</span>
                            <span className="text-[10px] font-mono text-white/40 group-hover:text-emerald-400 shrink-0 tabular-nums">
                              {item.year < 0 ? `${Math.abs(item.year)} ${t.bcSuffix}` : `${item.year} ${t.adSuffix}`}
                            </span>
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="py-12 text-center border border-dashed border-white/10 rounded-2xl">
                        <p className="text-xs text-white/20 italic">{t.noHistory}</p>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              <div className="pt-8 border-t border-white/5 mt-auto">
                <p className="text-[10px] text-white/20 font-mono text-center uppercase tracking-widest">HistorySphere AI v1.2.0</p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      {/* Chat Assistant */}
      <ChatAssistant 
        currentCountry={selectedCountry} 
        currentYear={selectedYear} 
        language={language}
      />

      {/* Simulation Modal */}
      <AnimatePresence>
        {showSimulation && eventData?.videoUrl && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-3xl flex items-center justify-center p-4 md:p-12"
          >
            <button 
              onClick={() => setShowSimulation(false)}
              className="absolute top-8 right-8 p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all z-10"
            >
              <X size={32} />
            </button>

            <div className="w-full max-w-6xl aspect-video rounded-3xl overflow-hidden border border-white/10 shadow-[0_0_100px_rgba(16,185,129,0.2)] bg-black relative">
              <iframe 
                src={eventData.videoUrl} 
                className="w-full h-full border-none"
                allow="autoplay; encrypted-media; fullscreen"
                allowFullScreen
              />
              <div className="absolute bottom-8 left-8 right-8 flex justify-between items-end pointer-events-none">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                    <span className="text-[10px] font-mono text-emerald-400 uppercase tracking-widest">{t.simulationActive}</span>
                  </div>
                  <h2 className="text-2xl font-black text-white uppercase italic tracking-tighter">{eventData.title}</h2>
                  <p className="text-xs text-white/40 font-mono uppercase tracking-widest">{selectedCountry} • {selectedYear < 0 ? `${Math.abs(selectedYear)} ${t.bcSuffix}` : `${selectedYear} ${t.adSuffix}`}</p>
                </div>
                <div className="px-4 py-2 bg-white/10 backdrop-blur-md rounded-full border border-white/10 flex items-center gap-2">
                  <Sparkles size={14} className="text-emerald-400" />
                  <span className="text-[10px] font-bold text-white/80 uppercase tracking-widest">{t.aiArchive}</span>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
