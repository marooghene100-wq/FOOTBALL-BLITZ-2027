import React, { Suspense, lazy, useMemo } from 'react';
import { Smartphone } from 'lucide-react';
import type { PlayerCareerSave } from '../../game/playerCareer';
import {
  getSmartphoneModelById,
  getUnreadPhoneBadgeCount,
  normalizePhoneState,
} from '../../game/playerCareerPhoneEngine';
import type { PlayerCareerWorldLocationId } from '../../game/playerCareerPhoneTypes';

const SmartphoneShell = lazy(() =>
  import('./SmartphoneShell').then((m) => ({ default: m.SmartphoneShell }))
);

interface SmartphoneOverlayProps {
  save: PlayerCareerSave;
  isOpen: boolean;
  disabled?: boolean;
  hideFloatingButton?: boolean;
  onOpen: () => void;
  onClose: () => void;
  onUpdateSave: (nextSave: PlayerCareerSave) => void;
  onNavigateHubLocation?: (
    tab: 'overview' | 'calendar' | 'life' | 'lifestyle' | 'club' | 'finance',
    locationId: PlayerCareerWorldLocationId
  ) => void;
}

export const SmartphoneOverlay: React.FC<SmartphoneOverlayProps> = ({
  save,
  isOpen,
  disabled = false,
  hideFloatingButton = false,
  onOpen,
  onClose,
  onUpdateSave,
  onNavigateHubLocation,
}) => {
  const phone = useMemo(() => normalizePhoneState(save.phone, save), [save]);
  const unreadCount = getUnreadPhoneBadgeCount(phone);
  const activeModel = getSmartphoneModelById(phone.activePhoneModelId);

  if (disabled) return null;

  return (
    <>
      {/* Floating HUD Smartphone Access Icon */}
      {!isOpen && !hideFloatingButton && (
        <button
          type="button"
          data-testid="hud-smartphone-btn"
          onClick={onOpen}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-2xl border-2 border-sky-400/65 bg-[#0c1b36]/95 px-3.5 py-2.5 text-white shadow-[0_12px_30px_rgba(0,0,0,0.65)] backdrop-blur-md hover:border-sky-300 hover:brightness-110 active:scale-95 transition cursor-pointer"
          title={`Open ${activeModel.modelName}`}
        >
          <div className="relative">
            <Smartphone className="h-5 w-5 text-sky-300" />
            {unreadCount > 0 && (
              <span
                data-testid="hud-smartphone-badge"
                className="absolute -top-2 -right-2 rounded-full bg-rose-500 px-1.5 py-0.2 text-[9px] font-black text-white shadow"
              >
                {unreadCount}
              </span>
            )}
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300">
              Phone
            </div>
            <div className="text-[11px] font-bold text-white max-w-[110px] truncate">
              {activeModel.modelName}
            </div>
          </div>
        </button>
      )}

      {/* Non-destructive Modal Overlay (preserves underlying Career location/tab state) */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Player Smartphone"
          data-testid="smartphone-overlay-backdrop"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-2 sm:p-4"
        >
          <Suspense
            fallback={
              <div className="rounded-2xl border border-white/15 bg-slate-900/95 px-6 py-4 text-xs font-bold uppercase tracking-widest text-sky-300">
                Opening Phone...
              </div>
            }
          >
            <SmartphoneShell
              save={save}
              onUpdateSave={onUpdateSave}
              onClosePhone={onClose}
              onNavigateHubLocation={onNavigateHubLocation}
            />
          </Suspense>
        </div>
      )}
    </>
  );
};
