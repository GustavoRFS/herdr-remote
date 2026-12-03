import type { DevicePushRegistration } from './types';

export interface PushProvider {
  register(): Promise<DevicePushRegistration>;
  unregister(): Promise<void>;
}
