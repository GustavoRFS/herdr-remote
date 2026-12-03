const fs = require('node:fs');
const path = require('node:path');

const reference = path.resolve(__dirname, '../../repos/mobile-flutter-ssh/app/lib/ui/render/terminal/cell_width.dart');
const source = fs.readFileSync(reference, 'utf8');
function rangeTable(name) {
  const match = source.match(new RegExp(`const _${name} = <int>\\[([\\s\\S]*?)\\];`));
  if (!match) throw new Error(`Could not find the ${name} Unicode range table in the Flutter renderer`);
  return match[1].trim();
}

const output = `/*
 * Unicode 15.0.0 cell-width ranges ported from:
 * mobile-flutter-ssh/app/lib/ui/render/terminal/cell_width.dart
 * SPDX-License-Identifier: GPL-3.0-only
 */
const zeroWidth: readonly number[] = [${rangeTable('zeroWidth')}];
const wide: readonly number[] = [${rangeTable('wide')}];

function inRanges(ranges: readonly number[], rune: number): boolean {
  let low = 0;
  let high = ranges.length / 2 - 1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const start = ranges[middle * 2];
    const end = ranges[middle * 2 + 1];
    if (rune < start) high = middle - 1;
    else if (rune > end) low = middle + 1;
    else return true;
  }
  return false;
}

export function cellWidth(rune: number): number {
  if (rune < 0x300) return 1;
  if (inRanges(zeroWidth, rune)) return 0;
  if (inRanges(wide, rune)) return 2;
  return 1;
}

export function columnsOf(text: string): number {
  let columns = 0;
  for (const character of text) columns += cellWidth(character.codePointAt(0) ?? 0);
  return columns;
}
`;
const outputPath = path.resolve(__dirname, '../src/features/panes/terminal/unicodeCellWidth.ts');
fs.writeFileSync(outputPath, output);
