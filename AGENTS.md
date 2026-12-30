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

- **As checagens, num comando só:** antes de enviar, `node extension/scripts/rodar.js`. Ele vê o que mudou contra a
  `origin/main`, roda só as checagens que cobrem aqueles arquivos e diz quais e por quê (`--quais` só mostra; um nome roda só
  aquela; `--rapidas`, todas as do Node; `--tudo`, todas; `--dia=2027-01-01` e `--chromium=88`, noutro dia e no Chromium do
  After 2022; o resto está no começo do arquivo). Não se roda a bateria inteira a cada mudança. Quem cobre o quê está numa
  tabela só, `extension/scripts/bateria.js`: teste novo, uma linha nela (o `check-bateria.js` cobra). A mudança no `.js` que
  mexe no layout pede o `--layout`, que ele não adivinha. Captura só quando muda o que aparece na tela. O GitHub roda as
  `--rapidas` a cada envio à main e em cada pull request.
- **O caso novo entra no teste do assunto** (o que cada um cobre está no `docs/agents/mapa-do-codigo.md`): regra nova ganha uma
  entrada em `REGRAS` no `test-regras.js`; o que muda entre Mac e Windows, no `test-mac-e-windows.js`; tela nova, no
  `ui-states.js`. O que já existia e quebra uma regra fica como exceção conhecida, comentada no começo do script da checagem.
- **Host (ExtendScript, ES3):** sem ternário encadeado, sem sintaxe moderna e sem as funções do ES5 que o
  ExtendScript não tem (`forEach`, `map`, `Object.keys`, `Array.from`…, fora as que o host define antes), também em
  `extension/regras/`. Palavra reservada do ES3 (`final`, `int`, `char`, `class`…) não vira nome de variável, função,
  parâmetro ou propriedade: o host inteiro deixa de carregar (`#PAD_067`), e o `check-ternary.js` acusa. A função ou o `PADX.*` chamado e não definido só dá erro no After na hora em que a linha roda, e a
  função global definida duas vezes vale a última: o `check-funcoes-do-host.js` acha as duas. Código `#PAD_xxx` novo ou mudado
  entra na tabela do README, com mensagem do mesmo sentido.
  As checagens do host leem o código pelo pacote `typescript` (`npm i -g typescript`): sem ele, saem com erro.
  O host nunca abre a caixa do After (`alert`, `confirm`, `prompt`, `new Window`) nem usa o kaomoji do padeiro
  antigo: o aviso vai ao painel (`padAviso`, `warnings` na resposta ou `Error('#PAD_xxx - …')`).
- **Outro projeto aberto no meio:** o coletar, a migração e o desfazer dela conferem o projeto em cada passo
  (`padGuardarProjeto`).
- **Gravação de arquivos no host:** à parte e com a troca no fim (`padGravarTrocando`): outro computador pode ler no meio, e o
  arquivo ilegível não é regravado.
- **Regras compartilhadas (ADR 0005):** as regras puras do domínio ficam em `extension/regras/`, em ES3, sem After e
  sem DOM (o host inclui por `#include`, o painel por `<script>`).
- **Scripts de template:** o `_script.js` de um template, na rede, roda no host (`PADX.runEnd`) e chama as funções
  globais do padeiro antigo, que ficam em `extension/host/lib/scripts-de-template/` (um arquivo por assunto; a lista
  em `docs/scripts-de-template.md`): não renomear nem apagar.
- **Guia de UI:** `docs/guia-ui.md` vale para toda janela e todo mockup. Ex.: item escolhido numa lista ganha fundo
  suave, nunca uma faixa de cor num lado só.
- **Glossário no código:** os termos do `GLOSSARY.md` valem também para nomes de variáveis, funções, classes, chaves
  guardadas, arquivos e ids; os termos em `_Avoid_` não entram em código novo e saem do código que for mexido. Chave
  guardada que muda de nome: o padeiro lê a antiga e grava a nova. No código, os termos do domínio (os do glossário)
  ficam em português e o resto, a parte técnica, em inglês (`prefix`, `path`, `load`, `save`…), como em
  `savePrefsDesteComputador`. O `check-glossario.js` acha os termos evitados no código, no texto visível e nos documentos.
  Exceção nova só declarada e comentada no começo do script.
- **Output do projeto:** o output segue a subpasta da pasta do projeto (O PROJETISTA).
- **JÁ NA PASTA:** o .aep que já existe fica marcado (Abrir projeto), em qualquer caixa de letras.
- **Os webhooks d'O PROJETISTA:** o formato das respostas de `projetos-recentes`, `filmes-recentes` e `buscar` é um
  contrato (`extension/scripts/contrato/`: o formato e as respostas gravadas, com todos os valores fictícios).
  Antes de cada envio ao main, o gestor roda `node extension/scripts/conferir-webhooks-reais.js <base dos webhooks>`
  (à mão e fora do `rodar.js`: chama os webhooks de verdade, só por GET; o de `buscar` também importa as mensagens novas do
  Teams e apaga os arquivos já lidos, como toda busca do painel; a base vem do argumento, nunca do repositório).
- **Segundo clique:** toda confirmação com um segundo clique usa o `PAD_UTIL.segundoClique`, nunca o clique cru.
- **Desempenho:** o relógio de uma janela usa o `vigiar` e lê pelo `PAD_BRIDGE.poll` (só leitura, nunca uma ação).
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
