# Etapa 1: análise das amostras

Legenda: **[medido]** em arquivos reais, **[código]** lido no legado, **[hipótese]** a confirmar.

## Material disponível

| Material | Situação |
|---|---|
| `samples/input/` | Ausente. Usado como substituto o espelho público `ciel-it/tabelas-ibpt` (26.2.B e 26.2.D, 27 UFs, CSV) |
| `samples/expected/` | Ausente. Colunas, ordem, separador, aspas, datas, decimais e NULL da saída **sem confirmação** |
| `samples/legacy/` | Recebida uma procedure GeneXus que lê texto com `;`. Faltam o leitor de Excel e o DDL |

## Layout dos arquivos públicos [medido]

- 27 arquivos por versão, cerca de 12.160 linhas cada, 328 mil linhas no total.
- Cabeçalho na linha 1, idêntico em todas as UFs:
  `codigo;ex;tipo;descricao;nacionalfederal;importadosfederal;estadual;municipal;vigenciainicio;vigenciafim;chave;versao;fonte`
- Não há coluna de UF: ela só existe no nome do arquivo.
- Windows-1252, sem BOM. Fim de linha varia: CRLF na 26.2.B, LF na 26.2.D.
- Aspas duplas somente em `descricao`. Nenhuma descrição contém `;`; na UF examinada (AC), 5.734 contêm vírgula.
- Decimais com ponto e 2 casas. Datas em `DD/MM/YYYY`.
- `descricao` tem espaços nas pontas em 6.237 linhas do lote.
- `versao`, `chave` e vigências são únicas em todo o lote.
- A chave `uf + codigo + ex + tipo` não se repete.

| Tipo | Linhas por UF | Tamanho do código |
|---|---|---|
| 0 (NCM) | cerca de 11.100 | 8 |
| 1 (NBS) | 860 | 9 |
| 2 (LC 116) | 198 | 4 |

## Efeito do Excel sobre códigos numéricos [medido por simulação, versão 26.2.D, por UF]

| Campo | Ocorrências | Efeito |
|---|---|---|
| NCM | 843 | 8 para 7 dígitos |
| NCM `00000000` | 1 | vira `0` |
| LC 116 | 78 | 4 para 3 dígitos (`0101` vira `101`) |
| `ex` | 585 | 2 para 1 dígito (`01` vira `1`) |

## Regras do legado [código]

1. Remove a primeira linha sem validar o cabeçalho.
2. Divide por `;` sem tratar aspas e descarta, sem contar, toda linha que não tenha 13 colunas.
3. NCM com menos de 8 caracteres é completado com zeros. "NBS" com 3 caracteres é completado para 4.
4. Só trata os tipos 0 e 1. O tipo 2 herda o tipo da linha anterior.
5. Ignora `ex` e `descricao`.
6. Ignora linhas com vigência final anterior à data atual.
7. Atualiza por `codigo + tipo + UF + vigências`; se não existir, insere.
8. Exclui registros vencidos da UF, filtrando pelo tipo da linha corrente, até a primeira exclusão.

## Pontos em aberto

1. Papel da procedure recebida: leitor do passo 1 ou importador do `.erp` (passo 3).
2. Regra para NCM com menos de 7 dígitos: a especificação trata como erro, o que bloquearia todas as UFs por causa do `00000000`.
3. Restauração de zeros em LC 116 e `ex`: a especificação só prevê avisar.
4. Se a tabela de teste é limpa antes de cada carga. Sem isso, o CSV esperado pode ter linhas que não estão nas planilhas.
