import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { usePreferencesStore } from '@/state/preferences';

type NotificationData = {
  connectionId?: unknown;
  workspaceId?: unknown;
  tabId?: unknown;
  paneId?: unknown;
};

export function openNotificationDestination(data: NotificationData) {
  if (typeof data.connectionId !== 'string' || !/^[\w.-]{1,160}$/.test(data.connectionId)) return;
  const validResourceId = (value: unknown): value is string => typeof value === 'string' && /^[\w.:-]{1,160}$/.test(value);
  if (validResourceId(data.workspaceId) && validResourceId(data.tabId)) {
    router.push({
      pathname: '/(drawer)/connection/[connectionId]',
      params: {
        connectionId: data.connectionId,
        workspaceId: data.workspaceId,
        tabId: data.tabId,
        paneId: validResourceId(data.paneId) ? data.paneId : undefined,
        attempt: String(Date.now()),
      },
    });
  } else {
    router.push({ pathname: '/(drawer)/connection/[connectionId]', params: { connectionId: data.connectionId, attempt: String(Date.now()) } });
  }
}

function notificationDataFromUrl(value: string): NotificationData | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'herdr-remote:' || url.hostname !== 'notification') return null;
    return {
      connectionId: url.searchParams.get('connectionId'),
      workspaceId: url.searchParams.get('workspaceId'),
      tabId: url.searchParams.get('tabId'),
      paneId: url.searchParams.get('paneId'),
    };
  } catch {
    return null;
  }
}

export function NotificationNavigation() {
  const mode = usePreferencesStore((state) => state.notificationMode);
  const isPlayFcm = Constants.expoConfig?.extra?.appFlavor === 'play' && mode === 'fcm';

  useEffect(() => {
    const handleUrl = (url: string) => {
      const data = notificationDataFromUrl(url);
      if (data) openNotificationDestination(data);
    };
    void Linking.getInitialURL().then((url) => { if (url) handleUrl(url); });
    const subscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!isPlayFcm) return;
    let responseSubscription: { remove(): void } | undefined;
    let cancelled = false;
    void import('expo-notifications').then(async (Notifications) => {
      if (cancelled) return;
      responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
        openNotificationDestination(response.notification.request.content.data as NotificationData);
      });
      const response = await Notifications.getLastNotificationResponseAsync();
      if (response && !cancelled) openNotificationDestination(response.notification.request.content.data as NotificationData);
    });
    return () => { cancelled = true; responseSubscription?.remove(); };
  }, [isPlayFcm]);

  return null;
}
