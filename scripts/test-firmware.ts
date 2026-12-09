// Syntax-checks the firmware the agent generates for every "build" request in
// agent/corpus.json, with g++ against small stand-ins for the Arduino core and
// the common libraries (scripts/firmware-stubs). Catches broken braces,
// undeclared names and type errors; it does not replace a real board compile.
//
//   LIVE_STORE_SEARCH=off tsx scripts/test-firmware.ts

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startRun } from '../agent/orchestrator.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const stubs = path.join(here, 'firmware-stubs');
const corpus = JSON.parse(fs.readFileSync(path.join(here, '../agent/corpus.json'), 'utf8')) as Record<string, Array<{ q: string; expect: string }>>;
const requests = Object.entries(corpus).filter(([k]) => !k.startsWith('_')).flatMap(([, v]) => v).filter((c) => c.expect === 'build');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fw-'));
let ok = 0, bad = 0, skipped = 0;
for (const [n, c] of requests.entries()) {
  const run: any = await startRun({ message: c.q });
  if (run.code?.filename.endsWith('.py')) {
    // Raspberry Pi / Jetson projects: Python, checked by compiling it.
    const file = path.join(tmp, `s${n}.py`);
    fs.writeFileSync(file, run.code.content);
    try {
      execFileSync('python3', ['-m', 'py_compile', file], { stdio: 'pipe' });
      ok += 1;
    } catch (e) {
      bad += 1;
      console.log(`BAD #${n} ${c.q}\n${String((e as { stderr?: Buffer }).stderr ?? '').split('\n').slice(-4).join('\n')}`);
    }
    continue;
  }
  const src: string | undefined = run.code?.filename.endsWith('.ino') ? run.code.content : undefined;
  if (!src) { skipped += 1; continue; } // Betaflight setup files are not code
  const headers = [...src.matchAll(/#include <([^>]+)>/g)].map((m) => m[1]);
  if (headers.some((h) => !fs.existsSync(path.join(stubs, h)))) { skipped += 1; continue; }
  const file = path.join(tmp, `s${n}.cpp`);
  fs.writeFileSync(file, `#include "Arduino.h"\n${src.replace(/IRAM_ATTR_FIX/g, '')}`);
  try {
    execFileSync('g++', ['-std=gnu++17', '-fsyntax-only', '-w', `-I${stubs}`, file], { stdio: 'pipe' });
    ok += 1;
  } catch (e) {
    bad += 1;
    console.log(`BAD #${n} ${c.q}\n${String((e as { stderr?: Buffer }).stderr ?? '').split('\n').filter((l) => l.includes('error')).slice(0, 3).join('\n')}`);
  }
}
console.log(`firmware: ${ok} compile (Arduino C++ and Python), ${bad} broken, ${skipped} skipped (Betaflight setup files, or libraries without a stand-in)`);
process.exit(bad ? 1 : 0);
