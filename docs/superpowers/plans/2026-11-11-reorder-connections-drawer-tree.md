# Reordenação de conexões e navegação no drawer — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Objetivo:** Reordenar conexões por arraste na tela Conexões e mostrar a hierarquia workspace → worktree no drawer, sem abas na lista de workspaces.

**Arquitetura:** Persistir ordem dos perfis e snapshots de workspace com metadados opcionais de worktree no store existente. O drawer agrupa os workspaces com `worktree.is_linked_worktree` pelo `worktree.repo_key`; abas não aparecem no drawer nem na lista da conexão.

**Stack:** Expo Router, React Native, Zustand persist, TanStack Query, React Native PanResponder, i18next.

**Especificação:** [2026-11-11-reorder-connections-drawer-tree-design.md](../specs/2026-11-11-reorder-connections-drawer-tree-design.md)

## Restrições globais

- Não alterar o protocolo remoto nem adicionar dependência só para o gesto.
- Persistir a ordem através do Zustand já usado pelas conexões.
- Não renderizar abas no drawer nem na lista de workspaces da conexão; a tela do terminal mantém a troca de abas.
- Não adicionar nem executar testes/build; revisar os tipos e fluxos estaticamente e exportar o bundle EAS solicitado.

## Foco de revisão

- Cache persistido antigo pode não conter `worktree`: tratá-lo como workspace comum até uma nova resposta da API atualizar o snapshot.
- Agrupar worktrees somente quando `is_linked_worktree` for true e houver workspace principal com o mesmo `repo_key`; worktrees sem pai presente ficam sob a conexão.
- Consulta parcial/falha de workspaces: dados já persistidos devem continuar no drawer.
- Lista vazia ou perfil removido: arraste não deve persistir índice inválido nem alterar outra conexão.
- Toque curto no cartão: continua abrindo a conexão; arraste começa no puxador após segurar.
- Workspaces no drawer: itens comuns usam ícone de workspace; worktrees ligados usam ícone de branch e maior recuo sob seu workspace principal.
- Abrir workspace: navegar para sua aba ativa; a troca de abas continua disponível na tela do terminal.

## Mapa de arquivos

- `src/state/connections.ts`: cache de workspaces por conexão e ação para mover um perfil de um índice a outro.
- `app/(drawer)/index.tsx`: gesto de arraste para reordenar conexões na tela Conexões.
- `app/(drawer)/connection/[connectionId].tsx`: cache de workspaces e metadados de worktree; abrir workspace na aba ativa, sem exibir abas nessa lista.
- `app/(drawer)/workspace/[connectionId]/[workspaceId]/[tabId].tsx`: atualizar cache de workspaces ao abrir por link direto.
- `src/features/connections/ConnectionManager.tsx`: mostrar somente conexões e workspaces filhos indentados com ícone de branch.

---

### Tarefa 1: Cache de workspaces e metadados de worktree

**Arquivos:**
- Modificar: `src/state/connections.ts`
- Modificar: `app/(drawer)/connection/[connectionId].tsx`
- Modificar: `app/(drawer)/workspace/[connectionId]/[workspaceId]/[tabId].tsx`

**Interfaces:**
- O cache por workspace mantém `id`, `label`, `tabId` (aba ativa) e o metadado opcional `worktree`; registros antigos sem esse metadado são aceitos.
- O store expõe `reorderProfiles(fromIndex: number, toIndex: number): void`; índices inválidos ou iguais não alteram o estado.
- `setWorkspaceCache` recebe snapshots de workspace e preserva entradas existentes quando a consulta ainda não tem dados.

- [x] **Etapa 1: Manter o cache de workspaces e a ação persistida de reordenação no store.** Hidratação continua compatível com registros antigos que também continham tabs.
- [x] **Etapa 2: Atualizar o cache nas telas de conexão e workspace.** O cache preserva o metadado opcional de worktree e a conexão abre a aba ativa sem mostrar chips de abas.
- [x] **Etapa 3: Revisar estaticamente os tipos e a compatibilidade do cache antigo.** Typecheck aprovado; sem testes nem build nativo.

### Tarefa 2: Reordenação na tela Conexões e navegação no drawer

**Arquivos:**
- Modificar: `app/(drawer)/index.tsx`
- Modificar: `src/features/connections/ConnectionManager.tsx`
- Consome: `reorderProfiles` e o snapshot de workspaces da Tarefa 1.

- [x] **Etapa 1: Colocar o puxador de arraste em cada cartão da tela Conexões.** O gesto começa após segurar e mover o puxador; medir linhas para calcular destino, impedir scroll durante o gesto e chamar `reorderProfiles` ao soltar. O toque normal continua abrindo a conexão.
- [x] **Etapa 2: Simplificar o drawer.** Remover arraste e abas; mostrar workspaces e aninhar apenas worktrees ligados do mesmo `repo_key`, com ícone de branch.
- [x] **Etapa 3: Revisar estaticamente arraste na tela Conexões e hierarquia do drawer sem abas.** Não executar testes nem build.
