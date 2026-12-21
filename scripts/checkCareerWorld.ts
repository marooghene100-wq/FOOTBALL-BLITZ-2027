// Run independently with node --import tsx scripts/checkCareerWorld.ts
import assert from 'node:assert/strict';
import { createDefaultCareerDraft, createAndSavePlayerCareer, completeCareerSeasonAndStartNext, loadPlayerCareerSave } from '../src/game/playerCareer';
import { prepareLifecycle, careerRoster } from '../src/game/aiLifecycle';
import { getOfflineClubs, InMemoryDatabaseStorage, setOfflineDatabaseStorage } from '../src/data/football/offlineDb';
import { UEFA_ASSOCIATION_CLUBS } from '../src/data/football/uefaClubs';

setOfflineDatabaseStorage(new InMemoryDatabaseStorage());
let data = '';
const storage = {
  getItem: () => data,
  setItem: (_key:string, value:string) => {
    if(value.length * 2 > 5 * 1024 * 1024) throw new Error('Simulated quota');
    data=value;
  },
  removeItem: () => { data=''; },
};
let save=createAndSavePlayerCareer(
  {...createDefaultCareerDraft(),firstName:'Maro',lastName:'Test'},storage,1760000000000,
  {clubId:'arsenal',leagueId:'premier-league',expectedSquadRole:'Rotation Player'}
);
await prepareLifecycle();
const clubs=[...getOfflineClubs(),...UEFA_ASSOCIATION_CLUBS];
let previous=new Map(clubs.flatMap(c=>careerRoster(c.id).map(p=>[p.id,p.age] as const)));
let archived=0;
console.log('season,active,retiredTotal,academyActive,saveChars,rolloverMs');
for(let i=0;i<25;i++){
  save.calendar!.currentWeekNumber=15;
  const start=Date.now();
  const season=save.seasonLabel;
  completeCareerSeasonAndStartNext(save,storage);
  const ms=Date.now()-start;
  save=loadPlayerCareerSave(storage)!;
  const ov=save.worldNews!.squadOverrides;
  const world=ov.lifecycle!;
  assert.equal(world.completed,season);
  assert.equal(save.player.age,18+i);
  const current=new Map<string,number>();
  for(const c of clubs){
    const roster=careerRoster(c.id,ov);
    assert.ok(roster.length>=11,c.id);
    for(const p of roster){
      assert.ok(!world.retired[p.id]&&!current.has(p.id),p.id);
      if(previous.has(p.id))assert.equal(p.age,previous.get(p.id)!+1,p.id);
      else assert.ok(p.age>=16&&p.age<=18,p.id);
      current.set(p.id,p.age);
    }
  }
  for(const id of previous.keys())assert.ok(current.has(id)||world.retired[id],id);
  previous=current;
  const retired=Object.keys(world.retired).length;
  assert.ok(retired>=archived);
  archived=retired;
  console.log([save.seasonLabel,current.size,retired,Object.values(world.academy).flat().length,data.length,ms].join(','));
}
