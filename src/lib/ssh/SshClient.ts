import { connect, type SshConnection, type SshHostKey, type SshShell } from '@osuki-dev/react-native-ssh';
import * as Crypto from 'expo-crypto';
import { fromByteArray, toByteArray } from 'base64-js';

import { loadCredential } from '@/features/connections/storage';
import type { ConnectionProfile } from '@/features/connections/types';
import { getTrustedHostKey, type TrustedHostKey } from './HostKeyStore';
import { buildFileWriterCommand, buildHerdrCommand, buildHostOperation, buildPlatformProbe, buildPluginRegistrationCommand, buildTerminalControlCommand, type HerdrCommand, type HostOperation, type PluginRegistrationAction, type RemotePlatform } from './commands';

export class HostKeyConfirmationRequired extends Error {
  constructor(readonly observed: TrustedHostKey, readonly previous: TrustedHostKey | null) {
    super('SSH host key needs explicit confirmation');
    this.name = 'HostKeyConfirmationRequired';
  }
}

type Session = { connection: SshConnection; platform: RemotePlatform };

export type TerminalControlFrame = { sequence: number; columns: number; rows: number; full: boolean; text: string };
export type TerminalControlSession = {
  input: (text: string) => void;
  resize: (columns: number, rows: number) => void;
  close: () => void;
};

class SshClientService {
  private readonly sessions = new Map<string, Session>();
  private readonly opening = new Map<string, Promise<Session>>();
  private readonly profiles = new Map<string, ConnectionProfile>();

  remember(profile: ConnectionProfile) {
    this.profiles.set(profile.id, profile);
  }

  async connect(profile: ConnectionProfile): Promise<Session> {
    this.remember(profile);
    const existing = this.sessions.get(profile.id);
    if (existing?.connection.isConnected) return existing;
    const ongoing = this.opening.get(profile.id);
    if (ongoing) return ongoing;

    const task = this.openSession(profile).finally(() => this.opening.delete(profile.id));
    this.opening.set(profile.id, task);
    return task;
  }

  private async openSession(profile: ConnectionProfile): Promise<Session> {
    const [credential, trusted] = await Promise.all([
      loadCredential(profile.id),
      getTrustedHostKey(profile.id),
    ]);
    if (!credential) throw new Error('Missing saved SSH credential');
    const auth = profile.authMode === 'password'
      ? { type: 'password' as const, password: credential.password ?? '' }
      : { type: 'privateKey' as const, privateKey: credential.privateKey ?? '', passphrase: credential.passphrase };
    let observed: SshHostKey | undefined;
    let failed = false;

    try {
      const connection = await connect({
        host: profile.host,
        port: profile.port,
        username: profile.username,
        auth,
        hostKeyAlgorithms: trusted ? [trusted.algorithm] : undefined,
        verifyHostKey: (key) => {
          observed = key;
          const matches = trusted?.fingerprint === key.fingerprint;
          if (!matches) failed = true;
          return matches;
        },
        onDisconnected: () => this.sessions.delete(profile.id),
      });

      let platform: RemotePlatform;
      if (profile.platform === 'windows') platform = 'windows';
      else if (profile.platform === 'unix') platform = 'unix';
      else {
        const probe = await connection.exec(buildPlatformProbe());
        platform = probe.exitCode === 0 && probe.stdout.includes('HERDR_REMOTE_WINDOWS') ? 'windows' : 'unix';
      }
      const session = { connection, platform };
      this.sessions.set(profile.id, session);
      return session;
    } catch (error) {
      if (failed && observed) throw new HostKeyConfirmationRequired(observed, trusted);
      throw error;
    }
  }

  async runHerdr(profile: ConnectionProfile, command: HerdrCommand) {
    const session = await this.connect(profile);
    const remoteCommand = buildHerdrCommand(command, session.platform);
    const result = await session.connection.exec(remoteCommand);
    if (result.exitCode !== 0) {
      const message = result.stderr.trim() || `herdr exited with status ${result.exitCode}`;
      throw new Error(message.slice(0, 600));
    }
    return result.stdout;
  }

  async openTerminalControl(
    profile: ConnectionProfile,
    target: string,
    columns: number,
    rows: number,
    onFrame: (frame: TerminalControlFrame) => void,
    onClosed: (error?: Error) => void,
  ): Promise<TerminalControlSession> {
    const session = await this.connect(profile);
    const command = buildTerminalControlCommand(target, columns, rows, session.platform);
    const decoder = new TextDecoder();
    let buffer = '';
    let stderr = '';
    let shell: SshShell | undefined;
    let closed = false;
    let reportedClosed = false;
    const reportClosed = (error?: Error) => {
      if (reportedClosed) return;
      reportedClosed = true;
      onClosed(error);
    };

    const consumeLine = (line: string) => {
      if (!line.trim()) return;
      try {
        const value = JSON.parse(line) as {
          type?: unknown;
          seq?: unknown;
          width?: unknown;
          height?: unknown;
          full?: unknown;
          bytes?: unknown;
          reason?: unknown;
        };
        if (value.type === 'terminal.frame'
          && typeof value.seq === 'number' && Number.isInteger(value.seq)
          && typeof value.width === 'number' && Number.isInteger(value.width)
          && typeof value.height === 'number' && Number.isInteger(value.height)
          && typeof value.full === 'boolean'
          && typeof value.bytes === 'string'
          && value.bytes.length <= 8_000_000) {
          onFrame({
            sequence: value.seq as number,
            columns: value.width as number,
            rows: value.height as number,
            full: value.full,
            text: new TextDecoder().decode(toByteArray(value.bytes)),
          });
        } else if (value.type === 'terminal.closed') {
          const reason = typeof value.reason === 'string' ? value.reason : '';
          if (reason) reportClosed(new Error(reason));
        }
      } catch {
        // Ignore non-protocol lines; Herdr diagnostics are reported on stderr.
      }
    };

    const handle = await session.connection.openShell({ term: '', command }, {
      onData: (chunk) => {
        buffer += decoder.decode(new Uint8Array(chunk), { stream: true });
        if (buffer.length > 8_000_000) {
          buffer = '';
          reportClosed(new Error('The remote terminal frame exceeded the supported size.'));
          return;
        }
        let newline = buffer.indexOf('\n');
        while (newline >= 0) {
          consumeLine(buffer.slice(0, newline).replace(/\r$/, ''));
          buffer = buffer.slice(newline + 1);
          newline = buffer.indexOf('\n');
        }
      },
      onStderr: (chunk) => {
        if (stderr.length < 2_000) stderr += new TextDecoder().decode(new Uint8Array(chunk));
      },
      onClosed: (exitCode) => {
        if (closed || reportedClosed) return;
        const message = stderr.trim();
        reportClosed(exitCode === 0 ? undefined : new Error(message || `Herdr terminal session exited (${exitCode ?? 'unknown'}).`));
      },
    });
    shell = handle;

    const write = (message: Record<string, unknown>) => {
      if (!closed && shell?.isOpen) shell.write(`${JSON.stringify(message)}\n`);
    };

    return {
      input: (text) => write({ type: 'terminal.input', text }),
      resize: (nextColumns, nextRows) => {
        if (Number.isInteger(nextColumns) && Number.isInteger(nextRows)
          && nextColumns >= 1 && nextColumns <= 1000 && nextRows >= 1 && nextRows <= 500) {
          write({ type: 'terminal.resize', cols: nextColumns, rows: nextRows });
        }
      },
      close: () => {
        if (closed) return;
        closed = true;
        if (shell?.isOpen) {
          shell.write('{"type":"terminal.release"}\n');
          shell.sendEof();
        }
      },
    };
  }

  async runHostOperation(profile: ConnectionProfile, operation: HostOperation) {
    const session = await this.connect(profile);
    const result = await session.connection.exec(buildHostOperation(operation, session.platform));
    if (result.exitCode !== 0) throw new Error(result.stderr.trim() || 'Remote operation failed');
    return result.stdout.trim();
  }

  async writePluginFiles(profile: ConnectionProfile, files: Record<string, string>, version: string) {
    const session = await this.connect(profile);
    const destination = session.platform === 'windows'
      ? `AppData/Local/HerdrRemote/plugins/${version}`
      : `.local/share/herdr-remote/plugins/${version}`;
    const receipt = await this.transferFiles(session.connection, buildFileWriterCommand(session.platform), {
      destination,
      version,
      directory: true,
      files: Object.fromEntries(Object.entries(files).map(([name, contents]) => [name, fromByteArray(new TextEncoder().encode(contents))])),
    });
    await this.verifyTransfer(files, receipt);
    return receipt.path;
  }

  async writePluginConfig(profile: ConnectionProfile, configDirectory: string, contents: string) {
    const session = await this.connect(profile);
    const receipt = await this.transferFiles(session.connection, buildFileWriterCommand(session.platform), {
      destination: configDirectory,
      version: `config-${Date.now()}`,
      directory: false,
      files: { 'config.json': fromByteArray(new TextEncoder().encode(contents)) },
    });
    await this.verifyTransfer({ 'config.json': contents }, receipt);
    return receipt.path;
  }

  async syncPluginRegistration(profile: ConnectionProfile, pluginPath: string, configDirectory: string, action: PluginRegistrationAction, registration: unknown) {
    const session = await this.connect(profile);
    const command = buildPluginRegistrationCommand(pluginPath, configDirectory, action, session.platform);
    const payload = JSON.stringify(registration);
    if (payload.length > 8_000) throw new Error('The push registration payload is too large');
    let stdout = '';
    let stderr = '';
    const decoder = new TextDecoder();
    const result = await new Promise<{ exitCode?: number }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Remote notification registration timed out')), 15_000);
      void session.connection.openShell({ term: '', command }, {
        onData: (chunk) => { stdout += decoder.decode(new Uint8Array(chunk), { stream: true }); },
        onStderr: (chunk) => { stderr += decoder.decode(new Uint8Array(chunk), { stream: true }); },
        onClosed: (exitCode) => { clearTimeout(timeout); resolve({ exitCode }); },
      }).then((shell) => {
        shell.write(payload);
        shell.sendEof();
      }).catch((error) => { clearTimeout(timeout); reject(error); });
    });
    if (result.exitCode !== 0 || stdout.trim() !== 'ok') {
      throw new Error(stderr.trim() || 'The remote Herdr plugin could not update this device registration');
    }
  }

  private async transferFiles(connection: SshConnection, command: string, payload: {
    destination: string; version: string; directory: boolean; files: Record<string, string>;
  }): Promise<{ path: string; sha256: Record<string, string> }> {
    if (JSON.stringify(payload).length > 350_000) throw new Error('The remote file bundle is too large');
    let stdout = '';
    let stderr = '';
    const decoder = new TextDecoder();
    const result = await new Promise<{ exitCode?: number }>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Remote file transfer timed out')), 30_000);
      void connection.openShell({ term: '', command }, {
        onData: (chunk) => { stdout += decoder.decode(new Uint8Array(chunk), { stream: true }); },
        onStderr: (chunk) => { stderr += decoder.decode(new Uint8Array(chunk), { stream: true }); },
        onClosed: (exitCode) => { clearTimeout(timeout); resolve({ exitCode }); },
      }).then((shell) => {
        shell.write(JSON.stringify(payload));
        shell.sendEof();
      }).catch((error) => { clearTimeout(timeout); reject(error); });
    });
    if (result.exitCode !== 0) throw new Error(stderr.trim() || `Remote file transfer exited with ${result.exitCode}`);
    try {
      return JSON.parse(stdout.trim()) as { path: string; sha256: Record<string, string> };
    } catch {
      throw new Error('The remote computer returned an invalid file-transfer receipt');
    }
  }

  private async verifyTransfer(files: Record<string, string>, receipt: { path: string; sha256: Record<string, string> }) {
    for (const [name, contents] of Object.entries(files)) {
      const expected = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, contents);
      if (receipt.sha256[name]?.toLowerCase() !== expected.toLowerCase()) throw new Error(`Remote file verification failed for ${name}`);
    }
  }

  async disconnect(connectionId: string) {
    const session = this.sessions.get(connectionId);
    this.sessions.delete(connectionId);
    if (session) await session.connection.disconnect();
  }

  async disconnectAll() {
    const ids = [...this.sessions.keys()];
    await Promise.all(ids.map((id) => this.disconnect(id)));
  }
}

export const sshClient = new SshClientService();
