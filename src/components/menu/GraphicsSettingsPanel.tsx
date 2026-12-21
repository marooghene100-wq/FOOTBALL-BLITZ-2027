import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Monitor, RotateCcw } from 'lucide-react';
import {
  GRAPHICS_PRESETS,
  GRAPHICS_PRESET_ORDER,
  useGraphicsSettings,
  type CrowdQuality,
  type EnvironmentalDetailQuality,
  type GraphicsPresetId,
  type LightingMood,
  type ResolutionScale,
  type ShadowQuality,
  type TextureQuality,
  type VisualEffectsQuality,
} from '../../game/graphicsSettings';

interface GraphicsSettingsPanelProps {
  compact?: boolean;
}

function SegmentedRow<T extends string>({
  label,
  value,
  options,
  onChange,
  testIdPrefix,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (next: T) => void;
  testIdPrefix: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 py-1.5">
      <span className="text-xs font-semibold text-slate-300">{label}</span>
      <div className="inline-flex items-center gap-1 rounded-lg bg-[#0b1629] p-1 border border-white/10">
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`${testIdPrefix}-${opt.id}`}
              onClick={() => onChange(opt.id)}
              className={`min-h-[30px] rounded-md px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-sky-400 text-[#071525]'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SHADOW_OPTIONS: readonly { id: ShadowQuality; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const CROWD_OPTIONS: readonly { id: CrowdQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const TEXTURE_OPTIONS: readonly { id: TextureQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const ENV_DETAIL_OPTIONS: readonly { id: EnvironmentalDetailQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const RESOLUTION_OPTIONS: readonly { id: ResolutionScale; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'native', label: 'Native' },
];

const EFFECTS_OPTIONS: readonly { id: VisualEffectsQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const LIGHTING_OPTIONS: readonly { id: LightingMood; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'day', label: 'Day' },
  { id: 'dusk', label: 'Dusk' },
  { id: 'night', label: 'Night' },
];

export const GraphicsSettingsPanel: React.FC<GraphicsSettingsPanelProps> = ({
  compact = false,
}) => {
  const { settings, deviceProfile, setPreset, updateSetting, resetToRecommended } =
    useGraphicsSettings();
  const [showAdvanced, setShowAdvanced] = useState(!compact);

  const activePresetDef =
    settings.preset !== 'custom' ? GRAPHICS_PRESETS[settings.preset] : null;
  const recommendedLabel = GRAPHICS_PRESETS[deviceProfile.recommendedPreset].label;

  return (
    <div data-testid="graphics-settings-panel" className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <Monitor className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
          <div>
            <div className="text-sm font-bold text-white">Graphics &amp; Performance</div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              Recommended for this device: <span className="font-semibold text-emerald-300">{recommendedLabel}</span>
              <span aria-hidden="true"> · </span>
              <span>{deviceProfile.reason}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          data-testid="graphics-reset-recommended"
          onClick={resetToRecommended}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/14 whitespace-nowrap cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Auto</span>
        </button>
      </div>

      {/* Primary Preset Segmented Selector: Low / Medium / High / Ultra */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#0b1629] p-1 border border-white/10">
        {GRAPHICS_PRESET_ORDER.map((presetId: GraphicsPresetId) => {
          const def = GRAPHICS_PRESETS[presetId];
          const isActive = settings.preset === presetId;
          const isRecommended = deviceProfile.recommendedPreset === presetId;
          return (
            <button
              key={presetId}
              type="button"
              data-testid={`graphics-preset-${presetId}`}
              onClick={() => setPreset(presetId)}
              className={`min-h-[40px] rounded-lg px-2 py-1.5 text-center transition-colors cursor-pointer ${
                isActive
                  ? 'bg-emerald-500 text-[#052010]'
                  : 'text-slate-200 hover:bg-white/8'
              }`}
            >
              <div className="font-display text-sm font-extrabold tracking-wide leading-none whitespace-nowrap">
                {def.label.toUpperCase()}
              </div>
              {isRecommended && (
                <div
                  className={`mt-0.5 text-[9px] font-bold leading-none ${
                    isActive ? 'text-[#052010]/85' : 'text-emerald-300'
                  }`}
                >
                  Rec
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="text-[11px] text-slate-300">
        {activePresetDef
          ? activePresetDef.shortDesc
          : 'Custom graphics configuration active. Changes apply live immediately.'}
      </div>

      {/* Match Lighting Mode (Always easy to reach) */}
      <div className="border-t border-white/10 pt-2">
        <SegmentedRow
          label="Match Lighting"
          value={settings.lightingMood}
          options={LIGHTING_OPTIONS}
          onChange={(lightingMood) => updateSetting({ lightingMood })}
          testIdPrefix="graphics-lighting"
        />
      </div>

      {/* Granular Android / Desktop Controls */}
      <div className="border-t border-white/10 pt-2">
        <button
          type="button"
          data-testid="graphics-toggle-advanced"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-center justify-between py-1 text-xs font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
        >
          <span>Detailed Graphics Options</span>
          {showAdvanced ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </button>

        {showAdvanced && (
          <div className="mt-1.5 divide-y divide-white/8">
            <SegmentedRow
              label="Shadow Quality"
              value={settings.shadowQuality}
              options={SHADOW_OPTIONS}
              onChange={(shadowQuality) => updateSetting({ shadowQuality })}
              testIdPrefix="graphics-shadows"
            />
            <SegmentedRow
              label="Crowd Detail"
              value={settings.crowdQuality}
              options={CROWD_OPTIONS}
              onChange={(crowdQuality) => updateSetting({ crowdQuality })}
              testIdPrefix="graphics-crowd"
            />
            <SegmentedRow
              label="Textures & Surface Detail"
              value={settings.textureQuality}
              options={TEXTURE_OPTIONS}
              onChange={(textureQuality) => updateSetting({ textureQuality })}
              testIdPrefix="graphics-textures"
            />
            <SegmentedRow
              label="Environmental Detail"
              value={settings.environmentalDetail}
              options={ENV_DETAIL_OPTIONS}
              onChange={(environmentalDetail) => updateSetting({ environmentalDetail })}
              testIdPrefix="graphics-env-detail"
            />
            <SegmentedRow
              label="Render Resolution"
              value={settings.resolutionScale}
              options={RESOLUTION_OPTIONS}
              onChange={(resolutionScale) => updateSetting({ resolutionScale })}
              testIdPrefix="graphics-resolution"
            />
            <SegmentedRow
              label="Lighting & Weather FX"
              value={settings.visualEffects}
              options={EFFECTS_OPTIONS}
              onChange={(visualEffects) => updateSetting({ visualEffects })}
              testIdPrefix="graphics-effects"
            />
          </div>
        )}
      </div>
    </div>
  );
};
