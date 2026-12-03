export type HerdrAgentStatus = 'blocked' | 'working' | 'done' | 'idle' | 'unknown';

export type HerdrWorkspaceWorktreeInfo = {
  repo_key: string;
  repo_name: string;
  repo_root: string;
  checkout_path: string;
  is_linked_worktree: boolean;
};

export type HerdrWorkspace = {
  workspace_id: string;
  number: number;
  label: string;
  focused: boolean;
  pane_count: number;
  tab_count: number;
  active_tab_id: string;
  agent_status: HerdrAgentStatus;
  worktree?: HerdrWorkspaceWorktreeInfo | null;
};

export type HerdrTab = {
  tab_id: string;
  workspace_id: string;
  number: number;
  label: string;
  focused: boolean;
  pane_count: number;
  agent_status: HerdrAgentStatus;
};

export type HerdrPane = {
  pane_id: string;
  workspace_id: string;
  tab_id: string;
  focused: boolean;
  label?: string | null;
  display_agent?: string | null;
  agent_status: HerdrAgentStatus;
};

export type HerdrPaneFrame = { text: string; columns: number; rows: number };

export type HerdrPaneLayout = {
  workspace_id: string;
  tab_id: string;
  zoomed: boolean;
  focused_pane_id: string;
  panes: { pane_id: string; focused: boolean; rect: { x: number; y: number; width: number; height: number } }[];
  splits: { id: string; direction: 'right' | 'down'; ratio: number; rect: { x: number; y: number; width: number; height: number } }[];
};

export type HerdrPlugin = { id: string; name?: string; version?: string; enabled?: boolean };
