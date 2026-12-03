import { fromByteArray } from 'base64-js';

export type RemotePlatform = 'unix' | 'windows';
export type HerdrCommand =
  | { kind: 'version' }
  | { kind: 'plugins-list' }
  | { kind: 'workspaces-list' }
  | { kind: 'tabs-list'; workspaceId: string }
  | { kind: 'panes-list'; workspaceId: string }
  | { kind: 'layout-get'; paneId: string }
  | { kind: 'pane-read'; paneId: string; lines?: number }
  | { kind: 'pane-read-frame'; paneId: string }
  | { kind: 'agent-prompt'; paneId: string; text: string }
  | { kind: 'pane-send-text'; paneId: string; text: string }
  | { kind: 'pane-send-keys'; paneId: string; keys: string[] }
  | { kind: 'plugin-link'; path: string }
  | { kind: 'plugin-config-dir' };

export type HostOperation = 'node-version' | 'generate-vapid-key';
export type PluginRegistrationAction = 'register' | 'unregister';

const resourceIdPattern = /^[a-zA-Z0-9._:-]{1,160}$/;
const validKeys = new Set(['enter', 'tab', 'esc', 'backspace', 'left', 'right', 'up', 'down', 'ctrl+c', 'ctrl+d', 'ctrl+z', 'ctrl+a', 'ctrl+e', 'ctrl+w', 'shift+tab', 'home', 'end', 'delete', 'pageup', 'pagedown']);

function validateResourceId(value: string) {
  if (!resourceIdPattern.test(value)) throw new Error('Invalid Herdr resource id');
  return value;
}

export function herdrArgs(command: HerdrCommand): string[] {
  switch (command.kind) {
    case 'version': return ['--version'];
    case 'plugins-list': return ['plugin', 'list', '--json'];
    case 'workspaces-list': return ['workspace', 'list'];
    case 'tabs-list': return ['tab', 'list', '--workspace', validateResourceId(command.workspaceId)];
    case 'panes-list': return ['pane', 'list', '--workspace', validateResourceId(command.workspaceId)];
    case 'layout-get': return ['pane', 'layout', '--pane', validateResourceId(command.paneId)];
    case 'pane-read': {
      const lines = command.lines ?? 100;
      if (!Number.isInteger(lines) || lines < 1 || lines > 500) throw new Error('Invalid pane read line count');
      return ['pane', 'read', validateResourceId(command.paneId), '--source', 'recent', '--lines', String(lines)];
    }
    case 'pane-read-frame': return ['pane', 'read', validateResourceId(command.paneId), '--source', 'visible', '--format', 'ansi'];
    case 'agent-prompt':
      if (command.text.length === 0 || command.text.length > 16_000) throw new Error('Agent prompt must contain 1 to 16000 characters');
      return ['agent', 'prompt', validateResourceId(command.paneId), command.text];
    case 'pane-send-text':
      if (command.text.length > 8_000) throw new Error('Terminal text exceeds 8000 characters');
      return ['pane', 'send-text', validateResourceId(command.paneId), command.text];
    case 'pane-send-keys':
      if (command.keys.length === 0 || command.keys.length > 8 || command.keys.some((key) => !validKeys.has(key))) throw new Error('Unsupported terminal key sequence');
      return ['pane', 'send-keys', validateResourceId(command.paneId), ...command.keys];
    case 'plugin-link':
      if (command.path.length > 512 || !/^(?:[A-Za-z]:\\|\/)[\w .:\\/-]+$/.test(command.path)) throw new Error('Invalid local plugin path');
      return ['plugin', 'link', command.path];
    case 'plugin-config-dir': return ['plugin', 'config-dir', 'dev.herdr.remote-notify'];
  }
}

export function buildHostOperation(operation: HostOperation, platform: RemotePlatform): string {
  if (operation === 'node-version') {
    return platform === 'windows'
      ? `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64('& node.exe --version; exit $LASTEXITCODE')}`
      : 'node --version';
  }

  const source = "const c=require('node:crypto');const p=c.generateKeyPairSync('ec',{namedCurve:'prime256v1',privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});const j=c.createPublicKey(p.publicKey).export({format:'jwk'});const k=Buffer.concat([Buffer.from([4]),Buffer.from(j.x,'base64url'),Buffer.from(j.y,'base64url')]);process.stdout.write(JSON.stringify({privateKey:p.privateKey,publicKey:k.toString('base64url')}));";
  if (platform === 'unix') return `node -e ${quotePosix(source)}`;
  const encodedSource = utf8Base64(source);
  const script = `$source = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encodedSource}')); & node.exe -e $source; exit $LASTEXITCODE`;
  return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
}

export function buildFileWriterCommand(platform: RemotePlatform): string {
  if (platform === 'windows') {
    const script = [
      '$inputText = [Console]::In.ReadToEnd()',
      '$data = ConvertFrom-Json -InputObject $inputText',
      'if (-not $data.destination -or $data.version -notmatch "^[A-Za-z0-9._-]{1,48}$") { throw "Invalid destination" }',
      '$homePath = [IO.Path]::GetFullPath($env:USERPROFILE)',
      '$target = if ([IO.Path]::IsPathRooted($data.destination)) { [IO.Path]::GetFullPath($data.destination) } else { [IO.Path]::GetFullPath((Join-Path $homePath $data.destination)) }',
      'if (-not $target.StartsWith($homePath + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw "Destination must stay under the user home directory" }',
      'foreach ($item in $data.files.PSObject.Properties) { if ($item.Name -notmatch "^[A-Za-z0-9._-]{1,80}$") { throw "Invalid file name" } }',
      '$hashes = @{}',
      'if ($data.directory) {',
      '$parent = Split-Path -Parent $target; New-Item -ItemType Directory -Force -Path $parent | Out-Null',
      '$stage = $target + ".stage-" + $data.version; if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }',
      'New-Item -ItemType Directory -Path $stage | Out-Null',
      'foreach ($item in $data.files.PSObject.Properties) { $bytes = [Convert]::FromBase64String([string]$item.Value); [IO.File]::WriteAllBytes((Join-Path $stage $item.Name), $bytes); $sha = [Security.Cryptography.SHA256]::Create(); $hashes[$item.Name] = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace("-", "").ToLowerInvariant(); $sha.Dispose() }',
      'if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }; Move-Item -LiteralPath $stage -Destination $target',
      '} else {',
      'New-Item -ItemType Directory -Force -Path $target | Out-Null',
      'foreach ($item in $data.files.PSObject.Properties) { $bytes = [Convert]::FromBase64String([string]$item.Value); $destinationFile = Join-Path $target $item.Name; $temp = $destinationFile + ".tmp-" + $data.version; [IO.File]::WriteAllBytes($temp, $bytes); Move-Item -LiteralPath $temp -Destination $destinationFile -Force; $sha = [Security.Cryptography.SHA256]::Create(); $hashes[$item.Name] = ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace("-", "").ToLowerInvariant(); $sha.Dispose() }',
      '}',
      'Write-Output ((@{ path = $target; sha256 = $hashes } | ConvertTo-Json -Compress))',
    ].join('; ');
    return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
  }

  const source = [
    "const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');",
    "let input='';process.stdin.setEncoding('utf8');process.stdin.on('data',c=>input+=c);process.stdin.on('end',()=>{try{",
    "const d=JSON.parse(input);if(!/^[A-Za-z0-9._-]{1,48}$/.test(d.version)||!d.destination||!d.files)throw Error('invalid payload');",
    "const home=path.resolve(os.homedir()),target=path.resolve(path.isAbsolute(d.destination)?d.destination:path.join(home,d.destination)),rel=path.relative(home,target);if(!rel||rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error('destination outside home');",
    "for(const n of Object.keys(d.files))if(!/^[A-Za-z0-9._-]{1,80}$/.test(n))throw Error('invalid file name');",
    "const hashes={};if(d.directory){const parent=path.dirname(target),stage=target+'.stage-'+d.version;fs.mkdirSync(parent,{recursive:true,mode:0o700});fs.rmSync(stage,{recursive:true,force:true});fs.mkdirSync(stage,{mode:0o700});for(const [n,v] of Object.entries(d.files)){const b=Buffer.from(v,'base64');fs.writeFileSync(path.join(stage,n),b,{mode:0o600});hashes[n]=crypto.createHash('sha256').update(b).digest('hex');}fs.rmSync(target,{recursive:true,force:true});fs.renameSync(stage,target);}else{fs.mkdirSync(target,{recursive:true,mode:0o700});for(const [n,v] of Object.entries(d.files)){const b=Buffer.from(v,'base64'),dest=path.join(target,n),temp=dest+'.tmp-'+d.version;fs.writeFileSync(temp,b,{mode:0o600});fs.renameSync(temp,dest);hashes[n]=crypto.createHash('sha256').update(b).digest('hex');}}",
    "process.stdout.write(JSON.stringify({path:target,sha256:hashes}));}catch(e){process.stderr.write('file transfer failed');process.exitCode=1;}});",
  ].join('');
  return `node -e ${quotePosix(source)}`;
}

export function buildPluginRegistrationCommand(pluginPath: string, configDirectory: string, action: PluginRegistrationAction, platform: RemotePlatform) {
  if (platform === 'windows') {
    if (!/^[A-Za-z]:\\.+\\HerdrRemote\\plugins\\[A-Za-z0-9._-]+\\index\.js$/i.test(pluginPath)) throw new Error('Invalid Herdr notification plugin path');
    if (!/^[A-Za-z]:\\.+/.test(configDirectory)) throw new Error('Invalid Herdr plugin configuration directory');
    const psQuote = (value: string) => `'${value.replace(/'/g, "''")}'`;
    const script = `$env:HERDR_PLUGIN_CONFIG_DIR = ${psQuote(configDirectory)}; & node.exe ${psQuote(pluginPath)} ${action}; if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }`;
    return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
  }
  if (!/^\/.+\/\.local\/share\/herdr-remote\/plugins\/[A-Za-z0-9._-]+\/index\.js$/.test(pluginPath)) throw new Error('Invalid Herdr notification plugin path');
  if (!configDirectory.startsWith('/')) throw new Error('Invalid Herdr plugin configuration directory');
  return `HERDR_PLUGIN_CONFIG_DIR=${quotePosix(configDirectory)} node ${quotePosix(pluginPath)} ${action}`;
}

function utf8Base64(value: string) {
  return fromByteArray(new TextEncoder().encode(value));
}

function utf16leBase64(value: string) {
  const bytes = new Uint8Array(value.length * 2);
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    bytes[index * 2] = code & 0xff;
    bytes[index * 2 + 1] = code >> 8;
  }
  return fromByteArray(bytes);
}

export function quotePosix(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function buildHerdrCommand(command: HerdrCommand, platform: RemotePlatform): string {
  const args = herdrArgs(command);
  if (platform === 'unix') return `herdr ${args.map(quotePosix).join(' ')}`;
  const payload = utf8Base64(JSON.stringify(args));
  const script = [
    `$args = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payload}')) | ConvertFrom-Json`,
    '& herdr @args',
    'if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }',
    'if (-not $?) { exit 1 }',
  ].join('; ');
  return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
}

export function buildTerminalControlCommand(target: string, columns: number, rows: number, platform: RemotePlatform): string {
  const safeTarget = validateResourceId(target);
  if (!Number.isInteger(columns) || columns < 1 || columns > 1000) throw new Error('Invalid terminal width');
  if (!Number.isInteger(rows) || rows < 1 || rows > 500) throw new Error('Invalid terminal height');
  const args = ['terminal', 'session', 'control', safeTarget, '--cols', String(columns), '--rows', String(rows)];
  if (platform === 'unix') return `herdr ${args.map(quotePosix).join(' ')}`;
  const payload = utf8Base64(JSON.stringify(args));
  const script = [
    `$args = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payload}')) | ConvertFrom-Json`,
    '& herdr @args',
    'if ($null -ne $LASTEXITCODE) { exit $LASTEXITCODE }',
    'if (-not $?) { exit 1 }',
  ].join('; ');
  return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
}

export function buildPlatformProbe(): string {
  const script = 'Write-Output HERDR_REMOTE_WINDOWS';
  return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
}

export function buildAtomicFileWrite(files: Record<string, string>, version: string, platform: RemotePlatform): string {
  if (!/^[a-zA-Z0-9._-]{1,48}$/.test(version)) throw new Error('Invalid plugin version');
  const names = Object.keys(files);
  if (names.length === 0 || names.some((name) => !/^[a-zA-Z0-9._-]{1,80}$/.test(name))) throw new Error('Invalid plugin file list');
  const encodedFiles = Object.fromEntries(names.map((name) => [name, utf8Base64(files[name])]));
  const payload = utf8Base64(JSON.stringify(encodedFiles));
  if (payload.length > 350_000) throw new Error('Plugin bundle is larger than the supported upload size');

  if (platform === 'windows') {
    const script = [
      `$payload = '${payload}'`,
      '$files = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($payload)) | ConvertFrom-Json',
      "$root = Join-Path $env:LOCALAPPDATA 'HerdrRemote\\plugins'",
      `$stage = Join-Path $root '.${version}.stage'`,
      `$target = Join-Path $root '${version}'`,
      'New-Item -ItemType Directory -Force -Path $root | Out-Null',
      'if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }',
      'New-Item -ItemType Directory -Path $stage | Out-Null',
      'foreach ($item in $files.PSObject.Properties) { [IO.File]::WriteAllBytes((Join-Path $stage $item.Name), [Convert]::FromBase64String([string]$item.Value)) }',
      'if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Recurse -Force }',
      'Move-Item -LiteralPath $stage -Destination $target',
      'Write-Output $target',
    ].join('; ');
    return `powershell.exe -NoLogo -NoProfile -NonInteractive -EncodedCommand ${utf16leBase64(script)}`;
  }

  const stage = `"$HOME/.local/share/herdr-remote/plugins/.${version}.stage"`;
  const target = `"$HOME/.local/share/herdr-remote/plugins/${version}"`;
  return [
    'set -eu',
    `payload=${quotePosix(payload)}`,
    `stage=${stage}`,
    `target=${target}`,
    'mkdir -p "$HOME/.local/share/herdr-remote/plugins"',
    'rm -rf "$stage"',
    'mkdir -m 700 "$stage"',
    'printf %s "$payload" | (base64 -d 2>/dev/null || base64 -D) > "$stage/files.json.b64"',
    'node -e "const fs=require(\'fs\');const p=JSON.parse(Buffer.from(fs.readFileSync(process.argv[1],\'utf8\'),\'base64\').toString(\'utf8\'));for(const [n,v] of Object.entries(p)){if(!/^[a-zA-Z0-9._-]{1,80}$/.test(n))process.exit(2);fs.writeFileSync(process.argv[2]+\'/\'+n,Buffer.from(v,\'base64\'),{mode:0o600})}" "$stage/files.json.b64" "$stage"',
    'rm "$stage/files.json.b64"',
    'rm -rf "$target"',
    'mv "$stage" "$target"',
    'printf %s "$target"',
  ].join(' && ');
}
