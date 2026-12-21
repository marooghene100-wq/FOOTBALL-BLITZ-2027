import React from 'react';
import {
  Briefcase,
  Building2,
  Bus,
  Camera,
  Car,
  CheckCircle2,
  Coffee,
  Dumbbell,
  HeartPulse,
  Home,
  Mic,
  Moon,
  Play,
  Shield,
  ShoppingBag,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  computeFameProfile,
  computeSecurityProtectionScore,
  fastTravelDistrictInSave,
  formatWorldClockTime,
  getActivitiesForBuildingArchetype,
  getActivitiesForZoneInteractiveId,
  getLifeSimFromSave,
  handleNpcRecognitionInteractionInSave,
  HEALTHY_RECIPES_CATALOG,
  normalizeActivityProgress,
  OPEN_WORLD_ACTIVITIES,
  performEverydayCityServiceInSave,
  performHouseholdObjectAction,
  performParentInteraction,
  performSleepAction,
  purchaseSecurityUpgradeInSave,
  resolveParentScheduleSlot,
  resolveSecurityEncounterInSave,
  SECURITY_UPGRADE_CATALOG,
  SLEEP_DURATION_OPTIONS,
  toggleLivingWithParentsInSave,
  type EverydayCityServiceKind,
  type HouseholdObjectActionKind,
  type OpenWorldActivityId,
  type OpenWorldDistrictId,
  type OpenWorldInteractionTarget,
  type OpenWorldMapData,
  type ParentInteractionKind,
  type SecurityEncounterPrompt,
  type SecurityUpgradeId,
  type SleepDurationHours,
} from '../../game/openWorld';
import {
  applyCareerMedicalRehabToSave,
  formatEuroCurrency,
  getCurrentCareerCalendarDay,
  LIFESTYLE_SHOP_CATALOG,
  MEDICAL_REHAB_ACTIVITIES,
  performCareerLifeAction,
  performCareerSleepAction,
  performClubRecoveryFacilityAction,
  performOpenWorldFatigueActivity,
  purchaseCareerLifestyleItem,
  requestCareerContractRenewalOffer,
  runNationalTeamCampTraining,
  sellCareerLifestyleItem,
  signSponsorshipDealAction,
  toggleCareerPropertyRental,
  triggerScheduledMediaInterview,
  type ClubRecoveryFacilityKind,
  type LifeSocialActionKind,
  type MedicalRehabActivityKind,
  type OpenWorldActivityKind,
  type PlayerCareerSave,
  type SleepChoiceKind,
} from '../../game/playerCareer';

export type LocationPanelMode =
  | { kind: 'target'; target: OpenWorldInteractionTarget }
  | { kind: 'security_encounter'; encounter: SecurityEncounterPrompt }
  | { kind: 'security_hub' };

interface LocationInteractionModalProps {
  save: PlayerCareerSave;
  map: OpenWorldMapData;
  panel: LocationPanelMode;
  onUpdateSave: (nextSave: PlayerCareerSave, message?: string) => void;
  onSleep?: (hours: SleepDurationHours) => void;
  onClose: () => void;
  onEnterInterior: (buildingId: string) => void;
  onExitInterior: () => void;
  onLaunchTraining: () => void;
  onPlayMatch: () => void;
  onOpenDashboardTab: (tab: 'overview' | 'club' | 'life' | 'lifestyle' | 'finance' | 'calendar') => void;
  onLaunchActivity?: (activityId: OpenWorldActivityId, hostNpcName?: string) => void;
  onLaunchWellness?: (kind: 'swim_recovery' | 'relaxed_walk') => void;
  onMarkNpcFulfilled?: (npcId: string) => void;
}

export const LocationInteractionModal: React.FC<LocationInteractionModalProps> = ({
  save,
  map,
  panel,
  onUpdateSave,
  onSleep,
  onClose,
  onEnterInterior,
  onExitInterior,
  onLaunchTraining,
  onPlayMatch,
  onOpenDashboardTab,
  onLaunchActivity,
  onLaunchWellness,
  onMarkNpcFulfilled,
}) => {
  const wallet = save.economy?.walletBalance ?? 0;
  const ownedIds = new Set((save.life?.lifestyle.ownedItems ?? []).map((i) => i.itemId));
  const fame = computeFameProfile(save);
  const lifeSim = getLifeSimFromSave(save);
  const activityProgress = normalizeActivityProgress(save.openWorld?.activityProgress);
  const security = save.openWorld?.security;
  const securityScore = security ? computeSecurityProtectionScore(security) : 0;
  const todayInfo = getCurrentCareerCalendarDay(save);
  const isTodayMatchDay = Boolean(
    todayInfo?.day && todayInfo.day.activityType === 'match' && todayInfo.day.status === 'scheduled'
  );
  const isTodayTrainingAvailable = Boolean(
    todayInfo?.day && todayInfo.day.activityType === 'training' && todayInfo.day.status === 'scheduled'
  );

  const runEveryday = (service: EverydayCityServiceKind) => {
    const res = performEverydayCityServiceInSave(save, service);
    onUpdateSave(res.save, res.message);
  };

  const runOpenWorldCondition = (activity: OpenWorldActivityKind) => {
    const res = performOpenWorldFatigueActivity(save, activity);
    onUpdateSave(res.save, res.message);
  };

  const runClubRecovery = (facility: ClubRecoveryFacilityKind) => {
    const res = performClubRecoveryFacilityAction(save, facility);
    onUpdateSave(res.save, res.message);
  };

  const runMedicalRehab = (activityId: MedicalRehabActivityKind) => {
    const res = applyCareerMedicalRehabToSave(save, activityId);
    onUpdateSave(res.save, res.summary);
  };

  const runSleep = (choice: SleepChoiceKind) => {
    const res = performCareerSleepAction(save, choice);
    onUpdateSave(res.save, res.message);
  };

  const runWorldSleepHours = (hours: SleepDurationHours) => {
    if (onSleep) {
      onSleep(hours);
      return;
    }
    const res = performSleepAction(save, hours);
    onUpdateSave(res.save, res.summaryMessage);
    onClose();
  };

  const runHouseholdObject = (
    action: HouseholdObjectActionKind,
    extra?: { outfitStyle?: 'casual' | 'streetwear' | 'training_kit' | 'smart_evening' }
  ) => {
    const res = performHouseholdObjectAction(save, action, extra);
    onUpdateSave(res.save, res.message);
  };

  const runParentAction = (parentId: string, action: ParentInteractionKind) => {
    const res = performParentInteraction(save, parentId, action);
    onUpdateSave(res.save, res.message);
  };

  const runLifeSocial = (action: LifeSocialActionKind, targetId?: string) => {
    const res = performCareerLifeAction(save, action, targetId);
    onUpdateSave(res.save, res.message);
  };

  const runBuyLifestyle = (itemId: string) => {
    const res = purchaseCareerLifestyleItem(save, itemId);
    onUpdateSave(res.save, res.message);
  };

  const runSellLifestyle = (itemId: string) => {
    const res = sellCareerLifestyleItem(save, itemId);
    onUpdateSave(res.save, res.message);
  };

  const runToggleRent = (itemId: string) => {
    const res = toggleCareerPropertyRental(save, itemId);
    onUpdateSave(res.save, res.message);
  };

  const runBuySecurity = (id: SecurityUpgradeId) => {
    const res = purchaseSecurityUpgradeInSave(save, id);
    onUpdateSave(res.save, res.message);
  };

  const runSignSponsor = (dealId: string) => {
    if (!save.economy) return;
    const week = save.calendar?.currentWeekNumber ?? 1;
    const res = signSponsorshipDealAction({
      economy: save.economy,
      sponsorshipId: dealId,
      playerOverall: save.player.overall,
      weekKey: `s${save.seasonLabel}-w${week}`,
      dateLabel: todayInfo?.day.dateLabel ?? 'Today',
    });
    onUpdateSave({ ...save, economy: res.economy }, res.message);
  };

  const runTravel = (districtId: OpenWorldDistrictId, mode: 'bus' | 'taxi' | 'owned_car') => {
    const res = fastTravelDistrictInSave(save, map, districtId, mode);
    onUpdateSave(res.save, res.message);
    if (res.travelled) onClose();
  };

  const renderLifestyleCatalogSection = (
    category: 'properties' | 'vehicles' | 'technology' | 'luxury',
    heading: string
  ) => {
    const items = LIFESTYLE_SHOP_CATALOG.filter((item) => item.category === category);
    return (
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">{heading}</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {items.map((item) => {
            const ownedEntry = (save.life?.lifestyle.ownedItems ?? []).find(
              (o) => o.itemId === item.id
            );
            const isOwned = Boolean(ownedEntry);
            const canAfford = wallet >= item.purchasePrice;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-white leading-snug">{item.name}</span>
                    <span className="font-clock text-xs font-bold text-emerald-300 tabular-nums shrink-0">
                      {formatEuroCurrency(item.purchasePrice)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">{item.description}</p>
                  <div className="mt-1.5 text-[11px] text-slate-300 tabular-nums">
                    Upkeep {formatEuroCurrency(item.weeklyMaintenanceCost)}/wk
                    {item.canRentOut && item.potentialWeeklyRentalIncome > 0
                      ? ` · Rent yield +${formatEuroCurrency(item.potentialWeeklyRentalIncome)}/wk`
                      : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {!isOwned ? (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => runBuyLifestyle(item.id)}
                      className={`min-h-[38px] flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        canAfford
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {canAfford ? 'Purchase' : 'Insufficient Funds'}
                    </button>
                  ) : (
                    <>
                      <span className="text-xs font-bold text-emerald-300">Owned</span>
                      {item.canRentOut && (
                        <button
                          type="button"
                          onClick={() => runToggleRent(item.id)}
                          className="min-h-[36px] rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                        >
                          {ownedEntry?.rentedOut ? 'Stop Renting' : 'Rent Out'}
                        </button>
                      )}
                      {item.canSell && (
                        <button
                          type="button"
                          onClick={() => runSellLifestyle(item.id)}
                          className="ml-auto min-h-[36px] rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                        >
                          Sell
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSecuritySection = () => (
    <div className="space-y-3" data-testid="ow-security-section">
      <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <div className="font-bold text-white">
            Public Recognition: {fame.label} (Score {fame.score})
          </div>
          <div className="text-slate-300 mt-0.5">{fame.description}</div>
        </div>
        <div className="text-right font-clock tabular-nums">
          <div className="text-emerald-300 font-bold">Protection {securityScore}/100</div>
          <div className="text-slate-400">
            Weekly Cost {formatEuroCurrency(security?.weeklySecurityCost ?? 0)}/wk
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {SECURITY_UPGRADE_CATALOG.map((upg) => {
          const isOwned = Boolean(security?.ownedUpgrades.includes(upg.id));
          const canAfford = wallet >= upg.purchaseCost;
          return (
            <div
              key={upg.id}
              className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-white">{upg.name}</span>
                  <span className="font-clock text-xs font-bold text-amber-300 tabular-nums shrink-0">
                    {formatEuroCurrency(upg.purchaseCost)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">{upg.description}</p>
                <div className="mt-1 text-[11px] text-slate-300 tabular-nums">
                  +{upg.protectionScore} Protection · Upkeep {formatEuroCurrency(upg.weeklyUpkeep)}/wk
                </div>
              </div>
              {isOwned ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Active Protection</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!canAfford}
                  data-testid={`ow-buy-security-${upg.id}`}
                  onClick={() => runBuySecurity(upg.id)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                    canAfford
                      ? 'bg-sky-600 text-white hover:bg-sky-500'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {canAfford ? 'Activate Security' : 'Insufficient Funds'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  // ---- SECURITY ENCOUNTER MODAL (SAFE & NON-GRAPHIC) ----
  if (panel.kind === 'security_encounter') {
    const enc = panel.encounter;
    const handleEnc = (
      choice: 'bodyguard_escort' | 'private_entrance' | 'calm_exit' | 'contact_security'
    ) => {
      const res = resolveSecurityEncounterInSave(save, choice);
      onUpdateSave(res.save, res.message);
      onClose();
    };
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={enc.title}
        data-testid="ow-security-encounter-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      >
        <div className="w-full max-w-md rounded-2xl border border-amber-400/45 bg-[#0b1526] p-5 text-white shadow-2xl space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="h-6 w-6 text-amber-300 shrink-0" />
              <div>
                <h3 className="font-display text-xl font-extrabold tracking-wide">{enc.title}</h3>
                <p className="text-xs text-slate-300 mt-0.5">{enc.description}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            {enc.hasBodyguard && (
              <button
                type="button"
                onClick={() => handleEnc('bodyguard_escort')}
                className="min-h-[44px] rounded-xl bg-emerald-600 px-4 py-2.5 text-left text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                Have Bodyguard Clear a Calm Pathway
              </button>
            )}
            {enc.hasPrivateEntrance && (
              <button
                type="button"
                onClick={() => handleEnc('private_entrance')}
                className="min-h-[44px] rounded-xl bg-sky-600 px-4 py-2.5 text-left text-sm font-bold text-white hover:bg-sky-500 cursor-pointer"
              >
                Use Controlled Private Entrance
              </button>
            )}
            <button
              type="button"
              onClick={() => handleEnc('contact_security')}
              className="min-h-[44px] rounded-xl border border-white/20 bg-[#13233c] px-4 py-2.5 text-left text-sm font-bold text-white hover:bg-[#1a3154] cursor-pointer"
            >
              Ask Venue Security & Authorities to Assist
            </button>
            <button
              type="button"
              onClick={() => handleEnc('calm_exit')}
              className="min-h-[44px] rounded-xl border border-white/15 bg-transparent px-4 py-2.5 text-left text-sm font-semibold text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              Step Away Calmly to a Quiet Street
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- SECURITY HUB ----
  if (panel.kind === 'security_hub') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Fame & Personal Security"
        data-testid="ow-location-modal"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      >
        <div className="w-full max-w-2xl max-h-[86vh] overflow-y-auto rounded-2xl border border-white/20 bg-[#0b1526] p-5 text-white shadow-2xl space-y-4">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <Shield className="h-5 w-5 text-sky-300" />
              <div>
                <h3 className="font-display text-2xl font-extrabold tracking-wide">
                  Public Fame & Personal Security
                </h3>
                <p className="text-xs text-slate-400">
                  Wallet: {formatEuroCurrency(wallet)} · Weekly Upkeep auto-settled via Career Finance
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close panel"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {renderSecuritySection()}
        </div>
      </div>
    );
  }

  // ---- STANDARD LOCATION / INTERIOR STATION / NPC / TRANSPORT / ZONE INTERACTION ----
  const target = panel.target;
  const building = target.building;
  const actionKey =
    target.kind === 'interior_prop'
      ? target.id
      : target.kind === 'interior_npc'
        ? target.interiorNpcActionId ?? 'npc_chat'
        : target.kind === 'building'
          ? building?.serviceKind ?? 'residence'
          : target.kind === 'zone'
            ? target.id
            : target.kind;

  const hasOwnedVehicle = Array.from(ownedIds).some(
    (id) => LIFESTYLE_SHOP_CATALOG.find((c) => c.id === id)?.category === 'vehicles'
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={target.title}
      data-testid="ow-location-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
    >
      <div className="w-full max-w-2xl max-h-[86vh] overflow-y-auto rounded-2xl border border-white/20 bg-[#0b1526] p-5 text-white shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h3 className="font-display text-2xl font-extrabold tracking-wide text-white">
              {target.title}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">{target.subtitle}</p>
            <div className="mt-1.5 text-[11px] font-medium text-slate-400 tabular-nums">
              Wallet {formatEuroCurrency(wallet)} · Fitness {save.development.fitness}% · Fatigue{' '}
              {save.development.fatigue}% · Morale {save.events?.morale ?? 70}
            </div>
          </div>
          <button
            type="button"
            aria-label="Close interaction"
            data-testid="ow-modal-close-btn"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Enter Connected 2.5D Interior CTA when standing outside an enterable building */}
        {target.kind === 'building' && building?.interiorId && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/35 bg-sky-500/12 p-3">
            <div className="text-xs text-sky-100">
              Walk directly inside the 2.5D interior or use quick services below.
            </div>
            <button
              type="button"
              data-testid="ow-enter-interior-btn"
              onClick={() => {
                onClose();
                onEnterInterior(building.id);
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-sky-500 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              <span>Walk Inside</span>
            </button>
          </div>
        )}

        {/* NPC Recognition / Dialogue */}
        {target.kind === 'npc' && target.npc && (
          <div className="space-y-3">
            <div className="rounded-xl border border-white/12 bg-[#112036] p-3.5 text-sm text-slate-100 leading-relaxed">
              “{target.npc.dialogueLine}”
            </div>
            <div className="flex flex-wrap gap-2">
              {target.npc.inviteActivityId && onLaunchActivity && (
                <button
                  type="button"
                  data-testid={`ow-npc-launch-${target.npc.inviteActivityId}`}
                  onClick={() => {
                    onClose();
                    onLaunchActivity(target.npc!.inviteActivityId!, target.npc!.name);
                  }}
                  className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  <Play className="h-4 w-4" />
                  <span>Play {OPEN_WORLD_ACTIVITIES[target.npc.inviteActivityId].title}</span>
                </button>
              )}
              {target.npc.recognisesPlayer && target.npc.fanRequestKind !== 'chat' && (
                <button
                  type="button"
                  data-testid="ow-npc-fan-action-btn"
                  onClick={() => {
                    const res = handleNpcRecognitionInteractionInSave(save, {
                      npcName: target.npc!.name,
                      requestKind: target.npc!.fanRequestKind ?? 'photo',
                    });
                    onMarkNpcFulfilled?.(target.npc!.id);
                    onUpdateSave(res.save, res.message);
                    onClose();
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500 cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  <span>
                    {target.npc.fanRequestKind === 'photo'
                      ? 'Pose for Fan Photo'
                      : target.npc.fanRequestKind === 'signed_shirt'
                        ? 'Sign Supporter Shirt'
                        : 'Sign Autograph'}
                  </span>
                </button>
              )}
              <button
                type="button"
                data-testid="ow-npc-chat-btn"
                onClick={() => {
                  const res = handleNpcRecognitionInteractionInSave(save, {
                    npcName: target.npc!.name,
                    requestKind: 'chat',
                  });
                  onUpdateSave(res.save, res.message);
                  onClose();
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-[#152845] px-4 py-2 text-sm font-bold text-white hover:bg-[#1c355c] cursor-pointer"
              >
                <Users className="h-4 w-4" />
                <span>Friendly Conversation</span>
              </button>
            </div>
          </div>
        )}

        {/* Transit & Fast Travel */}
        {(target.kind === 'transport' || actionKey === 'transit_station') && (
          <div className="space-y-3" data-testid="ow-transport-panel">
            <p className="text-xs text-slate-300">
              Select a destination district.{' '}
              {hasOwnedVehicle
                ? 'Your owned vehicle lets you travel free across the city!'
                : `Transit costs €6 (${map.theme.transitName}) or €25 (Taxi).`}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Object.keys(map.districts) as OpenWorldDistrictId[]).map((distId) => {
                const dist = map.districts[distId];
                const isHere = save.openWorld?.currentDistrict === distId;
                return (
                  <div
                    key={distId}
                    className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{dist.customName}</div>
                      <div className="text-[11px] text-slate-400">{dist.subtitle}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isHere ? (
                        <span className="text-xs font-bold text-emerald-300">Current District</span>
                      ) : (
                        <>
                          {hasOwnedVehicle ? (
                            <button
                              type="button"
                              data-testid={`ow-travel-${distId}`}
                              onClick={() => runTravel(distId, 'owned_car')}
                              className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                            >
                              <Car className="h-3.5 w-3.5" />
                              <span>Drive (Free)</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                data-testid={`ow-travel-${distId}`}
                                onClick={() => runTravel(distId, 'bus')}
                                className="min-h-[38px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-3 text-xs font-bold text-white hover:bg-sky-500 cursor-pointer"
                              >
                                <Bus className="h-3.5 w-3.5" />
                                <span>Transit (€6)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => runTravel(distId, 'taxi')}
                                className="min-h-[38px] rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                              >
                                Taxi (€25)
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Starting Family Home — Mother & Father Direct Interactions */}
        {actionKey.startsWith('family_parent:') && (() => {
          const parentId = actionKey.replace('family_parent:', '');
          const parent = lifeSim.household.parents.find((p) => p.id === parentId);
          if (!parent) return null;
          const slot = resolveParentScheduleSlot(parent, lifeSim.clock.minuteOfDay);
          const parentButtons: Array<{
            action: ParentInteractionKind;
            title: string;
            desc: string;
          }> = [
            { action: 'talk', title: 'Talk & Catch Up', desc: 'Social +20 · Friendship +3' },
            { action: 'eat_together', title: 'Eat Meal Together', desc: 'Hunger +44 · Social +24 · Affection +4' },
            { action: 'watch_tv', title: 'Watch TV Together', desc: 'Fun +22 · Social +18 · Comfort +16' },
            { action: 'ask_advice', title: 'Ask for Advice', desc: 'Trust +5 · Respect +4 · Morale +4' },
            { action: 'discuss_football', title: 'Discuss Football', desc: 'Social +18 · Fun +14 · Friendship +4' },
            { action: 'give_gift', title: 'Give Gift (€120)', desc: 'Affection +7 · Friendship +4' },
            { action: 'help_house', title: 'Help Around the House', desc: 'Respect +6 · Trust +4' },
            {
              action: 'invite_match',
              title: parent.invitedToNextMatch ? 'Invited to Next Match ✓' : 'Invite to Next Match',
              desc: 'Affection +5 · Morale +4',
            },
            { action: 'invite_celebration', title: 'Plan Family Celebration', desc: 'Affection +5 · Fun +18' },
          ];
          return (
            <div className="space-y-3" data-testid="ow-parent-interaction-panel">
              <div className="rounded-xl border border-white/15 bg-[#112036] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-white">{parent.name}</div>
                    <div className="text-[11px] text-sky-300">
                      {parent.role === 'mother' ? 'Mother' : 'Father'} · {parent.occupation}
                    </div>
                  </div>
                  <div className="text-[11px] text-emerald-300 font-semibold">
                    {slot.activityLabel}
                  </div>
                </div>
                <p className="text-xs text-slate-300 italic">“{slot.greeting}”</p>
                <div className="text-[11px] text-slate-400">{parent.personality}</div>

                {/* 4-Dimension Persistent Relationship Bars */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10">
                  {(
                    [
                      ['Friendship', parent.friendship, 'bg-sky-400'],
                      ['Trust', parent.trust, 'bg-emerald-400'],
                      ['Affection', parent.affection, 'bg-rose-400'],
                      ['Respect', parent.respect, 'bg-amber-400'],
                    ] as const
                  ).map(([label, val, color]) => (
                    <div key={label} className="space-y-0.5">
                      <div className="flex justify-between text-[10px] text-slate-300">
                        <span>{label}</span>
                        <span className="font-clock font-bold text-white">{val}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div className={`h-full rounded-full ${color}`} style={{ width: `${val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {parentButtons.map((btn) => (
                  <button
                    key={btn.action}
                    type="button"
                    data-testid={`ow-parent-act-${btn.action}`}
                    onClick={() => runParentAction(parent.id, btn.action)}
                    className="min-h-[48px] rounded-xl border border-white/15 bg-[#122038] px-3 py-2.5 text-left hover:bg-[#192d4f] cursor-pointer"
                  >
                    <div className="text-xs font-bold text-white">{btn.title}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{btn.desc}</div>
                  </button>
                ))}
              </div>

              {parent.memories.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-black/25 p-2.5 text-[11px] text-slate-300 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Shared Family Memories
                  </div>
                  {parent.memories.slice(0, 3).map((mem, i) => (
                    <div key={i}>• {mem}</div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {/* Interactive Bed — Sleep & Rest Routine (1h Nap, 2h, 4h, 6h, 8h, 10h) */}
        {(actionKey === 'home_bed' || actionKey === 'apartment_sleep') && (
          <div className="space-y-3" data-testid="ow-bed-sleep-panel">
            <div className="rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-sky-200">Current Time:</span>{' '}
                <span className="font-clock text-white font-extrabold">
                  {formatWorldClockTime(lifeSim.clock.minuteOfDay)}
                </span>{' '}
                · Energy <span className="font-bold text-white">{Math.round(lifeSim.needs.energy)}%</span> · Comfort{' '}
                <span className="font-bold text-white">{Math.round(lifeSim.needs.comfort)}%</span>
              </div>
              <span className="text-slate-300">
                Bed Tier {lifeSim.household.bedQuality}/3
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SLEEP_DURATION_OPTIONS.map((hrs) => {
                const wakeMin = (lifeSim.clock.minuteOfDay + hrs * 60) % (24 * 60);
                const crossesMidnight = lifeSim.clock.minuteOfDay + hrs * 60 >= 24 * 60;
                return (
                  <button
                    key={hrs}
                    type="button"
                    data-testid={`ow-sleep-${hrs}h`}
                    onClick={() => runWorldSleepHours(hrs)}
                    className={`min-h-[54px] rounded-xl border px-3 py-2.5 text-left cursor-pointer ${
                      hrs === 8
                        ? 'border-sky-400/50 bg-sky-500/20 hover:bg-sky-500/30'
                        : 'border-white/15 bg-[#122038] hover:bg-[#192d4f]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold text-white">
                      <span>{hrs === 1 ? 'Nap 1 Hour' : `Sleep ${hrs} Hours`}</span>
                      <Moon className="h-3.5 w-3.5 text-sky-300" />
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5 font-clock">
                      Wake ~{formatWorldClockTime(wakeMin)}
                      {crossesMidnight ? ' (+1 day)' : ''}
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="ow-bed-quick-rest"
              onClick={() => runHouseholdObject('bed_rest')}
              className="min-h-[44px] w-full rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2 text-left text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
            >
              Quick Lie Down &amp; Rest (25 min · Energy +10, Comfort +16)
            </button>
          </div>
        )}

        {/* Interactive Household Objects: Fridge, Cooker, Shower, Wardrobe, TV, Console, Computer, Sofa, Mirror */}
        {actionKey === 'home_fridge' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" data-testid="ow-home-fridge">
            <button
              type="button"
              data-testid="ow-act-fridge-snack"
              onClick={() => runHouseholdObject('fridge_snack')}
              className="min-h-[52px] rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-left hover:bg-emerald-500/25 cursor-pointer"
            >
              <div className="text-xs font-bold text-emerald-200">Grab Fresh Snack</div>
              <div className="text-[11px] text-slate-300 mt-0.5">Fruit &amp; yoghurt · Hunger +22</div>
            </button>
            <button
              type="button"
              data-testid="ow-act-fridge-meal"
              onClick={() => runHouseholdObject('fridge_simple_meal')}
              className="min-h-[52px] rounded-xl border border-sky-400/30 bg-sky-500/15 px-3.5 py-2.5 text-left hover:bg-sky-500/25 cursor-pointer"
            >
              <div className="text-xs font-bold text-sky-200">Prepare Simple Meal</div>
              <div className="text-[11px] text-slate-300 mt-0.5">Quick wrap &amp; salad · Hunger +38</div>
            </button>
            <button
              type="button"
              data-testid="ow-act-fridge-check"
              onClick={() => runHouseholdObject('fridge_check')}
              className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-3.5 py-2.5 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-xs font-bold text-white">Check Ingredients</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                {lifeSim.household.learnedRecipes.length}/{HEALTHY_RECIPES_CATALOG.length} recipes ready
              </div>
            </button>
          </div>
        )}

        {actionKey === 'home_cooker' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="ow-home-cooker">
            <button
              type="button"
              data-testid="ow-act-cook-meal"
              onClick={() => runHouseholdObject('cooker_healthy_meal')}
              className="min-h-[54px] rounded-xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-left hover:bg-amber-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-amber-200">Cook Healthy Footballer Meal</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Big Hunger &amp; Fitness boost · Cooking Skill {lifeSim.household.cookingSkill}/100
              </div>
            </button>
            <button
              type="button"
              data-testid="ow-act-learn-recipe"
              onClick={() => runHouseholdObject('cooker_learn_recipe')}
              className="min-h-[54px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Learn New Nutrition Recipe</div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Unlocked {lifeSim.household.learnedRecipes.length}/{HEALTHY_RECIPES_CATALOG.length} recipes
              </div>
            </button>
          </div>
        )}

        {actionKey === 'home_shower' && (
          <div className="space-y-2" data-testid="ow-home-shower">
            <button
              type="button"
              data-testid="ow-act-shower"
              onClick={() => runHouseholdObject('shower_refresh')}
              className="min-h-[54px] w-full rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-left hover:bg-sky-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-sky-200">Take Warm Shower (15 min)</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Hygiene +52 · Comfort +16 · Energy +6 (Current Hygiene {Math.round(lifeSim.needs.hygiene)}%)
              </div>
            </button>
          </div>
        )}

        {actionKey === 'home_wardrobe' && (
          <div className="grid grid-cols-2 gap-2.5" data-testid="ow-home-wardrobe">
            {(
              [
                ['casual', 'Casual Homewear'],
                ['streetwear', 'City Streetwear'],
                ['training_kit', 'Club Training Kit'],
                ['smart_evening', 'Smart Evening Look'],
              ] as const
            ).map(([styleId, label]) => (
              <button
                key={styleId}
                type="button"
                data-testid={`ow-wardrobe-${styleId}`}
                onClick={() => runHouseholdObject('wardrobe_change', { outfitStyle: styleId })}
                className={`min-h-[48px] rounded-xl border px-3.5 py-2.5 text-left cursor-pointer ${
                  lifeSim.household.activeOutfitStyle === styleId
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                    : 'border-white/15 bg-[#122038] text-white hover:bg-[#192d4f]'
                }`}
              >
                <div className="text-xs font-bold">{label}</div>
                <div className="text-[10px] text-slate-300">
                  {lifeSim.household.activeOutfitStyle === styleId ? 'Currently Wearing' : 'Change Outfit (Comfort +10)'}
                </div>
              </button>
            ))}
          </div>
        )}

        {actionKey === 'home_tv' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="ow-home-tv">
            <button
              type="button"
              data-testid="ow-act-tv-football"
              onClick={() => runHouseholdObject('tv_football')}
              className="min-h-[52px] rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-left hover:bg-sky-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-sky-200">Watch Football Highlights</div>
              <div className="text-[11px] text-slate-300">Fun +22 · Comfort +14 · Morale +1</div>
            </button>
            <button
              type="button"
              data-testid="ow-act-tv-doc"
              onClick={() => runHouseholdObject('tv_documentary')}
              className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Watch Sports Documentary</div>
              <div className="text-[11px] text-slate-400">Fun +18 · Comfort +18 · Energy +4</div>
            </button>
          </div>
        )}

        {actionKey === 'home_console' && (
          <div className="space-y-2" data-testid="ow-home-console">
            <button
              type="button"
              data-testid="ow-act-console-play"
              onClick={() => runHouseholdObject('console_play')}
              className="min-h-[54px] w-full rounded-xl border border-violet-400/35 bg-violet-500/15 px-4 py-3 text-left hover:bg-violet-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-violet-200">Play Video Games (40 min)</div>
              <div className="text-[11px] text-slate-300 mt-0.5">
                Fun +30 · Comfort +10 · Gaming Skill {lifeSim.household.gamingSkill}/100
              </div>
            </button>
          </div>
        )}

        {actionKey === 'home_computer' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="ow-home-computer">
            <button
              type="button"
              data-testid="ow-act-pc-news"
              onClick={() => runHouseholdObject('computer_news')}
              className="min-h-[52px] rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-left hover:bg-sky-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-sky-200">Browse Football News &amp; Mail</div>
              <div className="text-[11px] text-slate-300">Offline league buzz · Fun +14, Social +10</div>
            </button>
            <button
              type="button"
              data-testid="ow-act-pc-tactics"
              onClick={() => runHouseholdObject('computer_tactics')}
              className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Review Match Film &amp; Tactics</div>
              <div className="text-[11px] text-slate-400">Fun +10 · Comfort +6 · Morale +2</div>
            </button>
          </div>
        )}

        {actionKey === 'home_sofa' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="ow-home-sofa">
            <button
              type="button"
              data-testid="ow-act-sofa-relax"
              onClick={() => runHouseholdObject('sofa_relax')}
              className="min-h-[52px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-left hover:bg-emerald-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-emerald-200">Sit &amp; Relax on Sofa</div>
              <div className="text-[11px] text-slate-300">Comfort +24 · Energy +8 · Fatigue -3%</div>
            </button>
            <button
              type="button"
              data-testid="ow-act-sofa-tv"
              onClick={() => runHouseholdObject('sofa_watch_tv')}
              className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Lounge &amp; Watch TV</div>
              <div className="text-[11px] text-slate-400">Comfort +20 · Fun +20</div>
            </button>
          </div>
        )}

        {actionKey === 'home_mirror' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" data-testid="ow-home-mirror">
            <button
              type="button"
              data-testid="ow-act-mirror-inspect"
              onClick={() => runHouseholdObject('mirror_inspect')}
              className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Inspect Appearance</div>
              <div className="text-[11px] text-slate-400">Comfort +8 · Hygiene +6</div>
            </button>
            <button
              type="button"
              data-testid="ow-act-mirror-peptalk"
              onClick={() => runHouseholdObject('mirror_pep_talk')}
              className="min-h-[52px] rounded-xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-left hover:bg-amber-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-amber-200">Pre-Match Pep Talk</div>
              <div className="text-[11px] text-slate-300">Social +8 · Comfort +10 · Morale +3</div>
            </button>
          </div>
        )}

        {/* Residence / Apartment / Family Home Entrance */}
        {(actionKey === 'residence' ||
          actionKey === 'apartment_rest' ||
          actionKey === 'apartment_relax' ||
          actionKey === 'apartment_recovery') && (
          <div className="space-y-3" data-testid="ow-apartment-actions">
            {/* Family Household Status Strip */}
            <div className="rounded-xl border border-white/15 bg-[#112036] p-3 space-y-1.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-sky-200">
                  {lifeSim.household.livingWithParents
                    ? 'Starting Family Home (Living with Parents)'
                    : `Independent Residence (${lifeSim.household.homeTier.replace(/_/g, ' ')})`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const res = toggleLivingWithParentsInSave(save, lifeSim.household.livingWithParents);
                    onUpdateSave(res.save, res.message);
                  }}
                  className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-white/20 cursor-pointer"
                >
                  {lifeSim.household.livingWithParents ? 'Move Out to Owned Home' : 'Visit / Live at Family Home'}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                {lifeSim.household.parents.map((p) => {
                  const slot = resolveParentScheduleSlot(p, lifeSim.clock.minuteOfDay);
                  return (
                    <div key={p.id} className="truncate">
                      <span className="font-semibold text-white">{p.name}:</span>{' '}
                      {slot.isAtHome ? `Home · ${slot.activityLabel}` : slot.activityLabel}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="ow-act-apartment-rest"
                onClick={() => runOpenWorldCondition('apartment_rest')}
                className="min-h-[48px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-left hover:bg-emerald-500/25 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-200">
                  <HeartPulse className="h-4 w-4" />
                  <span>Quiet Home Recovery</span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Lowers fatigue, boosts recovery condition &amp; morale.
                </div>
              </button>

              <button
                type="button"
                data-testid="ow-act-early-sleep"
                onClick={() => runWorldSleepHours(8)}
                className="min-h-[48px] rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-left hover:bg-sky-500/25 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-sky-200">
                  <Moon className="h-4 w-4" />
                  <span>Full 8h Sleep Routine</span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Advances World Clock &amp; restores Energy, Comfort &amp; Fitness.
                </div>
              </button>

              <button
                type="button"
                onClick={() => runWorldSleepHours(1)}
                className="min-h-[48px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
              >
                <div className="text-sm font-bold text-white">1h Power Nap</div>
                <div className="text-[11px] text-slate-400 mt-0.5">Quick midday recharge.</div>
              </button>

              <button
                type="button"
                onClick={() => runSleep('early_sleep')}
                className="min-h-[48px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
              >
                <div className="text-sm font-bold text-white">Career Sleep Discipline Log</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Log early recovery sleep for club sports science.
                </div>
              </button>
            </div>
            {renderSecuritySection()}
          </div>
        )}

        {/* Manage Security Station */}
        {actionKey === 'manage_security' && renderSecuritySection()}

        {/* Training Complex, Indoor Dome, Medical & Rehab */}
        {(actionKey === 'training_ground' ||
          actionKey === 'indoor_training' ||
          actionKey === 'medical_rehab' ||
          actionKey === 'launch_training' ||
          actionKey === 'club_physio' ||
          actionKey === 'club_ice_bath' ||
          actionKey === 'club_mobility' ||
          actionKey === 'training_pitch' ||
          actionKey === 'talk_manager') && (
          <div className="space-y-3" data-testid="ow-training-actions">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="ow-launch-training-btn"
                onClick={() => {
                  onClose();
                  onLaunchTraining();
                }}
                className="min-h-[52px] rounded-xl bg-emerald-600 px-4 py-3 text-left hover:bg-emerald-500 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <Dumbbell className="h-4 w-4" />
                  <span>Attend Club Training Pitch</span>
                </div>
                <div className="text-[11px] text-emerald-100 mt-0.5">
                  {isTodayTrainingAvailable
                    ? 'Scheduled training day ready — launch interactive drills.'
                    : 'View training ground status (obeys career calendar).'}
                </div>
              </button>

              <button
                type="button"
                data-testid="ow-club-ice-bath"
                onClick={() => runClubRecovery('ice_bath')}
                className="min-h-[52px] rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-3 text-left hover:bg-sky-500/25 cursor-pointer"
              >
                <div className="text-sm font-bold text-sky-200">Cryo & Ice Bath Recovery</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Moderate soreness relief via real club recovery limits.
                </div>
              </button>

              <button
                type="button"
                onClick={() => runClubRecovery('physio_massage')}
                className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
              >
                <div className="text-sm font-bold text-white">Physio & Sports Massage</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Restores recovery condition & relieves fatigue.
                </div>
              </button>

              <button
                type="button"
                onClick={() => runLifeSocial('manager_talk')}
                className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
              >
                <div className="text-sm font-bold text-white">Speak with Manager</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Check tactical role & strengthen manager relationship.
                </div>
              </button>
            </div>

            {(actionKey === 'medical_rehab' ||
              actionKey === 'club_physio' ||
              Boolean(save.development?.condition?.activeInjury)) && (
              <div
                data-testid="ow-medical-rehab-panel"
                className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-rose-200">
                    Club Medical &amp; Rehabilitation Centre
                  </span>
                  {save.development?.condition?.activeInjury ? (
                    <span className="text-[11px] font-bold text-amber-200 tabular-nums">
                      {save.development.condition.activeInjury.label} ·{' '}
                      {save.development.condition.activeInjury.recoveryProgressPct}% healed (
                      {Math.max(
                        0,
                        Math.ceil(
                          save.development.condition.activeInjury.estimatedDaysTotal -
                            save.development.condition.activeInjury.recoveryDaysCompleted
                        )
                      )}
                      d left)
                    </span>
                  ) : (
                    <span className="text-[11px] font-semibold text-emerald-300">
                      Medically Cleared · Preventive Care Available
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MEDICAL_REHAB_ACTIVITIES.map((act) => {
                    const activeInj = save.development?.condition?.activeInjury ?? null;
                    const disabled =
                      (!act.allowedWhenHealthy && !activeInj) ||
                      (Boolean(activeInj) &&
                        (activeInj?.recoveryProgressPct ?? 0) < act.requiresMinRecoveryPct);
                    return (
                      <button
                        key={act.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => runMedicalRehab(act.id)}
                        className="min-h-[46px] rounded-xl border border-rose-300/30 bg-[#121e33] px-3 py-2 text-left hover:bg-[#1a2c4a] disabled:opacity-45 cursor-pointer"
                      >
                        <div className="text-xs font-bold text-rose-100">{act.title}</div>
                        <div className="text-[11px] text-slate-300 mt-0.5">{act.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Main Stadium */}
        {(actionKey === 'stadium' ||
          actionKey === 'stadium_matchday' ||
          actionKey === 'stadium_tour' ||
          actionKey === 'stadium_fans') && (
          <div className="space-y-3" data-testid="ow-stadium-actions">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="ow-stadium-play-match"
                onClick={() => {
                  onClose();
                  onPlayMatch();
                }}
                className="min-h-[54px] rounded-xl bg-emerald-600 px-4 py-3 text-left hover:bg-emerald-500 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                  <Play className="h-4 w-4" />
                  <span>{isTodayMatchDay ? 'Enter Tunnel · Play Match' : 'View Next Fixture'}</span>
                </div>
                <div className="text-[11px] text-emerald-100 mt-0.5">
                  {isTodayMatchDay
                    ? 'Matchday is live! Walk into the dressing room.'
                    : 'Respects your real fixture calendar.'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const res = handleNpcRecognitionInteractionInSave(save, {
                    npcName: 'Stadium Supporters',
                    requestKind: 'signed_shirt',
                  });
                  onUpdateSave(res.save, res.message);
                }}
                className="min-h-[54px] rounded-xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-left hover:bg-amber-500/25 cursor-pointer"
              >
                <div className="text-sm font-bold text-amber-200">
                  Greet Supporters & Sign Shirts
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Boosts public popularity and VIBE followers.
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Shopping Mall / Tech / Luxury / Boots */}
        {(actionKey === 'shopping_mall' ||
          actionKey === 'electronics_store' ||
          actionKey === 'shop_technology') &&
          renderLifestyleCatalogSection('technology', 'Electronics, Displays & Smart Home')}

        {(actionKey === 'shopping_mall' ||
          actionKey === 'sportswear_boots' ||
          actionKey === 'clothing_store' ||
          actionKey === 'jewellery_store' ||
          actionKey === 'furniture_store' ||
          actionKey === 'shop_luxury' ||
          actionKey === 'shop_boots') &&
          renderLifestyleCatalogSection('luxury', 'Fashion, Watches, Furniture & Recovery Suites')}

        {/* Car Showroom */}
        {(actionKey === 'car_showroom' || actionKey === 'shop_vehicles') &&
          renderLifestyleCatalogSection('vehicles', 'Apex Motors Vehicle Lineup')}

        {/* Property Agency */}
        {(actionKey === 'property_agency' ||
          actionKey === 'shop_properties' ||
          actionKey === 'residential_neighbour') &&
          renderLifestyleCatalogSection('properties', 'Real Estate & Rental Properties')}

        {/* Player Agent Office & Club Offices */}
        {(actionKey === 'agent_office' ||
          actionKey === 'club_offices' ||
          actionKey === 'agent_contracts') && (
          <div className="space-y-3">
            <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3.5 text-xs text-slate-300 space-y-1">
              <div className="text-sm font-bold text-white">
                Current Contract:{' '}
                {save.contract
                  ? `${save.contract.clubName} · ${formatEuroCurrency(save.contract.weeklySalary)}/wk`
                  : 'Free Agent'}
              </div>
              <div>
                Pending Transfer Offers:{' '}
                {(save.transferOffers ?? []).filter((o) => o.status === 'pending').length} · Manager
                Trust: {save.economy?.managerTrust ?? 50}%
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const updated = requestCareerContractRenewalOffer(save);
                  onUpdateSave(updated, 'Your agent requested a fresh contract proposal from the board.');
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500 cursor-pointer"
              >
                <Briefcase className="h-4 w-4" />
                <span>Request Contract Renewal</span>
              </button>
              <button
                type="button"
                onClick={() => runLifeSocial('agent_strategy')}
                className="min-h-[44px] rounded-xl border border-white/20 bg-[#142540] px-4 py-2 text-xs font-bold text-white hover:bg-[#1b3358] cursor-pointer"
              >
                Strategy Meeting with Agent
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDashboardTab('club');
                }}
                className="min-h-[44px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
              >
                Open Full Club & Transfers Hub
              </button>
            </div>
          </div>
        )}

        {/* Sponsorship HQ */}
        {(actionKey === 'sponsorship_hq' || actionKey === 'sponsorship_deals') && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Available Endorsement Opportunities
              </span>
              <button
                type="button"
                onClick={() => runEveryday('photo_shoot')}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Brand Photo Shoot (€220)</span>
              </button>
            </div>
            {(save.economy?.sponsorships ?? []).filter((d) => d.status === 'available').length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#0f1c30] p-3 text-xs text-slate-400">
                No new sponsorship contracts open today. Keep raising your reputation and match ratings.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(save.economy?.sponsorships ?? [])
                  .filter((d) => d.status === 'available')
                  .map((deal) => (
                  <div
                    key={deal.id}
                    className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{deal.sponsorName}</div>
                      <div className="text-xs text-slate-400">{deal.sector}</div>
                      <div className="mt-1 font-clock text-xs text-emerald-300 tabular-nums">
                        +{formatEuroCurrency(deal.weeklyIncome)}/wk · Bonus{' '}
                        {formatEuroCurrency(deal.matchGoalOrCsBonus)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => runSignSponsor(deal.id)}
                      className="min-h-[38px] rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      Sign Endorsement
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Media Centre */}
        {(actionKey === 'media_centre' || actionKey === 'media_interview') && (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                const res = triggerScheduledMediaInterview(save);
                onUpdateSave(res.save, res.message);
                onClose();
              }}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 cursor-pointer"
            >
              <Mic className="h-4 w-4" />
              <span>Attend Scheduled Media Interview</span>
            </button>
            <button
              type="button"
              onClick={() => runEveryday('photo_shoot')}
              className="min-h-[48px] inline-flex items-center gap-2 rounded-xl border border-white/20 bg-[#142540] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1b3358] cursor-pointer"
            >
              <Camera className="h-4 w-4" />
              <span>Editorial Press Portraits (€220)</span>
            </button>
          </div>
        )}

        {/* FA HQ & International */}
        {(actionKey === 'fa_hq' || actionKey === 'fa_international') && (
          <div className="space-y-3">
            <div className="rounded-xl border border-white/12 bg-[#0f1c30] p-3 text-xs text-slate-300">
              National Team: <strong className="text-white">{save.international?.nationalTeamName ?? save.player.nationality}</strong> ·
              Caps: <strong className="text-white">{save.international?.stats.caps ?? 0}</strong> ·
              Selection Status:{' '}
              <strong className="text-emerald-300">
                {save.international?.currentEvaluation.selectedRole ?? 'Monitored'}
              </strong>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = runNationalTeamCampTraining(save);
                  onUpdateSave(res.save, res.message);
                }}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Trophy className="h-4 w-4" />
                <span>National Team Camp Preparation</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDashboardTab('overview');
                }}
                className="min-h-[44px] rounded-xl border border-white/20 bg-[#142540] px-4 py-2 text-xs font-bold text-white hover:bg-[#1b3358] cursor-pointer"
              >
                Open International Hub
              </button>
            </div>
          </div>
        )}

        {/* Supermarket, Barbershop, Café, Dining, Cinema, Photo Studio */}
        {(actionKey === 'supermarket' || actionKey === 'buy_groceries' || actionKey === 'buy_essentials') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="ow-act-groceries"
              onClick={() => runEveryday('buy_groceries')}
              className="min-h-[52px] rounded-xl bg-emerald-600 px-4 py-3 text-left hover:bg-emerald-500 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShoppingBag className="h-4 w-4" />
                <span>Pro Nutrition Pack (€120)</span>
              </div>
              <div className="text-[11px] text-emerald-100 mt-0.5">Fatigue -3%, Fitness +2%.</div>
            </button>
            <button
              type="button"
              onClick={() => runEveryday('buy_essentials')}
              className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Everyday Groceries (€65)</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Morale +2, stocked home kitchen.</div>
            </button>
          </div>
        )}

        {(actionKey === 'barbershop' || actionKey === 'barber_trim' || actionKey === 'barber_vip') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => runEveryday('barber_trim')}
              className="min-h-[52px] rounded-xl bg-sky-600 px-4 py-3 text-left hover:bg-sky-500 cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Matchday Trim & Fade (€85)</div>
              <div className="text-[11px] text-sky-100 mt-0.5">Morale +3, Public Profile +1.</div>
            </button>
            <button
              type="button"
              onClick={() => runEveryday('barber_vip')}
              className="min-h-[52px] rounded-xl border border-amber-400/35 bg-amber-500/15 px-4 py-3 text-left hover:bg-amber-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-amber-200">VIP Grooming Session (€180)</div>
              <div className="text-[11px] text-slate-300 mt-0.5">Morale +5, Fatigue -1%.</div>
            </button>
          </div>
        )}

        {(actionKey === 'cafe' ||
          actionKey === 'restaurant' ||
          actionKey === 'luxury_restaurant' ||
          actionKey === 'cafe_meal' ||
          actionKey === 'luxury_dining' ||
          actionKey === 'mall_dining' ||
          actionKey === 'cinema_entertainment' ||
          actionKey === 'social_meetup' ||
          actionKey === 'photo_shoot') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => runEveryday('cafe_meal')}
              className="min-h-[50px] rounded-xl bg-amber-600 px-4 py-2.5 text-left hover:bg-amber-500 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Coffee className="h-4 w-4" />
                <span>Coffee & Meal (€45)</span>
              </div>
              <div className="text-[11px] text-amber-100">Fatigue -2%, Morale +3.</div>
            </button>
            <button
              type="button"
              onClick={() => runEveryday('luxury_dining')}
              className="min-h-[50px] rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-left hover:bg-amber-500/25 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
                <Sparkles className="h-4 w-4" />
                <span>Fine Dining Night (€340)</span>
              </div>
              <div className="text-[11px] text-slate-300">Morale +6, saves photo to Phone.</div>
            </button>
            <button
              type="button"
              onClick={() => runEveryday('cinema_outing')}
              className="min-h-[50px] rounded-xl border border-white/15 bg-[#122038] px-4 py-2.5 text-left hover:bg-[#192d4f] cursor-pointer"
            >
              <div className="text-sm font-bold text-white">Cinema, Arcade & Bowling (€75)</div>
              <div className="text-[11px] text-slate-400">Fun off-pitch hangout (Morale +5).</div>
            </button>
            <button
              type="button"
              onClick={() => runLifeSocial('teammate_hangout')}
              className="min-h-[50px] rounded-xl border border-sky-400/35 bg-sky-500/15 px-4 py-2.5 text-left hover:bg-sky-500/25 cursor-pointer"
            >
              <div className="text-sm font-bold text-sky-200">Meet Teammates / Friends</div>
              <div className="text-[11px] text-slate-300">Builds real dressing-room chemistry.</div>
            </button>

            {/* Playable Café / Arcade Indoor Mini-Games */}
            {onLaunchActivity &&
              getActivitiesForBuildingArchetype(actionKey).map((actId) => {
                const def = OPEN_WORLD_ACTIVITIES[actId];
                const rec = activityProgress.records[actId];
                return (
                  <button
                    key={actId}
                    type="button"
                    data-testid={`ow-venue-launch-${actId}`}
                    onClick={() => {
                      onClose();
                      onLaunchActivity(actId);
                    }}
                    className="min-h-[54px] rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-left hover:bg-emerald-500/25 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm font-extrabold text-emerald-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Play className="h-3.5 w-3.5" />
                        <span>Play {def.title}</span>
                      </span>
                      <span className="text-[10px] font-clock text-emerald-300">{def.estimatedTimeLabel}</span>
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      {def.tagline} {rec ? `· Best: ${rec.bestScore} ${def.scoreUnit}` : ''}
                    </div>
                  </button>
                );
              })}
          </div>
        )}

        {/* Local Sports, Street Football, Board Games & Recreation Park Zones */}
        {(actionKey === 'sports_centre' ||
          actionKey === 'amateur_club' ||
          actionKey === 'gym' ||
          actionKey === 'five_a_side' ||
          actionKey === 'street_cage' ||
          actionKey === 'sports_basketball' ||
          actionKey === 'tennis_courts' ||
          actionKey === 'running_track' ||
          actionKey === 'skate_park' ||
          actionKey === 'recreational_football' ||
          actionKey === 'swim_recovery' ||
          actionKey === 'recreation_centre' ||
          actionKey === 'public_gardens' ||
          actionKey === 'picnic_area' ||
          actionKey === 'park_basketball' ||
          actionKey === 'chess_plaza' ||
          actionKey === 'board_game_pavilion' ||
          actionKey === 'skill_arena' ||
          actionKey === 'freestyle_square' ||
          actionKey === 'play_snakes_ladders' ||
          actionKey === 'play_chess' ||
          actionKey === 'play_table_football' ||
          actionKey === 'recreation_lounge') && (() => {
          const directIndoorActivity: OpenWorldActivityId[] =
            actionKey === 'play_snakes_ladders'
              ? ['snakes_ladders']
              : actionKey === 'play_chess'
                ? ['chess']
                : actionKey === 'play_table_football'
                  ? ['table_football']
                  : actionKey === 'recreation_lounge'
                    ? ['snakes_ladders', 'chess', 'table_football']
                    : [];
          const zoneActivities = Array.from(
            new Set([
              ...directIndoorActivity,
              ...(target.activityId ? [target.activityId] : []),
              ...getActivitiesForZoneInteractiveId(actionKey),
              ...getActivitiesForBuildingArchetype(actionKey),
            ])
          );
          return (
            <div className="space-y-3" data-testid="ow-recreation-actions">
              {onLaunchActivity && zoneActivities.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-300">
                    Playable Activities Here
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {zoneActivities.map((actId) => {
                      const def = OPEN_WORLD_ACTIVITIES[actId];
                      const rec = activityProgress.records[actId];
                      return (
                        <button
                          key={actId}
                          type="button"
                          data-testid={`ow-launch-activity-${actId}`}
                          onClick={() => {
                            onClose();
                            onLaunchActivity(actId);
                          }}
                          className="min-h-[64px] rounded-xl border border-emerald-400/45 bg-gradient-to-br from-[#122a3e] to-[#0d2030] px-4 py-3 text-left hover:border-emerald-300 hover:bg-[#173650] transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white">
                              <Play className="h-4 w-4 text-emerald-300 shrink-0" />
                              <span>{def.title}</span>
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950 shrink-0"
                              style={{ backgroundColor: def.accentColor }}
                            >
                              {def.estimatedTimeLabel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                            {def.tagline}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between text-[10px] font-bold text-emerald-300">
                            <span>Reward up to +{formatEuroCurrency(def.baseCash + def.winCashBonus)}</span>
                            <span>
                              {rec && rec.plays > 0
                                ? `W: ${rec.wins}/${rec.plays} · Best ${rec.bestScore} ${def.scoreUnit}`
                                : 'New Activity'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Classic Park & Recovery Actions preserved alongside playable mini-games */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  data-testid="ow-act-swim-recovery"
                  onClick={() => {
                    if (onLaunchWellness) {
                      onClose();
                      onLaunchWellness('swim_recovery');
                    } else {
                      runEveryday('swim_recovery');
                    }
                  }}
                  className="min-h-[52px] rounded-xl bg-sky-600 px-4 py-3 text-left hover:bg-sky-500 cursor-pointer"
                >
                  <div className="text-sm font-bold text-white">Aquatic Centre Recovery Swim (€35)</div>
                  <div className="text-[11px] text-sky-100 mt-0.5">
                    Animated 25m lap swim (Fatigue -5%, Fitness +3%).
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="ow-act-relaxed-walk"
                  onClick={() => {
                    if (onLaunchWellness) {
                      onClose();
                      onLaunchWellness('relaxed_walk');
                    } else {
                      runOpenWorldCondition('relaxed_walk');
                    }
                  }}
                  className="min-h-[52px] rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-left hover:bg-emerald-500/25 cursor-pointer"
                >
                  <div className="text-sm font-bold text-emerald-200">Relaxed Park & Lake Walk</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Animated lakeside stroll with zero drain (+3 Morale).
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="ow-act-scenic-photo"
                  onClick={() => runEveryday('scenic_photo')}
                  className="min-h-[52px] rounded-xl border border-white/15 bg-[#122038] px-4 py-3 text-left hover:bg-[#192d4f] cursor-pointer sm:col-span-2"
                >
                  <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                    <Camera className="h-4 w-4 text-sky-300" />
                    <span>Take Scenic Park Photo</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Saves directly to your Smartphone Gallery & VIBE!
                  </div>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Exit Interior fallback button */}
        {target.kind === 'interior_exit' && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onExitInterior();
            }}
            className="min-h-[46px] w-full rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 cursor-pointer"
          >
            Step Back Outside
          </button>
        )}

        {/* Footer bar */}
        <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5" />
            <span>{map.theme.cityName} · Offline Career Save Active</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] rounded-lg border border-white/15 px-3 font-bold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
