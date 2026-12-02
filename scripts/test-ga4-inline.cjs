// Verify the two inline scripts in Base.astro: syntax + GA4 bot-filter behavior.
const fs = require('fs');
const src = fs.readFileSync('src/layouts/Base.astro', 'utf8');

// Extract all <script is:inline ...> ... </script> bodies
const blocks = [...src.matchAll(/<script is:inline[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
console.log(`found ${blocks.length} inline script blocks`);

// 1) Syntax-check every block
blocks.forEach((body, i) => {
  try {
    new Function('GA4_ID', body);
    console.log(`block ${i}: syntax OK (${body.trim().split('\n')[0].slice(0, 60)}...)`);
  } catch (e) {
    console.error(`block ${i}: SYNTAX ERROR: ${e.message}`);
    process.exit(1);
  }
});

// 2) Behavior-test the GA4 loader block (the one containing botRe)
const ga = blocks.find(b => b.includes('botRe'));
if (!ga) { console.error('GA4 loader block not found!'); process.exit(1); }

function runWithUA(ua) {
  const appended = [];
  const ctx = {
    GA4_ID: 'G-PKFFM8ZL3T',
    navigator: { userAgent: ua },
    document: { createElement: () => ({ }), head: { appendChild: s => appended.push(s) } },
    window: {},
  };
  ctx.window = ctx; // window === global-ish for dataLayer assignment
  new Function('GA4_ID', 'navigator', 'document', 'window', ga)
    (ctx.GA4_ID, ctx.navigator, ctx.document, ctx.window);
  return { appended, dataLayer: ctx.window.dataLayer, gtagType: typeof ctx.window.gtag };
}

const cases = [
  ['Bytespider bot', 'Mozilla/5.0 (compatible; Bytespider; spider@gmail.com)', true],
  ['GPTBot', 'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)', true],
  ['ClaudeBot', 'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)', true],
  ['PerplexityBot', 'Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)', true],
  ['Headless Chrome', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/120.0 Safari/537.36', true],
  ['curl', 'curl/8.0.1', true],
  ['Normal Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', false],
  ['Normal Edge', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0', false],
  ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', false],
];

let fail = 0;
for (const [name, ua, shouldBlock] of cases) {
  const { appended, dataLayer, gtagType } = runWithUA(ua);
  const blocked = appended.length === 0;
  const ok = blocked === shouldBlock && (shouldBlock ? gtagType === 'undefined' : (gtagType === 'function' && Array.isArray(dataLayer) && dataLayer.length === 2 && appended[0].src.includes('G-PKFFM8ZL3T')));
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: blocked=${blocked} (expected ${shouldBlock}), gtag=${gtagType}`);
  if (!ok) fail++;
}
process.exit(fail ? 1 : 0);
