// Loading a program onto the phone, from a "program code" (pasted from a text message) or a program
// file (.json picked from Files). Both carry the same wrapper:
//   { "app": "lift-log", "kind": "program", "format": 1, "program": { name, goals, coreNote, days: [...] } }
// Program code = "LL1." + base64url(gzip(the wrapper as JSON)). "LL0." + base64url(JSON) is read too
// (no compression). _tools/make_program_code.py makes the code and the file; nothing here is sent anywhere.
import { BACKUP_APP_ID } from './config.js';
import { normalizeProgram } from './state.js';

export class ProgramError extends Error {
  constructor(code) { super(code); this.code = code; }
}

const MAX_TEXT = 300000;   // characters pasted or read from a file
const MAX_JSON = 1000000;  // characters after unpacking
const MAX_DAYS = 14;
const MAX_EXERCISES = 60;
const CODE_RE = /LL([01])\.([A-Za-z0-9_\-+/=]+)/;

function b64urlToBytes(s) {
  let b = s.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (b.length % 4 === 1) throw new ProgramError('broken');
  while (b.length % 4) b += '=';
  let bin;
  try { bin = atob(b); } catch { throw new ProgramError('broken'); }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function gunzip(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new ProgramError('oldPhone');
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  } catch {
    // gzip carries its own check, so a code cut short or changed fails here.
    throw new ProgramError('broken');
  }
}

// The code can sit inside a longer message: the first "LL1." (or "LL0.") and the letters after it are used.
export async function decodeProgramCode(text) {
  const s = String(text ?? '').trim();
  if (!s) throw new ProgramError('empty');
  if (s.length > MAX_TEXT) throw new ProgramError('notCode');
  const m = s.match(CODE_RE);
  if (!m) {
    if (s.startsWith('{')) return parseProgramJson(s, 'code'); // the program file's text, pasted
    throw new ProgramError('notCode');
  }
  const bytes = b64urlToBytes(m[2]);
  let json;
  if (m[1] === '1') json = await gunzip(bytes);
  else {
    try { json = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { throw new ProgramError('broken'); }
  }
  return parseProgramJson(json, 'code');
}

// A program file picked on the phone. A file that holds a program code works too.
export async function readProgramFile(file) {
  if (!file) throw new ProgramError('fileBad');
  if (file.size > MAX_TEXT * 4) throw new ProgramError('fileBad');
  let text;
  try { text = await file.text(); } catch { throw new ProgramError('fileBad'); }
  const s = text.replace(/^﻿/, '').trim();
  if (CODE_RE.test(s) && !s.startsWith('{')) return decodeProgramCode(s);
  return parseProgramJson(s, 'file');
}

function parseProgramJson(json, from) {
  if (json.length > MAX_JSON) throw new ProgramError(from === 'file' ? 'fileBad' : 'broken');
  let data;
  try { data = JSON.parse(json); } catch { throw new ProgramError(from === 'file' ? 'fileBad' : 'broken'); }
  return checkProgram(data, from);
}

// Checks the shape, then returns the program in the app's own form (normalizeProgram fills the gaps).
export function checkProgram(data, from = 'code') {
  const bad = from === 'file' ? 'fileBad' : 'notProgram';
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ProgramError(bad);
  if (data.app === BACKUP_APP_ID && Array.isArray(data.sessions)) throw new ProgramError('isBackup');
  let p = data;
  if ('kind' in data || 'program' in data) {
    if (data.app !== BACKUP_APP_ID || data.kind !== 'program') throw new ProgramError(bad);
    if (Number(data.format) > 1) throw new ProgramError('newer');
    p = data.program;
  }
  if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.days)) throw new ProgramError(bad);
  if (!p.days.length) throw new ProgramError('noDays');
  if (p.days.length > MAX_DAYS) throw new ProgramError(bad);
  for (const d of p.days) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new ProgramError(bad);
    for (const list of [d.exercises, d.minimum && d.minimum.exercises]) {
      if (list == null) continue;
      if (!Array.isArray(list) || list.length > MAX_EXERCISES) throw new ProgramError(bad);
      for (const e of list) {
        if (!e || typeof e !== 'object' || typeof e.name !== 'string' || !e.name.trim()) throw new ProgramError(bad);
      }
    }
  }
  const program = normalizeProgram(p);
  program.isSample = false;
  return program;
}

export function programCounts(p) {
  return {
    days: p.days.length,
    exercises: p.days.reduce((n, d) => n + d.exercises.length, 0)
  };
}
