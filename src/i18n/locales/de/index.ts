import { common } from './common.ts';
import { home } from './home.ts';
import { train } from './train.ts';
import { parallel } from './parallel.ts';
import { focus } from './focus.ts'; // Fokus-Spiele
import { chain } from './chain.ts';
import { custom } from './custom.ts';
import { analyse } from './progress.ts'; // Datei nicht „analyse.ts“: /analyse.js steht in EasyPrivacy
import { lernen } from './lernen.ts';
import { settings } from './settings.ts';
import { release } from './release.ts';
import { core } from './core.ts';
import { account } from './account.ts';
import { sol } from './sol.ts';
import { onboarding } from './onboarding.ts';
import { guide } from './guide.ts';
import { compete } from './compete.ts';
import { placement } from './placement.ts';
import { tour } from './tour.ts';
import { recap } from './recap.ts'; // v9 A
import { cases } from './cases.ts'; // v9 C
import { duel } from './duel.ts'; // v9 I
import { rewards } from './rewards.ts'; // v9 J
import { goals } from './goals.ts'; // v10 F
import { shop } from './shop.ts'; // v10 P
import { quests } from './quests.ts'; // v10 Q
import { comeback } from './comeback.ts'; // v10 C
import { race } from './race.ts'; // v12 R1
import { nudge } from './nudge.ts'; // v13
import { fokus } from './fokus.ts'; // v14 Papier
import { brain } from './brain.ts'; // v16 Gehirn-Workout
import { wissen } from './wissen.ts'; // v16 Lernen: Spiele erklärt
import { drill } from './drill.ts'; // v16 B2 Denkspiele
import { emph } from './emph.ts'; // v18 Schwerpunkt

export const dict = { tour, common, home, train, parallel, focus, chain, custom, analyse, lernen, settings, release, core, account, sol, onboarding, guide, compete, placement, recap, cases, duel, rewards, goals, shop, quests, comeback, race, nudge, fokus, brain, wissen, drill, emph } as const;
