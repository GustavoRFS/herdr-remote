import type { HerdrPane, HerdrPaneLayout, HerdrPlugin, HerdrTab, HerdrWorkspace, HerdrWorkspaceWorktreeInfo } from './types';

type JsonRecord = Record<string, unknown>;

export function parseJsonOutput<T>(text: string): T {
  const clean = text.replace(/^\uFEFF/, '').trim();
  try {
    return JSON.parse(clean) as T;
  } catch {
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(clean.slice(start, end + 1)) as T;
    throw new Error('Herdr returned a response that is not valid JSON');
  }
}

function unwrap(value: unknown): unknown {
  let current = value;
  for (let depth = 0; depth < 4 && current && typeof current === 'object' && !Array.isArray(current); depth += 1) {
    const record = current as JsonRecord;
    if ('result' in record) current = record.result;
    else if ('data' in record) current = record.data;
    else break;
  }
  return current;
}

function findArray(value: unknown, keys: string[]): unknown[] {
  const data = unwrap(value);
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  const record = data as JsonRecord;
  for (const key of keys) if (Array.isArray(record[key])) return record[key] as unknown[];
  return [];
}

function requiredString(record: JsonRecord, key: string): string {
  const value = record[key];
  if (typeof value !== 'string' || value.length === 0) throw new Error(`Herdr response is missing ${key}`);
  return value;
}

function status(value: unknown) {
  return value === 'blocked' || value === 'working' || value === 'done' || value === 'idle' ? value : 'unknown';
}

function parseWorkspaceWorktree(value: unknown): HerdrWorkspaceWorktreeInfo | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const worktree = value as JsonRecord;
  if (
    typeof worktree.repo_key !== 'string'
    || typeof worktree.repo_name !== 'string'
    || typeof worktree.repo_root !== 'string'
    || typeof worktree.checkout_path !== 'string'
    || typeof worktree.is_linked_worktree !== 'boolean'
  ) return undefined;
  return {
    repo_key: worktree.repo_key,
    repo_name: worktree.repo_name,
    repo_root: worktree.repo_root,
    checkout_path: worktree.checkout_path,
    is_linked_worktree: worktree.is_linked_worktree,
  };
}

export function parseVersion(text: string): { raw: string; major: number; minor: number; patch: number } {
  const match = text.match(/(?:herdr\s+)?v?(\d+)\.(\d+)\.(\d+)/i);
  if (!match) throw new Error('Could not read Herdr version from its CLI response');
  return { raw: match[0], major: Number(match[1]), minor: Number(match[2]), patch: Number(match[3]) };
}

export function assertMinimumVersion(version: ReturnType<typeof parseVersion>, minimum = { major: 0, minor: 9, patch: 5 }) {
  if (version.major < minimum.major || (version.major === minimum.major && version.minor < minimum.minor) ||
    (version.major === minimum.major && version.minor === minimum.minor && version.patch < minimum.patch)) {
    throw new Error('This computer needs Herdr 0.9.5 or newer.');
  }
}

export function parseWorkspaces(text: string): HerdrWorkspace[] {
  return findArray(parseJsonOutput(text), ['workspaces', 'items']).map((item) => {
    const value = item as JsonRecord;
    return {
      workspace_id: requiredString(value, 'workspace_id'),
      number: Number(value.number ?? 0),
      label: typeof value.label === 'string' ? value.label : requiredString(value, 'workspace_id'),
      focused: value.focused === true,
      pane_count: Number(value.pane_count ?? 0),
      tab_count: Number(value.tab_count ?? 0),
      active_tab_id: typeof value.active_tab_id === 'string' ? value.active_tab_id : '',
      agent_status: status(value.agent_status),
      worktree: parseWorkspaceWorktree(value.worktree),
    };
  });
}

export function parseTabs(text: string): HerdrTab[] {
  return findArray(parseJsonOutput(text), ['tabs', 'items']).map((item) => {
    const value = item as JsonRecord;
    return {
      tab_id: requiredString(value, 'tab_id'),
      workspace_id: requiredString(value, 'workspace_id'),
      number: Number(value.number ?? 0),
      label: typeof value.label === 'string' ? value.label : requiredString(value, 'tab_id'),
      focused: value.focused === true,
      pane_count: Number(value.pane_count ?? 0),
      agent_status: status(value.agent_status),
    };
  });
}

export function parsePanes(text: string): HerdrPane[] {
  return findArray(parseJsonOutput(text), ['panes', 'items']).map((item) => {
    const value = item as JsonRecord;
    return {
      pane_id: requiredString(value, 'pane_id'),
      workspace_id: requiredString(value, 'workspace_id'),
      tab_id: requiredString(value, 'tab_id'),
      focused: value.focused === true,
      label: typeof value.label === 'string' ? value.label : null,
      display_agent: typeof value.display_agent === 'string' ? value.display_agent : null,
      agent_status: status(value.agent_status),
    };
  });
}

export function parsePaneLayout(text: string): HerdrPaneLayout {
  const response = unwrap(parseJsonOutput<JsonRecord>(text));
  const value = response && typeof response === 'object' ? response as JsonRecord : {};
  const raw = value.layout && typeof value.layout === 'object' && !Array.isArray(value.layout)
    ? value.layout as JsonRecord
    : value;
  if (!Array.isArray(raw.panes) || !Array.isArray(raw.splits)) throw new Error('Herdr did not return a pane layout');
  return raw as unknown as HerdrPaneLayout;
}

export function parsePlugins(text: string): HerdrPlugin[] {
  const values = findArray(parseJsonOutput(text), ['plugins', 'items']);
  return values.map((item) => {
    const value = item as JsonRecord;
    const manifest = value.manifest && typeof value.manifest === 'object' ? value.manifest as JsonRecord : {};
    return {
      id: typeof value.id === 'string' ? value.id : requiredString(manifest, 'id'),
      name: typeof value.name === 'string' ? value.name : typeof manifest.name === 'string' ? manifest.name : undefined,
      version: typeof value.version === 'string' ? value.version : typeof manifest.version === 'string' ? manifest.version : undefined,
      enabled: typeof value.enabled === 'boolean' ? value.enabled : undefined,
    };
  });
}
