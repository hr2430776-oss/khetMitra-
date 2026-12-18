import React from 'react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { Languages, Globe } from 'lucide-react';

interface LanguageToggleProps {
  variant?: 'pill' | 'button' | 'dropdown';
  className?: string;
  theme?: 'dark' | 'light';
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({
  variant = 'pill',
  className = '',
  theme = 'dark',
}) => {
  const { language, setLanguage, toggleLanguage } = useLanguage();

  if (variant === 'button') {
    return (
      <button
        onClick={toggleLanguage}
        className={`px-2.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs ${
          theme === 'dark'
            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
            : 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200'
        } ${className}`}
        title="Toggle between Hindi and English (भाषा बदलें)"
        aria-label="Language Toggle"
      >
        <Globe className="w-3.5 h-3.5 text-emerald-400" />
        <span className="font-extrabold tracking-tight">
          {language === 'hi' ? 'EN' : 'हिन्दी'}
        </span>
      </button>
    );
  }

  // Segmented Pill (Default & Recommended for Headers)
  return (
    <div
      className={`inline-flex items-center rounded-xl p-0.5 border text-xs font-bold transition shadow-xs ${
        theme === 'dark'
          ? 'bg-slate-900 border-slate-700/80 text-slate-300'
          : 'bg-slate-100 border-slate-300 text-slate-700'
      } ${className}`}
      role="group"
      aria-label="Language selection"
    >
      <button
        type="button"
        onClick={() => setLanguage('hi')}
        className={`px-2.5 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
          language === 'hi'
            ? 'bg-emerald-600 text-white shadow-xs font-black scale-[1.02]'
            : 'hover:text-white hover:bg-slate-800/60 text-slate-400'
        }`}
        title="हिन्दी (Hindi)"
      >
        <span>हिन्दी</span>
      </button>

      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={`px-2.5 py-1 rounded-lg text-xs font-black transition flex items-center gap-1 cursor-pointer ${
          language === 'en'
            ? 'bg-emerald-600 text-white shadow-xs font-black scale-[1.02]'
            : 'hover:text-white hover:bg-slate-800/60 text-slate-400'
        }`}
        title="English"
      >
        <span>English</span>
      </button>
    </div>
  );
};
