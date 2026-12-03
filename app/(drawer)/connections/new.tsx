import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { ChoiceCard } from '@/components/ui/choice-card';
import { Input } from '@/components/ui/input';
import { useConnectionsStore } from '@/state/connections';
import type { ConnectionProfile, HostPlatform, SshAuthMode } from '@/features/connections/types';

export default function NewConnectionScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useConnectionsStore((state) => state.upsert);
  const [name, setName] = useState('');
  const [host, setHost] = useState('');
  const [port, setPort] = useState('22');
  const [username, setUsername] = useState('');
  const [platform, setPlatform] = useState<HostPlatform>('auto');
  const [authMode, setAuthMode] = useState<SshAuthMode>('privateKey');
  const [secret, setSecret] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  async function onSave() {
    const portNumber = Number.parseInt(port, 10);
    if (!name.trim() || !host.trim() || !username.trim() || !secret.trim() || !Number.isInteger(portNumber) || portNumber < 1 || portNumber > 65535) {
      Alert.alert(t('connections.newTitle'), t('connections.invalid'));
      return;
    }
    const id = Crypto.randomUUID();
    const profile: ConnectionProfile = {
      id,
      name: name.trim(),
      host: host.trim(),
      port: portNumber,
      username: username.trim(),
      platform,
      authMode,
      createdAt: Date.now(),
    };
    setSaving(true);
    try {
      await save(profile, authMode === 'password' ? { password: secret } : { privateKey: secret, passphrase: passphrase || undefined });
      router.replace({ pathname: '/(drawer)/connection/[connectionId]', params: { connectionId: id } });
    } catch {
      Alert.alert(t('common.save'), t('errors.connection'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView edges={['bottom']} className="flex-1 bg-background">
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView className="flex-1" keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 p-5 pb-10">
          <Text className="text-sm leading-5 text-muted-foreground">SSH direto funciona pela rede local, por uma VPN ou Tailscale. O app não instala Herdr nem inicia agentes no celular.</Text>
          <Field label={t('connections.name')}><Input value={name} onChangeText={setName} placeholder="Meu computador" autoCapitalize="words" /></Field>
          <Field label={t('connections.host')}><Input value={host} onChangeText={setHost} placeholder="100.64.0.12 ou servidor.local" autoCapitalize="none" autoCorrect={false} keyboardType="url" /></Field>
          <View className="flex-row gap-3">
            <Field label={t('connections.port')} className="w-24"><Input value={port} onChangeText={setPort} keyboardType="number-pad" /></Field>
            <Field label={t('connections.username')} className="flex-1"><Input value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} /></Field>
          </View>
          <Field label="Sistema do computador">
            <View className="gap-2">
              {(['auto', 'unix', 'windows'] as const).map((value) => (
                <ChoiceCard key={value} title={{ auto: 'Detectar automaticamente', unix: 'Linux ou macOS', windows: 'Windows OpenSSH' }[value]} description={{ auto: 'O app identifica o shell remoto ao conectar.', unix: 'Usa comandos codificados para shell POSIX.', windows: 'Usa PowerShell codificado para o shell OpenSSH.', }[value]} selected={platform === value} onPress={() => setPlatform(value)} />
              ))}
            </View>
          </Field>
          <Field label={t('connections.auth')}>
            <View className="flex-row gap-2">
              <Button size="sm" variant={authMode === 'privateKey' ? 'primary' : 'outline'} label="Chave SSH" onPress={() => setAuthMode('privateKey')} className="flex-1" />
              <Button size="sm" variant={authMode === 'password' ? 'primary' : 'outline'} label={t('connections.password')} onPress={() => setAuthMode('password')} className="flex-1" />
            </View>
          </Field>
          <Field label={authMode === 'password' ? t('connections.password') : t('connections.privateKey')}>
            <View className="relative">
              <Input
                value={secret}
                onChangeText={setSecret}
                secureTextEntry={!visible && authMode === 'password'}
                multiline={authMode === 'privateKey'}
                textAlignVertical={authMode === 'privateKey' ? 'top' : 'center'}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={authMode === 'password' ? '••••••••' : '-----BEGIN OPENSSH PRIVATE KEY-----'}
                className={authMode === 'privateKey' ? 'min-h-36 pr-4 font-mono text-xs' : 'pr-14'}
              />
              {authMode === 'password' && <Button label="" accessibilityLabel="Mostrar senha" variant="ghost" size="icon" onPress={() => setVisible(!visible)} leading={visible ? <EyeOff size={18} color="#a6adc8" /> : <Eye size={18} color="#a6adc8" />} className="absolute right-1 top-0" />}
            </View>
          </Field>
          {authMode === 'privateKey' && <Field label={t('connections.passphrase')}><Input value={passphrase} onChangeText={setPassphrase} secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} /></Field>}
          <Button label={saving ? t('common.loading') : t('connections.saveConnect')} disabled={saving} onPress={() => void onSave()} className="mt-2" />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return <View className={className}><Text className="mb-2 text-sm font-semibold text-foreground">{label}</Text>{children}</View>;
}
