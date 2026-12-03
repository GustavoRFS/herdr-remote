# Herdr Remote

Aplicativo móvel para acessar sessões do Herdr.

## Código original do Herdr

O diretório `upstream/herdr` é um submódulo que aponta para o repositório original [`herdrdev/herdr`](https://github.com/herdrdev/herdr), acompanhando a branch `master`. O GitHub Actions atualiza essa referência semanalmente e também pode ser executado manualmente em **Actions → Update Herdr upstream → Run workflow**.

A atualização do submódulo traz o código upstream para consulta e comparação; mudanças do Herdr ainda precisam ser portadas para o app separadamente.

Clone incluindo o submódulo:

```sh
git clone --recurse-submodules https://github.com/GustavoRFS/herdr-remote.git
```

Para inicializar ou atualizar o submódulo em um clone existente:

```sh
git submodule update --init --recursive
```
