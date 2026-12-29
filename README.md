# Conversor IBPT

Lê as tabelas do IBPT (uma por estado), permite alterar valores em massa e exporta CSV. Substitui a carga em banco de
teste e a exportação pelo pgAdmin.

Tudo roda no navegador, em um Web Worker. Não há backend, e nenhum arquivo sai da máquina do usuário.

## Instalação

Requer Node 22.18 ou mais novo e pnpm 10.

```bash
pnpm install
pnpm dev
```

O SheetJS é instalado do endereço oficial `cdn.sheetjs.com`, que precisa estar liberado na rede.

| Comando         | O que faz                                                |
| --------------- | -------------------------------------------------------- |
| `pnpm dev`      | Servidor de desenvolvimento                              |
| `pnpm build`    | Checa os tipos e gera o site estático em `apps/web/dist` |
| `pnpm test`     | Testes do core                                           |
| `pnpm test:e2e` | Fluxo completo no navegador, sobre o build               |
| `pnpm lint`     | ESLint e Prettier                                        |
| `pnpm bench`    | Mede o desempenho com 27 arquivos de 15 mil linhas       |

O teste no navegador usa o Chromium do Playwright: `pnpm --filter @ibpt/web exec playwright install chromium`. Para usar
um já instalado, defina `CHROMIUM_PATH`.

## Uso

1. **Importar:** solte a pasta baixada do IBPT. São usados os `TabelaIBPTax*.csv`; os `CartazIBPTax*.xlsx` e os PDFs
   aparecem como ignorados. Confira a UF de cada arquivo.
2. **Revisar:** veja erros e avisos. Arquivos com erro não são exportados.
3. **Alterar:** informe a nova vigência final, confira a prévia e aplique. Em "Alterar outra coluna ou usar filtros" dá
   para mudar qualquer coluna por UF, tipo ou valor atual. As alterações ficam em uma lista, e cada uma pode ser removida.
4. **Exportar:** um CSV por UF, em ZIP, ou um CSV único. O relatório registra origem, regras e linhas afetadas.

Fechar ou recarregar a página descarta o lote.

## Publicação

Copie `apps/web/dist` para qualquer servidor de arquivos estáticos (IIS, Nginx, Apache). Os caminhos são relativos, então
funciona em subpasta. Abrir o `index.html` direto do disco não funciona, porque o navegador bloqueia o worker.

## Formato de saída

Fica em um único arquivo: [`packages/core/src/export/profile.ts`](packages/core/src/export/profile.ts). Ele define
colunas, ordem, nomes, separador, aspas, encoding, BOM, quebra de linha, datas, decimais e o texto para valores vazios.

Para conferir com um CSV real do pgAdmin, coloque as tabelas em `samples/input/` e o CSV em `samples/expected/`, e rode
`pnpm test`. O teste compara pela chave UF + código + EX + tipo e aponta a linha e a coluna das primeiras diferenças.
A pasta `samples/` não é versionada.

O formato `.erp` ainda não existe. A serialização (`export/`) não conhece a leitura nem as regras, então ele entra como
mais um serializador.

## Estrutura

- `packages/core`: TypeScript puro, com toda a regra de negócio (`parse`, `normalize`, `validate`, `edit`, `export`). A
  classe `Batch` reúne as etapas e guarda os dados.
- `apps/web`: interface Vue. O worker mantém o `Batch`, e a tela recebe só resumos e páginas de linhas.

## Suposições a confirmar

| Suposição                                                                                        | O que confirma           |
| ------------------------------------------------------------------------------------------------ | ------------------------ |
| Todo o perfil de saída: colunas, ordem, nomes, vírgula, aspas em textos, UTF-8, `AAAA-MM-DD`     | CSV real do pgAdmin      |
| O CSV não tem colunas próprias do banco, como `id` ou data de inclusão                           | DDL da tabela e o SELECT |
| Vigência vencida só gera aviso; o importador do ERP recebido como referência ignora essas linhas | Regra de negócio         |
| `ex` faz parte da chave; o importador do ERP não o considera                                     | Regra de negócio         |

Decisões que diferem da [especificação](docs/especificacao.md), tomadas a partir das
[amostras](docs/analise-amostras.md):

- NCM `0` é restaurado para `00000000`, LC 116 de 3 dígitos para 4 e EX de 1 dígito para 2, sempre com aviso.
- Datas sem zero à esquerda, como `1/7/2026`, são erro: podem ser 1º de julho ou 7 de janeiro.

## Desempenho

Medido em um contêiner Linux com 4 núcleos. Em um notebook, confirme com `pnpm bench`.

| Etapa                                                                     | Tempo  |
| ------------------------------------------------------------------------- | ------ |
| Importar a pasta oficial 26.2.D no Chromium (60 arquivos, 328 mil linhas) | 4,0 s  |
| Alterar a vigência de todas as linhas e revalidar, no Chromium            | 0,25 s |
| Exportar o ZIP dos 27 estados, no Chromium                                | 1,8 s  |
| Lote sintético de 405 mil linhas em Node, da leitura à exportação         | 3,4 s  |
