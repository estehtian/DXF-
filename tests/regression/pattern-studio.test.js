import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const studio=fs.readFileSync(path.join(root,'src/studio.html'),'utf8');

test('original Pattern Studio 2D and DXF/SVG workflows remain present',()=>{
  assert.match(studio,/id="board"/);
  assert.match(studio,/id="dxfFile"/);
  assert.match(studio,/function exportSVG\(/);
  assert.match(studio,/function exportDXF\(/);
  assert.match(studio,/application\/dxf/);
  assert.match(studio,/localStorage\.setItem\(/);
});

test('Fashion AI is added as a separate panel without replacing the editor root',()=>{
  assert.match(studio,/installFashionAiPanel/);
  assert.match(studio,/panel\.id='fashionAiPanel'/);
  assert.match(studio,/id="board"/);
});
