import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import {
  OPEN_WORLD_ACTIVITIES,
  type ActivityCompletionPayload,
  type ComputedActivityReward,
} from '../../../game/openWorld/activities';
import type {
  OpenWorldActivityId,
  OpenWorldActivityRecord,
} from '../../../game/openWorld/types';
import { useGraphicsSettings } from '../../../game/graphicsSettings';
import { GraphicsSettingsPanel } from '../../menu/GraphicsSettingsPanel';
import { ChessGame } from './ChessGame';
import { SnakesLaddersGame } from './SnakesLaddersGame';
import { StreetFootballGame } from './StreetFootballGame';
import {
  CrossbarChallengeGame,
  JugglingChallengeGame,
  KeepyUppiesGame,
  PenaltyShootoutGame,
  TargetPracticeGame,
} from './FootballSkillMiniGames';
import {
  BasketballShootGame,
  ReactionChallengeGame,
  SprintRaceGame,
  TableFootballGame,
} from './SportsArcadeMiniGames';

export interface ActivityCompletionSummary {
  payload: ActivityCompletionPayload;
  reward: ComputedActivityReward;
  newAchievements: string[];
  newCosmetics: string[];
}

interface ActivityHostModalProps {
  activityId: OpenWorldActivityId;
  hostNpcName?: string;
  playerName: string;
  playerOverall: number;
  playerSkinTone?: string;
  playerHairColor?: string;
  kitPrimary?: string;
  kitAccent?: string;
  previousRecord?: OpenWorldActivityRecord;
  onCompleteActivity: (payload: ActivityCompletionPayload) => ActivityCompletionSummary;
  onClose: () => void;
}

export const ActivityHostModal: React.FC<ActivityHostModalProps> = ({
  activityId,
  hostNpcName,
  playerName,
  playerOverall,
  playerSkinTone,
  playerHairColor,
  kitPrimary,
  kitAccent,
  previousRecord,
  onCompleteActivity,
  onClose,
}) => {
  const def = OPEN_WORLD_ACTIVITIES[activityId];
  const { settings: gfx } = useGraphicsSettings();
  const [stage, setStage] = useState<'BRIEFING' | 'PLAYING' | 'RESULT'>('BRIEFING');
  const [runKey, setRunKey] = useState(0);
  const [showGraphics, setShowGraphics] = useState(false);
  const [resultSummary, setResultSummary] = useState<ActivityCompletionSummary | null>(null);

  const mountedRef = useRef(true);
  const runKeyRef = useRef(0);
  const completedRunRef = useRef(-1);
  const onCompleteRef = useRef(onCompleteActivity);
  onCompleteRef.current = onCompleteActivity;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleFinish = useCallback((payload: ActivityCompletionPayload) => {
    if (!mountedRef.current) return;
    if (completedRunRef.current === runKeyRef.current) return;
    completedRunRef.current = runKeyRef.current;
    const summary = onCompleteRef.current(payload);
    setResultSummary(summary);
    setStage('RESULT');
  }, []);

  const handleReplay = useCallback(() => {
    const nextRun = runKeyRef.current + 1;
    runKeyRef.current = nextRun;
    setResultSummary(null);
    setRunKey(nextRun);
    setStage('PLAYING');
  }, []);

  const renderPlayableView = () => {
    switch (activityId) {
      case 'street_5v5':
        return (
          <StreetFootballGame
            key={runKey}
            mode="5v5"
            defaultArenaId="neighbourhood_court"
            playerName={playerName}
            playerOverall={playerOverall}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'street_3v3':
        return (
          <StreetFootballGame
            key={runKey}
            mode="3v3"
            defaultArenaId="urban_cage"
            playerName={playerName}
            playerOverall={playerOverall}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'chess':
        return (
          <ChessGame
            key={runKey}
            playerName={playerName}
            opponentName={hostNpcName}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'snakes_ladders':
        return (
          <SnakesLaddersGame
            key={runKey}
            playerName={playerName}
            opponentName={hostNpcName}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'table_football':
        return <TableFootballGame key={runKey} onFinish={handleFinish} onExit={onClose} />;
      case 'basketball_shoot':
        return <BasketballShootGame key={runKey} onFinish={handleFinish} onExit={onClose} />;
      case 'penalty_shootout':
        return (
          <PenaltyShootoutGame
            key={runKey}
            playerName={playerName}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            kitPrimary={kitPrimary}
            kitAccent={kitAccent}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'target_practice':
        return (
          <TargetPracticeGame
            key={runKey}
            playerName={playerName}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            kitPrimary={kitPrimary}
            kitAccent={kitAccent}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'crossbar_challenge':
        return (
          <CrossbarChallengeGame
            key={runKey}
            playerName={playerName}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            kitPrimary={kitPrimary}
            kitAccent={kitAccent}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'keepy_uppies':
        return (
          <KeepyUppiesGame
            key={runKey}
            playerName={playerName}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            kitPrimary={kitPrimary}
            kitAccent={kitAccent}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'juggling_challenge':
        return (
          <JugglingChallengeGame
            key={runKey}
            playerName={playerName}
            playerSkinTone={playerSkinTone}
            playerHairColor={playerHairColor}
            kitPrimary={kitPrimary}
            kitAccent={kitAccent}
            onFinish={handleFinish}
            onExit={onClose}
          />
        );
      case 'sprint_race':
        return <SprintRaceGame key={runKey} onFinish={handleFinish} onExit={onClose} />;
      case 'reaction_challenge':
        return <ReactionChallengeGame key={runKey} onFinish={handleFinish} onExit={onClose} />;
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl bg-slate-900/95 border border-slate-700/90 shadow-2xl overflow-hidden my-auto">
        {/* Top Activity Bar */}
        <div
          className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-800"
          style={{
            background: `linear-gradient(90deg, ${def.accentColor}26 0%, rgba(15,23,42,0.95) 65%)`,
          }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              {def.categoryLabel} · {def.estimatedTimeLabel}
              {hostNpcName ? ` · Hosted by ${hostNpcName}` : ''}
            </div>
            <h2 className="text-base sm:text-lg font-black text-white truncate">
              {def.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGraphics((v) => !v)}
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                showGraphics
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden sm:inline uppercase">{gfx.preset}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold"
            >
              Return to City
            </button>
          </div>
        </div>

        {/* Inline Graphics Settings Drawer */}
        {showGraphics && (
          <div className="border-b border-slate-800 bg-slate-950/95 p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                Football Blitz Graphics & Display Settings
              </div>
              <button
                type="button"
                onClick={() => setShowGraphics(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <GraphicsSettingsPanel compact />
          </div>
        )}

        {/* Scene Body */}
        <div className="p-4 sm:p-5 max-h-[85vh] overflow-y-auto">
          {stage === 'BRIEFING' && (
            <div className="max-w-2xl mx-auto space-y-4">
              <p className="text-sm text-slate-200 leading-relaxed">{def.tagline}</p>

              <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 space-y-2.5">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    How to Play
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                    {def.rulesSummary}
                  </p>
                </div>
                <div className="border-t border-slate-800 pt-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    Controls
                  </div>
                  <p className="text-xs text-slate-300 mt-1">{def.controlsSummary}</p>
                </div>
              </div>

              {/* Clean typographic reward summary (no cluttered pills) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-950/60 border border-slate-800 rounded-xl p-3.5 text-center">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Cash Reward</div>
                  <div className="text-sm font-black text-emerald-400 mt-0.5">
                    €{def.baseCash} – €{def.baseCash + def.winCashBonus}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Reputation</div>
                  <div className="text-sm font-black text-amber-300 mt-0.5">
                    +{def.reputationGain} Rep
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Popularity</div>
                  <div className="text-sm font-black text-sky-300 mt-0.5">
                    +{def.popularityGain} Pop
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Personal Record</div>
                  <div className="text-sm font-black text-white mt-0.5">
                    {previousRecord && previousRecord.plays > 0
                      ? `${previousRecord.wins}W / ${previousRecord.plays}P`
                      : 'First Time'}
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStage('PLAYING')}
                  className="flex-1 min-h-[50px] rounded-xl font-black text-sm text-slate-950 shadow-lg transition-transform active:scale-[0.99]"
                  style={{ backgroundColor: def.accentColor }}
                >
                  Start {def.shortTitle}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[50px] px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-semibold"
                >
                  Leave
                </button>
              </div>
            </div>
          )}

          {stage === 'PLAYING' && renderPlayableView()}

          {stage === 'RESULT' && resultSummary && (
            <div className="max-w-xl mx-auto space-y-4 text-center">
              <div className="py-2">
                <div
                  className={`text-xs font-black uppercase tracking-widest ${
                    resultSummary.payload.outcome === 'win'
                      ? 'text-emerald-400'
                      : resultSummary.payload.outcome === 'draw'
                        ? 'text-amber-300'
                        : 'text-sky-300'
                  }`}
                >
                  {resultSummary.payload.outcome === 'win'
                    ? 'VICTORY'
                    : resultSummary.payload.outcome === 'draw'
                      ? 'DRAW'
                      : resultSummary.payload.outcome === 'loss'
                        ? 'FULL TIME'
                        : 'ACTIVITY COMPLETE'}
                </div>
                <h3 className="text-2xl font-black text-white mt-1">
                  {resultSummary.payload.scoreLabel}
                </h3>
                <p className="text-sm text-slate-300 mt-1.5">
                  {resultSummary.payload.summaryLine}
                </p>
              </div>

              {/* Earned Rewards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-950/75 border border-slate-800 rounded-xl p-4">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Cash Earned</div>
                  <div className="text-base font-black text-emerald-400 mt-0.5">
                    +€{resultSummary.reward.cashEarned}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Reputation</div>
                  <div className="text-base font-black text-amber-300 mt-0.5">
                    +{resultSummary.reward.reputationGain}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Local Pop.</div>
                  <div className="text-base font-black text-sky-300 mt-0.5">
                    +{resultSummary.reward.popularityGain}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Fans / Fun</div>
                  <div className="text-base font-black text-pink-300 mt-0.5">
                    +{resultSummary.reward.followerGain} · +{resultSummary.reward.funGain}
                  </div>
                </div>
              </div>

              {resultSummary.newAchievements.length > 0 && (
                <div className="bg-amber-950/40 border border-amber-500/40 rounded-xl p-3 text-left">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Achievement Unlocked
                  </div>
                  <div className="text-xs text-amber-100 mt-1">
                    {resultSummary.newAchievements.join(' · ')}
                  </div>
                </div>
              )}

              {resultSummary.newCosmetics.length > 0 && (
                <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-xl p-3 text-left">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    Cosmetic Reward Unlocked
                  </div>
                  <div className="text-xs text-emerald-100 mt-1">
                    {resultSummary.newCosmetics.join(' · ')} — equip anytime in your City Activity Wardrobe!
                  </div>
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="flex-1 min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm"
                >
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 min-h-[48px] rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-sm"
                >
                  Return to Open World
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
