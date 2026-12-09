// Robustness run: sends every request in agent/corpus.json through the agent
// and judges the result automatically (right kind of answer, the parts the
// request clearly needs, wireless features covered by the board, no hard
// check failures other than budget, wiring and code generated).
//
//   LIVE_STORE_SEARCH=off tsx scripts/test-corpus.ts [shard] [shards]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerRun, startRun } from '../agent/orchestrator.ts';
import { CONTROLLERS } from '../agent/specs.ts';

interface Case { q: string; expect: 'build' | 'ask' | 'refuse' | 'out'; type?: string; roles?: string[]; features?: string[] }
const here = path.dirname(fileURLToPath(import.meta.url));
const corpus = JSON.parse(fs.readFileSync(path.join(here, '../agent/corpus.json'), 'utf8')) as Record<string, Case[]>;
// SET=holdout / SET=holdout2 runs a held-out set: requests written before
// looking at how the rules handle them.
const cases = corpus[process.env.SET ?? (process.env.HOLDOUT ? 'holdout' : 'cases')] ?? [];
const shard = Number(process.argv[2] ?? 0);
const shards = Number(process.argv[3] ?? 1);

let bad = 0;
for (const [n, c] of cases.entries()) {
  if (n % shards !== shard) continue;
  const problems: string[] = [];
  let run: any;
  try {
    run = await startRun({ message: c.q });
  } catch (e) {
    console.log(`CRASH #${n} ${c.q}\n   ${(e as Error).stack?.split('\n').slice(0, 3).join(' | ')}`);
    bad += 1;
    continue;
  }
  // A missing budget is asked for with a typical one offered: take that one
  // click, as the owner would, and judge the quote.
  if (run.status === 'needs_input' && run.suggested_budget_jod && run.understanding.missing.join() === 'budget' && c.expect === 'build') {
    run = await answerRun(run.id, String(run.suggested_budget_jod));
  }
  const u = run.understanding;
  const got = run.status === 'awaiting_approval' ? 'build' : u.refused ? 'refuse' : u.out_of_scope ? 'out' : 'ask';
  if (got !== c.expect) problems.push(`expected ${c.expect}, got ${got}${got === 'ask' ? ` (${(u.missing ?? []).join(',')})` : ''}`);
  if (got === 'build') {
    if (c.type && run.robot_type !== c.type) problems.push(`type ${run.robot_type}, expected ${c.type}`);
    const roles = new Set<string>(run.items.map((i: any) => i.role));
    for (const r of c.roles ?? []) if (!r.split('|').some((x) => roles.has(x))) problems.push(`missing ${r}`);
    const ctrl = run.items.find((i: any) => i.role === 'controller');
    const builtin: string[] = ctrl ? (CONTROLLERS[ctrl.model]?.builtin ?? []) : [];
    const bt = run.items.some((i: any) => /^HC-0[568]$/.test(i.model));
    for (const f of c.features ?? []) {
      if (!(run.features ?? []).includes(f)) problems.push(`feature ${f} not detected`);
      else if (ctrl && !ctrl.owned && !builtin.includes(f) && !(f === 'bluetooth' && bt)) problems.push(`${ctrl.model} lacks ${f}`);
    }
    if (bt && builtin.includes('bluetooth') && !/HC-0/.test(c.q)) problems.push('HC-05 next to a board with Bluetooth');
    if (run.items.some((i: any) => i.unit_jod === 0 && !i.owned)) problems.push('a zero-price part');
    const fails = run.checks.filter((k: any) => k.status === 'fail' && k.id !== 'budget');
    for (const k of fails) problems.push(`check fail: ${k.title_en}`);
    if (!run.wiring) problems.push('no wiring');
    if (!run.code) problems.push('no code');
  }
  if (problems.length) bad += 1;
  const items = got === 'build' ? ` · ${run.robot_type} · ${run.items.map((i: any) => `${i.role}:${i.model}`).join(' ')}${run.features?.length ? ` · [${run.features.join(',')}]` : ''}` : '';
  console.log(`${problems.length ? 'BAD ' : 'ok  '} #${n} ${c.q}${items}${problems.length ? `\n     ✗ ${problems.join(' ; ')}` : ''}`);
}
console.log(`\nshard ${shard}/${shards}: ${bad} bad`);
process.exit(0);
