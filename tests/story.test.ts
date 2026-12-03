import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeConcepts, parseJsonLoose, storyPrompt } from '../src/lib/llm-pure';

test('concept JSON is parsed and clamped', () => {
  const raw = parseJsonLoose('Sure!\n```json\n{"concepts":[{"angle":"Demo","hook":"h","scenes":[{"duration":30,"visual":"v","motion":"m","on_screen":"t"},{"duration":1,"visual":""}]},{"angle":"Empty","scenes":[]}]}\n```');
  const cs = normalizeConcepts(raw, [4, 8]);
  assert.equal(cs.length, 1, 'concepts with no usable scenes are dropped');
  assert.equal(cs[0].scenes.length, 1, 'scenes without visuals are dropped');
  assert.equal(cs[0].scenes[0].duration, 8); assert.equal(cs[0].scenes[0].onScreen, 't');
});

test('story prompt carries the brief', () => {
  const p = storyPrompt({ product: 'Runner', brand: 'Sole', details: 'd', audience: 'a', objective: 'Sales', offer: '', cta: 'Shop', tone: 't', language: 'Hinglish', aspect: '9:16', rules: '' }, 3, 15, [4, 8], 'Hook: hand grab');
  assert.match(p, /Write 3 different concepts/); assert.match(p, /about 15 seconds/); assert.match(p, /Hinglish/); assert.match(p, /Hook: hand grab/);
});
