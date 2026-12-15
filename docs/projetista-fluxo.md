# O PROJETISTA · a lógica do projeto novo

A tela do projeto novo segue uma regra para o que a pessoa digita:

> **o texto digitado nunca some.** num tipo com `{atracao}`, ele vira a atração. num tipo fixo (sem `{atracao}`), vira um **quadro** dentro da pasta do tipo, o mesmo que digitar `TIPO/NOME` no campo.

A regra é uma função pura, `PAD_ENTRADA_NO_TIPO.decidir` (`extension/regras/entrada-no-tipo.js`, ADR 0005). O painel chama a regra num ponto só, `entradaNoTipo` (`js/projetista.js`), e por ela passam o chip do projeto novo, o do card sem atração (também quando o nome do card muda depois) e o do editor. A regra devolve o texto do campo, o o que é (quando vem do texto) e o passo. Se cada pasta do caminho existe ou é nova fica com o `walkPath`, que lê as pastas nível a nível; ele também mostra as pastas do último nível e, sem pastas dentro, recolhe o campo. O guia do uso fica em [projeto.md](projeto.md).

Nomes: o texto pode ter acento. A pasta nova e o `.aep` saem sempre sem acento e em maiúsculas, em todo caminho de criação (o chip, a barra digitada à mão, o editor e o card). A pasta que já existe com acento no disco é achada sem olhar o acento e fica com o nome que tem.

## 1 · as formas do caminho do tipo

| forma | exemplo | o caminho do tipo |
| --- | --- | --- |
| `atracao` | `…/FIM DE ANO/{ano}/{atracao}` | a atração é a última pasta |
| `atracao-niveis` | `…/PROGRAMAS/{atracao}/{ano}/01 PROJETOS` | a atração e os níveis do caminho depois dela |
| `fixo` | `…/CARNAVAL/CARNAVAL {ano}` | o tipo é ele mesmo a atração; os quadros ficam dentro (APOTEOSE, GLOBELEZA…) |

O tipo sem caminho não tem chip: fica de fora da regra (veja **projeto sem tipo…** no item 3).

## 2 · o chip do tipo com o texto digitado (um caso por linha em `test-regras.js`)

O campo mostra o valor final, depois que a lista recolhe (sem a barra do fim). **recolhe** quer dizer que a lista fecha e o foco vai para o o que é. **pastas** quer dizer que o campo entra com a barra: com pastas dentro do último nível, a lista mostra essas pastas; sem pastas dentro, recolhe. Na regra, os passos são `pastas`, `o-que-e` (recolhe mesmo com pastas dentro) e `pedir-nome`.

### tipo com `{atracao}`

| # | texto | o campo fica | a pasta do projeto | depois |
| --- | --- | --- | --- | --- |
| A1 | `tita` | `TITA` | `…/FIM DE ANO/2026/TITA`, atração nova | pastas |
| A2 | vazio | não muda (o foco volta ao campo) | nenhuma | pedir o nome |
| A3 | `tita`, tipo `atracao-niveis` | `TITA` | `…/PROGRAMAS/TITA/2026/01 PROJETOS`, atração nova | pastas |
| A4 | `festa anual`, que já é atração desse tipo no índice | `FESTA ANUAL` | a pasta dela; nenhuma atração é cadastrada | pastas |
| A5 | `tita/2026` | `TITA/2026` | a atração `TITA` e, dentro, o nível `2026` | pastas |
| A6 | `são joão` | `SAO JOAO` | `…/SAO JOAO`, atração nova | pastas |
| A7 | `tita`, tipo com padrão do .aep | `TITA` | a da atração, como em A1; o `.aep` sai do padrão com a atração (`FIM DE ANO TITA 2026.aep`) | pastas |

### tipo fixo

| # | texto | o campo fica | a pasta do projeto | depois |
| --- | --- | --- | --- | --- |
| F1 | `tita`, que não é quadro ali | `CARNAVAL/TITA` | `…/CARNAVAL 2026/TITA`, PASTA NOVA | pastas |
| F2 | `globeleza`, quadro que já existe, sem pastas dentro | `CARNAVAL/GLOBELEZA` | `…/CARNAVAL 2026/GLOBELEZA` | pastas |
| F3 | `apoteose`, quadro que já existe, com pastas dentro | `CARNAVAL/APOTEOSE/` e a lista com as pastas dele | `…/CARNAVAL 2026/APOTEOSE` | pastas (como digitar à mão) |
| F4 | vazio | `CARNAVAL/` e a lista com os quadros | `…/CARNAVAL 2026` | pastas |
| F5 | `carnaval` (o nome do tipo) | como F4 | como F4 | pastas |
| F6 | `carnaval tita` | `CARNAVAL/TITA` (a palavra do tipo sai) | como F1 | pastas |
| F7 | `tita/2026` | `CARNAVAL/TITA/2026` | `…/CARNAVAL 2026/TITA/2026` | pastas |
| F8 | `são joão` | `CARNAVAL/SAO JOAO` | `…/CARNAVAL 2026/SAO JOAO`, PASTA NOVA. `bloco da praca`, com `BLOCO DA PRAÇA` no disco, entra nela (o nome fica o do disco) | pastas |
| F9 | `tita`, padrão do .aep sem `{o_que_e}` (MOOD MENSAL, `{proximo_mes} NA GLOBO`) | `MOOD MENSAL` | `…/MOOD MENSAL/2027/01 JANEIRO`, a pasta do tipo; o `.aep` é `JANEIRO NA GLOBO.aep` | recolhe |
| F10 | `tita`, padrão do .aep com `{o_que_e}` (`{proximo_mes} NA GLOBO {o_que_e}`) | `MOOD MENSAL`, e o o que é fica `TITA` | a pasta do tipo; o `.aep` é `JANEIRO NA GLOBO TITA.aep` | recolhe |
| F11 | vazio, tipo com padrão do .aep | como F4 | como F4 | pastas |

Em F9 e F10, o texto digitado não cria pasta: entra só no nome do arquivo. Trocar o mês ou o ano depois (os chips do mês e do ano) refaz a pasta do tipo e o nome do arquivo.

O caminho que sai é o do tipo preenchido (`{ano}` do projeto), com a pasta do projeto de dentro embaixo do quadro: `…/CARNAVAL/CARNAVAL 2026/TITA/01 PROJETOS`. O output segue o quadro do mesmo jeito (`…/OUT/CARNAVAL/2026/TITA`).

## 3 · as outras entradas

| entrada | o campo mostra | caminho | pasta nova | depois |
| --- | --- | --- | --- | --- |
| atração do índice (linha da lista) | `ATRAÇÃO/` | a pasta de projeto cadastrada dela | só o que for digitado depois | pastas |
| texto com barra (`ATRAÇÃO/pasta/…`) | o que foi digitado | a atração e cada nível: o que existe é usado, o que não existe é novo | cada nível que não existe, sem acento | pastas; o Enter recolhe |
| `TIPO/NOME` digitado à mão, tipo fixo | o que foi digitado | igual ao chip (F1, F2, F3) | pelo que existe no disco | pastas; o Enter recolhe |
| `carnaval tita` e Enter | `CARNAVAL/TITA` | o Enter marca o tipo do começo e segue pelo chip (F6) | como F1 | pastas |
| tipo fixo na lista de atrações (digitar `carnaval`) | `CARNAVAL/` | a pasta do tipo | não | pastas |
| card do Trello com atração | o nome da atração (nunca a claquete) | o da atração | não | recolhe |
| card do Trello sem atração | o nome sugerido (editável) e os chips | o chip segue o item 2 com o nome sugerido; trocar o nome depois refaz o campo pela mesma regra | como no item 2 | recolhe (o card sempre recolhe) |
| editor (projeto aberto), chip do tipo | o mesmo do item 2 | o mesmo do item 2 | como no item 2 | pastas, ou recolhe em F9 e F10 |
| filme (lista ou card) | o nome do filme | a pasta do tipo FILME, com a letra e o ano de produção | o que ainda não existe | recolhe |
| projeto sem tipo… | o nome digitado ou o da pasta | a pasta escolhida no navegador | não | recolhe |

## 4 · em aberto

1. **F10, padrão do .aep com `{o_que_e}` num tipo fixo.** Hoje o texto digitado vira o o que é (`JANEIRO NA GLOBO TITA.aep`), e o que já estava no o que é é trocado. Outras saídas: (a) o texto some e o arquivo fica com o padrão, como F9; (b) o texto entra no o que é só se ele estiver vazio.
2. **O card recolhe sempre.** Com o card sem atração, F3 (quadro com pastas dentro) recolhe em vez de mostrar as pastas, como toda escolha pelo card. Outra saída: o chip do card segue F3 e mostra as pastas.
