import { CODE_TYPES } from './codeblocks.js';

const MAX_ACTIONS = 200;
export const STOPPED = Symbol('stopped');

// row: array of code types (or null) in slot order. Ulangi blocks repeat the next block.
export function compileRow(row, rowName) {
  const items = row.map((type, slot) => (type ? { type, slot, row: rowName } : null)).filter(Boolean);
  let i = 0;
  const parse = () => {
    const it = items[i++];
    if (!it) return null;
    const rep = CODE_TYPES[it.type].repeat;
    if (rep) {
      const body = parse();
      return { op: 'repeat', times: rep, body: body ? [body] : [], at: it };
    }
    if (it.type === 'func') return { op: 'call', at: it };
    return { op: it.type, at: it };
  };
  const out = [];
  while (i < items.length) {
    const n = parse();
    if (n) out.push(n);
  }
  return out;
}

// hooks: { stopped(), highlight(at|null), act(event): Promise, tick(): Promise }
export async function runProgram(main, func, arena, hooks) {
  let depth = 0;
  const check = () => {
    if (hooks.stopped()) throw STOPPED;
    return arena.status === 'running';
  };

  async function exec(list) {
    for (const n of list) {
      if (!check()) return;
      hooks.highlight(n.at);
      if (n.op === 'repeat') {
        for (let k = 0; k < n.times; k++) {
          await hooks.tick();
          await exec(n.body);
          if (!check()) return;
        }
      } else if (n.op === 'call') {
        if (depth > 3) continue;
        depth++;
        await hooks.tick();
        await exec(func);
        depth--;
      } else {
        if (arena.actions >= MAX_ACTIONS) {
          arena.status = 'failed';
          await hooks.act({ type: 'fail', reason: 'loop', from: arena.pos });
          return;
        }
        await hooks.act(arena[n.op]());
      }
    }
  }

  arena.status = 'running';
  await exec(main);
  hooks.highlight(null);
  if (arena.status === 'running') arena.status = 'unfinished';
  return arena.status;
}
