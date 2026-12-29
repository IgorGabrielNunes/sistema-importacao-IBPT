# Etapa 1: análise das amostras

Legenda: **[medido]** em arquivos reais, **[código]** lido no legado, **[hipótese]** a confirmar.

## Material disponível

| Material            | Situação                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `samples/input/`    | Recebido: pacote oficial 26.2.D com 27 CSVs `TabelaIBPTax`, 27 planilhas `CartazIBPTax` e 6 PDFs |
| `samples/expected/` | Ausente. Colunas, ordem, separador, aspas, datas, decimais e NULL da saída **sem confirmação**   |
| `samples/legacy/`   | Recebida uma procedure GeneXus que lê texto com `;`. Faltam o leitor de Excel e o DDL            |

## Os dois arquivos de cada UF [medido]

|                                  | `TabelaIBPTax{UF}{versão}.csv` | `CartazIBPTax{UF}{versão}.xlsx`                                           |
| -------------------------------- | ------------------------------ | ------------------------------------------------------------------------- |
| Finalidade                       | Integração com sistemas        | Cartaz para impressão                                                     |
| Vigências, chave, versão e fonte | Sim                            | **Não**                                                                   |
| Códigos e `ex`                   | Texto, com zeros               | Número, sem zeros à esquerda                                              |
| Alíquotas                        | `13.45`                        | `nacionalfederal` = `1345` (x100) e `nacionalfederal_formatado` = `13.45` |

Estrutura das planilhas, idêntica nas 27 UFs: abas `padrao técnico` (oculta), `Cartaz IBPT`, `dados` (oculta),
`Produtos` e `Serviços`. Os dados ficam em `dados`, com cabeçalho na linha 1. `Cartaz IBPT` tem apenas fórmulas sobre ela.

Comparação da aba `dados` com o CSV da mesma UF: **328.320 linhas iguais nas 27 UFs, sem diferença**, na mesma ordem,
em código, `ex`, tipo, descrição e nas quatro alíquotas, depois de completar os zeros (NCM 8, NBS 9, LC 116 4, `ex` 2).

Consequências:

- O CSV é a fonte. O Cartaz é um subconjunto dele e não tem os campos de vigência, que são o alvo da alteração em massa.
- Mapear `nacionalfederal` do Cartaz pelo nome geraria alíquotas 100 vezes maiores, sem erro aparente.
- Quem importar a pasta inteira traz os dois arquivos de cada UF, além dos PDFs.

## Layout dos CSVs [medido]

- Os 27 CSVs recebidos são idênticos, byte a byte, aos do espelho público `ciel-it/tabelas-ibpt`, usado para comparar com a 26.2.B.
- 27 arquivos por versão, cerca de 12.160 linhas cada, 328 mil linhas no total.
- Cabeçalho na linha 1, idêntico em todas as UFs:
  `codigo;ex;tipo;descricao;nacionalfederal;importadosfederal;estadual;municipal;vigenciainicio;vigenciafim;chave;versao;fonte`
- Não há coluna de UF: ela só existe no nome do arquivo.
- Windows-1252, sem BOM. Fim de linha varia: CRLF na 26.2.B, LF na 26.2.D.
- Aspas duplas somente em `descricao`. Nenhuma descrição contém `;`; na UF examinada (AC), 5.734 contêm vírgula.
- Decimais com ponto e 2 casas. Datas em `DD/MM/YYYY`.
- `descricao` tem espaços nas pontas em 6.237 linhas do lote.
- `versao`, `chave` e vigências são únicas em todo o lote.
- `chave` diferencia maiúsculas de minúsculas (manual do IBPT, item 3.4).
- A chave `uf + codigo + ex + tipo` não se repete.

| Tipo       | Linhas por UF   | Tamanho do código |
| ---------- | --------------- | ----------------- |
| 0 (NCM)    | cerca de 11.100 | 8                 |
| 1 (NBS)    | 860             | 9                 |
| 2 (LC 116) | 198             | 4                 |

## Zeros perdidos em arquivos salvos pelo Excel [medido, versão 26.2.D, por UF]

Não ocorre nos CSVs originais. Ocorre no Cartaz e em CSVs abertos e salvos no Excel.

| Campo          | Ocorrências | Efeito                               |
| -------------- | ----------- | ------------------------------------ |
| NCM            | 843         | 8 para 7 dígitos                     |
| NCM `00000000` | 1           | vira `0`                             |
| LC 116         | 78          | 4 para 3 dígitos (`0101` vira `101`) |
| `ex`           | 585         | 2 para 1 dígito (`01` vira `1`)      |

## Regras do legado [código]

1. Remove a primeira linha sem validar o cabeçalho.
2. Divide por `;` sem tratar aspas e descarta, sem contar, toda linha que não tenha 13 colunas.
3. NCM com menos de 8 caracteres é completado com zeros. "NBS" com 3 caracteres é completado para 4.
4. Só trata os tipos 0 e 1. O tipo 2 herda o tipo da linha anterior.
5. Ignora `ex` e `descricao`.
6. Ignora linhas com vigência final anterior à data atual.
7. Atualiza por `codigo + tipo + UF + vigências`; se não existir, insere.
8. Exclui registros vencidos da UF, filtrando pelo tipo da linha corrente, até a primeira exclusão.

## Decisões

1. **Fonte:** importar `TabelaIBPTax*.csv`. Reconhecer o Cartaz pela aba `dados` e listá-lo como "ignorado", com o motivo.
   PDFs também aparecem como ignorados. Outros Excel com as 13 colunas continuam aceitos.
2. **Zeros à esquerda:** restaurar NCM de 7 dígitos, NCM `0`, LC 116 de 3 dígitos e `ex` de 1 dígito, sempre com aviso.
   Diverge da especificação, que trata NCM `0` como erro e não restaura LC 116 nem `ex`.
3. **Vigência vencida:** continua como aviso, sem bloquear.

## Atualização: processo completo

Recebidos depois da análise: o SELECT, os replaces manuais, o padrão de nome e prints de um `.erp` real (24.2.B).

- A procedure recebida é a carga do passo 1: grava a mesma tabela `estClassificacaoFiscalIBPT` lida pelo SELECT.
- **[medido nos prints]** `e146Tipo` = `N` para NCM; `char(10)` em código, chave e versão; alíquotas com 4 casas; datas
  `AAAA-MM-DD`. O comando não pode quebrar entre `values` e `(`.
- **[print do domínio]** `TipoClassifFiscal`: `#` indefinido, `N` NCM, `S` NBS. Não há valor para serviço.
- **[medido em simulação]** Carga atual com a 26.2.D: 328.320 linhas viram 312.498 registros. 15.822 linhas com EX regravam
  o mesmo código, e 9.342 registros ficam com alíquota diferente da do código base. As 5.346 linhas de serviço entram como
  NBS.
- **[medido em simulação]** O arquivo da ferramenta e o do processo manual, executados em PostgreSQL 16, geram tabelas
  idênticas. Nesse teste, NBS usou um valor provisório igual nos dois lados.
