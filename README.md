# Conversor IBPT

Lê as tabelas do IBPT (uma por estado), permite alterar valores em massa e gera o arquivo `lista.insert.ibpt_*.erp`,
importado pelo ERP. Substitui a carga em banco de teste, o SELECT no pgAdmin e os replaces no Notepad++.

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
4. **Exportar:** baixe o arquivo do ERP, direto ou em ZIP. O nome padrão é o que o ERP reconhece, mas nome e extensão
   podem ser trocados. A tela mostra os parâmetros da rotina de inicialização, já com a vigência alterada, e o relatório
   registra origem, regras e linhas afetadas.

Fechar ou recarregar a página descarta o lote.

## Publicação

Copie `apps/web/dist` para qualquer servidor de arquivos estáticos (IIS, Nginx, Apache). Os caminhos são relativos, então
funciona em subpasta. Abrir o `index.html` direto do disco não funciona, porque o navegador bloqueia o worker.

## Formato de saída

Um `INSERT` em `estClassificacaoFiscalIBPT` por linha, com valores entre aspas simples, sem cabeçalho, em um único arquivo
com todas as UFs. Tabela, colunas, códigos de `e146Tipo` e nome do arquivo ficam em
[`packages/core/src/export/profile.ts`](packages/core/src/export/profile.ts).

- **EX:** a tabela do ERP não tem essa coluna. Cada código guarda só a última linha, como na carga atual.
- **Serviços (LC 116):** na carga atual entram com o tipo de NBS.
- **Espaços e casas decimais:** o arquivo antigo trazia `'30042063  '` e `'13.4500'`, por vir de colunas `char(10)` e com
  4 casas. Aqui saem `'30042063'` e `'13.45'`, que gravam o mesmo valor.

Para conferir com um arquivo real, coloque as tabelas em `samples/input/` e o `.erp` da mesma versão em
`samples/expected/`, e rode `pnpm test`. A pasta `samples/` não é versionada.

## Estrutura

- `packages/core`: TypeScript puro, com toda a regra de negócio (`parse`, `normalize`, `validate`, `edit`, `export`). A
  classe `Batch` reúne as etapas e guarda os dados.
- `apps/web`: interface Vue. O worker mantém o `Batch`, e a tela recebe só resumos e páginas de linhas.

## Pendências

- **Valor de `e146Tipo` para NBS:** só o de NCM (`N`) foi visto em um arquivo real. Até definir em `profile.ts`, NBS e
  serviços ficam fora do arquivo, com aviso na tela.
- **Alíquota dos NCMs com EX:** repetir a carga atual faz 346 NCMs por UF (versão 26.2.D) saírem com a alíquota do último
  EX, e não com a do código base.
- **NCM `00000000`:** já vem nos 27 arquivos da 26.2.D. A rotina que o cria após a importação pode encontrá-lo gravado.
- **Importação no ERP:** o arquivo foi executado em PostgreSQL, mas não pela `erpArquivoSqlIBPTImportar_novo`.

Decisões que diferem da [especificação](docs/especificacao.md), tomadas a partir das
[amostras](docs/analise-amostras.md):

- NCM `0` é restaurado para `00000000`, LC 116 de 3 dígitos para 4 e EX de 1 dígito para 2, sempre com aviso.
- Datas sem zero à esquerda, como `1/7/2026`, são erro: podem ser 1º de julho ou 7 de janeiro.

## Desempenho

Medido em um contêiner Linux com 4 núcleos. Em um notebook, confirme com `pnpm bench`.

| Etapa                                                                     | Tempo  |
| ------------------------------------------------------------------------- | ------ |
| Importar a pasta oficial 26.2.D no Chromium (60 arquivos, 328 mil linhas) | 4,0 s  |
| Alterar a vigência de todas as linhas e revalidar, no Chromium            | 0,35 s |
| Gerar e baixar o arquivo do ERP (109 MB), no Chromium                     | 1,1 s  |
| Lote sintético de 405 mil linhas em Node, da leitura à exportação         | 5,9 s  |
