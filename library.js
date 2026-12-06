// Loads the game library from games/index.js and checks every game against the contract.
//
// games/index.js may default-export (or name-export as `games`) an array or object of:
//   - game objects             { id, title, minPlayers, maxPlayers, howTo, create }
//   - modules                  import('./x.js') results whose default export is a game
//   - lazy loaders             () => import('./x.js')
//   - ids                      'bowling'  -> games/bowling.js
//
// Testing overrides (they never touch games/):
//   ?games=bowling,tennis   load exactly these games/<id>.js files
//   ?demo                   also add the built-in Swing Test game

const DEMO_PATH = './demo/swing-test.js';

function describe(error) {
  return String(error?.message || error);
}

export function validateGame(game) {
  const problems = [];
  if (!game || typeof game !== 'object') return { problems: ['not an object'] };
  if (typeof game.id !== 'string' || !game.id) problems.push('missing id');
  if (typeof game.title !== 'string' || !game.title) problems.push('missing title');
  if (typeof game.create !== 'function') problems.push('missing create(ctx)');
  if (problems.length) return { problems };
  const min = Number.isInteger(game.minPlayers) ? game.minPlayers : 1;
  const max = Number.isInteger(game.maxPlayers) ? Math.min(4, game.maxPlayers) : 4;
  return {
    problems,
    game: {
      ...game,
      minPlayers: Math.max(1, min),
      maxPlayers: Math.max(Math.max(1, min), max),
      howTo: Array.isArray(game.howTo) ? game.howTo.map(String).filter(Boolean) : [],
    },
  };
}

async function resolveEntry(entry) {
  if (typeof entry === 'string') return (await import(`./games/${entry}.js`)).default;
  if (typeof entry === 'function' && typeof entry.create !== 'function') entry = await entry();
  if (entry && typeof entry.create !== 'function' && entry.default) return entry.default;
  return entry;
}

async function entriesFrom(module) {
  const exported = module.default ?? module.games ?? Object.values(module).find((value) => value && typeof value === 'object');
  if (Array.isArray(exported)) return exported;
  if (exported && typeof exported === 'object') return typeof exported.create === 'function' ? [exported] : Object.values(exported);
  return [];
}

export async function loadGames(search = location.search) {
  const params = new URLSearchParams(search);
  const warnings = [];
  const notes = [];
  let entries = [];

  const only = params.get('games');
  if (only) {
    entries = only.split(',').map((id) => id.trim()).filter((id) => /^[\w-]+$/.test(id));
    notes.push('Showing only ?games=' + entries.join(','));
  } else {
    try {
      entries = await entriesFrom(await import('./games/index.js'));
    } catch (error) {
      warnings.push('games/index.js did not load: ' + describe(error));
    }
  }

  const games = [];
  const seen = new Set();
  for (const entry of entries) {
    try {
      const { game, problems } = validateGame(await resolveEntry(entry));
      if (!game) { warnings.push(`Skipped a game: ${problems.join(', ')}`); continue; }
      if (seen.has(game.id)) { warnings.push(`Skipped duplicate game id "${game.id}"`); continue; }
      seen.add(game.id);
      games.push(game);
    } catch (error) {
      warnings.push(`Skipped ${typeof entry === 'string' ? entry : 'a game'}: ${describe(error)}`);
    }
  }

  if (params.has('demo') || (!games.length && !only)) {
    try {
      const { game } = validateGame((await import(DEMO_PATH)).default);
      if (game && !seen.has(game.id)) games.push(game);
      if (!params.has('demo')) notes.push('No games installed yet, so the built-in Swing Test is shown.');
    } catch (error) {
      warnings.push('Demo game failed: ' + describe(error));
    }
  }

  for (const warning of warnings) console.warn('[library]', warning);
  return { games, warnings, notes };
}
