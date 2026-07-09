import { analyze, detectArchetype, killShotCheck, ARCHETYPES, TECHNIQUES, MATRIX } from './src/index.js';
import assert from 'node:assert/strict';

// killShot detects walk-away cues
assert.ok(killShotCheck('whatever'));
assert.ok(killShotCheck('k'));
assert.ok(killShotCheck('lol'));
assert.equal(killShotCheck('this is a real reply'), null);

// gatekeeper cue
const gk = detectArchetype("You don't really know epistemology, actually.");
assert.equal(gk.key, 'INTELLECTUAL_GATEKEEPER');
assert.ok(gk.confidence > 0.4);

// technical cue
const tc = detectArchetype('Safari clears indexeddb after 7 days');
assert.equal(tc.key, 'TECHNICAL_CHALLENGER');

// authority cue
const aq = detectArchetype('Jung would disagree with that framing');
assert.equal(aq.key, 'AUTHORITY_QUOTER');

// full analyze
const r = analyze("You don't really understand first principles.");
assert.equal(r.archetype.key, 'INTELLECTUAL_GATEKEEPER');
assert.equal(r.technique.key, 'frame_refusal');
assert.ok(r.options.A.body.length > 0);
assert.ok(r.options.B.body.length > 0);
assert.ok(r.options.C.body.length > 0);
assert.equal(r.technique.fit, 'prime');

// worked example fidelity
const we = analyze('Common sense meets religion vs evolution vs technology');
assert.ok(we.options.B.body.includes('coordinates'));

// 6 archetypes × 6 techniques
assert.equal(Object.keys(ARCHETYPES).length, 6);
assert.equal(Object.keys(TECHNIQUES).length, 6);
assert.equal(Object.keys(MATRIX).length, 6);

console.log('OK · all fallfence-sdk tests pass');
