export type HostPlatform = 'auto' | 'unix' | 'windows';
export type SshAuthMode = 'password' | 'privateKey';

export type ConnectionProfile = {
  id: string;
  name: string;
  host: string;
  port: number;
  username: string;
  platform: HostPlatform;
  authMode: SshAuthMode;
  createdAt: number;
  lastConnectedAt?: number;
  notificationPluginPath?: string;
};

export type ConnectionCredential = {
  password?: string;
  privateKey?: string;
  passphrase?: string;
};
