import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';

import type { HerdrPaneFrame } from '@/lib/herdr/types';
import { parseAnsiFrame } from './ansiParser';
import type { TerminalColorSet } from './terminalColors';

export function NativeGridPane({ frame, colors, fontSize = 14 }: {
  frame: HerdrPaneFrame;
  colors: TerminalColorSet;
  fontSize?: number;
}) {
  const parsed = useMemo(
    () => parseAnsiFrame(frame.text, frame.columns, frame.rows, colors),
    [colors, frame.columns, frame.rows, frame.text],
  );
  const cellAdvance = fontSize * 0.61;
  const lineHeight = Math.round(fontSize * 1.3);
  const gridWidth = Math.max(1, parsed.columns * cellAdvance + 16);

  return (
    <ScrollView
      horizontal
      nestedScrollEnabled
      directionalLockEnabled
      showsHorizontalScrollIndicator
      className="flex-1"
      contentContainerStyle={{ flexGrow: 1, minHeight: '100%' }}
      style={{ backgroundColor: colors.background }}
    >
      <ScrollView
        nestedScrollEnabled
        showsVerticalScrollIndicator
        className="flex-1"
        contentContainerStyle={{ minWidth: gridWidth, padding: 8 }}
      >
        <View style={{ minHeight: parsed.rows * lineHeight, minWidth: gridWidth }}>
          {parsed.lines.map((line, index) => (
            <Text
              key={index}
              selectable
              numberOfLines={1}
              ellipsizeMode="clip"
              style={{
                width: gridWidth - 16,
                height: lineHeight,
                color: colors.foreground,
                fontFamily: 'monospace',
                fontSize,
                lineHeight,
                includeFontPadding: false,
              }}
            >
              {line.runs.length === 0 ? ' ' : line.runs.map((run, runIndex) => (
                <Text key={runIndex} style={{
                  color: run.style.foreground,
                  backgroundColor: run.style.background,
                  fontWeight: run.style.bold ? '700' : '400',
                  fontStyle: run.style.italic ? 'italic' : 'normal',
                  textDecorationLine: run.style.underline && run.style.strike ? 'underline line-through' : run.style.underline ? 'underline' : run.style.strike ? 'line-through' : 'none',
                  opacity: run.style.dim ? 0.62 : 1,
                }}>{run.text}</Text>
              ))}
            </Text>
          ))}
        </View>
      </ScrollView>
    </ScrollView>
  );
}
