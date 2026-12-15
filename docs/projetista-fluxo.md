# O PROJETISTA · a lógica do projeto novo

A tela do projeto novo tem uma regra só para o que a pessoa digita:

> **o texto digitado nunca some.** ele vira a pasta do projeto dentro do caminho do tipo. Num tipo com `{atracao}`, é a atração. Num tipo fixo (sem `{atracao}`), é a pasta dentro da pasta do tipo, o mesmo que digitar `TIPO/NOME` no campo.

A regra é uma função pura, `PAD_ENTRADA_NO_TIPO.decidir` (`extension/regras/entrada-no-tipo.js`, ADR 0005). O painel (`pickNovaTipo`, `pickCardNovaType`, via `entradaNoTipo` em `js/projetista.js`) só aplica o que ela devolve: o texto do campo, se é pasta nova e o próximo passo. As pastas de dentro (a barra, os níveis, o que existe) continuam pelo `walkPath`, que já marca pasta nova nível a nível. O guia do uso fica em [projeto.md](projeto.md).

## 1 · as formas do caminho do tipo

| forma | exemplo | o que é o caminho do tipo |
| --- | --- | --- |
| `sem-tipo` | nenhum tipo na configuração | a pasta é livre: **projeto sem tipo…** |
| `atracao` | `…/FIM DE ANO/{ano}/{atracao}` | a atração é a última pasta |
| `atracao-niveis` | `…/PROGRAMAS/{atracao}/{ano}/01 PROJETOS` | a atração, e os níveis do caminho depois dela (os quadros e os exemplos de outros anos vêm do `walkPath`) |
| `fixo` | `…/CARNAVAL/CARNAVAL {ano}` | o caminho é a própria atração; o que vem dentro são as pastas dela (APOTEOSE, GLOBELEZA…) |

## 2 · o chip do tipo, com o texto digitado (a regra, um caso por linha em `test-regras.js`)

A coluna **padrão do .aep** diz se o tipo define o nome do arquivo (configuração > tipos de projeto > ARQUIVO). Com ele, num tipo fixo, o **nome que o arquivo teria** entra no lugar do texto digitado (`CARNAVAL {ano} ABERTURA`), e a regra segue com esse nome.

| # | forma | padrão do .aep | nome digitado | o campo fica | pasta nova | próximo passo |
| --- | --- | --- | --- | --- | --- | --- |
| F1 | sem-tipo | não se aplica | com ou sem | o nome | não | escolher a pasta (navegador), depois o o que é |
| F2 | atracao | não | `tita` | `TITA/` | sim (a atração) | o que é |
| F3 | atracao | não | vazio | não muda (o foco volta ao campo) | não | pedir o nome |
| F4 | atracao-niveis | não | `tita` | `TITA/` | sim | o que é (os quadros se escolhem depois da barra) |
| F5 | atracao-niveis | não | vazio | não muda | não | pedir o nome |
| F6 | fixo | não | `tita`, que não é pasta ali | `CARNAVAL/TITA/` | sim (`CARNAVAL {ano}/TITA`) | o que é |
| F7 | fixo | não | `globeleza`, que já é pasta ali (sem diferenciar caixa nem acento) | `CARNAVAL/GLOBELEZA/` | não | o que é |
| F8 | fixo | não | vazio | `CARNAVAL/` | não | lista das pastas do tipo |
| A1 | fixo | sim (sem `{o_que_e}`) | `tita` | `CARNAVAL/<NOME DO ARQUIVO>/` (o nome do arquivo no lugar de `TITA`) | sim, ou não se a pasta com esse nome já existe | o que é |
| A2 | fixo | sim | vazio | `CARNAVAL/` | não | lista das pastas do tipo |
| A3 | atracao, atracao-niveis | sim | `tita` | `TITA/` (o texto segue sendo a atração; o arquivo sai do padrão com ela) | sim | o que é |

O caminho que sai é sempre o do tipo preenchido (`{ano}` do projeto) com a pasta do projeto de dentro (`01 PROJETOS`, a estrutura) embaixo do nome: `…/CARNAVAL/CARNAVAL 2026/TITA/01 PROJETOS`. O output segue o nome do mesmo jeito (`…/OUT/CARNAVAL/2026/TITA`).

## 3 · as outras entradas (não passam pelo chip; o que já existe hoje)

| entrada | o campo mostra | caminho | pasta nova | próximo passo |
| --- | --- | --- | --- | --- |
| atração do índice (linha da lista) | `ATRAÇÃO/` | a pasta de projeto cadastrada dela | só o que for digitado depois | pastas dela, ou o que é se não tem pasta dentro |
| texto com barra (`ATRAÇÃO/pasta/…`) | o que foi digitado | a atração, mais cada nível: o que existe é usado, o que não existe é novo | cada nível que não existe | lista do nível; sem pastas dentro, o que é |
| `TIPO/NOME` digitado à mão, tipo fixo | o que foi digitado | igual ao chip F6 / F7 | pela existência da pasta | a lista do nível (o Enter recolhe) |
| tipo fixo escolhido na lista de atrações (digitar `carnaval`) | `CARNAVAL/` | a pasta do tipo | não | lista das pastas do tipo |
| card do Trello com atração | o nome da atração (nunca a claquete) | o da atração | não | o que é (recolhe sempre) |
| card do Trello sem atração | o nome sugerido (editável) e os chips | o chip aplica a regra do item 2 com o nome sugerido | como no item 2 | o que é |
| filme (lista ou card) | o nome do filme | a pasta do tipo FILME, com a letra e o ano de produção | o que ainda não existe | o que é (recolhe sempre) |
| projeto sem tipo… | o nome ou o da pasta | a pasta escolhida | não | o que é |

## 4 · em aberto (mais de uma saída razoável; o código fica com a regra literal e o usuário decide)

1. **Tipo fixo, nome igual ao do tipo** (digitar `carnaval` e clicar no chip CARNAVAL). Hoje, pela regra literal: `CARNAVAL {ano}/CARNAVAL`. Outra saída: a própria pasta do tipo (`CARNAVAL {ano}`), como a linha da lista de atrações.
2. **Tipo com `{atracao}`, nome que já é uma atração do índice** (a lista mostra a atração e o chip). Hoje o chip cria atração nova com o mesmo nome (`atracaoNova`). Outra saída: entrar na atração que existe.
3. **Tipo fixo, pasta que já existe e tem subpastas**: hoje segue a leitura de sempre (lista as subpastas ou recolhe para o o que é, conforme o que há dentro). Outra saída: sempre o o que é.
4. **Nome com barra no chip** (`tita/2026`): o `aepName` junta tudo (`TITA 2026`). Outra saída: tratar a barra como nível (`TITA/2026`).
5. **Tipo com `{atracao}` e padrão do .aep** (A3): o usuário decidiu que o nome do arquivo substitui o texto digitado, mas aí o texto já vira o `{atracao}` do arquivo. Hoje o texto segue sendo a atração. Opções: (a) assim, como está; (b) o campo mostra o nome do arquivo no lugar da atração (a pasta da atração passa a ter o nome do arquivo, ex. `TITA 2026`); (c) o campo mostra a atração e o nome do arquivo só aparece no destino.
6. **Padrão do .aep com `{o_que_e}`** (tipo fixo): o nome do arquivo ainda não está pronto (falta o o que é), então hoje não substitui o texto (vale F6/F7). Opções: (a) assim; (b) substituir pela parte que já está pronta do nome.
7. **O editor** (projeto já aberto): o chip de tipo fixo na lista do editor (`nova` em `edRenderList`) ainda entra na pasta do tipo sem o nome; o editor tem o campo e o `walk` próprios. Falta aplicar a regra lá.
