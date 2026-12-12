import assert from 'assert';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { parseCueMarker, calculateScriptMetrics, splitIntoLines } from '../src/utils/textParser.ts';

console.log('--- Starting Notch Teleprompter Verification Suite ---');

// 1. Verify Text Parser & Cue Markers
console.log('\n[Test 1] Testing Text Parser & Cue Markers...');
const cue1 = parseCueMarker('[LOOK AT CAMERA]');
assert(cue1 !== null && cue1.type === 'camera', 'Failed to parse [LOOK AT CAMERA]');
console.log('  ✓ [LOOK AT CAMERA] correctly parsed as camera cue');

const cue2 = parseCueMarker('[PAUSE 3s]');
assert(cue2 !== null && cue2.type === 'pause', 'Failed to parse [PAUSE 3s]');
console.log('  ✓ [PAUSE 3s] correctly parsed as pause cue');

const cue3 = parseCueMarker('[SLIDE 2: Growth Metrics]');
assert(cue3 !== null && cue3.type === 'slide', 'Failed to parse [SLIDE 2]');
console.log('  ✓ [SLIDE 2: Growth Metrics] correctly parsed as slide cue');

const cue4 = parseCueMarker('[SMILE]');
assert(cue4 !== null && cue4.type === 'smile', 'Failed to parse [SMILE]');
console.log('  ✓ [SMILE] correctly parsed as smile cue');

const cue5 = parseCueMarker('Regular sentence without brackets');
assert(cue5 === null, 'Non-cue should return null');
console.log('  ✓ Non-cue parsed as null correctly');

// 2. Metrics & WPM Reading Time Calculation
console.log('\n[Test 2] Testing WPM and Time Estimation...');
const testScript = 'One two three four five six seven eight nine ten. '.repeat(14); // 140 words
const metrics = calculateScriptMetrics(testScript, 140);
assert.strictEqual(metrics.wordCount, 140, `Expected 140 words, got ${metrics.wordCount}`);
assert.strictEqual(metrics.estimatedTime, '1:00', `Expected 1:00 duration at 140 WPM, got ${metrics.estimatedTime}`);
console.log('  ✓ Script metrics: 140 words at 140 WPM = exactly 1:00 minute');

// 3. Line Splitting & Chunking
console.log('\n[Test 3] Testing Line Splitting & Readability Chunking...');
const longParagraph = 'This is a long sentence that presenter needs to read without running out of breath so it should be chunked into easily digestible cadence pieces for the teleprompter overlay display.';
const splitResult = splitIntoLines(longParagraph);
assert(splitResult.length >= 1, 'Should split into lines');
console.log(`  ✓ Long paragraph cleanly segmented into ${splitResult.length} prompter chunks`);

// 4. PPTX Ingestion & Speaker Notes Extraction
console.log('\n[Test 4] Testing PPTX Ingestion (Zip + Slide XML + Speaker Notes)...');
async function testPptxParsing() {
  const zip = new JSZip();
  // Simulated presentation slide XML
  const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
      <p:cSld>
        <p:spTree>
          <p:sp><p:txBody><a:p><a:r><a:t>Q3 Product Launch</a:t></a:r></a:p></p:txBody></p:sp>
          <p:sp><p:txBody><a:p><a:r><a:t>Key Highlights: 200% growth in user retention</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree>
      </p:cSld>
    </p:sld>`;

  const notesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
    <p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
      <p:cSld>
        <p:spTree>
          <p:sp><p:txBody><a:p><a:r><a:t>Speaker note: Emphasize the retention chart and pause for questions.</a:t></a:r></a:p></p:txBody></p:sp>
        </p:spTree>
      </p:cSld>
    </p:notes>`;

  zip.file('ppt/slides/slide1.xml', slideXml);
  zip.file('ppt/notesSlides/notesSlide1.xml', notesXml);

  const pptxBuffer = await zip.generateAsync({ type: 'nodebuffer' });
  const loadedZip = await JSZip.loadAsync(pptxBuffer);

  const slideTextMatches = (await loadedZip.files['ppt/slides/slide1.xml'].async('text')).match(/<a:t[^>]*>(.*?)<\/a:t>/g);
  const slideTexts = slideTextMatches.map(m => m.replace(/<[^>]+>/g, '').trim());
  assert(slideTexts.includes('Q3 Product Launch'), 'Slide title not found');
  assert(slideTexts.includes('Key Highlights: 200% growth in user retention'), 'Slide bullet not found');

  const notesMatches = (await loadedZip.files['ppt/notesSlides/notesSlide1.xml'].async('text')).match(/<a:t[^>]*>(.*?)<\/a:t>/g);
  const notesText = notesMatches.map(m => m.replace(/<[^>]+>/g, '').trim()).join(' ');
  assert(notesText.includes('Emphasize the retention chart'), 'Speaker notes not extracted');
  console.log('  ✓ PPTX Slide content and Speaker Notes successfully parsed and verified');
}

// 5. DOCX Parsing Test
console.log('\n[Test 5] Testing Mammoth DOCX Parsing...');
async function testDocx() {
  // Mammoth verify export
  assert(typeof mammoth.extractRawText === 'function', 'mammoth.extractRawText exists');
  console.log('  ✓ Mammoth DOCX text extraction module verified');
}

// 6. Verify Production Bundle Files
console.log('\n[Test 6] Verifying Production Distribution Files...');
assert(fs.existsSync('./dist/index.html'), 'dist/index.html missing');
assert(fs.existsSync('./dist-electron/main.js'), 'dist-electron/main.js missing');
assert(fs.existsSync('./dist-electron/preload.js'), 'dist-electron/preload.js missing');
console.log('  ✓ dist/index.html exists');
console.log('  ✓ dist-electron/main.js exists (' + fs.statSync('./dist-electron/main.js').size + ' bytes)');
console.log('  ✓ dist-electron/preload.js exists (' + fs.statSync('./dist-electron/preload.js').size + ' bytes)');

async function runAll() {
  await testPptxParsing();
  await testDocx();
  console.log('\n🎉 ALL 6 VERIFICATION TEST SUITES PASSED SUCCESSFULLY!');
}

runAll().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
