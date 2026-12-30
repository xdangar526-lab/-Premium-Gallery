import React from 'react';
import { Folder, Image as ImageIcon, Settings, Star } from 'lucide-react';
import type { TabId } from '../types/gallery';

interface BottomNavProps {
  activeTab: TabId;
  onSelect: (tab: TabId) => void;
  favoritesCount: number;
}

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'gallery', label: 'Gallery' },
  { id: 'folders', label: 'Folders' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'settings', label: 'Settings' },
];

export function BottomNav({ activeTab, onSelect, favoritesCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pt-1.5 pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto max-w-md md:max-w-lg rounded-[26px] bg-white/[0.98] dark:bg-[#131e18]/[0.98] shadow-[inset_0_1.5px_0_rgba(255,255,255,0.9),0_4px_0_rgba(15,23,42,0.08),0_10px_24px_rgba(15,23,42,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_0_rgba(0,0,0,0.42),0_10px_24px_rgba(0,0,0,0.45)] border border-[#e3ede6] dark:border-[#22352a] grid grid-cols-4 items-center px-2 py-1.5 transform-gpu">
        {TABS.map(({ id, label }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex flex-col items-center justify-center min-h-[50px] rounded-2xl transition-transform duration-100 active:translate-y-[1.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16b83e]"
            >
              <span
                className={`relative flex items-center justify-center w-9 h-7 rounded-xl transition-transform duration-100 ${
                  isActive
                    ? 'btn-3d-green bg-gradient-to-b from-[#2be057] to-[#0ca12d] text-white'
                    : 'text-[#4f5d6b] dark:text-[#98afa0]'
                }`}
              >
                {id === 'gallery' && <ImageIcon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 2} />}
                {id === 'folders' && (
                  <Folder
                    className="w-5 h-5"
                    strokeWidth={isActive ? 2.2 : 1.9}
                    fill={isActive ? 'currentColor' : 'none'}
                  />
                )}
                {id === 'favorites' && (
                  <Star
                    className="w-5 h-5"
                    strokeWidth={isActive ? 2.2 : 1.9}
                    fill={isActive ? 'currentColor' : 'none'}
                  />
                )}
                {id === 'settings' && <Settings className="w-5 h-5" strokeWidth={isActive ? 2.3 : 1.9} />}
                {id === 'favorites' && favoritesCount > 0 && !isActive && (
                  <span className="absolute -top-0.5 right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#16b83e] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {favoritesCount > 99 ? '99+' : favoritesCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-tight mt-1 whitespace-nowrap ${
                  isActive
                    ? 'font-bold text-[#0da330] dark:text-[#4ade80]'
                    : 'font-medium text-[#475569] dark:text-[#98afa0]'
                }`}
              >
                {label}
              </span>
              {isActive && (
                <span className="mt-0.5 w-8 h-[2.5px] rounded-full bg-[#16b83e] dark:bg-[#4ade80]" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
