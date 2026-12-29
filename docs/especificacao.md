# Projeto: ibpt-converter

Você é um engenheiro de software sênior. Crie um monorepo TypeScript com uma aplicação web que lê planilhas da tabela IBPT, permite alterar valores em massa e exporta CSV.

## Contexto

Hoje o processo é manual:

1. Um sistema legado lê uma pasta com os arquivos Excel do IBPT (um por estado) e insere as linhas em um banco PostgreSQL de teste.
2. Alguém roda um SELECT simples no pgAdmin e baixa o resultado em CSV.
3. O CSV recebe ajustes manuais, tem a extensão trocada para `.erp` e é importado em outro processo.

Além disso, a coluna de vigência final às vezes precisa ser alterada em todas as linhas de todos os estados, o que hoje é feito à mão.

O objetivo é substituir os passos 1 e 2, sem banco de dados, e resolver a alteração em massa. O CSV gerado deve ser equivalente ao que o pgAdmin gera hoje.

**Fora do escopo agora:** o passo 3 (formatação final e extensão `.erp`). Não implemente. Apenas mantenha a serialização separada da transformação, para que esse formato entre depois sem refatoração.

## Antes de codificar

Procure estes materiais no repositório:

- `samples/input/`: planilhas reais do IBPT
- `samples/expected/`: CSV real exportado pelo pgAdmin, de preferência gerado a partir das mesmas planilhas
- `samples/legacy/`: código do sistema que lê a pasta e insere no banco, e o DDL da tabela

Analise o que existir e me apresente, antes de implementar:

- abas, linha do cabeçalho, colunas e tipos reais de cada planilha, e as diferenças entre elas
- colunas, ordem, separador, aspas, encoding, quebra de linha, formato de data e decimal e representação de NULL do CSV esperado
- regras do legado que transformam, filtram ou preenchem dados
- colunas do CSV que não existem na planilha (por exemplo, `id` gerado por sequence, UF ou data de inclusão) e de onde vem cada valor

Se faltar algum material, diga qual e o que fica sem confirmação. Não invente regra de negócio: use o layout provisório abaixo e marque no código e no README o que é suposição.

## Stack

- pnpm workspaces, TypeScript em modo `strict`, Node LTS
- Web: Vue 3 (`<script setup>`), Vite, Pinia, Tailwind CSS
- Tabela virtualizada: TanStack Virtual
- Leitura de Excel: SheetJS, instalado pelo tarball oficial de `cdn.sheetjs.com`. Não use o pacote `xlsx` do npm, que está desatualizado e tem vulnerabilidades conhecidas
- Leitura de CSV: Papa Parse
- ZIP: fflate
- Testes: Vitest no core e Playwright para um único fluxo ponta a ponta
- ESLint e Prettier

Não crie backend, banco de dados nem autenticação. Todo o processamento ocorre no navegador, e o build é estático. Isso evita upload, simplifica a hospedagem interna e mantém os arquivos na máquina do usuário.

## Estrutura

```
ibpt-converter/
├── apps/
│   └── web/            # interface Vue e Web Worker
├── packages/
│   └── core/           # TypeScript puro, sem DOM nem Vue
│       └── src/
│           ├── parse/      # Excel/CSV -> linhas brutas
│           ├── normalize/  # linhas brutas -> modelo canônico
│           ├── validate/   # erros e avisos
│           ├── edit/       # regras de alteração em massa
│           └── export/     # modelo canônico -> CSV
├── samples/            # arquivos reais, no .gitignore
└── README.md
```

Toda regra de negócio fica em `packages/core`, testável sem navegador.

## Modelo canônico (provisório)

Baseado no layout público do IBPT. Ajuste conforme os arquivos reais.

| Campo | Observação |
|---|---|
| `uf` | da coluna, se existir, ou do nome do arquivo |
| `codigo` | sempre texto |
| `ex` | sempre texto, preservando vazio |
| `tipo` | 0 = NCM, 1 = NBS, 2 = serviço (LC 116) |
| `descricao` | texto |
| `nacionalFederal`, `importadosFederal`, `estadual`, `municipal` | decimal em texto normalizado |
| `vigenciaInicio`, `vigenciaFim` | `YYYY-MM-DD` |
| `chave`, `versao`, `fonte` | texto |

Preserve também as colunas desconhecidas e mostre-as ao usuário. Nunca as descarte em silêncio.

## Requisitos funcionais

### 1. Importação

- Aceitar vários arquivos `.xlsx`, `.xls` e `.csv`, por arrastar e soltar, seleção de arquivos ou seleção de pasta.
- Detectar a linha do cabeçalho, mesmo com linhas de título acima dela, e mapear as colunas por sinônimos, ignorando maiúsculas, acentos, espaços e pontuação.
- Se uma coluna obrigatória não for reconhecida, permitir o mapeamento manual e reaproveitá-lo nos arquivos com o mesmo cabeçalho.
- Detectar a UF pelo nome do arquivo (por exemplo, `TabelaIBPTaxRS25.2.A`) e permitir correção na tela.
- Um arquivo com falha não pode interromper os demais.
- Mostrar, por arquivo: UF, total de linhas, versão, vigências encontradas, erros e avisos.

### 2. Normalização

- **Códigos:** o Excel remove zeros à esquerda. Para `tipo = 0`, complete com zero os códigos de 7 dígitos até chegar a 8 e registre um aviso. Outros tamanhos de NCM são erro. Para os demais tipos, não complete automaticamente: preserve o valor e avise se houver tamanhos inconsistentes.
- **Datas:** aceitar serial do Excel, `DD/MM/YYYY` e `YYYY-MM-DD`. Trate como data civil, sem converter por fuso horário, para não deslocar um dia. Não aceite data ambígua em silêncio.
- **Decimais:** aceitar vírgula e ponto e eliminar ruído de ponto flutuante (por exemplo, `13.450000000000001`).
- **Encoding de CSV:** tentar UTF-8 estrito e, se falhar, usar Windows-1252.

### 3. Validação

- **Erros (bloqueiam a exportação do arquivo):** campo obrigatório vazio, código, data ou decimal inválido, vigência final anterior à inicial, chave `uf + codigo + ex + tipo` duplicada.
- **Avisos (não bloqueiam):** vigência final vencida, versões diferentes no lote, UF repetida, UF ausente no lote, zero à esquerda restaurado.
- Listar cada problema com arquivo, linha original da planilha, coluna e valor, com filtro.

### 4. Alteração em massa

Este é o recurso principal. O caso mais comum deve ser resolvido em poucos cliques: informar uma nova vigência final e aplicá-la a todos os estados.

- Atalho em destaque: "Alterar vigência final", com campo de data e escopo (todos os arquivos ou UFs selecionadas).
- Modo avançado: escolher qualquer coluna, informar o novo valor e, opcionalmente, filtrar por UF, tipo ou valor atual (igual, vazio, anterior a, posterior a).
- Antes de aplicar, mostrar quantas linhas e arquivos serão afetados e uma amostra de antes e depois.
- Guardar as alterações como lista ordenada de regras sobre os dados originais, sem modificá-los. Permitir desfazer e remover cada regra.
- Revalidar após cada alteração.
- Destacar na tabela as células alteradas.

### 5. Exportação

- Exportar um CSV por UF, em ZIP, ou um CSV único consolidado.
- Usar um perfil de saída tipado, em um único arquivo de configuração: colunas, ordem, nomes no cabeçalho, separador, aspas, encoding, BOM, quebra de linha, formato de data e decimal e representação de NULL.
- O perfil padrão deve reproduzir o CSV de `samples/expected/`. Sem esse arquivo, use o perfil provisório: separador vírgula, aspas duplas em textos, UTF-8 sem BOM, datas `YYYY-MM-DD` e decimal com ponto.
- Incluir a opção de baixar um relatório das alterações: data e hora, arquivos de origem, regras aplicadas e quantidade de linhas afetadas por regra.

## Requisitos não funcionais

- Volume de referência: 27 arquivos com 15 mil linhas cada (cerca de 400 mil linhas). Confirme com as amostras.
- Leitura, normalização, validação, alteração e exportação rodam em Web Worker. A interface não pode travar e deve mostrar o progresso por arquivo.
- Os dados completos ficam no worker. A interface recebe apenas resumos e as páginas visíveis da tabela. Não coloque as linhas em estado reativo profundo do Vue.
- Meta: aplicar uma alteração em massa em todo o volume em menos de 1 segundo e processar o lote completo em menos de 30 segundos em um notebook comum. Meça e informe os números reais.
- Interface em português do Brasil, em uma única tela, com o fluxo Importar, Revisar, Alterar e Exportar.

## Testes

- Testes unitários no core para: zeros à esquerda, serial de data do Excel, data sem deslocamento de fuso, decimais, encoding, detecção de cabeçalho, duplicidade, filtros e ordem das regras e escape de CSV (separador, aspas e quebra de linha dentro da descrição).
- Teste de equivalência: processar `samples/input/` sem alterações e comparar o resultado com `samples/expected/`, informando a primeira diferença por linha e coluna. Se a ordem das linhas do SELECT não for garantida, compare pela chave. Pule o teste, com mensagem clara, se as amostras não existirem.
- Fixtures versionadas devem ser pequenas e sintéticas.
- Script para gerar o volume de referência e medir o desempenho.

## Forma de trabalho

Trabalhe nesta ordem e faça commits pequenos:

1. Análise das amostras. Pare e me mostre o resultado.
2. Monorepo e `packages/core` com testes.
3. Web Worker e interface.
4. Teste de equivalência, teste ponta a ponta e medição de desempenho.
5. README com instalação, uso, publicação estática, configuração do perfil de saída e suposições pendentes.

Prefira código simples e direto. Não adicione abstrações para necessidades futuras além da separação já pedida.

## Critérios de aceite

- `pnpm install`, `pnpm dev`, `pnpm build`, `pnpm test` e `pnpm lint` funcionam a partir da raiz.
- É possível importar todos os estados, trocar a vigência final de todos em uma única ação e baixar os CSVs.
- O teste de equivalência passa com as amostras reais, ou as diferenças restantes estão listadas e explicadas.
- Nenhuma linha é descartada ou corrigida sem aparecer na tela.

Ao terminar, informe o que foi verificado, o que não foi e quais suposições dependem de confirmação.
