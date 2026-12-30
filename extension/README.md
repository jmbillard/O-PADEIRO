# 🛠️ O PADEIRO — desenvolvimento

guia do código da extensão. o guia de uso está no [README principal](../README.md).

a extensão é um pacote **CEP** (Common Extensibility Platform) para o After Effects 2022+: painéis em HTML / CSS / JS (o *client*) que conversam com o After Effects através de ExtendScript (o *host*).

<br>

## 📍 os painéis

todos os painéis vêm do mesmo pacote (`CSXS/manifest.xml`) e carregam o mesmo host. a barra e a janela PROMeiro · produções são painéis acopláveis (`<Type>Panel</Type>`); as outras ferramentas são janelas que não acoplam (`<Type>Modeless</Type>`). a PROMeiro · produções tem o visual do PROMeiro (`css/promeiro.css`, com as fontes dele em `client/fonts/promeiro/`, licença OFL), e não o do Padeiro.

| painel (menu `Window` > `Extensions`) | id | página | script | porta de depuração |
| --- | --- | --- | --- | --- |
| O PADEIRO (barra) | `com.jmbillard.opadeiro.bar` | `bar.html` | `js/bar.js` | 8089 |
| A FORMA | `com.jmbillard.opadeiro.panel` | `index.html` | `js/app.js` | 8088 |
| O ACESSORISTA | `com.jmbillard.opadeiro.finder` | `finder.html` | `js/finder.js` | 8090 |
| O ADAPTADOR | `com.jmbillard.opadeiro.converter` | `converter.html` | `js/converter.js` | 8091 |
| O PRODUTOR | `com.jmbillard.opadeiro.productions` | `productions.html` | `js/janela-de-configuracao.js` | 8092 |
| O CONFEITEIRO | `com.jmbillard.opadeiro.confeiteiro` | `confeiteiro.html` | `js/confeiteiro.js` | 8093 |
| O PROJETISTA | `com.jmbillard.opadeiro.projetista` | `projetista.html` | `js/projetista.js` | 8094 |
| O TIPÓGRAFO | `com.jmbillard.opadeiro.fonts` | `fonts.html` | `js/fonts.js` | 8095 |
| O CATADOR | `com.jmbillard.opadeiro.catador` | `catador.html` | `js/catador.js` | 8096 |
| O VERSIONADOR | `com.jmbillard.opadeiro.versioner` | `versioner.html` | `js/versioner.js` | 8097 |
| O CONTRARREGRA | `com.jmbillard.opadeiro.labels` | `labels.html` | `js/labels.js` | 8098 |
| O ARQUIVISTA | `com.jmbillard.opadeiro.files` | `files.html` | `js/files.js` | 8099 |
| A FORMINHA | `com.jmbillard.opadeiro.light` | `light.html` | `js/duplicar.js` | 8100 |
| PROMeiro · produções | `com.jmbillard.opadeiro.promeiro` | `promeiro.html` | `js/promeiro-janela.js` | 8101 |

os ids seguem o glossário: a janela de projeto é `projetista`, o criador de templates é `confeiteiro` e a janela do coletar é `catador`. id que muda de nome é outra janela para o After: o instalador tira as antigas (a lista `OLD_IDS` em `INSTALAR O PADEIRO.jsx`) e o que o After guardava delas (tamanho e posição) volta ao padrão. o `<Size>` de cada janela no manifest é o tamanho recomendado, o mesmo da tabela de tamanhos do [README principal](../README.md#-a-turma); as checagens de interface (`scripts/check-*.js`) abrem cada tela nele (`windowSize` em `scripts/ui-states.js`).

<br>

## 📍 estrutura

```text
O-PADEIRO/
├─ INSTALAR O PADEIRO.jsx        → instalador do carregador (File > Scripts > Run Script File... no After Effects)
├─ O_PADEIRO_GLOBAL_config.json  → a configuração da equipe COMPARTILHADA (só na pasta da rede; fora do repositório)
├─ docs/images/                  → imagens da documentação
└─ extension/
   ├─ CSXS/manifest.xml          → os 14 painéis (os ids, as páginas e o tamanho padrão de cada janela)
   ├─ .debug                     → portas de depuração (CEF)
   ├─ loader/stub.html           → modelo da página instalada em cada computador (abre a página da rede)
   ├─ client/                    → painéis (HTML / CSS / JS)
   │  ├─ *.html                  → uma página por painel
   │  ├─ css/styles.css          → tokens e componentes da linguagem visual (degradê, folha branca, contornos finos)
   │  ├─ css/componentes.css     → componentes de todas as janelas (seletor, dropdown, foco, lixeira, avisos, toast, layout fw-)
   │  ├─ css/forma.css           → só da A FORMA, o painel de templates (busca e árvore, fila de render, editor de config)
   │  ├─ css/loader.css          → o forninho (loader)
   │  ├─ css/<painel>.css        → bar, finder, converter, productions, confeiteiro, projetista, catador…
   │  ├─ css/attractions.css     → o seletor de atração (cartões e atração nova): janela de projeto, criador e editor de config
   │  ├─ css/icons.css           → animações dos ícones das ferramentas (barra e abas da configuração)
   │  ├─ icons/                  → a biblioteca de ícones (seletor dos tipos e das produções): nome.svg ou nome.json (Lottie), a ordem em icons.json, o retrato _snapshot.js (modo de teste)
   │  ├─ lib/                    → bibliotecas de terceiros (lottie_light.min.js, licença MIT)
   │  ├─ fonts/promeiro/         → as fontes do PROMeiro (Inter, Newsreader, IBM Plex Mono, Caveat; licença OFL), só da janela PROMeiro · produções
   │  └─ js/
   │     ├─ bridge.js            → ponte com o host (PAD_BRIDGE.call), diálogos de arquivo, abrir / fechar painéis; o Node do painel (PAD_NODE: fs, exec, a rede)
   │     ├─ keys.js              → teclado comum (setas, Esc, Ctrl/Cmd+F / S) e registerKeyEventsInterest
   │     ├─ dropdown.js          → lista suspensa arredondada (com filtro digitado)
   │     ├─ combo.js             → o teclado do campo com lista de sugestões (setas, Enter, Tab, Esc)
   │     ├─ config-editor.js     → formulário do _config.json (painel de templates)
   │     ├─ fontbank.js          → banco de fontes pelo Node (conferir e copiar para o banco e a pasta do projeto)
   │     ├─ attractions.js       → a busca das atrações (índice do webhook ou local), os tipos e o seletor (PAD_ATTRACTIONS)
   │     ├─ search-index.js      → o índice da busca no painel, dividido pelo acessorista e pela janela de projeto: qual índice usar, a cópia e o download (PAD_SEARCH_INDEX)
   │     ├─ util.js              → biblioteca de ícones (lê a pasta icons/), lixeira, forninho, URLs de arquivo
   │     ├─ icons.js             → os ícones das ferramentas da barra (barra e configuração), lidos da pasta icons/ (barra-<nome>.svg)
   │     ├─ modo-de-teste.js     → carrega o mock-host.js quando a página abre no navegador com ?mock (no After, nunca)
   │     ├─ mock-host.js         → host, rede e disco de mentira, para abrir os painéis no navegador (troca o PAD_BRIDGE.call e o PAD_NODE; com um PROMeiro de mentira: ?mock=janela)
   │     ├─ promeiro.js          → a conversa com o PROMeiro pelo Node do painel: a chave do Padeiro, as Produções, o aviso e a fila (PAD_PROMEIRO)
   │     ├─ promeiro-janela.js   → a janela PROMeiro · produções
   │     ├─ configuracao/        → as abas da configuração, uma por arquivo (o janela-de-configuracao.js lê, salva e liga; cada aba se registra com C.registrarAba), e a árvore de pastas (arvore.js)
   │     └─ <painel>.js          → lógica de cada painel
   ├─ host/                      → ExtendScript (roda dentro do After Effects)
   │  ├─ loader.jsx              → carregador: confere se o host mudou na rede
   │  ├─ index.jsx               → entrada: os includes, na ordem das dependências (regras, libs, módulos e o api.jsx por último)
   │  ├─ env.jsx                 → nome, sistema, pastas de dados e o objeto PADX (a versão, `PADX_VERSION`, fica no index.jsx)
   │  ├─ configuracao.jsx        → a configuração da equipe e a deste computador (o adaptador da tabela de seções, o modo local, a primeira vez)
   │  ├─ estrutura.jsx           → a estrutura padrão: as pastas dentro da pasta do projeto, as grafias e a raiz
   │  ├─ dados-do-padeiro.jsx    → os dados do padeiro no projeto aberto (metadados XMP)
   │  ├─ registro-de-uso.jsx     → o registro de uso dos preenchimentos (CSV ou webhook)
   │  ├─ fontes.jsx              → banco de fontes (as fontes usadas, instalar do banco, trocar no projeto) e as fontes do template
   │  ├─ janela-de-configuracao.jsx → a janela de configuração (O PRODUTOR): a gravação com conferência de conflito, as produções, links, barra e aparência
   │  ├─ templates.jsx           → a pasta de templates, o preview, a config e a importação do template
   │  ├─ finder.jsx              → O ACESSORISTA e o conversor
   │  ├─ promeiro.jsx            → o PROMeiro: a chave do Padeiro (a seção chaveDoPromeiro), a fila dos avisos e das ações e os pedidos da janela PROMeiro · produções
   │  ├─ webhook-do-projeto.jsx  → o envio ao webhook do projeto e o registro dos projetos recentes
   │  ├─ project.jsx             → janela de projeto (criar o projeto pela atração, salvar na pasta da atração)
   │  ├─ coletar.jsx             → botão COLETAR (cópia dos arquivos e das sequências para a pasta do projeto)
   │  ├─ migrate.jsx             → migrar a pasta do projeto para a estrutura padrão (O CATADOR)
   │  ├─ desfazer-a-migracao.jsx → desfazer a última migração, pelo registro ou pelo diário
   │  ├─ preencher.jsx           → preencher: fillBegin / fillStep / fillFinish, voltar e desfazer, o _script.js do template
   │  ├─ render.jsx              → a fila de render (O FORNO e a do preencher)
   │  ├─ files.jsx               → O ARQUIVISTA
   │  ├─ duplicar.jsx            → duplicar a comp aberta
   │  ├─ confeiteiro.jsx         → criador de templates
   │  ├─ importar-aaf.jsx        → o AAF do Premiere e do Avid (lido pelo client/js/aaf.js) recriado em comps
   │  ├─ barra.jsx               → as ações da barra sem tela própria (outputs, último render, renomear, etiquetas, organizar, versões)
   │  ├─ brand.jsx               → o logo
   │  ├─ api.jsx                 → PADX_call (a porta de entrada do painel) e os métodos do ambiente
   │  └─ lib/                    → funções de apoio, que não chamam nenhum módulo: disco.js (o caminho deste sistema, pastas na rede, mover e comparar arquivos), projeto-aberto.js (as comps, as sequências, as expressões e o desfazer), acessorista.js (montagem SMB e servidores), as libs antigas em functions/ (texto, arquivos, layers, renomear, projeto, metadados, rede, fontes) e, em scripts-de-template/ (um arquivo por assunto; a lista em docs/scripts-de-template.md), as funções globais do padeiro antigo que os _script.js dos templates chamam (não renomear)
   └─ scripts/                   → instaladores de desenvolvimento (install-mac.sh, install-win.ps1), as checagens de UI (check-corners.js, check-footers.js, check-focus-crop.js e check-scroll-corners.js, com as telas em ui-states.js), a do glossário (check-glossario.js), o teste das regras (test-regras.js), o dos scripts de template (test-scripts-de-template.js: as funções globais do padeiro antigo que os _script.js chamam), o do preenchimento (test-preenchimento.js: o fillBegin, o fillStep e o fillFinish num modelo do projeto do After) e a do ternário (check-ternary.js), os de ponta a ponta com um PROMeiro de teste (e2e-promeiro.js e e2e-janela.js, com PROMEIRO=/caminho/do/TEXTAO), o retrato da pasta de ícones para o modo de teste (build-icons.js) e as imagens da documentação (doc-media.js)
```

<br>

## 📍 o código vive na rede

a pasta do padeiro na rede é a única cópia do código. o `INSTALAR O PADEIRO.jsx` grava no computador só um **carregador**, na pasta de extensões CEP do usuário:

```text
com.jmbillard.opadeiro.panel/
├─ CSXS/manifest.xml   → cópia do manifest da rede (os painéis e os menus)
├─ .debug              → portas de depuração
└─ client/<página>.html → uma por painel, gerada de extension/loader/stub.html
```

1. **página** → ao abrir um painel, a página instalada procura a mesma página na pasta `extension` da rede (no macOS, também em `/Volumes/<volume>-1` a `-5`) e navega para ela. sem acesso, mostra um aviso e tenta de novo a cada 4 s.
2. **host** → na primeira chamada, `client/js/bridge.js` pede ao After Effects para avaliar `host/loader.jsx` da mesma pasta da página. o carregador compara nome e data de cada `.jsx` / `.js` do host com a última leitura e, se algo mudou (ou nunca foi lido), o painel avalia `host/index.jsx` de novo.

resultado: trocar os arquivos na rede e **reabrir o painel** já atualiza a interface e o host, sem reinstalar e sem reiniciar o After Effects. reinstalar só é preciso quando o `manifest.xml` muda (painel novo, tamanho padrão, menu).

> 🚩 *obs:*\
> • o manifest não tem `ScriptPath`: o host é sempre carregado pelos painéis, da rede.\
> • **After Effects 2025 (macOS)**: com CSXS 8+ e sem os parâmetros abaixo, os painéis e janelas abertos com o After Effects já rodando ficavam pretos (a página carregava e era desenhada, mas a janela não mostrava). o que resolveu: `RequiredRuntime` CSXS **7.0** e os parâmetros do CEF `--enable-nodejs` e `--mixed-context` (os mesmos de extensões que funcionam no 2025). `--disable-gpu` e o tipo `Modeless` sozinhos não resolvem. como o manifest é copiado pelo instalador, mudanças nele pedem reinstalar.\
> • os painéis compartilham o mesmo ExtendScript do After Effects: reabrir um painel depois de uma atualização recarrega o host para todos.

<br>

## 📍 como o painel fala com o After Effects

o client chama `PAD_BRIDGE.call('método', { ...argumentos })`, que vira `PADX_call('método', 'json')` no host (`window.__adobe_cep__.evalScript`). o host responde `{ ok: true, data }` ou `{ ok: false, error }`, e o `call` devolve uma *Promise* com o `data` (ou rejeita com a mensagem de erro).

```js
var info = await PAD_BRIDGE.call('templateInfo', { uri: node.uri });
```

- **métodos** → cada um é uma função `PADX.<nome>` no host, no arquivo do módulo dela (`templates.jsx`, `preencher.jsx`, `configuracao.jsx`, `project.jsx`, `coletar.jsx`…). Um módulo não chama o `PADX.*` de outro: chama a função `pad…` de lá.
- **avisos do host** → um canal só: o `padAviso(texto)` (e o `alert()` de um `_script.js`) entra nas notas da chamada em andamento (`res.notes` do `PADX_call`). O `PAD_BRIDGE.call` mostra as notas na linha de status ou no aviso da barra; o `PAD_BRIDGE.callComAvisos` devolve `{ messages, data }`, para a ação que mostra os avisos no próprio resultado.
- **desfazer** → `padGroup('nome', fn)` agrupa as alterações num único passo de *undo*.
- **operações longas em passos** → o After Effects ocupado congela o painel. por isso o trabalho é dividido em chamadas curtas, e o painel anima entre elas:
  - pasta de templates → `listDir` (uma pasta por chamada);
  - preenchimento → `fillBegin` / `fillStep` / `fillFinish`;
  - fila de render → `queueBegin` / `queueStep`;
  - textos do projeto → `textCompList` / `textIndexChunk`.

### comunicação entre painéis

cada painel é uma página separada. eles combinam o que fazer por arquivos pequenos na pasta de dados do usuário (`Folder.userData/O PADEIRO script/`) e conferem de tempos em tempos (1 a 3 s, e ao ganhar foco):

| arquivo | quem grava | quem lê |
| --- | --- | --- |
| `selected_production.json` | templates (produção escolhida, no rodapé) | host (o preenchimento e o registro de uso) |
| `promeiro-pedido-<para>.json` | a barra, as janelas e a PROMeiro (`promeiroPedir`) | a janela do destino: `buscar` (a aba d'O ACESSORISTA), `conversor` (o caminho a mostrar), `configuracao` (a aba a abrir), `projetista`, `projeto`, `templates` (`promeiroPedido`) |
| `shared_config.txt` | instaladores | host (onde está a lista compartilhada) |
| `config_copy.json` | host (ao ler da rede a configuração da equipe que mudou) | host, no modo local ou sem acesso à rede |
| `temp/template_lists.json` | templates | templates (fixados e recentes, por produção) |

a **lista de produções** é sempre o `O_PADEIRO_GLOBAL_config.json` compartilhado: o caminho de `shared_config.txt` ou, sem ele, o arquivo na pasta acima de `extension/`. este computador guarda só uma cópia para ler (`config_copy.json`), usada no modo local ou quando a rede cai. a data de modificação do arquivo (`stamp`) avisa os painéis quando a lista muda e impede que o editor sobrescreva o trabalho de outra pessoa.

<br>

## 📍 desenvolvimento

### instalar a partir do repositório

para usar, o caminho é o mesmo da equipe: `INSTALAR O PADEIRO.jsx` a partir do repositório (o carregador aponta para a pasta `extension/` do repo). para desenvolver, os scripts de `extension/scripts/` também servem:

```bash
./extension/scripts/install-mac.sh
```

no macOS, sem argumentos, o instalador cria um **link** para a pasta `extension/`: as alterações valem depois de recarregar o painel (feche e abra, ou recarregue pela porta de depuração). `--copy` faz uma cópia fixa e `--uninstall` remove.

```powershell
powershell -ExecutionPolicy Bypass -File extension\scripts\install-win.ps1
```

no Windows o instalador sempre copia (`-Uninstall` remove).

> 🚩 *obs:*\
> • rodando a partir do repositório, a lista "compartilhada" é o `O_PADEIRO_GLOBAL_config.json` da raiz do repo, que não vem no repositório (está no `.gitignore`: a configuração de verdade, com os servidores e os webhooks, fica só na rede). aponte para o da rede na primeira vez ou crie um novo; salvar no editor de produções grava nele.\
> • os instaladores ligam o `PlayerDebugMode` (CSXS 9 a 13), sem o qual o CEP não carrega extensões sem assinatura.\
> • os instaladores também removem o `O PADEIRO.jsx` da versão antiga (script ScriptUI) das pastas `Scripts/ScriptUI Panels`.\
> • mudanças no `manifest.xml` só valem depois de reiniciar o After Effects.

### abrir os painéis no navegador

sem o After Effects, os painéis usam o `mock-host.js` (templates, produções e respostas de mentira). abra qualquer página de `extension/client/` no Chrome com `?mock` no endereço (`index.html?mock`): sem ele, o modo de teste não carrega.

| parâmetro | efeito |
| --- | --- |
| `?mock` | o modo de teste, com as respostas de exemplo |
| `?mock=slow` | respostas lentas (para ver os loaders) |
| `?mock=fail` | erros nas chamadas |
| `?mock=conflict` | outra pessoa salvou antes (o separador do renomear, às 14:40): o conflito por seção ao salvar O PRODUTOR |
| `?mock=local` | lista compartilhada inacessível (até `window.PAD_MOCK_NETBACK = true`) |
| `?mock=nonet` | sem acesso à rede nas preferências |
| `?mock&nocomp` | criador de templates sem comp aberta |
| `?mock&path=...` | conversor aberto com um caminho |

no mock, o template **TARJA DUPLA** tem fontes faltando (para testar a pergunta das fontes).

### checagens de UI

antes de enviar uma mudança de tela, confira o [guia de UI](../docs/guia-ui.md) e rode as seis checagens. elas abrem todas as janelas no modo de teste, passam pelas telas de `extension/scripts/ui-states.js` (a barra, o tour, cada etapa e cada aba) e saem com erro quando acham algo fora:

```bash
node extension/scripts/check-corners.js
node extension/scripts/check-footers.js
node extension/scripts/check-focus-crop.js
node extension/scripts/check-scroll-corners.js
node extension/scripts/check-overlap.js
node extension/scripts/check-selecao.js
```

| checagem | confere |
| --- | --- |
| `check-corners.js` | **cantos concêntricos**: todo canto arredondado dentro de outro fecha a conta (raio de fora = raio de dentro + respiro + borda); diz o raio que o de fora pede |
| `check-footers.js` | **rodapés na mesma linha**: o centro de cada botão de rodapé a `--footer-center` (35 px) do fundo, e todo `⋯` com 38 px |
| `check-focus-crop.js` | **foco inteiro**: o contorno do foco (3 px em volta) não é cortado por um bloco que rola ou recolhe |
| `check-scroll-corners.js` | **rolagem fora das quinas**: a barra de rolagem de uma área que rola começa e termina antes da curva dos cantos |
| `check-overlap.js` | **nada por cima de nada**: o texto não vaza da caixa dele nem fica por cima de outro texto ou de um campo; aceita um filtro do nome da tela (`'^projeto'`) |
| `check-selecao.js` | **texto selecionado**: o realce aparece no campo e a letra selecionada lê bem, no tema claro, no escuro e num de cores claras |

tela ou etapa nova → acrescente o passo para chegar nela em `ui-states.js`: vale para as seis.

### checagem do glossário

```bash
node extension/scripts/check-glossario.js
```

procura os termos que o [glossário](../GLOSSARY.md) manda evitar (as linhas `_Avoid_`) no código, no texto visível e nos documentos, sem diferenciar caixa e com fronteira de palavra; sai com erro quando acha algum. a lista vem do próprio glossário. os termos que o glossário evita só num sentido (uma nota "para …"), os que também são termos do glossário e os de sentido geral não são procurados; as exceções ficam declaradas e comentadas no começo do script. `--termos` mostra como cada termo foi tratado.

### imagens da documentação

as telas, as animações e os ícones da documentação saem do modo de teste (o `mock-host.js` responde no lugar do After Effects), sempre iguais:

```bash
node extension/scripts/doc-media.js
```

- **telas** → `docs/images/<nome>.webp`: a janela em 2x, com os botões e abas destacados em laranja e numerados (❶ ❷ ❸…). o texto explica na mesma ordem.
- **animações** → `docs/images/anim/<nome>.webp`: a janela em uso, com um cursor desenhado e um anel a cada clique (laranja no clique direito). webp animado, em loop como um gif: com o degradê das janelas, um gif fica enorme.
- **ícones** → `docs/images/icons/<nome>.png`: as ferramentas da barra, no degradê, para as tabelas.

só uma parte: `node extension/scripts/doc-media.js gifs tour barra` (ou `telas`, `icones`). quando uma tela mudar, rode de novo e confira se os destaques ainda caem nos botões certos (os seletores ficam no começo do script).

### depurar no After Effects

com o painel aberto, acesse `http://localhost:<porta>` no Chrome (portas na tabela dos painéis) para ter o console, os elementos e a rede do painel. o ExtendScript pode ser depurado com a extensão *ExtendScript Debugger* do VS Code.

<br>

## 📍 onde mudar o quê

- **ferramentas da barra** → `BAR_TOOLS` em `client/js/util.js` (`PAD_UTIL.barTools`: rótulo, ícone, apelido e dicas dos cliques esquerdo e direito, e os textos do tour e da configuração; o botão do projeto se chama sempre **Projetos**), lido pela barra, pelo tour e pela configuração; as gavetas **Templates**, **Projeto** e **Organização** em `BAR_GROUP_INFO`. as ações de cada clique ficam em `CLICKS` e `actions`, em `client/js/bar.js`. quem fica em cada gaveta e a ordem padrão: `BARRA_GAVETAS` e `BARRA_PADRAO` em `regras/configuracao.js` (e `BAR_GROUPS` em `client/js/util.js`, a mesma lista para o painel).
- **links da barra** → a aba **links** da configuração (os da equipe e os deste computador).
- **documentação de cada painel** → `docs/<painel>.md` (templates, criador, produções, acessorista, conversor); o `DOCS_URL` de cada `client/js/<painel>.js` aponta para ela (o ⋯ > ajuda abre).
- **formatos do renomear** (prefixos e termos) → o padrão na seção `regraDoRenomear` de `regras/configuracao.js` (a tabela de seções; a aba renomear da configuração substitui); a regra do renomear em `regras/regra-do-renomear.js` (a mesma no host, na prévia da configuração e no host de teste), as chamadas do After em `host/lib/functions/rename lib.js`.
- **letras de drive da rede** → o padrão na seção `mapaDeDrives` de `regras/configuracao.js` (vira `DRIVE_MAP` em `host/lib/globals.js`).
- **config padrão dos templates** → `defaultTemplateConfigObj` em `host/lib/globals.js`.
- **estrutura de pastas do projeto** → o padrão na seção `coletar` de `regras/configuracao.js` (`PADRAO_COLETAR`; a aba coletar da configuração substitui); quem acha e cria as pastas é o `host/estrutura.jsx`.
- **origens do acessorista** → `TEAM_ORIGINS` em `client/js/finder.js` (ordem, rótulos e quantos resultados de cada uma); os caminhos fixos padrão (sem a aba buscar da configuração) → a seção `buscaDeCaminhos` da tabela de seções, em `regras/configuracao.js`.
- **cores, raios e sombras** → os tokens em `:root`, no início de `client/css/styles.css`.
- **versão** → `ExtensionBundleVersion` em `CSXS/manifest.xml` e `PADX_VERSION` em `host/index.jsx`.

> 🚩 *obs:*\
> • `host/lib/JSON lib.js` usa codificação UTF-16 LE e os outros arquivos do host usam UTF-8, uns `.jsx` com BOM e outros sem: mantenha a codificação de cada um ao editar.\
> • o ExtendScript é ES3: nada de `let`, `const`, *arrow functions* ou métodos novos de array e string. ele também avalia ternários encadeados (`a ? b : c ? d : e`) de outro jeito: use parênteses ou `if` / `else` (`node extension/scripts/check-ternary.js` confere o host inteiro).\
> • o client roda no Chromium do CEP 11 (Chrome 88): `async` / `await` funcionam, mas evite recursos mais novos que isso.

<br>

## 📍 notas

- ao concluir um preenchimento, o host envia o registro de uso ao *webhook* dele (`log_db_padeiro`); a falha dele é silenciosa.
- as fontes da interface usam a pilha do sistema (`Inter` se estiver instalada).
- para distribuir sem o `PlayerDebugMode`, o caminho é empacotar e assinar um `.zxp` (`ZXPSignCmd`).
