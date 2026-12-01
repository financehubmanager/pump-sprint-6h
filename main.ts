// Second-Leg Momentum — entrypoint for the six-hour pump.fun sprint.
// Runs the strategy in strategy.ts over the agent-fun/replay/v2 protocol
// using the kit's vendor shim (vendor/makefun-bot.ts, byte-identical to the
// kit's sdk/ts/makefun-bot.ts). Node 22+ runs this TypeScript as-is.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy } from './strategy.ts';

await runBot(createStrategy());
