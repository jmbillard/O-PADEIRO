# O PADEIRO: instruções para os agentes

Extensão CEP do After Effects da equipe de arte da Globo Promo: o painel em HTML/JS fica em `extension/client`, o host em ExtendScript (ES3) em
`extension/host`, o instalador é `INSTALAR O PADEIRO.jsx` na raiz e a documentação fica em `README.md` e `docs/`. Tudo em pt-BR: textos, comentários, commits e documentos.

## Papel do agente principal: gestor do projeto

- O agente principal coordena: entende o pedido, decide o plano e delega a execução a subagentes. Ele mesmo não faz
  o trabalho longo.
- Cada subagente recebe o contexto completo: o objetivo, os arquivos envolvidos, as regras deste repositório (abaixo)
  e o que já foi decidido. Ele começa sem saber nada da conversa.
- Os subagentes rodam em segundo plano. O agente principal fica livre para conversar, responder dúvidas e acompanhar.
- Ao voltar, o resultado de cada subagente é conferido pelo gestor (diff, testes, capturas) antes de ser apresentado
  ou enviado.
- Economia de tokens: o gestor usa o menor número de agentes que resolve, com pedidos e relatórios curtos, e não amplia
  o escopo por conta própria.
- A mudança com risco (grava ou apaga arquivo, decide pasta ou nome, roda no After, migração) passa por uma rodada com
  outro agente, que não participou dela e tenta quebrar: entradas estranhas, passos fora de ordem, falha no meio, Mac e
  Windows. O que ele quebrar volta para correção, e o gestor confere a correção pelos testes e pelo diff. Cor, texto e
  ajuste pequeno: só os testes e a leitura do gestor.
- O gestor faz direto só: ler e conferir (diff, testes, capturas); juntar e enviar o trabalho dos subagentes
  (resolvendo conflito só de texto); mexer em issues, PRs e artefatos; e trocar um texto ou valor já localizado (um
  rótulo, um padrão, uma linha de documento) sem investigar.
- Vai sempre para um subagente: qualquer bug (mesmo que pareça simples), qualquer mudança que peça teste novo,
  captura ou reprodução no navegador, e qualquer mudança em mais de um arquivo de código.
- Regra de parada: se uma tarefa começada direto pedir uma segunda investigação (mais uma leitura de código para
  achar a causa, ou um script de teste), o gestor para e passa a um subagente, com o que já descobriu.
- Mudança de interface: mockup primeiro, aprovado antes de implementar.
- Respostas em português.
- Quando precisar do usuário, o gestor abre a caixa de perguntas (`AskUserQuestion`), com opções prontas e a
  recomendada primeiro, o contexto na própria pergunta e as pendentes juntas numa tela só. Pergunta escrita só no meio
  da mensagem não vale como feita: ele não acompanha o texto na velocidade em que os agentes trabalham. O que não depende dele, o gestor decide e segue.

## Regras do código

- **Host (ExtendScript, ES3):** sem ternário encadeado, sem sintaxe moderna e sem as funções do ES5 que o
  ExtendScript não tem (`forEach`, `map`, `Object.keys`, `Array.from`…, fora as que o host define antes), também em
  `extension/regras/`. `node extension/scripts/check-ternary.js` confere.
  Antes de enviar uma mudança no host (ou um `call('…')` novo no painel), rodar
  `node extension/scripts/check-funcoes-do-host.js`: acha a função ou o `PADX.*` chamado e não definido no host
  (no After, "Function … is undefined" só na hora em que a linha roda) e a função global definida duas vezes.
  Código `#PAD_xxx` novo ou mudado: `node extension/scripts/check-codigos-de-erro.js` confere que ele está na tabela
  do README, com mensagem do mesmo sentido.
  As checagens do host leem o código pelo pacote `typescript` (`npm i -g typescript`): sem ele, saem com erro.
  O que já existia e quebra a regra fica como exceção conhecida, comentada no começo de cada script.
  O host nunca abre a caixa do After (`alert`, `confirm`, `prompt`, `new Window`) nem usa o kaomoji do padeiro
  antigo: o aviso vai ao painel (`padAviso`, `warnings` na resposta ou `Error('#PAD_xxx - …')`).
  `node extension/scripts/check-alertas.js` confere; `node extension/scripts/test-avisos-do-host.js` testa o coletar.
  Os arquivos do host (o coletar, a configuração da equipe, abrir pasta, o instalador) têm um teste com um disco na
  memória: antes de enviar uma mudança nesses fluxos, rodar `node extension/scripts/test-arquivos-do-host.js`.
- **Coletar e migrar:** os passos do coletar e da migração (outro projeto aberto no meio) e o desfazer da migração têm um
  teste com um disco e um After que troca de projeto: antes de enviar uma mudança nesses fluxos ou na guarda do projeto
  (`padGuardarProjeto`), rodar `node extension/scripts/test-coletar-e-migrar.js`.
- **Configuração da equipe e gravação de arquivos:** a gravação à parte e a troca (`padGravarTrocando`), o arquivo ilegível
  e o outro computador lendo no meio têm um teste com um disco que falha: antes de enviar uma mudança na configuração
  ou em como o host grava, rodar `node extension/scripts/test-configuracao-da-equipe.js`.
- **Regras compartilhadas (ADR 0005):** as regras puras do domínio ficam em `extension/regras/`, em ES3, sem After e
  sem DOM (o host inclui por `#include`, o painel por `<script>`). Antes de enviar, rodar
  `node extension/scripts/test-regras.js`; regra nova ganha uma entrada em `REGRAS` nesse teste.
- **Scripts de template:** o `_script.js` de um template, na rede, roda no host (`PADX.runEnd`) e chama as funções
  globais do padeiro antigo, que ficam em `extension/host/lib/scripts-de-template/` (um arquivo por assunto; a lista
  em `docs/scripts-de-template.md`): não renomear nem apagar. Antes de enviar uma mudança no host, rodar
  `node extension/scripts/test-scripts-de-template.js`.
- **Preenchimento:** `fillBegin`/`fillStep`/`fillFinish` (`extension/host/preencher.jsx`) têm um teste com um modelo do
  projeto do After na memória: antes de enviar uma mudança nesse fluxo, rodar `node extension/scripts/test-preenchimento.js`.
- **Projeto novo e volumes:** o plano do projeto novo (`projectPlan`, `padNewProjectPlan`) e a montagem dos volumes
  têm um teste com um Mac de mentira: antes de enviar uma mudança nesses fluxos, rodar `node extension/scripts/test-montagem.js`.
- **Interface:** quando a mudança mexe no layout ou no CSS de uma janela, rodar as checagens de `extension/scripts/`
  (`check-corners.js`, `check-footers.js`, `check-focus-crop.js`, `check-scroll-corners.js`, `check-overlap.js`, `check-selecao.js`), com
  `NODE_PATH=$(npm root -g)`. Todas passam pelas telas de `ui-states.js` (o `rodarTelas`) e falham também quando uma
  tela não deu para medir (erro na página, passo que falhou). O `check-overlap.js` aceita um filtro do nome da tela
  (`node extension/scripts/check-overlap.js '^projeto'`); sem filtro, roda todas. Mudança só de regra, de dado ou de
  texto não passa por elas.
- **Painel (Node):** o vigia periódico (`PAD_UTIL.vigiar`), a cópia do índice da busca, o banco de fontes, a chave
  do Padeiro e a fila do `mock-host.js` têm um teste sem navegador: antes de enviar uma mudança nesses pedaços do
  painel, rodar `node extension/scripts/test-painel.js`.
- **Mac e Windows:** o que muda de um sistema para o outro (a linha do `system.callSystem`, o caminho com símbolos, as
  fontes no Windows, o CSS no Chromium 88, os atalhos) tem um teste com o sistema trocado: antes de enviar uma mudança
  nisso, rodar `node extension/scripts/test-mac-e-windows.js`; caso novo de um dos dois sistemas entra nele.
- **Só o que a mudança toca:** cada checagem acima vale para a parte que ela cobre; não se roda a bateria inteira.
  Mudou `extension/regras/`: `test-regras.js` e `check-ternary.js`. Mudou o host ou um `call('…')`: as checagens do
  host, e o teste de scripts de template, de preenchimento ou de montagem só se mexeu nesse fluxo. Mudou uma janela do
  painel: o teste dela (ex.: `test-projetista.js`). Mudou texto visível, nome ou documento: `check-glossario.js`.
  Captura só quando muda o que aparece na tela. Na dúvida, o teste do arquivo mexido, não todos.
- **Cores e setas:** mudou uma cor de texto, o `theme.js` ou um botão de voltar ou desfazer: rodar
  `node extension/scripts/test-contraste-e-setas.js` (sem navegador).
- **Guia de UI:** `docs/guia-ui.md` vale para toda janela e todo mockup. Ex.: item escolhido numa lista ganha fundo
  suave, nunca uma faixa de cor num lado só.
- **Glossário no código:** os termos do `GLOSSARY.md` valem também para nomes de variáveis, funções, classes, chaves
  guardadas, arquivos e ids; os termos em `_Avoid_` não entram em código novo e saem do código que for mexido. Chave
  guardada que muda de nome: o padeiro lê a antiga e grava a nova. No código, os termos do domínio (os do glossário)
  ficam em português e o resto, a parte técnica, em inglês (`prefix`, `path`, `load`, `save`…), como em
  `savePrefsDesteComputador`. Antes de enviar, rodar `node extension/scripts/check-glossario.js`: acha os termos
  evitados no código, no texto visível e nos documentos. Exceção nova só declarada e comentada no começo do script.
- **Output do projeto:** o output segue a subpasta da pasta do projeto (O PROJETISTA). Antes de enviar uma mudança na
  pasta do projeto ou no output, rodar `node extension/scripts/test-output-da-subpasta.js`, com `NODE_PATH=$(npm root -g)`.
- **JÁ NA PASTA:** o .aep que já existe fica marcado (Abrir projeto), em qualquer caixa de letras. Antes de enviar uma
  mudança no plano do projeto novo ou na lista, rodar `node extension/scripts/test-ja-na-pasta.js`, com `NODE_PATH=$(npm root -g)`.
- **Os webhooks d'O PROJETISTA:** o formato das respostas de `projetos-recentes`, `filmes-recentes` e `buscar` é um
  contrato (`extension/scripts/contrato/`: o formato e as respostas gravadas, com todos os valores fictícios). Antes de
  enviar uma mudança na leitura deles (painel ou host), rodar `node extension/scripts/test-contrato-dos-webhooks.js`.
  Antes de cada envio ao main, o gestor roda `node extension/scripts/conferir-webhooks-reais.js <base dos webhooks>`
  (à mão: chama os webhooks de verdade, só por GET; o de `buscar` também importa as mensagens novas do Teams e apaga os
  arquivos já lidos, como toda busca do painel; a base vem do argumento, nunca do repositório).
- **O PROJETISTA:** os casos da auditoria (o editor, os pedidos da janela PROMeiro, o Tab) ficam em
  `extension/scripts/test-projetista.js`: rodar antes de enviar uma mudança n'O PROJETISTA, com `NODE_PATH=$(npm root -g)`.
- **Organização (ARQUIVISTA e vizinhas):** o Parar, o segundo clique (`PAD_UTIL.segundoClique`), o caminho colado e o foco depois da ação têm os casos em `extension/scripts/test-arquivista.js` e `test-organizacao.js`, e o que acontece com os arquivos e o projeto (parar, a rede caindo, outro projeto aberto, o desfazer), em `test-arquivista-no-host.js` (só Node): rodar antes de enviar uma mudança n'O ARQUIVISTA, n'O CATADOR, n'O CONTRARREGRA, n'O TIPÓGRAFO ou n'O VERSIONADOR, com `NODE_PATH=$(npm root -g)`. Toda confirmação com um segundo clique usa o `segundoClique`, nunca o clique cru.
- **Fontes (O TIPÓGRAFO e a barra):** onde procurar a fonte que falta na pasta do projeto, o que conta como instalada e o aviso têm os
  casos em `extension/scripts/test-fontes-do-projeto.js` (só Node: `node extension/scripts/test-fontes-do-projeto.js`; rodar antes de enviar uma
  mudança em `extension/regras/fontes-do-projeto.js`, em `fontbank.js` ou em `fontes.jsx`); resolver as fontes na barra e n'O TIPÓGRAFO, o foco depois
  do clique na barra, a dica do botão principal e a lista aberta, em `extension/scripts/test-fontes-e-foco.js` (navegador, com
  `NODE_PATH=$(npm root -g)`: rodar antes de enviar uma mudança nesses pedaços da barra, de `fonts.js` ou de `dropdown.js`).
- **A barra:** o tamanho do manifest (cabe todos os botões, também com o enfeite de fim de ano) e o tour (texto numa linha, `Esc`, ferramenta acesa à vista) têm os casos em
  `extension/scripts/test-barra.js`: rodar antes de enviar uma mudança neles, com `NODE_PATH=$(npm root -g)`. As telas `barra: …` e `tour: …`
  de `ui-states.js` passam pelas checagens de layout (`check-overlap.js` e `check-corners.js`, com o filtro `'^barra|^tour'`).
- **CATEGORIA:** a linha da categoria da atração nova (aba TIPOS DE PROJETO) tem os casos em
  `extension/scripts/test-categoria.js`: rodar antes de enviar uma mudança nela, com `NODE_PATH=$(npm root -g)`.
- **Desempenho:** o relógio de uma janela usa o `vigiar` e lê pelo `PAD_BRIDGE.poll` (só leitura, nunca uma ação). Antes de enviar
  uma mudança na ponte, no `loader.jsx`, num relógio, na árvore de templates, nos ícones ou numa lista longa, rodar
  `node extension/scripts/test-desempenho.js`, com `NODE_PATH=$(npm root -g)`: conta chamadas e idas ao disco, não mede tempo.
- **O PRODUTOR:** exportar, o conflito por seção, o rascunho e o foco ao salvar têm os casos em
  `extension/scripts/test-janela-de-configuracao.js`: rodar antes de enviar uma mudança neles, com `NODE_PATH=$(npm root -g)`.
  Antes dele, sem navegador, `node extension/scripts/test-salvar-por-secao.js [cenas] [semente]` (juntar.js e rascunho.js).
- **A FORMINHA:** o input, o separador, a dica e o desfazer do lote têm os casos em
  `extension/scripts/test-forminha.js`: rodar antes de enviar uma mudança nela, com `NODE_PATH=$(npm root -g)`. O que o
  host apaga no desfazer (`duplicarDesfazer`) fica no `test-preenchimento.js`.
- **Teste:** tudo roda no navegador com `extension/client/js/mock-host.js` no lugar do After Effects. Nada disso é
  teste no After de verdade: dizer isso ao relatar.

## Skills dos agentes

As skills do Matt Pocock, traduzidas para pt-BR, ficam em `.claude/skills/` (veja `.claude/skills/README.md`).
O fluxo do dia a dia: `/grill-with-docs` (interrogatório + glossário) → `/to-spec` → `/to-tickets` → `/implement`.

### Rastreador de issues

As issues ficam nas Issues do GitHub de jmbillard/O-PADEIRO, usadas pelo `gh api` (REST). Veja
`docs/agents/issue-tracker.md`.

### Rótulos de triagem

Os cinco papéis da triagem, com os rótulos em português (`precisa-triagem`, `precisa-info`, `pronto-para-agente`,
`pronto-para-humano`, `wontfix`). Veja `docs/agents/triage-labels.md`.

### Documentos de domínio

Contexto único: um `GLOSSARY.md` (o glossário) e `docs/adr/` na raiz.
Veja `docs/agents/domain.md`.
Antes de explorar o código, ler `docs/agents/mapa-do-codigo.md` (janelas, fluxos, Mac e Windows, checagens); mudou a
estrutura, atualizar o mapa no mesmo commit.
