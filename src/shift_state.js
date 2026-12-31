import { createStoryState } from './story_engine.js';

// Each shift starts with an empty pack and an unbilled reader. The opening
// and later conversations award the kit, ranks and live riders.
export function createShiftState() {
  return {
    area: 'mudflat',
    health: 100,
    charge: 100,
    objective: '',
    inventory: [],
    flags: { skillPoints: 0, primedRider: 'surefoot' },
    guards: [],
    ending: null,
    story: createStoryState('mudflat'),
    storyDone: [], workOrders: [], activeWorkOrder: null,
    skills: {
      sidearms: 0, longArms: 0, heavyTools: 0, locks: 0,
      wiring: 0, systems: 0, swimming: 0, fieldwork: 0,
    },
    riders: {
      surefoot: false, hush: false, tidelung: false, secondLook: false,
      ballast: false, mend: false, steady: false, bulwark: false,
    },
  };
}
