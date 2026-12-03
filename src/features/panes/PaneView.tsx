import { useQueryClient } from '@tanstack/react-query';
import { Alert, Keyboard, Modal, Pressable, ScrollView, Text, TextInput, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus } from 'lucide-react-native';

import { usePaneFrameQuery } from '@/features/connections/queries';
import { herdrClient } from '@/lib/herdr/HerdrClient';
import type { HerdrPane, HerdrPaneFrame } from '@/lib/herdr/types';
import { useAppTheme } from '@/theme/ThemeProvider';
import { XtermPane } from './terminal/XtermPane';
import { NativeGridPane } from './terminal/NativeGridPane';
import { createTerminalColors } from './terminal/terminalColors';
import { usePreferencesStore } from '@/state/preferences';
import type { TerminalShortcut } from '@/state/preferences';
import { useTerminalControl } from './terminal/useTerminalControl';

const shortcutInput: Record<string, string> = {
  enter: '\r',
  esc: '\u001b',
  'ctrl+c': '\u0003',
  tab: '\t',
  up: '\u001b[A',
  down: '\u001b[B',
  left: '\u001b[D',
  right: '\u001b[C',
};

const arrowShortcuts = [
  { key: 'left', Icon: ArrowLeft },
  { key: 'up', Icon: ArrowUp },
  { key: 'down', Icon: ArrowDown },
  { key: 'right', Icon: ArrowRight },
] as const;

type ShortcutModifiers = { ctrl: boolean; alt: boolean; shift: boolean };

function makeShortcutSequence(keyInput: string, modifiers: ShortcutModifiers): string | null {
  const key = keyInput.trim();
  if (Array.from(key).length !== 1) return null;

  let value = key;
  if (modifiers.ctrl) {
    const letter = key.toUpperCase();
    if (letter < 'A' || letter > 'Z' || letter.length !== 1) return null;
    value = String.fromCharCode(letter.charCodeAt(0) - 64);
  } else if (modifiers.shift && key.toLowerCase() !== key.toUpperCase()) {
    value = key.toUpperCase();
  }

  return `${modifiers.alt ? '\u001b' : ''}${value}`;
}

function shortcutDisplayLabel(key: string, modifiers: ShortcutModifiers) {
  return [...(modifiers.ctrl ? ['Ctrl'] : []), ...(modifiers.alt ? ['Alt'] : []), ...(modifiers.shift ? ['Shift'] : []), key.toUpperCase()].join('+');
}

export function PaneView({ connectionId, pane, active, columns, rows }: {
  connectionId: string;
  pane: HerdrPane;
  active: boolean;
  columns: number;
  rows: number;
}) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const terminalColors = useMemo(() => createTerminalColors(colors), [colors]);
  const terminalRenderer = usePreferencesStore((state) => state.terminalRenderer);
  const terminalFontSize = usePreferencesStore((state) => state.terminalFontSize);
  const setTerminalFontSize = usePreferencesStore((state) => state.setTerminalFontSize);
  const customShortcuts = usePreferencesStore((state) => state.terminalShortcuts);
  const addCustomShortcut = usePreferencesStore((state) => state.addTerminalShortcut);
  const removeCustomShortcut = usePreferencesStore((state) => state.removeTerminalShortcut);
  const queryClient = useQueryClient();
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const hasAgent = Boolean(pane.display_agent);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [keyboardText, setKeyboardText] = useState('');
  const [shortcutModalVisible, setShortcutModalVisible] = useState(false);
  const [shortcutKey, setShortcutKey] = useState('');
  const [shortcutLabel, setShortcutLabel] = useState('');
  const [shortcutModifiers, setShortcutModifiers] = useState<ShortcutModifiers>({ ctrl: false, alt: false, shift: false });
  const keyboardTextRef = useRef('');
  const handledBackspaceKeypressesRef = useRef(0);
  const keyboardInputRef = useRef<TextInput>(null);
  const agentInputRef = useRef<TextInput>(null);
  const nativeTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const terminal = useTerminalControl(connectionId, pane.pane_id, active);

  const grid = useMemo(() => {
    if (viewport.width <= 0 || viewport.height <= 0) return { columns, rows };
    const cellWidth = terminalFontSize * 0.61;
    const lineHeight = Math.round(terminalFontSize * 1.3);
    return {
      columns: Math.max(1, Math.min(1000, Math.floor((viewport.width - 16) / cellWidth))),
      rows: Math.max(1, Math.min(500, Math.floor((viewport.height - 16) / lineHeight))),
    };
  }, [columns, rows, terminalFontSize, viewport.height, viewport.width]);
  const frameColumns = terminalRenderer === 'native' ? grid.columns : columns;
  const frameRows = terminalRenderer === 'native' ? grid.rows : rows;
  const output = usePaneFrameQuery(
    connectionId,
    pane.pane_id,
    frameColumns,
    frameRows,
    active && (terminalRenderer === 'native' || terminal.status !== 'connected'),
  );

  useEffect(() => {
    if (terminalRenderer === 'native' && viewport.width > 0 && viewport.height > 0) {
      void terminal.open(grid.columns, grid.rows);
    }
  }, [active, grid.columns, grid.rows, terminal.open, terminalRenderer, viewport.height, viewport.width]);

  function onViewportLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setViewport((current) => Math.abs(current.width - width) < 2 && Math.abs(current.height - height) < 2 ? current : { width, height });
  }

  function resetKeyboardBuffer() {
    keyboardTextRef.current = '';
    handledBackspaceKeypressesRef.current = 0;
    setKeyboardText('');
  }

  function onKeyboardTextChange(next: string) {
    const previous = keyboardTextRef.current;
    let commonPrefix = 0;
    while (commonPrefix < previous.length && commonPrefix < next.length && previous[commonPrefix] === next[commonPrefix]) commonPrefix += 1;
    const deleted = Array.from(previous.slice(commonPrefix)).length;
    const inserted = next.slice(commonPrefix);
    if (deleted > 0) {
      const handled = Math.min(handledBackspaceKeypressesRef.current, deleted);
      handledBackspaceKeypressesRef.current -= handled;
      const unhandled = deleted - handled;
      if (unhandled > 0) terminal.sendInput('\u007f'.repeat(unhandled));
    } else {
      // A Backspace can arrive while the hidden input is empty, so Android emits
      // no text change. Do not let that keypress suppress a later deletion.
      handledBackspaceKeypressesRef.current = 0;
    }
    if (inserted) terminal.sendInput(inserted);
    const bounded = next.length > 1_000 ? '' : next;
    keyboardTextRef.current = bounded;
    setKeyboardText(bounded);
  }

  function sendTerminalInput(data: string) {
    resetKeyboardBuffer();
    terminal.sendInput(data);
  }

  function sendShortcut(data: string) {
    resetKeyboardBuffer();
    terminal.sendInput(data);
  }

  function onKeyboardKeyPress(key: string) {
    if (key === 'Backspace') {
      handledBackspaceKeypressesRef.current += 1;
      if (__DEV__) console.info('[Herdr debug][terminal-key]', JSON.stringify({ key, inputBufferLength: keyboardTextRef.current.length, terminalInputCode: '0x7f' }));
      terminal.sendInput('\u007f');
    } else {
      handledBackspaceKeypressesRef.current = 0;
    }
  }

  function saveCustomShortcut() {
    const sequence = makeShortcutSequence(shortcutKey, shortcutModifiers);
    if (!sequence) {
      Alert.alert(t('workspace.addShortcut'), t('workspace.shortcutInvalid'));
      return;
    }
    const label = shortcutLabel.trim() || shortcutDisplayLabel(shortcutKey.trim(), shortcutModifiers);
    const shortcut: TerminalShortcut = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, label, sequence };
    addCustomShortcut(shortcut);
    setShortcutKey('');
    setShortcutLabel('');
    setShortcutModifiers({ ctrl: false, alt: false, shift: false });
    setShortcutModalVisible(false);
  }

  function confirmRemoveShortcut(shortcut: TerminalShortcut) {
    Alert.alert(t('workspace.removeShortcutTitle'), shortcut.label, [
      { text: t('workspace.shortcutCancel'), style: 'cancel' },
      { text: t('workspace.shortcutRemove'), style: 'destructive', onPress: () => removeCustomShortcut(shortcut.id) },
    ]);
  }

  function focusDevice() {
    if (!active) return;
    terminal.resume();
    if (hasAgent) {
      agentInputRef.current?.focus();
      return;
    }
    resetKeyboardBuffer();
    keyboardInputRef.current?.focus();
  }

  function onNativeTouchStart(event: GestureResponderEvent) {
    nativeTouchStartRef.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
  }

  function onNativeTouchEnd(event: GestureResponderEvent) {
    const start = nativeTouchStartRef.current;
    nativeTouchStartRef.current = null;
    if (!start) return;
    const movedX = Math.abs(event.nativeEvent.pageX - start.x);
    const movedY = Math.abs(event.nativeEvent.pageY - start.y);
    if (movedX < 10 && movedY < 10) focusDevice();
  }

  async function submit() {
    const value = text;
    if (!value.trim() || sending) return;
    setSending(true);
    try {
      await herdrClient.sendPrompt(connectionId, pane.pane_id, value);
      setText('');
      Keyboard.dismiss();
      await queryClient.invalidateQueries({ queryKey: ['herdr', connectionId, 'pane', pane.pane_id] });
    } catch (error) {
      Alert.alert(t('workspace.send'), error instanceof Error ? error.message : t('errors.connection'));
    } finally {
      setSending(false);
    }
  }

  return (
    <View className="min-h-0 flex-1 gap-1 px-2 pb-2">
      <View className="min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card" onLayout={onViewportLayout}>
        {terminalRenderer === 'xterm' ? (
          <XtermPane
            frame={output.data ?? ({ text: '', columns: frameColumns, rows: frameRows } satisfies HerdrPaneFrame)}
            colors={terminalColors}
            fontSize={terminalFontSize}
            disableStdin={hasAgent || terminal.handedOff || !active}
            onInput={sendTerminalInput}
            onFocus={focusDevice}
            stream={terminal.stream}
            streaming={terminal.status === 'connected'}
            onReady={(nextColumns, nextRows) => void terminal.open(nextColumns, nextRows)}
            onResize={(nextColumns, nextRows) => void terminal.open(nextColumns, nextRows)}
          />
        ) : (
          <View className="min-h-0 flex-1" onTouchStart={onNativeTouchStart} onTouchEnd={onNativeTouchEnd}>
            <NativeGridPane frame={output.data ?? ({ text: '', columns: frameColumns, rows: frameRows } satisfies HerdrPaneFrame)} colors={terminalColors} fontSize={terminalFontSize} />
          </View>
        )}
      </View>

      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} className="h-10 w-full flex-none" contentContainerClassName="flex-row items-center gap-1 pr-2">
        {[
          { key: 'enter', label: 'Enter' },
          { key: 'esc', label: 'Esc' },
          { key: 'ctrl+c', label: 'Ctrl+C' },
          { key: 'tab', label: 'Tab' },
          { key: 'backspace', label: t('workspace.backspace') },
        ].map((item) => (
          <Pressable key={item.key} accessibilityRole="button" disabled={terminal.handedOff || !active} onPress={() => sendShortcut(item.key === 'backspace' ? '\u007f' : shortcutInput[item.key])} className="h-8 min-w-10 items-center justify-center rounded-md border border-border bg-card px-2 active:bg-muted disabled:opacity-40">
            <Text className="text-xs font-medium text-foreground">{item.label}</Text>
          </Pressable>
        ))}
        {arrowShortcuts.map(({ key, Icon }) => (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={t(`workspace.arrowKeys.${key}`)} disabled={terminal.handedOff || !active} onPress={() => sendShortcut(shortcutInput[key])} className="h-8 w-8 items-center justify-center rounded-md border border-border bg-card active:bg-muted disabled:opacity-40">
            <Icon size={16} color={colors.foreground} />
          </Pressable>
        ))}
        {customShortcuts.map((shortcut) => (
          <Pressable
            key={shortcut.id}
            accessibilityRole="button"
            accessibilityLabel={shortcut.label}
            accessibilityHint={t('workspace.removeShortcutHint')}
            disabled={terminal.handedOff || !active}
            onPress={() => sendShortcut(shortcut.sequence)}
            onLongPress={() => confirmRemoveShortcut(shortcut)}
            className="h-8 min-w-10 items-center justify-center rounded-md border border-border bg-card px-2 active:bg-muted disabled:opacity-40"
          >
            <Text className="text-xs font-medium text-foreground">{shortcut.label}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel={t('workspace.addShortcut')} disabled={terminal.handedOff || !active} onPress={() => setShortcutModalVisible(true)} className="h-8 w-8 items-center justify-center rounded-md border border-border bg-card active:bg-muted disabled:opacity-40">
          <Plus size={16} color={colors.foreground} />
        </Pressable>
      </ScrollView>

      {hasAgent && <View className="flex-row items-end gap-2">
        <TextInput
          ref={agentInputRef}
          value={text}
          onChangeText={setText}
          placeholder={t('workspace.promptPlaceholder')}
          multiline
          maxLength={16_000}
          className="max-h-32 min-h-12 flex-1 rounded-md border border-input bg-background px-3 py-3 text-sm text-foreground"
          returnKeyType="send"
          onSubmitEditing={() => void submit()}
          blurOnSubmit={false}
          autoCorrect={false}
          spellCheck={false}
        />
        <Pressable accessibilityRole="button" disabled={sending || !text.trim()} onPress={() => void submit()} className="min-h-12 items-center justify-center rounded-md bg-primary px-4 disabled:opacity-50"><Text className="text-sm font-semibold text-primary-foreground">{sending ? '…' : t('workspace.send')}</Text></Pressable>
      </View>}

      {!hasAgent && <TextInput
        ref={keyboardInputRef}
        value={keyboardText}
        onKeyPress={(event) => onKeyboardKeyPress(event.nativeEvent.key)}
        onChangeText={onKeyboardTextChange}
        onSubmitEditing={() => { sendShortcut('\r'); }}
        selection={{ start: keyboardText.length, end: keyboardText.length }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        caretHidden
        showSoftInputOnFocus
        returnKeyType="send"
        blurOnSubmit={false}
        style={{ position: 'absolute', left: 2, bottom: 2, width: 1, height: 1, opacity: 0 }}
      />}

      <Modal transparent animationType="fade" visible={shortcutModalVisible} onRequestClose={() => setShortcutModalVisible(false)}>
        <View className="flex-1 justify-end bg-black/50">
          <View className="gap-4 rounded-t-3xl border-t border-border bg-card p-5 pb-8">
            <Text className="text-lg font-bold text-foreground">{t('workspace.addShortcut')}</Text>
            <View>
              <Text className="mb-2 text-sm font-semibold text-foreground">{t('workspace.shortcutModifiers')}</Text>
              <View className="flex-row gap-2">
                {(['ctrl', 'alt', 'shift'] as const).map((modifier) => (
                  <Pressable
                    key={modifier}
                    accessibilityRole="button"
                    accessibilityState={{ selected: shortcutModifiers[modifier] }}
                    onPress={() => setShortcutModifiers((current) => ({ ...current, [modifier]: !current[modifier] }))}
                    className={`rounded-lg border px-3 py-2 ${shortcutModifiers[modifier] ? 'border-primary bg-primary/10' : 'border-border bg-background'}`}
                  >
                    <Text className={`text-sm font-semibold ${shortcutModifiers[modifier] ? 'text-primary' : 'text-foreground'}`}>{modifier.toUpperCase()}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View>
              <Text className="mb-2 text-sm font-semibold text-foreground">{t('workspace.shortcutKey')}</Text>
              <TextInput
                value={shortcutKey}
                onChangeText={(value) => setShortcutKey(Array.from(value).slice(-1).join(''))}
                maxLength={4}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                placeholder="d"
                className="rounded-md border border-input bg-background px-3 py-3 text-base text-foreground"
              />
            </View>
            <View>
              <Text className="mb-2 text-sm font-semibold text-foreground">{t('workspace.shortcutLabel')}</Text>
              <TextInput
                value={shortcutLabel}
                onChangeText={setShortcutLabel}
                autoCapitalize="sentences"
                autoCorrect={false}
                maxLength={18}
                placeholder={shortcutKey ? shortcutDisplayLabel(shortcutKey, shortcutModifiers) : 'Ctrl+D'}
                className="rounded-md border border-input bg-background px-3 py-3 text-base text-foreground"
              />
            </View>
            <View className="flex-row gap-3">
              <Pressable onPress={() => setShortcutModalVisible(false)} className="min-h-11 flex-1 items-center justify-center rounded-md border border-border px-4">
                <Text className="font-semibold text-foreground">{t('workspace.shortcutCancel')}</Text>
              </Pressable>
              <Pressable onPress={saveCustomShortcut} disabled={!makeShortcutSequence(shortcutKey, shortcutModifiers)} className="min-h-11 flex-1 items-center justify-center rounded-md bg-primary px-4 disabled:opacity-50">
                <Text className="font-semibold text-primary-foreground">{t('workspace.shortcutAdd')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
