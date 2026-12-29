# O PROJETISTA · a lógica do projeto novo

A tela do projeto novo segue uma regra para o que a pessoa digita:

> **o texto digitado nunca some.** num tipo com `{atracao}`, ele vira a atração. num tipo fixo (sem `{atracao}`), vira um **quadro** dentro da pasta do tipo, o mesmo que digitar `TIPO/NOME` no campo. A exceção é o tipo fixo com padrão do .aep (F9 e F10): o nome do arquivo vem só do padrão e o texto sai.

A regra é uma função pura, `PAD_ENTRADA_NO_TIPO.decidir` (`extension/regras/entrada-no-tipo.js`, ADR 0005). O painel chama a regra num ponto só, `entradaNoTipo` (`js/projetista.js`), e por ela passam o chip do projeto novo, o do card sem atração (também quando o nome do card muda depois) e o do editor. A regra devolve o texto do campo e o passo. Se cada pasta do caminho existe ou é nova fica com o `walkPath`, que lê as pastas nível a nível; ele também mostra as pastas do último nível e, sem pastas dentro, recolhe o campo. O guia do uso fica em [projeto.md](projeto.md).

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
| A8 | `fim de ano`, o nome igual ao tipo | não muda: o texto fica e o campo espera o nome da atração (o foco volta ao campo) | nenhuma; a atração `FIM DE ANO` não é cadastrada | pedir o nome |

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
| F8 | `são joão` | `CARNAVAL/SAO JOAO` | `…/CARNAVAL 2026/SAO JOAO`, PASTA NOVA. `bloco da praca`, com `BLOCO DA PRAÇA` no disco, entra nela: o campo mostra `CARNAVAL/BLOCO DA PRAÇA/`, o nome da pasta como está (só o nome criado sai sem acento) | pastas |
| F9 | `tita`, padrão do .aep sem `{o_que_e}` (MOOD MENSAL, `{proximo_mes} NA GLOBO`) | `MOOD MENSAL` | `…/MOOD MENSAL/2027/01 JANEIRO`, a pasta do tipo; o `.aep` é `JANEIRO NA GLOBO.aep` | recolhe |
| F10 | `tita`, padrão do .aep com `{o_que_e}` (`{proximo_mes} NA GLOBO {o_que_e}`) | `MOOD MENSAL`, e o o que é fica vazio para a pessoa preencher | a pasta do tipo; o `.aep` sai do padrão com o o que é | recolhe |
| F11 | vazio, tipo com padrão do .aep | como F4 | como F4 | pastas |

Em F9 e F10, o texto digitado sai: não cria pasta nem entra no nome do arquivo. Trocar o mês ou o ano depois (os chips do mês e do ano) refaz a pasta do tipo e o nome do arquivo.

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
| card do Trello sem atração | o nome sugerido (editável) e os chips | o chip segue o item 2 com o nome sugerido, com as atrações do tipo achadas pelo nome do card (o nome de uma atração que já existe entra nela, sem cadastrar outra); trocar o nome depois refaz o campo pela mesma regra, recolhido, sem tirar o foco do nome; o `Enter` no nome aplica o passo do chip (F3 e F4: o campo entra com a barra e mostra as pastas). Nome vazio não cria nada (nunca a pasta e o `.aep` do próprio tipo) | como no item 2 | como no item 2: o quadro com pastas dentro mostra as pastas (com o `Enter` no nome) |
| editor (projeto aberto), chip do tipo | o mesmo do item 2 | o mesmo do item 2 | como no item 2 | pastas, ou recolhe em F9 e F10 |
| filme (lista ou card) | o nome do filme | a pasta do tipo FILME, com a letra e o ano de produção | o que ainda não existe | recolhe |
| projeto sem tipo… | o nome digitado ou o da pasta | a pasta escolhida no navegador | não | recolhe |

## 4 · o Enter no campo, sem a barra

A regra é `PAD_BUSCA_DA_ATRACAO.enter` (`extension/regras/busca-da-atracao.js`), pela lista que a busca já mostra. **Parecida** é toda linha do grupo ATRAÇÕES; os filmes e os cards não contam. A primeira linha da tabela que servir é a que vale.

| o digitado | o primeiro Enter | outro Enter |
| --- | --- | --- |
| o nome igual ao de uma só (sem olhar o acento e a caixa) | entra nela | |
| um tipo no começo (`vt reunião`) | cria direto no tipo | |
| com parecida na lista (também duas de nome igual) | marca a primeira linha de ATRAÇÕES e avisa que ela já existe | entra nela; a do índice sem tipo abre os tipos, com o nome dela |
| nada parecido | realça o primeiro tipo | cria nele |

Para a atração nova com parecida na lista: `↓` até o tipo e Enter, ou o clique nele. A nova leva a parecida com ela (`attr.parecida`), e o aviso fica até criar, com a volta (**usar a que existe**). O tipo fixo não avisa: o nome vira um quadro, não uma atração.

O segundo Enter nunca entra em algo que a pessoa não viu marcado:

- **a lista ainda não chegou** (rede lenta) → o Enter espera por ela até 15 s e só marca, por mais que se repita; o que vem nos primeiros 250 ms da marca não vale. Outra tecla, outro texto ou o campo recolhido cancelam a espera. Depois de 300 ms, a lista mostra *procurando as pastas…*;
- **a lista mudou** (os filmes ou os recentes chegaram) → a marca segue a mesma opção, pelo nome e pelo caminho; se ela saiu, nada fica marcado e o Enter começa de novo;
- **o texto mudou** → a marca sai na hora, antes de a lista nova chegar;
- **a tecla presa** → não é outro Enter, e o que fecha a composição de um acento também não;
- **a parecida chega depois de o Enter abrir os tipos** (a lista estava sem atrações) → a marca passa do tipo para ela, e os 250 ms valem de novo. O tipo marcado pela seta fica;
- **a busca falhou, ou não respondeu em 15 s** → o Enter não decide nada: mostra o erro (`#PAD_058`) e, de novo, procura outra vez.

Com a barra e a atração já escolhida, sem nada digitado depois da barra, o Enter recolhe na hora: não espera a leitura das pastas. A busca que falha (ou não responde em 3 s) também não segura quem já escolheu a atração: o Enter segue, com o erro à vista se ela falhou. Na que existe, as pastas vêm do disco; a nova que segue pelo Enter fica sem destino (o Criar projeto desligado) até a busca responder; recolhida com o Esc ou com o clique fora, ela já pode ser criada (o Criar projeto espera a busca que estiver no ar). O Enter, o Esc e o clique fora procuram de novo por trás. Quando a busca responde, a nova escolhida sem ela é conferida (`conferirNova`): se já existe uma de nome igual, a nova sai, o Criar projeto desliga e o campo, ao abrir, mostra a que existe marcada; se há só parecida, aparece o cartão. O foco e o o que é ficam como estão. O Tab antes de a lista chegar espera do mesmo jeito que o Enter.

O **Criar**, o **Abrir** e o **Salvar** (também com Ctrl ou Cmd + Enter) nunca usam a pasta do texto de antes: com a leitura do campo ou do output no ar, esperam por ela até 15 s, com o botão ocupado, e decidem pelo que está no campo naquela hora. Repetir o clique não cria duas vezes; trocar de projeto ou de tela cancela. Se a pasta não responder, nada é gravado e o aviso `#PAD_194` diz isso. Um nome de pasta que não vale inteiro (`CON`, `..`, só `?*`) também não grava nada: gravaria na pasta de cima. O campo fica como está, com o aviso do nome. Numa pasta (do campo, do editor ou do output), o Enter logo depois do Tab vale quando o Tab termina de completar.

No editor, o Enter com a lista aberta continua ficando com o digitado. Com ela fechada, só salva se a pessoa já mexeu (`state.edInteragiu`, zerado a cada projeto) e a busca sozinha já terminou (`state.edAuto`); com Ctrl ou Cmd, sempre. O foco só vai ao editor quando a janela abre nele ou a pessoa pede (`refresh(force, foco)`).
