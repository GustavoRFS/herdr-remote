import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { HerdrPaneFrame } from '@/lib/herdr/types';
import type { TerminalColorSet } from './terminalColors';
import { parseWebViewMessage } from './inputProtocol';
import { buildXtermHtml, frameInjection, terminalFrameInjection } from './xtermHtml';
import type { TerminalFrameStream } from './useTerminalControl';
import type { TerminalControlFrame } from '@/lib/ssh/SshClient';

export function XtermPane({ frame, fontSize = 14, colors, disableStdin, onInput, onFocus, stream, streaming, onReady, onResize }: {
  frame: HerdrPaneFrame;
  fontSize?: number;
  colors: TerminalColorSet;
  disableStdin?: boolean;
  onInput: (data: string) => void;
  onFocus: () => void;
  stream: TerminalFrameStream;
  streaming: boolean;
  onReady: (columns: number, rows: number) => void;
  onResize: (columns: number, rows: number) => void;
}) {
  const webView = useRef<WebView>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const initialSize = useRef({ columns: frame.columns, rows: frame.rows }).current;
  const queuedFrames = useRef<TerminalControlFrame[]>([]);
  const receivedStreamFrame = useRef(false);
  const webViewKey = `${fontSize}:${colors.background}:${colors.foreground}:${disableStdin ? 'readonly' : 'input'}`;
  const html = useMemo(() => buildXtermHtml({
    columns: initialSize.columns,
    rows: initialSize.rows,
    fontSize,
    disableStdin,
    theme: colors.xterm,
  }), [colors, disableStdin, fontSize, initialSize]);

  useEffect(() => {
    receivedStreamFrame.current = false;
    queuedFrames.current = [];
  }, [webViewKey]);

  useEffect(() => {
    if (!streaming) receivedStreamFrame.current = false;
  }, [streaming]);

  useEffect(() => {
    if (loadedKey !== webViewKey || streaming || receivedStreamFrame.current) return;
    webView.current?.injectJavaScript(frameInjection(frame.text));
  }, [frame.text, loadedKey, streaming, webViewKey]);

  useEffect(() => {
    if (loadedKey !== webViewKey) return;
    const frames = queuedFrames.current.splice(0);
    frames.forEach((terminalFrame) => webView.current?.injectJavaScript(terminalFrameInjection(terminalFrame)));
  }, [loadedKey, webViewKey]);

  useEffect(() => stream.subscribe((terminalFrame) => {
    receivedStreamFrame.current = true;
    if (loadedKey === webViewKey) {
      webView.current?.injectJavaScript(terminalFrameInjection(terminalFrame));
      return;
    }
    if (terminalFrame.full) queuedFrames.current = [terminalFrame];
    else if (queuedFrames.current.length < 500) queuedFrames.current.push(terminalFrame);
  }), [loadedKey, stream, webViewKey]);

  function onMessage(event: WebViewMessageEvent) {
    const data = parseWebViewMessage(event.nativeEvent.data);
    if (data?.type === 'input') onInput(data.data);
    else if (data?.type === 'focus') onFocus();
    else if (data?.type === 'ready') onReady(data.columns, data.rows);
    else if (data?.type === 'resize') onResize(data.columns, data.rows);
  }

  return (
    <View className="min-h-0 flex-1 overflow-hidden">
      <WebView
        ref={webView}
        key={webViewKey}
        source={{ html }}
        originWhitelist={['about:blank']}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        allowFileAccessFromFileURLs={false}
        allowUniversalAccessFromFileURLs={false}
        mixedContentMode="never"
        setSupportMultipleWindows={false}
        onMessage={onMessage}
        onLoadStart={() => setLoadedKey('')}
        onLoadEnd={() => setLoadedKey(webViewKey)}
        onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'}
        style={{ flex: 1, minHeight: 0, width: '100%', backgroundColor: colors.background }}
      />
    </View>
  );
}
