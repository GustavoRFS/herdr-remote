# Reordenação de conexões e navegação no drawer

## Intenção
Permitir que a pessoa reordene conexões por arrastar na tela Conexões e usar o drawer para navegar pela hierarquia conexão → workspace → worktree ligado, sem listar abas.

## Objetivos e limites
- Persistir a nova ordem das conexões e reordená-las por arraste na tela Conexões.
- Mostrar workspaces sob cada conexão no drawer e worktrees ligados sob o workspace do checkout principal.
- Identificar worktrees pelo `worktree.is_linked_worktree` retornado pela API e associá-los pelo `worktree.repo_key`; nunca tratar todo workspace como worktree.
- Não listar abas no drawer nem na lista de workspaces da conexão; manter a troca de abas na tela do terminal.
- Atualizar o cache de workspaces nas telas de conexão e workspace com metadados opcionais de worktree para manter a navegação disponível offline.
- Não alterar o protocolo remoto, a organização dos panes, nem adicionar uma dependência só para o gesto.

## Abordagens consideradas
1. Reordenar no drawer. Foi descartada porque a tela Conexões é o lugar escolhido para organizar perfis.
2. Reordenar na tela Conexões e mostrar workspaces com worktrees ligados agrupados pelo metadado real da API. É a escolha adotada: a ordem fica persistida no store e o drawer continua focado em navegação.
3. Listar abas no drawer ou na lista da conexão. Foi descartada; o drawer abre a aba ativa do workspace e a troca continua no terminal.

## Decisões de implementação
- Usar o Zustand persistido para a ordem de conexões e o cache de workspaces.
- Usar os recursos de gesto já instalados para arrastar as conexões na tela Conexões, preservando o toque normal para abrir uma conexão.
- A resposta de `workspace list` contém `worktree` opcional, com `repo_key` e `is_linked_worktree`; usar esses campos para montar a hierarquia do drawer.
- No drawer, exibir conexões, workspaces e worktrees ligados como filhos do checkout principal. Worktrees sem pai presente ficam na raiz daquela conexão.
- Não renderizar abas no drawer nem na lista de workspaces; manter a troca de abas na tela do terminal.
- Preservar os rótulos existentes e usar os ícones já disponíveis para workspace e worktree.

## Restrições e verificações
- Mudança pequena, limitada ao estado de conexões, atualização do cache ao consultar dados remotos, conteúdo do drawer e traduções.
- Não adicionar ou executar testes nem build nativo; validar os tipos, exportar o bundle EAS e revisar os fluxos estaticamente.
