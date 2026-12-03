import { AppState } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { herdrClient } from '@/lib/herdr/HerdrClient';
import type { TerminalControlFrame, TerminalControlSession } from '@/lib/ssh/SshClient';

export class TerminalFrameStream {
  private readonly listeners = new Set<(frame: TerminalControlFrame) => void>();
  private backlog: TerminalControlFrame[] = [];
  private backlogSize = 0;
  private hasFullFrame = false;

  subscribe(listener: (frame: TerminalControlFrame) => void) {
    this.listeners.add(listener);
    const backlog = this.backlog;
    this.backlog = [];
    this.backlogSize = 0;
    this.hasFullFrame = false;
    backlog.forEach(listener);
    return () => { this.listeners.delete(listener); };
  }

  publish(frame: TerminalControlFrame) {
    if (this.listeners.size === 0) {
      if (frame.full) {
        this.backlog = [];
        this.backlogSize = 0;
        this.hasFullFrame = true;
      }
      if (!this.hasFullFrame) return;
      const limit = frame.full ? 8_000_000 : 4_000_000;
      if (this.backlogSize + frame.text.length <= limit) {
        this.backlog.push(frame);
        this.backlogSize += frame.text.length;
      } else {
        this.backlog = [];
        this.backlogSize = 0;
        this.hasFullFrame = false;
      }
      return;
    }
    this.listeners.forEach((listener) => listener(frame));
  }
}

export function useTerminalControl(connectionId: string, paneId: string, active: boolean) {
  const stream = useMemo(() => new TerminalFrameStream(), [connectionId, paneId]);
  const sessionRef = useRef<TerminalControlSession | null>(null);
  const openingRef = useRef(false);
  const generationRef = useRef(0);
  const activeRef = useRef(active);
  const latestSizeRef = useRef<{ columns: number; rows: number } | null>(null);
  const sessionSizeRef = useRef<{ columns: number; rows: number } | null>(null);
  const handedOffRef = useRef(false);
  const queuedInputRef = useRef('');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [handedOff, setHandedOff] = useState(false);
  activeRef.current = active;

  const close = useCallback(() => {
    generationRef.current += 1;
    openingRef.current = false;
    const session = sessionRef.current;
    sessionRef.current = null;
    sessionSizeRef.current = null;
    queuedInputRef.current = '';
    session?.close();
    setStatus('idle');
  }, []);

  const open = useCallback(async (columns: number, rows: number) => {
    if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1) return;
    latestSizeRef.current = { columns, rows };
    if (!activeRef.current || handedOffRef.current || AppState.currentState !== 'active') return;

    const existing = sessionRef.current;
    if (existing) {
      const previousSize = sessionSizeRef.current;
      if (!previousSize || previousSize.columns !== columns || previousSize.rows !== rows) {
        existing.resize(columns, rows);
        sessionSizeRef.current = { columns, rows };
      }
      return;
    }
    if (openingRef.current) return;

    openingRef.current = true;
    const generation = ++generationRef.current;
    setStatus('connecting');
    try {
      const session = await herdrClient.openTerminalControl(connectionId, paneId, columns, rows,
        (frame) => stream.publish(frame),
        (error) => {
          if (generation !== generationRef.current) return;
          sessionRef.current = null;
          sessionSizeRef.current = null;
          openingRef.current = false;
          setStatus(error ? 'error' : 'idle');
        },
      );
      if (generation !== generationRef.current || !activeRef.current || AppState.currentState !== 'active') {
        session.close();
        return;
      }
      sessionRef.current = session;
      sessionSizeRef.current = { columns, rows };
      openingRef.current = false;
      setStatus('connected');
      const pendingSize = latestSizeRef.current;
      if (pendingSize && (pendingSize.columns !== columns || pendingSize.rows !== rows)) {
        session.resize(pendingSize.columns, pendingSize.rows);
        sessionSizeRef.current = pendingSize;
      }
      if (queuedInputRef.current) {
        session.input(queuedInputRef.current);
        queuedInputRef.current = '';
      }
    } catch {
      if (generation === generationRef.current) {
        openingRef.current = false;
        setStatus('error');
      }
    }
  }, [connectionId, paneId, stream]);

  const sendInput = useCallback((text: string) => {
    if (!activeRef.current || handedOffRef.current || !text) return;
    const session = sessionRef.current;
    if (session) {
      session.input(text);
      return;
    }
    if (queuedInputRef.current.length + text.length <= 8_000) queuedInputRef.current += text;
    const size = latestSizeRef.current;
    if (size) void open(size.columns, size.rows);
  }, [open]);

  const release = useCallback(() => {
    handedOffRef.current = true;
    queuedInputRef.current = '';
    setHandedOff(true);
    close();
  }, [close]);

  const resume = useCallback(() => {
    handedOffRef.current = false;
    setHandedOff(false);
    const size = latestSizeRef.current;
    if (activeRef.current && size) void open(size.columns, size.rows);
  }, [open]);

  useEffect(() => {
    if (active && !handedOffRef.current) {
      const size = latestSizeRef.current;
      if (size) void open(size.columns, size.rows);
    } else if (!active) {
      close();
    }
  }, [active, close, open]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') close();
      else if (activeRef.current && !handedOffRef.current) {
        const size = latestSizeRef.current;
        if (size) void open(size.columns, size.rows);
      }
    });
    return () => subscription.remove();
  }, [close, open]);

  useEffect(() => close, [close]);

  return { stream, status, open, sendInput, handedOff, release, resume };
}
