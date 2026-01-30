
import React, { useState, useEffect } from 'react';
import { getListenersCount } from '../services/radioBossService';
import { getGlobalMates, logMateAction, subscribeToGlobalStats } from '../services/supabaseService';
import { MateIcon } from './ContributionSection';

const CommunityStats: React.FC = () => {
  const [mates, setMates] = useState<number>(0);
  const [listeners, setListeners] = useState<number | '...'>('...');
  const [animateMate, setAnimateMate] = useState(false);
  // Estado local para nombre, inicializado desde localStorage
  const [userName, setUserName] = useState(localStorage.getItem('tiempo_muerto_user') || '');

  const refreshData = async () => {
    const lCount = await getListenersCount();
    setListeners(lCount);
    const mCount = await getGlobalMates();
    setMates(mCount);
  };

  useEffect(() => {
    refreshData();
    const lInterval = setInterval(refreshData, 30000);
    
    // Suscripción Realtime para animar cuando alguien ceba un mate
    const mSub = subscribeToGlobalStats((newVal) => {
      setMates(newVal);
      setAnimateMate(true);
      setTimeout(() => setAnimateMate(false), 1000);
    });
    
    return () => { clearInterval(lInterval); mSub.unsubscribe(); };
  }, []);

  const handleCebarMate = async () => {
    // 1. Verificar si tenemos nombre
    let currentName = userName;
    
    if (!currentName || currentName.trim() === '') {
        const input = prompt("¡Gracias compañero! ¿Quién ceba este mate? (Tu nombre)");
        if (!input || input.trim() === '') return; // Si cancela o deja vacío, no cebamos
        currentName = input.trim();
        setUserName(currentName);
        localStorage.setItem('tiempo_muerto_user', currentName);
    }

    // 2. Actualización optimista en UI
    setMates(prev => prev + 1);
    setAnimateMate(true);
    setTimeout(() => setAnimateMate(false), 1000);
    
    // 3. Registrar acción con nombre en DB
    await logMateAction(currentName);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] overflow-hidden shadow-xl border border-slate-100 dark:border-slate-800">
      {/* Encabezado Estilo Remanso (Verde) */}
      <div className="bg-[#15803d] p-4 flex items-center justify-between border-b border-green-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-green-400">
            <i className="fas fa-users text-xs"></i>
          </div>
          <div>
            <h3 className="text-white text-[10px] font-black uppercase tracking-widest leading-none">Comunidad Activa</h3>
            <p className="text-[7px] text-green-400 font-bold uppercase tracking-tighter mt-1">Conectados ahora</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
             <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
             <span className="text-[7px] font-black text-green-400 uppercase">DB Online</span>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-3xl flex items-center justify-between border border-slate-100 dark:border-slate-700">
          <div>
            <span className="block text-3xl font-black text-slate-900 dark:text-white tracking-tighter leading-none">
              {listeners}
            </span>
            <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest mt-1">
              Oyentes en vivo
            </span>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-600 shadow-inner">
             <i className="fas fa-headphones text-lg"></i>
          </div>
        </div>

        <button 
          onClick={handleCebarMate}
          className="w-full py-5 rounded-3xl bg-[#15803d] text-white flex items-center justify-center gap-4 hover:bg-[#166534] active:scale-95 transition-all shadow-xl group relative overflow-hidden"
        >
          <div className={`relative ${animateMate ? 'animate-bounce' : ''}`}>
            <MateIcon className="w-8 h-8 group-hover:rotate-12 transition-transform text-[#affc41]" />
            <span className="absolute -top-2 -right-2 bg-red-600 text-white text-[8px] font-black px-1.5 py-0.5 rounded-full">+1</span>
          </div>
          <div className="text-left relative z-10">
            <p className="text-[10px] font-black uppercase tracking-widest leading-none">Cebar un Mate</p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={`text-[16px] font-black leading-none transition-colors duration-300 ${animateMate ? 'text-[#affc41]' : 'text-white'}`}>
                  {mates}
              </span>
              <span className="text-[8px] font-bold uppercase text-green-200">Cebados hoy</span>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};

export default CommunityStats;
