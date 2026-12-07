import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnalyzer, validateAnalysis, ANALYSIS_PROMPT } from './analysis.js';

const passage = { id: 'p1', documentId: 'd1', filename: 'demo.txt', synthetic: true,
  paragraphStart: 1, paragraphEnd: 1, text: 'Fictional tutoring improved supported practice, but retention is unknown.' };
const valid = () => ({ claims: [{ text: 'The fictional example describes supported practice.', citations: [
  { passageId: 'p1', quote: 'Fictional tutoring improved supported practice' },
] }], limitations: ['Retention is unknown.'] });

test('AI availability requires server key and model', () => {
  assert.equal(createAnalyzer({ env: {} }).available, false);
  assert.equal(createAnalyzer({ env: { OPENAI_API_KEY: 'test-key' } }).available, false);
});
test('claim validation rejects unknown citations, fabricated quotes, uncited and malformed claims', () => {
  assert.equal(validateAnalysis(valid(), [passage]).claims[0].synthetic, true);
  for (const mutate of [v => v.claims[0].citations[0].passageId = 'unknown',
    v => v.claims[0].citations[0].quote = 'Entirely fabricated quotation',
    v => v.claims[0].citations = [], v => v.claims[0].text = '', v => v.limitations = 'bad']) {
    const value = valid(); mutate(value); assert.throws(() => validateAnalysis(value, [passage]));
  }
});
test('Responses request contains bounded untrusted evidence and validates output; no key in result', async () => {
  let calls = 0;
  const analyzer = createAnalyzer({ env: { OPENAI_API_KEY: 'test-secret', OPENAI_MODEL: 'test-model' },
    fetchImpl: async (url, options) => {
      calls++;
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const request = JSON.parse(options.body);
      assert.equal(request.instructions, ANALYSIS_PROMPT);
      assert.equal(request.store, false); assert.equal(request.text.format.strict, true);
      assert.equal(request.model, 'test-model');
      assert.equal(JSON.parse(request.input).passages.length, 1);
      assert.equal(options.headers.Authorization, 'Bearer test-secret');
      assert.ok(options.signal instanceof AbortSignal);
      return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(valid()) }] }] });
    } });
  const result = await analyzer.analyze('tutoring', [passage]);
  assert.equal(result.claims[0].citations[0].documentId, 'd1');
  assert.ok(!JSON.stringify(result).includes('test-secret'));
  assert.deepEqual((await analyzer.analyze('astrophysics', [])).claims, []);
  assert.equal(calls, 1);
});
test('provider failure, refusal, incomplete and malformed JSON are rejected', async () => {
  for (const response of [new Response('', { status: 429 }), Response.json({ status: 'incomplete' }),
    Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] }),
    Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'not JSON' }] }] })]) {
    const analyzer = createAnalyzer({ env: { OPENAI_API_KEY: 'test', OPENAI_MODEL: 'test' }, fetchImpl: async () => response });
    await assert.rejects(analyzer.analyze('tutoring', [passage]));
  }
  await assert.rejects(createAnalyzer({ env: { OPENAI_API_KEY: 'test', OPENAI_MODEL: 'test' }, fetchImpl: async () => { throw new Error('timeout'); } }).analyze('tutoring', [passage]));
});

test('AI input caps huge excerpts and rejects quotes outside the transmitted excerpt', async () => {
  const analyzer = createAnalyzer({ env: { OPENAI_API_KEY: 'test', OPENAI_MODEL: 'test' }, fetchImpl: async (url, options) => {
    const sent = JSON.parse(JSON.parse(options.body).input).passages;
    assert.equal(sent.length, 8); assert.ok(sent.every(p => p.text.length === 6000));
    return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({
      claims: [{ text: 'Invented support.', citations: [{ passageId: 'p1', quote: 'Only beyond the input limit.' }] }], limitations: [],
    }) }] }] });
  } });
  await assert.rejects(analyzer.analyze('tutoring', Array.from({ length: 10 }, (_, i) => ({ ...passage, id: `p${i + 1}`, text: 'a'.repeat(6000) + 'Only beyond the input limit.' }))));
});
