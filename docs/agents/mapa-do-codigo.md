# Mapa do código

Onde cada coisa mora e por onde ela passa, para começar uma tarefa sem reler o repositório. Os termos são os do
`GLOSSARY.md`; as regras de trabalho, as do `AGENTS.md`. Os pontos são nomes de função:
ache com `grep -n "nome" -r extension`.

**Mudou a estrutura (janela, módulo do host, regra, chamada ao sistema, relógio, arquivo guardado)? Atualize a linha
daqui no mesmo commit.**

## Como o código carrega

O código vive na rede; no computador de cada designer só ficam o manifest e uma página de entrada por janela.

1. `INSTALAR O PADEIRO.jsx` roda no After: `installExtension` grava em `<dados do usuário>/Adobe/CEP/extensions/com.jmbillard.opadeiro.panel`
   o `CSXS/manifest.xml` e, para cada página, uma cópia de `extension/loader/stub.html` com a raiz da rede dentro.
   Monta tudo antes em `….panel.nova`, ao lado, confere, e só então tira a de antes e troca o nome.
   A `.nova` que sobrou de uma instalação parada no meio pode ser a única cópia inteira: volta para o lugar antes de
   tudo ou, se não der, fica até a nova entrar (a passagem dessa vez é a `.nova2`).
   `enableDebugMode` liga o PlayerDebugMode; `saveSharedListPath` grava `shared_config.txt`, que aponta a configuração da equipe.
2. A página local (o stub) procura a raiz na rede (no Mac, também nos volumes `VFX`, `VFX-1`…`VFX-5`) e troca o
   endereço para `<rede>/extension/client/<janela>.html`.
3. `client/js/bridge.js` → `PAD_BRIDGE.call(método, args)`. Na primeira chamada de cada janela, `loadHost` avalia
   `host/loader.jsx`; `PADX_hostState` compara a assinatura (nome + data de cada arquivo de `host/` e `regras/`, lida pelo Node em
   `PAD_NODE.codeFiles`; sem ele, pelo host) e responde `ok`, `load` ou `ocupado` (mudou no meio de um fluxo: confere em 1 min).
4. Com `load`, o After avalia `host/index.jsx`, que inclui, **nesta ordem**: `env` → libs → `regras/` → módulos `.jsx`.
5. `PADX_call(método, argsJson)` (`host/api.jsx`) aplica a configuração (`padApplyConfig`), roda `PADX[método]` e
   devolve JSON `{ ok, data | error, notes }`. `padUndoClose` fecha o grupo de desfazer que sobrar.

- O host é **um só motor para todas as janelas**, e é síncrono: enquanto uma chamada roda, o After fica parado.
- Recarregar o host zera a memória dele (`PADX_run`, `padMigration*`): método novo que guarda estado entre chamadas entra em
  `PADX_flowOf` e `PADX_inFlow` (`loader.jsx`), ou outra janela que abrir recarrega o host no meio.
- `PAD_BRIDGE.poll` é o `call` dos relógios: sem resposta, a consulta igual é aproveitada, e a fila não cresce com o After ocupado.
  Só para leitura repetida; ação, e leitura que confere uma ação, vão pelo `call`. O After ocupado (um render
  longo) não é erro: quem chamou só espera, e a janela não trata nada. Depois de 1, 2, 4… minutos a pergunta vai de novo, e vale a
  primeira resposta.
- O preenchimento aberto segura a recarga do host por 5 minutos desde o último passo ou sinal. O sinal (`fillSignal`, 1/min) é da
  janela que o começou (`{ janela }`, o mesmo do `fillBegin`); o de outra janela não conta.
- O `PAD_NODE.fs` é o do Node com um limite: no máximo 3 operações na rede ao mesmo tempo por janela (o Node tem 4 vagas), para
  sobrar uma para o disco deste computador. É rede: `\\servidor`, `/Volumes` (menos o disco do sistema) e, no Windows, as letras do
  mapa de drives e a do código. Cada servidor, volume ou
  letra usa no máximo 2 das 3: um caído não segura os outros (dois caídos, sim). Quem espera a vaga por 60 s recebe um erro de leitura
  (`ETIMEDOUT`). **Só `ENOENT` e `ENOTDIR` são "não existe"**: outro erro não vira lista vazia nem é gravado por cima (`PAD_NODE.stat` e
  `readdir` com `strict` rejeitam). Código novo usa ele, não o `require('fs')`. A operação já começada e presa segura a vaga até o
  sistema devolvê-la (o Node não cancela): quem lê põe um prazo no que espera e aceita a primeira resposta (`readExisting`, `projetista.js`).
- Filtro com espera (`PAD_UTIL.depoisDeDigitar`): a lista tem de chamar o `guard`, ou o clique vale para a linha de antes.
  O clique cancelado leva junto só o segundo de um clique duplo rápido (200 ms).
- Leitura assíncrona do que a pessoa digita (`PAD_UTIL.leituraDoDigitado`, `util.js`): a pausa, a resposta velha descartada já na tecla,
  a falha e quem espera por ela (o Enter, o copiar) ficam no módulo; a janela diz só o `ler`, o `mostrar` e o `falhou`. Não é para o
  filtro na memória, que usa o `depoisDeDigitar`. N'O PROJETISTA: `leituraDoCampo` (a claquete), `leituraDoOutput` e a do editor; o
  Criar, o Tab e o Enter perguntam ao `noAr()`.
- A barra se recarrega sozinha quando mudam os arquivos da página dela, de `host/` ou de `regras/` (`watchCode`, `bar.js`); as outras janelas, ao reabrir.
- No navegador, com `?mock` na página, `modo-de-teste.js` carrega o `mock-host.js`, que troca o `call` da ponte. Também não há Node.
  Dentro do After o `mock-host.js` nem é pedido.
- Os painéis têm Node (`--enable-nodejs`): `require` existe no After e falta no navegador; todo uso tem um plano B ou um `available()`.
- Alvo do manifest: After 22 (2022) ou mais novo.

## Janelas

Toda página carrega `styles.css`, `componentes.css`, `theme.css`, `motion`, `tooltip`, `bridge`, `modo-de-teste`, `theme`, `util` e
`keys` (a do PROMeiro só tem `promeiro.css`, `tooltip`, `bridge`, `modo-de-teste` e `theme`). O id da janela é `com.jmbillard.opadeiro.<id>`.

| janela | id | página | script principal | css próprio | host | documento |
| --- | --- | --- | --- | --- | --- | --- |
| barra (O PADEIRO) | `bar` | `bar.html` | `bar.js`, `copiar-output.js`, `tour.js` | `bar`, `tour`, `icons` | quase todos | `README.md` |
| A FORMA (preencher) | `panel` | `index.html` | `app.js`, `config-editor.js` | `forma`, `attractions`, `loader` | `preencher.jsx`, `templates.jsx`, `render.jsx` | `docs/templates.md` |
| A FORMINHA (duplicar) | `light` | `light.html` | `duplicar.js` | `duplicar`, `files` | `duplicar.jsx` | `docs/templates.md` |
| O CONFEITEIRO (criar template) | `confeiteiro` | `confeiteiro.html` | `confeiteiro.js` | `confeiteiro` | `confeiteiro.jsx` | `docs/criador.md` |
| O PROJETISTA (janela de projeto) | `projetista` | `projetista.html` | `projetista.js`, `attractions.js`, `shape-anim.js` | `projetista`, `attractions` | `project.jsx` | `docs/projeto.md`, `docs/projetista-fluxo.md` |
| O CATADOR (coletar, religar, migrar) | `catador` | `catador.html` | `catador.js` | `catador`, `attractions`, `icons` | `coletar.jsx`, `migrate.jsx`, `desfazer-a-migracao.jsx` | `README.md` (coletar) |
| O TIPÓGRAFO (fontes) | `fonts` | `fonts.html` | `fonts.js`, `fontbank.js` | `fonts` | `fontes.jsx`, `lib/functions/fonts lib.js` | `docs/fontes.md` |
| O ARQUIVISTA (arquivos) | `files` | `files.html` | `files.js` | `files` | `files.jsx` | `README.md` (arquivos) |
| O CONTRARREGRA (organizar) | `labels` | `labels.html` | `labels.js` | `labels` | `barra.jsx` (`tags*`, `organize*`) | `README.md` (organizar) |
| O ACESSORISTA (buscar) | `finder` | `finder.html` | `finder.js`, `search-index.js` | `finder`, `loader` | `finder.jsx`, `lib/acessorista.js` | `docs/acessorista.md` |
| O ADAPTADOR (conversor de caminhos) | `converter` | `converter.html` | `converter.js` | `converter` | `finder.jsx` (`convertPaths`) | `docs/conversor.md` |
| O VERSIONADOR (versão do After) | `versioner` | `versioner.html` | `versioner.js`, `aepversion.js` | `versioner` | `barra.jsx` (`version*`, `importAep`), `importar-aaf.jsx` | `docs/versionador.md` |
| O PRODUTOR (configuração) | `productions` | `productions.html` | `janela-de-configuracao.js`, `configuracao/*.js` | `janela-de-configuracao`, `loader` | `janela-de-configuracao.jsx`, `configuracao.jsx` | `docs/producoes.md` |
| PROMeiro · produções | `promeiro` | `promeiro.html` | `promeiro-janela.js`, `promeiro.js` | `promeiro` (só ele) | `promeiro.jsx` | `docs/webhook-trello.md` |

O FORNO (`render.jsx`), O ETIQUETADOR (`barra.jsx`: `renameComps`, `renameOutputs`; `lib/functions/rename lib.js`), O CONTINUÍSTA e o logo da Globo
(`brand.jsx`) são só botões da barra. `loader-preview.html` é uma página de desenvolvimento.

Janela fala com janela por um **arquivo de pedido com hora** na pasta de dados (`promeiro-pedido-<para>.json`): quem pede
grava com `promeiroPedir` (o `para` é `buscar`, `conversor`, `configuracao`, `projetista`, `projeto`, `projeto-feito` ou
`templates`; a lista está em `host/promeiro.jsx`), quem atende lê a cada segundo (`PAD_BRIDGE.pedido`; sem o Node,
`promeiroPedido`) e guarda o último `stamp` visto.

### Libs do painel (`client/js`)

| lib | para quê |
| --- | --- |
| `util.js` | ícones, menus, avisos do host (`pad-notes`), loader, `syncFonts`; `segundoClique` (o segundo clique de toda confirmação: sem clique duplo, com pausa), `limparCaminho` (caminho colado com aspas), `guardarFoco` (o foco depois de refazer a tela), `leituraDoDigitado` (a leitura disparada por um campo de texto) |
| `dropdown`, `combo`, `sortable`, `keys`, `tooltip`, `motion` | seletor, campo com lista de sugestões (as teclas e a linha marcada: a última usada, setas ou mouse), arrastar, teclado, dicas, animação do `hidden` |
| `configuracao/*.js` | as abas d'O PRODUTOR (uma por assunto), `juntar.js` (o que gravar por seção) e `rascunho.js` (o que não foi salvo) |
| `clique-duplo.js` | o clique duplo que vale um só nas listas de escolha, nos menus e nas lixeiras (`UM_CLIQUE`), em toda janela (também no PROMeiro) |
| `theme.js` | a aparência, relida a cada 5 s em toda janela |
| `setas.js` | os desenhos de voltar (reta) e de desfazer (curva), os mesmos em toda janela |
| `attractions.js` | atrações, tipos, filmes e projetos recentes para O PROJETISTA e O CONFEITEIRO; índice lido pelo Node |
| `search-index.js`, `local-index.js` | o índice da busca (equipe, cópia) e o índice local |
| `fontbank.js` | conferir e copiar fontes pelo Node |
| `promeiro.js` | a chave do Padeiro, a fila dos avisos, `PAD_PROMEIRO.project` |
| `aepversion.js` | trocar a versão no cabeçalho do `.aep` |
| `aaf.js` | ler o AAF do Premiere e do Avid (o importar da barra): o arquivo composto, os objetos e o modelo simples que o `importar-aaf.jsx` recria em comps |
| `arvore-de-templates.js` | as subpastas de templates pelo Node, com a mesma lista do `PADX.listDir`, numa ordem só (`byName`); o que ele não sabe repetir vem do host |
| `icons/_snapshot.js` | retrato dos ícones (o navegador e a primeira abertura), gerado por `scripts/build-icons.js`; a pasta é conferida por trás (`checkIcons`, `util.js`) |

## Regras compartilhadas (`extension/regras/`, ADR 0005)

ES3 puro, sem After, DOM nem disco; quem chama passa o que leu. Cada uma vira uma global `PAD_*` e `module.exports`.
Todas entram no host; a coluna diz quem usa de fato.

| regra | decide | usada por |
| --- | --- | --- |
| `configuracao` | a tabela de seções: arquivo, padrão, limpeza e nomes antigos de cada chave | host inteiro, janelas que editam ou buscam |
| `juntar-secoes` | o que gravar, o que fica da rede e o que é conflito quando duas pessoas salvam | O PRODUTOR (`juntar.js`), `janela-de-configuracao.jsx` |
| `caminhos` | o lugar de um caminho (rede ou este computador), a chave para comparar, a conversão Mac e Windows e os lugares onde o arquivo que falta pode estar | host inteiro, religar e bolinha do coletar (`coletar.jsx`), O ADAPTADOR |
| `pasta-mais-proxima` | onde o navegador de pastas abre | `project.jsx` (`pastaMaisProxima`) |
| `busca-da-atracao` | a atração pela claquete; o que o Enter faz e a parecida (`enter`, `parecida`) | busca (`attractions.js`), O PROJETISTA, O CONFEITEIRO, `project.jsx` |
| `entrada-no-tipo` | o que o nome digitado vira no tipo | O PROJETISTA |
| `projetos-recentes`, `webhook-do-projeto` | o que registrar, o envio e os avisos da resposta | `project.jsx`, O PROJETISTA |
| `regra-do-renomear`, `nomes-repetidos` | o nome novo; o `_2` | etiquetador, outputs, arquivista, prévia |
| `referencias-de-comp` | reescrever `comp("NOME")` nas expressões | preenchimento |
| `config-do-template` | os blocos e os campos do input, a caixa, o nome da comp e a validação do `_config.json` | host, A FORMA, A FORMINHA (`versoes`), O CONFEITEIRO |
| `preset-de-render` | nome curto, H.264 preferido | `api.jsx`, A FORMA |
| `ultimo-render` | qual render copiar, o texto e a geometria da imagem | `api.jsx`, `copiar-output.js` |
| `fontes-do-projeto` | onde procurar a fonte e como casar o nome | `fontbank.js`, `fontes.jsx` |
| `acento-do-mac` | `LUISAÃÉO` → `LUISÃO` | índice da busca, webhook |
| `texto` | as pontas, o acento e os símbolos do texto | as outras regras e o host |
| `tokens-do-caminho` | os tokens do caminho (`{atracao}`, `{ano}`…) e o nome do `.aep` | O PROJETISTA, O CONFEITEIRO, o preencher |
| `nome-de-pasta` | o nome da pasta nova (sem acento, em maiúsculas) e o que o Windows não aceita num nome (símbolos, ponto no fim, `CON`, `NUL`…) | O PROJETISTA, O ARQUIVISTA |
| `pasta-lixo` | a pasta que não entra nas listas (autosave, OLD, `Thumbs.db`…) | `coletar.jsx`, `templates.jsx`, `project.jsx`, a árvore de templates |
| `destino-na-migracao` | o destino de cada arquivo na migração da pasta | `migrate.jsx`, `desfazer-a-migracao.jsx` |
| `curl` | a linha do `curl` (o plano B do host sem Node) | `web lib.js`, `webhook-do-projeto.jsx` |

## Onde ficam os dados guardados

**Da equipe, na rede:** `O_PADEIRO_GLOBAL_config.json`, ao lado de `extension/`. `padSharedConfigCandidates` acha o arquivo;
`padConfigData` lê (guarda em memória, confere a data no máximo a cada 1,5 s, ou mais com a rede sem responder) e grava a cópia `config_copy.json` neste
computador, usada no modo local ou sem rede. Ler e gravar sempre por seção: `padLerSecao`, `padGravarSecoes` (`configuracao.jsx`).
Salvar grava à parte (`.novo-…`), confere e troca (`padGravarTrocando`, `lib/disco.js`); no instante da troca, o de antes fica em
`<nome>.troca-<hora>-<número>.json` (um nome só daquela troca), que quem lê acha pela lista da pasta (`padArquivoOuTroca`; havendo mais de um, o mais novo; com o arquivo na lista, o "não existe" era velho e nada volta por cima dele). O caminho que veio de um `fsName` se abre ao pé da letra (`padLiteralFile`); o texto que alguém digitou ou gravou, pelo `padFileFromText`: a pasta `A%20B` de verdade não vira a `A B`.
Tirar o arquivo do lugar é a trava entre dois computadores, e a troca não depende de o `File.rename` recusar um nome que existe: quem conserta a troca de quem caiu apaga
antes a passagem dela, e só diz "salvo" quem ainda achou o de antes no nome da sua troca. O `antes` ({ texto, data }) recusa com `#PAD_065` se outra pessoa gravou. O salvar do editor compara antes o que está na rede com a lista que o editor recebeu, guardada na memória pelo `stamp` (`padStampDaLista`, `padListaMostrada`): a data sozinha pode vir velha (o cache da rede) ou não vir. A versão anterior fica no `.bak.json`. Para religar e para comparar outputs, a chave é a
`padChaveDoLugar` (`lib/disco.js`: a regra `PAD_CAMINHOS.chaveDoLugar`, com o servidor, o disco e os volumes montados); a `chave` junta servidores e serve para saber se algo está dentro da pasta do projeto. O que é acessório grava pelo `padGravarAcessorio` (avisa, não lança).

**Deste computador:** `Folder.userData/O PADEIRO script` (`~/Library/Application Support` no Mac, `%APPDATA%` no Windows;
a constante é `scriptPreferencesPath`):

| arquivo | conteúdo |
| --- | --- |
| `computador_config.json`, `computador_personalizado.json`, `computador_links.json` | ajustes, aparência e barra, meus links |
| `computador_promeiro.json`, `promeiro-fila.json`, `promeiro-recusadas.json` | a chave, a fila dos avisos, as recusadas |
| `shared_config.txt`, `config_copy.json`, `selected_production.json` | ponteiro da equipe, cópia, produção escolhida |
| `busca_copia.json`, `indice_local.json` | a cópia do índice da busca; o índice local |
| `projetos-registrados.json`, `arquivista_desfazer.json`, `log_pendente.json` | marcas do registro, desfazer (e o que falta religar), registro de uso à espera |
| `promeiro-pedido-<para>.json` | os pedidos entre janelas, um arquivo por `para` |
| `temp/` | temporários (`tempPath`) e as listas de templates |

**No projeto (`.aep`):** os dados do padeiro (`lib/functions/metadata lib.js`). **Ao lado do template:** `_config.json`,
`_preview.png`, `FONTS`, `_script.js`. **No `localStorage` de cada janela:** só preferência de tela e atalhos de memória
(tema, última pasta, tamanho). Os arquivos antigos (`machine_config.json`, `personal_config.json`…) ainda são lidos: `ARQUIVOS_ANTIGOS`.

## Fluxos

Formato: função do painel → método do host.

- **Preencher** (`app.js`): `startFill` → `fillBegin` → `fillStep` (um por versão) → `fillFinish` (grava o registro de uso,
  `padWriteRegistroDeUso`, `registro-de-uso.jsx`); `undoFill` → `fillUndo`.
  Depois `createQueue` → `queueBegin`/`queueStep`, e `finishRun` → `runEnd` (roda o `_script.js` do template).
  A lista de templates é lida por `readTemplateTree` → `mountInfo`, `mountPath`, `listDir` (a pasta de cima) e
  `PAD_ARVORE_DE_TEMPLATES.leitor` (as subpastas).
- **Duplicar** (`duplicar.js`): `read` → `duplicarRead`; `plan` → `duplicarPlan`; `fill` → `duplicar` (um por versão, com o mesmo
  `lote`, que o host anota em `PADX_duplicarLote`); `desfazer` → `duplicarDesfazer` (tira só as comps do lote, pelo item).
- **Projeto novo** (`projetista.js`): `ATR` acha a atração no índice; `entradaNoTipo` aplica a regra; `readFolders` lê pastas
  pelo Node; `planCriar` → `projectPlan`; `create` → `projectCreate` (`padNewProjectPlan`, `padColetarStructure`,
  `padCheckWritable`, salva). Já na pasta: `openPicked` → `projectOpenFile`. Editar: `editorSave` → `projectSave`.
  Antes de montar no Mac, `PAD_BRIDGE.prepararMontagem` testa a porta 445 pelo Node → `servidoresParaMontar`, `servidorFora`.
- **Webhook do projeto:** a resposta de criar ou abrir traz `envio`; `webhookDoProjeto` → `sendEnvio` tenta o PROMeiro, depois o
  n8n pelo Node (`postJson`) e, sem Node, `projectWebhook` (curl, trava o After até 8 s).
- **Registro dos recentes** (`bar.js`): `watchProject` nota outro `.aep` → `syncRegistro` → `projectRegistro` → PROMeiro ou n8n.
- **Coletar (a barra e a janela):** `PAD_BRIDGE.coletarEmPassos` (`bridge.js`): `coletarBegin` → `coletarStep` até acabar →
  `coletarEnd`. O passo trabalha até `ms` e devolve em `resta` o que falta; a sequência longa para no meio e continua
  (`padCopySequence`). Cada coleta (a barra e O CATADOR podem coletar juntos) e cada busca do religar têm um número
  (`padFluxoNovo`, `lib/projeto-aberto.js`), pedido em cada passo e no fim. `padCopias` lembra o que já foi copiado ou
  comparado desde que o After abriu: sem mudar o tamanho e a data, não lê de novo. A janela (`catador.js`) lista com `coletarList`. `coletarProject` (de uma vez) fica para o painel aberto
  antes disso.
- **Religar:** `findMissing` → `coletarReligarFind`; `religar` → `coletarReligar`.
- **Migrar:** `openMigration` → `migratePlan`; `setAllProjects` → `migrateRead*`; `migrate` → `migrateBegin`/`Step`/`End` e
  `migrateOthers*`; `undoMigration` → `migrateUndo`. O diário (`_migracao_padeiro.andamento`) é anotado antes de cada
  lote e no fim vira o registro (`_migracao_padeiro.json`), na pasta migrada. O desfazer está em `desfazer-a-migracao.jsx`.
  O padeiro de antes também desfaz este registro, e apaga sem conferir o que está em `copies`, `project` e `backups`: as
  cópias e o projeto vão em `deFora` e `aberto` (letras `f` e `o` do diário), e a `date` é sempre 1 (a de verdade, em
  `data`). Campo novo no registro: conferir antes o que a versão de antes faz com ele (`padMigrationGravar`).
- **Renomear comps e outputs:** barra → `renameComps`, `renameOutputs` → `lib/functions/rename lib.js` → regra.
- **Renomear arquivos** (`files.js`): `load` → `filesList`; `rename` → `filesRename` em lotes de 10 e um `filesReligar` no fim com os `ops` de todos eles; `undo` → `filesUndo`. O lote em andamento sempre termina: o Parar (`parar`; o botão principal troca, `botaoOcupado`) e a falha no meio saem do laço entre dois lotes e religam o que foi renomeado. `travar` trava a janela enquanto roda. O registro (`arquivista_desfazer.json`) é um só: o lote é anotado antes de mexer no disco (`previstas`) e conferido se o After cair (`padFilesAcertar`); `vez` junta os lotes de uma renomeação; `religar` guarda as trocas que o projeto ainda não acompanhou (vazio: nada falta), e o `filesList` religa por elas (`padFilesReligarDoRegistro`; nesse religar atrasado o item que abre não é tocado, só avisado).
- **Copiar output** (`bar.js`, `copiarOutput`): `ultimoRender` lê a fila (sem a hora nela, `padHorasDosArquivos` pergunta ao disco, com um tempo
  por volume, e `padConferirSobras` confere a data velha); o Node lê tamanho e data (`disco`; as sequências, uma de cada vez;
  o volume mudo por 15 s é solto; aos 3 s, `lerComAndamento` mostra a contagem e o clique no botão cancela), desenha no canvas
  (`desenhar`) e põe na área de transferência pelo script do sistema (`peloSistema`).
- **Fontes:** `fontsProject` lista; `PAD_FONTBANK.check` e `upload` conferem e copiam pelo Node; `fontsInstalled` confere o que já está instalado e
  `fontsInstall` instala; `fontsReplace` troca; `padFontsSync` faz o After reler.
- **Busca de caminhos** (`finder.js`): `loadPaths` → `searchInfo`, depois a cópia pelo Node ou `searchCopy`, e o download
  pelo Node ou `searchDownload`. **Busca nos textos:** `loadTexts` → `textCompList`, `textIndexChunk`.
- **Configuração** (`janela-de-configuracao.js`): `save` → `saveConfiguracaoDaEquipe` com só as seções mudadas e a base de cada uma
  (`configuracao/juntar.js`; no host, `padSalvarPorSecao` lê, junta e grava, e tenta de novo se outra pessoa gravou no meio), `savePrefsDesteComputador`, `savePrefsPersonalizadas`, `saveLinksDesteComputador`. O que não foi salvo fica no
  localStorage, um rascunho por janela e por arquivo da equipe (`configuracao/rascunho.js`; o arquivo é o `equipe` da resposta de
  `configuracaoDaEquipe`).

## Mac e Windows

O sistema: `appOs` (`'Mac'` / `'Win'`) no host, `process.platform` no Node, `navigator.platform` no painel.

### Caminhos

| forma | exemplo |
| --- | --- |
| Windows, letra do mapa de drives | `L:\…` |
| Windows, rede | `\\servidor\VFX\…` |
| Mac | `/Volumes/VFX/…`, ou `/Volumes/VFX-1`…`-5` quando o mesmo compartilhamento monta de novo |

- Gravar e comparar **sem** o sufixo do volume: `padNoVolumeSuffix` (host), a troca do `-[1-5]` em `bridge.js`. Usar o disco **com** o
  volume certo: `resolveMacVolumePath`, `padResolvedPath` (nunca monta: para o que roda sozinho), `padMountedPath` (monta: só após um clique).
- Mostrar: `padDisplayPath`. Converter: `PAD_CAMINHOS.paraMac`, `paraWin` e `normalizar` (`regras/caminhos.js`). O mapa vem da configuração (`DRIVE_MAP`, `PAD_SHARE_SERVERS`).
- No Mac, perguntar por uma pasta de rede que não existe deixa o "não existe" lembrado por segundos: usar `padListedFolder`.
- Nomes do Mac chegam em NFD (acento separado): `PAD_ACENTO_DO_MAC.consertar` e `PAD_REGRA_DO_RENOMEAR.composeAccents` no host, `normalize('NFC')` no painel. Os discos dos dois não diferenciam a caixa.
- A página do painel no Windows pode vir de `file://servidor/share` (`location.host` preenchido) ou de `C:/…`: `hostFolder`, `codeRoot`.

### Chamadas ao sistema

| onde | Mac | Windows | cuidado |
| --- | --- | --- | --- |
| `psMountShare` (`lib/acessorista.js`) | `osascript` `mount volume` | não monta | o já montado vale antes (`psMountedSharePath`, o servidor de nome exato primeiro; sem ele, o `psMesmoServidor`; na dúvida, nenhum); servidor fora abre um diálogo que trava o After; `psServidorResponde` testa antes com `nc` |
| `psMountedSharePath`, `padMontados` (`coletar.jsx`) | `/sbin/mount` | `net use` | saída do Windows no idioma e na página de código dele |
| `openFolder` (`file system lib.js`) | `open` | `explorer` | caminho entre aspas, menos a raiz do drive (`L:\`); o `fsName` não passa pelo decode |
| `copyToClipboard` (idem) | `pbcopy` com `LANG` UTF-8 | PowerShell `Set-Clipboard` | texto por arquivo temporário; BOM no Windows |
| `peloSistema` (`copiar-output.js`) | `osascript` JXA, `client/scripts/copiar-mac.js` | PowerShell, `copiar-win.ps1` | script copiado para o temporário; argumentos por `execFile` |
| `installMacFonts`, `installWinFonts` (`fonts lib.js`) | cópia em `~/Library/Fonts` + `padRegisterMacFonts` (JXA) | PowerShell, pasta Fonts do Shell | script em arquivo; BOM no Windows; texto do PowerShell por `padPowerShellText`; só conta como instalada a que aparece em `padSystemFontFolders` (`unconfirmed`: as outras). Já instalada = o mesmo nome; com outro tamanho, só entra se for a que falta no projeto (`padFontsToSend`), uma vez por sessão no Windows: a de mesmo nome que é outra fonte entra ao lado (`Bold_2.ttf` no Mac) |
| `padEnsureFolder`, `padStageFolder` (`lib/disco.js`) | `mkdir`, `mv -n`, `cp -R`, `rm -rf` | `mkdir`, `move`, `xcopy`, `rmdir` | criadas à parte e movidas, por causa do "não existe" lembrado |
| `stageDir` (`fontbank.js`) | `mv -n`, `cp -R`, `rm -rf` | `robocopy` | pelo `PAD_NODE.exec` (`execFile`): o caminho vai como argumento |
| `padMoveFile` (`lib/disco.js`) | `mv -n` | `move /Y` | confere que o destino não existe antes |
| `padFolderPeek` (`project.jsx`) | `ls` | `dir /b` | só para o texto do erro |
| `padCurl` (`web lib.js`): registro de uso (`sendToWebhookWithCurl`), `padSearchDownload`, `projectWebhook` | `curl` | `cmd /c curl.exe` | a linha vem de `regras/curl.js`; plano B do Node; corpo do POST por arquivo e limites de tempo |
| `openWebSite`, `getURLContent`, `unzipContent`, `zipContent` (`lib/scripts-de-template/arquivos-e-pastas.js`) | shell | PowerShell | chamadas pelos `_script.js`: manter nome e assinatura |
| `removeExtensionFolder`, `enableDebugMode` (instalador) | `rm -rf`, `defaults write` | `rmdir`, `reg add` | |

Citar argumentos: `psShellQuote` no Mac; no Windows, aspas duplas com as `"` do valor retiradas. Um argumento com acento
pelo `callSystem` do Windows passa pela página de código: levar por arquivo UTF-8.

## Trabalho recorrente

O que chama o host para o After pelo tempo da chamada. "à vista" = só com `!document.hidden`. Todo relógio usa o `vigiar`
(`bridge.js`: a volta nova só marca depois da resposta) e lê pelo `PAD_BRIDGE.poll`. O pedido entre janelas é lido pelo Node
(`PAD_BRIDGE.pedido`), sem o host; sem o Node, `promeiroPedido`.

| janela | função | período | chama |
| --- | --- | --- | --- |
| toda janela com tema | `refresh` (`theme.js`) | 5 s, à vista | `appearance` |
| barra | `watchProject` | 2 s (escondida, 1 em 3) | `projectStatus`; se mudou, fontes e registro |
| barra | `loadLinks` | 4 s, à vista | `barLinks` |
| barra | `watchColetar` | 5 s após a última, à vista | `coletarStatus` |
| barra | `watchCode` | 5 min e ao passar o mouse (30 s) | datas pelo Node (plano B: `cep.fs`), sem o host |
| barra | `PAD_PROMEIRO.flush` | 3 min | fila dos avisos |
| O PROJETISTA | `refresh` | 1,5 s, à vista | `projectCurrent` |
| O PROJETISTA | `watchModo` e `watchPedido` | 1 s cada, à vista | arquivo de pedido, sem o host |
| O PROJETISTA | `loadRecentes` | 60 s | rede pelo Node; `searchInfo` |
| A FORMA | `watchProduction` / `watchPedido` | 2 s / 1 s, à vista | `selectedProducao` / arquivo de pedido, sem o host |
| A FORMA | `signalRun` | 60 s, também escondida | `fillSignal`, só com um preenchimento aberto |
| A FORMINHA, O CONTRARREGRA | `read`, `pollSelection` | 1,5 s, à vista | `duplicarRead`, `tagsSelection` |
| O CATADOR | `load` | 4 s, à vista | `coletarList` com a `chave` da última leitura (`{ igual: true }` sem mudança no projeto, na configuração e nos volumes); inteira, com `migrateState`, no foco, depois de uma ação e a cada 60 s (até 5 min, se ler demora) |
| O VERSIONADOR | `load` | 4 s, à vista | `versionInfo` |
| O TIPÓGRAFO | `load` | 5 s, à vista | `fontsProject` com a `chave` da última leitura (`{ igual: true }` sem edição no projeto); inteira no foco e a cada 60 s |
| O ACESSORISTA, O ADAPTADOR, O PRODUTOR | `watchRequestedTab`, `watchRequest` | 1 s, à vista | arquivo de pedido, sem o host |
| PROMeiro · produções | `tick` / `filaTick` | 30 s à vista / 8 s com ações guardadas | rede do PROMeiro |

As janelas também releem ao ganhar o foco.

Com o servidor sem responder e o volume ainda montado, cada ida à rede para o After por segundos. Um relógio só repete a pergunta que
demorou depois de 10 vezes o que ela levou, até 2 min (`padSemInsistir`, `lib/disco.js`; a configuração, `padConfigData`); a
pessoa pergunta sempre. Quem diz que é o relógio é o `poll` (o terceiro argumento do `PADX_call`): a primeira pergunta de cada
método ao abrir ou depois do foco, e todo `call`, são da pessoa. O `call` (a ação) também confere a
configuração de novo se ela tinha caído na cópia deste computador. A leitura inteira que a pessoa pede vai pelo
`poll(método, args, true)`: vale como o `call`, mas é pedida de novo se a resposta se perde (a ação, nunca), e não prende o relógio. Mostrar ou comparar um caminho usa o `padPathSemDisco`; o `padPath` procura o volume na rede.

## Checagens

`node extension/scripts/rodar.js` roda as que cobrem o que mudou (`rodar.js`: a escolha, o prazo, a fila; `chromium-escolhido.js` e
`outro-dia.js` são carregados antes de um teste, sem mexer nele). A tabela `bateria.js` diz, para cada uma, os arquivos que cobre, o tempo e se usa
o navegador: o `rodar.js --tudo --quais` mostra os tempos. Aqui, o assunto de cada uma: o caso novo entra no teste dele.

| script (`extension/scripts/`) | cobre |
| --- | --- |
| `check-bateria`, `test-rodar` | a tabela inteira (todo script nela, todo arquivo do painel, do host e das regras coberto); o `rodar.js` com checagens de mentira |
| `check-alertas`, `check-ternary`, `check-funcoes-do-host`, `check-codigos-de-erro` | análise do texto do host e das regras (no `check-ternary`, também a sintaxe fora do ES3 e as palavras reservadas como nome; os códigos `#PAD_xxx` contra a tabela do README) |
| `check-glossario` | código, telas e documentos |
| `test-regras` | todas as regras e as entradas de `REGRAS` |
| `test-preenchimento`, `test-montagem`, `test-scripts-de-template`, `test-avisos-do-host` | o host de verdade em `vm`, com After, Mac ou disco de mentira: o `fillBegin`/`fillStep`/`fillFinish` e o que o desfazer do lote apaga (`duplicarDesfazer`); o projeto novo (`projectPlan`, `padNewProjectPlan`) e os volumes; os `_script.js`; os avisos do coletar |
| `test-arquivos-do-host` | os arquivos do host (o coletar, a configuração da equipe, abrir pasta, o instalador) num disco na memória |
| `test-coletar-e-migrar` | os passos do coletar e da migração, com outro projeto aberto no meio, o desfazer da migração e o Salvar d'O PROJETISTA no host |
| `test-configuracao-da-equipe` | gravar e ler a configuração da equipe num disco que falha; as gravações do host |
| `test-importar-aaf` | importar um AAF: o `aaf.js` contra os exemplos de `scripts/aaf/` (refeitos pelo `gerar.py`) e contra arquivos cortados e embaralhados; e o `importar-aaf.jsx` num After de mentira, no Mac e no Windows |
| `test-arquivista-no-host` | O ARQUIVISTA: o `files.js` com o host de verdade em `vm`, num disco que cai e volta: parar, continuar, desfazer, outro projeto aberto e cenas ao acaso de semente fixa |
| `test-mac-e-windows` | o host com o sistema trocado (a linha do `callSystem`, `File.name` codificado, a pasta com `%` no nome, as fontes no Windows), as teclas e os atalhos, o CSS acima do Chromium 88, os instaladores de desenvolvimento |
| `test-contraste-e-setas` | 4,5:1 do texto pelas variáveis de cor, nos dois temas e em alguns temas de cores; a seta de voltar e a de desfazer |
| `test-fontes-do-projeto` | onde procurar a fonte que falta na pasta do projeto, o que conta como instalada e o aviso |
| `test-contrato-dos-webhooks` | `projetos-recentes`, `filmes-recentes` e `buscar` contra o formato e as respostas gravadas de `scripts/contrato/` |
| `test-salvar-por-secao` | O PRODUTOR sem navegador (`juntar.js` e `rascunho.js`): a base de cada seção só avança com a tela (casos e cenas ao acaso, com três pessoas: `[cenas] [semente]`), a data das faixas e o rascunho (mapa de drives trocado, armazenamento cheio) |
| `test-painel` | pedaços do painel em Node, sem navegador: o vigia (`PAD_UTIL.vigiar`), a leitura do digitado (`PAD_UTIL.leituraDoDigitado`), a cópia do índice da busca, o banco de fontes, a chave do Padeiro e a fila do `mock-host.js` |
| `test-desempenho` | conta as chamadas ao host, as idas ao disco e os pedidos na fila, e não o tempo: a ponte, a carga do host (`loader.jsx`), os pedidos, os relógios, a árvore de templates, as fontes do projeto, os ícones e as listas longas |
| `test-barra` | a barra no navegador: o tamanho do manifest (cabe tudo, também com o enfeite de fim de ano), os avisos e o tour (texto numa linha, `Esc`, a ferramenta acesa à vista) |
| `test-fontes-e-foco` | resolver as fontes na barra e n'O TIPÓGRAFO (já instaladas, sem confirmação), o foco depois do clique na barra, a dica do botão principal, a lista aberta (`dropdown.js`) |
| `test-janela-de-configuracao` | O PRODUTOR no navegador com o mock: exportar, o conflito por seção, o rascunho e o foco ao salvar |
| `test-categoria` | a linha da categoria da atração nova (aba TIPOS DE PROJETO) |
| `test-forminha` | A FORMINHA no navegador com o mock: o input, o separador, a dica, os blocos, o foco, o mínimo e o desfazer do lote |
| `test-arquivista`, `test-organizacao` | O ARQUIVISTA e as janelas vizinhas (O CATADOR, O CONTRARREGRA, O TIPÓGRAFO, O VERSIONADOR…): o Parar, o segundo clique (`PAD_UTIL.segundoClique`), o caminho colado e o foco depois da ação |
| `test-projetista` | O PROJETISTA no navegador com o mock: o editor, os pedidos da janela PROMeiro, o Tab (`SO=R1`: só os casos que começam assim) |
| `test-ja-na-pasta`, `test-output-da-subpasta` | o .aep que já existe na pasta fica marcado (o plano do projeto novo e a lista); o output segue a subpasta da pasta do projeto |
| `check-corners`, `check-footers`, `check-focus-crop`, `check-overlap`, `check-scroll-corners`, `check-selecao` | as telas de `ui-states.js` (o `rodarTelas`; falham também quando uma tela não deu para medir). O `check-selecao` confere o realce do texto selecionado nos campos e o da linha com o mouse ou a seta nas listas |
| `conferir-webhooks-reais` | à mão, fora do `rodar.js`: chama os webhooks de verdade (só GET; o de `buscar` importa as mensagens novas do Teams, como toda busca); a base vem do argumento; o gestor roda antes de cada envio ao main |
| `e2e-promeiro`, `e2e-janela` | à mão: o servidor do PROMeiro de verdade (pede o repositório TEXTAO, `PROMEIRO=`) |

O que nenhuma cobre: o After, o ExtendScript, a rede e os comandos de cada sistema. `ui-states.js` não tem telas do `promeiro.html`.
As telas de documentação saem de `doc-media.js`.
O ano de um caso ou do `mock-host.js` que dependa de hoje sai do relógio, nunca escrito: o `--dia=2027-01-01` acha o que está escrito.
Um teste à mão: `NODE_PATH=$(npm root -g) node extension/scripts/<teste>.js` (o NODE_PATH, só nos de navegador).

## Armadilhas

- **ES3 no host e nas regras:** sem `let`, arrow, `trim`, `Array.indexOf`, `Object.keys` nem `normalize`; o ternário encadeado agrupa errado.
- **Codificação:** os fontes são UTF-8, uns com BOM e outros sem; `lib/JSON lib.js` é UTF-16 LE com CRLF e `brand.jsx` tem CRLF. Preserve a de
  cada arquivo ao editar (o `grep` pula o UTF-16). Não há `.gitattributes`.
- **`fsName` × `name`:** no ExtendScript, `File.name` vem codificado (`%20`); mostrar com `displayName` ou decodificar com
  `padDecodedName(ref)` (`lib/disco.js`), a única função para isso: o `decodeURI` deixa `%26` (&) e `%23` (#). `fsName` já vem decodificado.
- **Cache da configuração:** depois de gravar, `padConfigInvalidate`; quem lê não altera o objeto.
- **Chamada longa:** dividir em começar / passo / terminar, como `fill*`, `coletar*` e `migrate*`, para o After respirar entre uma e outra. No
  meio o designer pode abrir outro projeto: `padGuardarProjeto` no começo e `padConferirProjeto` em cada passo e no fim (`lib/projeto-aberto.js`).
  O estado entre os passos é declarado `var x = x || null`, para o host recarregado no meio não o perder.
- **Pasta de rede e internet:** preferir o Node do painel (ADR 0003); o host fica com o plano B.
- **CSS do After 2022:** o CEP 11 é o Chromium 88 (sem `color-mix()`, `:has()`, `scrollbar-gutter`, `accent-color`); o plano B é uma
  classe, um token `rgb(var(--x-rgb) / n%)` ou um `@supports not`. O `<button>` do 88 não estica: pede `align-items: stretch` e, com `inset: 0`,
  largura e altura. Os testes nele: `rodar.js --chromium=88` (baixa o snapshot 827102 na
  primeira vez, em `~/.cache/o-padeiro`). Para ver uma tela: `chromium.launch({ executablePath, ignoreDefaultArgs: ['--hide-scrollbars'] })` com ele.
- **Caminho em texto no host:** `new File(texto)` e `new Folder(texto)` decodificam: um `%20` de verdade no nome viraria espaço. O ponto único é o `padFolderFromText` (`file system lib.js`): sem `%XX`, é o `new Folder`; com ele, a leitura que existe ou a que chega mais fundo no disco. O `padEnsureFolder`, o `padPathOnDisk` e o `padDisplayPath` passam por ele; para o caminho já lido do disco (um `fsName`, ou montado a partir de um), `padLiteralFile` ou `new Folder(padLiteralPath(…))`. O ARQUIVISTA, o coletar, o migrar, o desfazer, o projeto novo e o salvar usam a pasta com `%20` de verdade no nome.
- **Rede que recusa criar pasta:** o `padEnsureFolder` lembra a recusa por 15 s (`PAD_PASTA_RECUSADA`) e as outras pastas do mesmo lugar são tentadas uma vez só, sem as esperas. Vale só dentro da operação (`PAD_OPERACAO`, no `PADX_call`) e do compartilhamento; no render e n'A FORMA, cada output começa do zero (`padReachOutputFolder`).
- **CEP no Mac:** `title` não mostra dica (`tooltip.js`) e as teclas precisam de registro (`keys.js`).
- **Mock:** método novo do host precisa também existir em `mock-host.js`, ou a janela quebra no navegador e nos testes.
