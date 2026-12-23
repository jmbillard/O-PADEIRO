# 📄 A FORMA · templates

[← O PADEIRO](../README.md)

o painel **A FORMA**: buscar, selecionar e preencher templates, e criar a fila de render.

o painel de templates mostra os templates da produção escolhida no rodapé dele (à esquerda do **⋯**). a janela abre com o foco na busca: é só digitar. a janela abre larga e alta (a lista inteira sem rolar), com a busca ocupando todo o degradê. ao escolher um template, a coluna do degradê encolhe para a esquerda e a folha do preenchimento entra pela direita; desfeita a seleção, tudo volta. a janela não muda de tamanho.

<p align="center"><img src="images/anim/forninho.webp" alt="A FORMA: busca, escolhe o template e preenche" width="900"></p>

<table><tr><td width="40%"><img src="images/forninho-lista.webp" alt="a lista de templates, com as partes numeradas"></td><td><img src="images/forninho-preencher.webp" alt="o template selecionado, com as partes numeradas"></td></tr></table>

| | a lista | | o template |
| :---: | --- | :---: | --- |
| ❶ | **busca**: filtra enquanto você digita | ❶ | o template **selecionado** |
| ❷ | **fixados, recentes e novos** em cartões, com a prévia grande (a ★ fixa) | ❷ | **preview** (imagem ou vídeo) |
| ❸ | na lista, a **miniatura** cresce até o tamanho dos cartões no template escolhido e ao passar o mouse | ❸ | **input**: uma linha por campo, linha vazia separa os blocos |
| ❹ | **atualizar**: lê a pasta de novo | ❹ | **dicas** de preenchimento |
| ❺ | **abrir a pasta** de templates | ❺ | **importar** sem preencher |
| ❻ | **produção**: a pasta de templates mostrada | ❻ | **pasta de output** do template |
| ❼ | **⋯**: configuração, ajuda e recarregar | ❼ | **Preencher** (`Ctrl/Cmd+Enter`) |

**as prévias na lista** → cada template mostra a prévia dele, o `<template>_preview.png` que o [criar](criador.md) grava ao lado do `.aep` / `.aet`: na lista, uma miniatura pequena que cresce no template escolhido e ao passar o mouse, até o tamanho das dos cartões; nos fixados, recentes e novos, cartões em três colunas, com a prévia grande. prévias com transparência ficam sobre um quadriculado. sem prévia, fica o ícone de arquivo. as imagens carregam só quando aparecem na lista e ficam guardadas pelo painel: a lista continua abrindo na hora.

1. `◖ clique esquerdo` em **templates**, na barra, e em **preencher**, na gaveta que abre.
2. busque ou navegue pelas pastas.
3. selecione o template (clique ou `Enter`): o foco vai para o texto, com o exemplo selecionado. é só digitar por cima.
4. preencha o **input** seguindo as **dicas**.
5. o **preset de render** fica no rodapé, entre os botões redondos e o '*Preencher*', e é escolhido antes de preencher (se quiser outro). ele já vem com o preset lembrado: o do template, o último usado ou, na primeira vez, o H.264 de 15 Mbps. quando o nome inteiro não cabe, o seletor mostra o nome curto, a primeira e a última parte (`H.264 · 15 Mbps`); o nome inteiro aparece na dica e na lista aberta (digite para filtrar). numa janela estreita, o seletor fica na linha dos botões redondos e o '*Preencher*' vai inteiro para a linha de baixo. template sem pasta de output: o seletor some, e as versões ficam no projeto, sem fila de render (a dica do botão diz isso).
6. clique em '*Preencher*' (ou `Ctrl+Enter`, nos dois sistemas). com o texto ainda igual ao exemplo do template, o botão diz '*Preencher o exemplo*'. ele preenche e já cria a fila de render com o preset do rodapé, que fica lembrado no template. para revisar antes a ordem e o que fica de fora, ligue '*Revisar a fila antes de criar*' no menu **⋯** do painel (neste computador): aí o botão só preenche, e a tela da fila mostra o preset no título ('*fila de render · H.264 · 15 Mbps*') e espera '*Criar fila de render*' (o mesmo atalho, `Ctrl+Enter`). se o preset escolhido não estiver mais no After na hora de preencher, a tela da fila aparece mesmo desligada, com o preset lembrado no lugar dele.

> 🚩 *obs:* a lista dos presets é a deste After, guardada pelo painel neste computador: ao abrir, ela aparece na hora, sem mexer no projeto. o padeiro só lê os presets do After quando não há lista guardada (com a fila de render vazia, uma comp de passagem entra na fila e sai, num passo só de desfazer); depois, cada preenchimento atualiza a lista.

### a lista

- **busca** → filtra enquanto você digita, sem diferenciar maiúsculas e acentos. com o foco em lugar nenhum (depois de um clique no fundo), digitar leva a letra para a busca e `↓` vai para a lista. `Enter` seleciona o primeiro template encontrado.
- **★ fixados / recentes** → atalhos no topo da lista (veja [fixados e recentes](#fixados-e-recentes)).
- **atualizar** → lê a pasta de templates de novo (com o loader).
- **lista na hora** → a janela guarda a última lista lida de cada produção (na pasta temp do computador). ao abrir, a lista aparece na hora e a pasta é relida em segundo plano (o ícone de atualizar gira): se algo mudou, a lista se atualiza sozinha.
- **volume desmontado** → no macOS, se a pasta de templates está num volume da rede que não está montado (ex: depois da VPN cair), o loader avisa '*o volume VFX não está montado: tentando montar…*' e o padeiro monta o share, como ao abrir uma pasta pelo acessorista. recém-montado, o volume pode levar uns segundos para aparecer: o loader avisa '*esperando a pasta aparecer…*' e a lista carrega sozinha assim que ela aparece (até uns 45 segundos, o tempo de digitar a senha da rede). não montando (sem rede, sem VPN), a lista avisa. uma tentativa que falhou só se repete depois de 1 minuto.
- **abrir pasta** → abre a pasta do template selecionado (sem seleção, a pasta de templates da produção).
- **produção** (no rodapé, à esquerda do **⋯**) → escolhe a produção: a pasta de templates mostrada. a escolha vale para os outros painéis (e para o registro de uso). no meio de um preenchimento a troca espera.
- **⋯** (canto direito, embaixo) → configuração (produções, registro de uso e drives), ajuda (esta página) e recarregar o painel.
- **total** (acima da busca) → quantos templates a produção tem (com uma busca, quantos foram encontrados).
- `◖ clique` no template selecionado (ou no fundo da lista, ou `Esc`) → desmarca o template.
- `◖ clique DUPLO` no template → importa o template para o projeto, sem preencher. só os itens que entraram vão para as pastas de [configuração > organizar](producoes.md#-organizar); as pastas e os itens que já estavam no projeto ficam como estavam.

> <img src="images/templates-busca.webp" alt="busca" width="380"> <img src="images/templates-loader.webp" alt="lendo a pasta de templates" width="380">

> 🚩 *obs:*\
> • a lista mostra só os arquivos `.aep` / `.aet` e as pastas que têm templates. uma pasta com uma única subpasta aparece como `PASTA / SUBPASTA`.\
> • pastas de rede podem demorar: enquanto a lista é lida, A FORMA mostra quantas pastas já foram lidas.\
> • pastas de autosave (`Auto-Save`), de logs, sem nome (`New Folder`, `untitled folder`, `Nova pasta`…) e as de coisas fora de uso (`OLD`, `NÃO VALE`, `NÃO USAR`) não aparecem na lista.\
> • fixados e recentes são de cada computador e de cada produção.

### fixados e recentes

no topo da lista, antes das pastas, ficam três atalhos:

- **★ fixados** → passe o mouse em um template e clique na estrela para fixá-lo; clique de novo para desafixar. não há limite de fixados.
- **recentes** → os templates usados por último.
  - um template entra nos recentes quando você **preenche** (ao clicar em '*Preencher*', quando o template começa a ser importado) ou **importa** (duplo clique na lista ou o botão de importar, no rodapé). só selecionar não conta.
  - o último usado vai para o topo; se ele já estava na lista, só sobe (não repete).
  - aparecem **5 templates** por padrão; o número é de cada pessoa, na [configuração > templates](producoes.md#-templates), em **deste computador** (de 0 a 30; 0 esconde a seção). o padeiro guarda os últimos 30, então aumentar o limite já mostra os anteriores.
  - um template fixado não aparece nos recentes (não repete), então a seção pode mostrar menos que o limite.
- **novos** → os templates criados nos últimos **15 dias** (ou o número da [configuração > templates](producoes.md#-templates), em **deste computador**: de 0 a 90; 0 esconde a seção), do mais novo para o mais velho (os que já estão nos fixados ou recentes não repetem). vale a data de criação do arquivo `.aep` / `.aet`.
- **preset de render** → fixados e recentes lembram o último preset de render usado em cada um: na próxima vez, ele já vem escolhido no rodapé (passe o mouse no template para ver qual). templates sem preset guardado usam o último preset usado em geral.
  - templates apagados ou renomeados na rede somem da seção.

> 🚩 *obs:*\
> • fixados e recentes são **de cada computador e de cada produção**: ficam em `O PADEIRO script/temp/template_lists.json`, na pasta de dados do usuário. a lista nunca zera sozinha; só some se esse arquivo for apagado.\
> • as duas seções começam abertas e podem ser recolhidas no título; as pastas da produção começam recolhidas.\
> • a busca fica sempre no topo e não é empurrada para baixo: fixados e recentes ficam abaixo dela. ao digitar, as duas seções somem e aparecem só os resultados.

### o template

- **preview** → a imagem `_preview.png` do template (transparências aparecem sobre um fundo xadrez). se existir um vídeo `_preview.webm` (ou `.mp4`), ele toca em loop e o mouse passa pelos quadros, como o thumbnail do Premiere.
- **input** → o texto que preenche o template. cada bloco separado por uma **linha vazia** vira uma versão (uma por variação de layout, se o template tiver). a linha que só tem espaço ou tab, comum no texto colado de uma planilha, separa igual. o contador mostra quantos blocos o texto tem.
- **um layer vazio** → o layer sem texto fica escondido naquela versão. nos do fim, é só não escrever a linha deles. num do meio, use o separador do template, sem nada entre os dois: com `|`, `ANA||SP` (ou `ANA| |SP`); com `---`, uma linha `---` logo embaixo da outra. a linha só com um espaço **não serve mais** para isso, nem para dar um respiro entre parágrafos: ela separa versões. se o separador do template for a quebra de linha (`\n`), troque por outro no lápis do template.
- **dicas** → como preencher esse template.
- **abrir output** (o botão redondo com a pastinha, no rodapé) → abre as pastas de output do template (com os tokens de data, como `{ano}`, já trocados).
- **avisos** → com o template à vista, os avisos (erros de output, config salva, fontes) aparecem logo abaixo do preview, sem repetir mensagens iguais, e fecham no ×.
- **importar** (o botão redondo com a seta para baixo, no rodapé, antes do de output) → importa o template para o projeto, sem preencher.
- **✎ editar config** → abre o editor do arquivo de configuração (veja [editor de config](#editor-de-config)).

### fontes do template

ao selecionar um template, o padeiro confere se as fontes da pasta `FONTS` dele estão instaladas. se faltar alguma, um aviso aparece acima do input.

> ![aviso de fontes](images/templates-aviso-fontes.webp)

- **instalar** (no aviso) → instala as fontes que faltam, ali mesmo. o resultado aparece no próprio aviso, que se fecha no ×.
- **preencher** (ou importar) com fontes faltando → segue normalmente, sem a janela '*Resolve Fonts*' do After Effects (as fontes que faltam são trocadas pela padrão).

> 🚩 *obs:*\
> • no macOS as fontes são copiadas para `~/Library/Fonts` e registradas no sistema na hora (como o Catálogo de Fontes faz); no Windows, instaladas pela pasta de fontes do sistema.\
> • depois de instalar, o padeiro espera o After Effects enxergar as fontes novas (até uns 15 segundos) e passa os textos que estavam com a fonte substituída para a fonte de verdade: o desenho atualiza sem reiniciar (After Effects 2024 ou mais novo).

### fila de render

> ![fila de render](images/templates-fila.webp)

depois de preencher, o padeiro mostra cada versão criada e põe na fila com o **preset de render** escolhido no rodapé (os presets de output module do After Effects). os outputs vão para as pastas de output do template: no volume montado (`VFX`, `VFX-1` … `VFX-5`; sem nenhum, o padeiro monta o compartilhamento), e a pasta que ainda não existe é criada no servidor. sem acesso (rede fora, sem permissão), o output vai para o **output local**, uma pasta deste computador ([configuração > templates](producoes.md#-templates)) e aparece o aviso `#PAD_019`. o preset do rodapé já vem escolhido: o último usado neste template (se ele estiver nos fixados ou recentes), o último usado em geral ou, na primeira vez, o **H.264 de 15 Mbps** (o padrão do After Effects, em qualquer idioma). com '*Revisar a fila antes de criar*' ligado, a tela abaixo aparece antes, com o preset no título.

- **ordem** → arraste cada comp pelo puxador (os pontinhos à esquerda) para mudar a ordem da fila; os números acompanham.
- **lixeira** (à direita de cada comp) → tira a comp da fila de render; ela continua no projeto. '*desfazer*', logo abaixo da lista, devolve.
- **Desfazer** (no rodapé, à esquerda) → antes de criar a fila, desfaz o preenchimento inteiro: o template importado e as versões criadas saem do projeto, as pastas e as configurações voltam a como estavam, e o painel volta para o input, com o texto digitado (é só ajustar e preencher de novo). o que você criou ou importou no projeto enquanto isso fica. vale também depois de salvar com outro nome; com **outro projeto aberto**, ele recusa e não mexe em nada (o preencher também para, se você abrir outro projeto no meio).
- **criar fila de render** → adiciona as comps à fila com o output certo. com tudo certo, o painel de templates **fecha sozinho**.
- **concluir sem fila** → termina sem criar a fila. com tudo certo, o painel também **fecha sozinho**.

> 🚩 *obs:* com algum erro (um template que não preencheu, um output que não entrou na fila ou um erro no script do template), o painel fica aberto para mostrar o que aconteceu.

para criar um novo preset de output, acesse:\
`Edit` > `Templates` > `Output Module...`

> ![menu output module](images/ae-menu-output-module.png)

o padeiro executa as seguintes tarefas, em ordem:

1. importar o projeto do template. num **projeto novo** (vazio), as configurações dele passam às da PROMO (8 bits, *linear blending*, a engine de expressão JavaScript e o tempo em timecode); num projeto que já tem coisa, elas ficam como estão. a comp principal é procurada **só entre os itens que esta importação trouxe**: uma comp com a etiqueta TEMPLATE e o mesmo nome que já estava no projeto (de outra rodada, de outro template) fica como está.
   - **precomp de nome repetido** → uma comp do template com o nome de uma comp que já estava no projeto (a `BG` de outro template, a `BG` da rodada anterior do mesmo template) ganha `_2`, `_3`… e as expressões do template que a citam em `comp("BG")` (na transformação, nos efeitos, nas máscaras, no texto, em qualquer propriedade) passam a citar o nome novo. sem isso, o After leria a comp antiga: ele acha a primeira comp do projeto com o nome. só muda o nome inteiro, entre aspas, dentro de `comp(…)`: `comp("BG FUNDO")`, `thisComp.layer("BG")` e um nome calculado (`comp(nome)`) ficam como estão.
2. duplicar a comp principal para cada bloco do input (e cada variação de layout).
   - **precomp que lê a comp principal pelo nome** → uma precomp (em qualquer nível dentro da principal) com uma expressão como `comp("RODAPE").layer("TITULO")` é duplicada com cada versão, com o nome `PRECOMP (NOME DA VERSÃO)`, e a expressão passa a ler a versão. as precomps acima dela, no caminho até a principal, também (para a versão usar a dela). as expressões da própria versão que citam a principal também passam a citar a versão. as precomps sem essas expressões continuam as mesmas para todas as versões. no fim, a principal sai e as precomps de antes, sem uso, saem junto.
3. preencher os layers editáveis com os campos do bloco. as mesmas regras do [duplicar](#a-forminha):
   - **campo vazio ou a menos** → o layer dele fica **escondido** naquela versão (não fica com o texto de exemplo do template). vale para os dois métodos: o conteúdo do texto e o nome do layer.
   - **texto com keyframes** → o texto entra em **todos os keyframes** do *Source Text*, cada um com o seu estilo (senão a versão volta ao texto do template no keyframe seguinte).
4. renomear as comps a partir do conteúdo (ou pelo layer [`script_template_name`](#o-nome-da-comp-pelo-layer-script_template_name)). **nome que já existe** no projeto (ou numa versão criada antes, no mesmo preenchimento) ganha um sufixo: `_2`, `_3`… (vale também para o nome vindo do layer de nome).
5. organizar **só o que entrou neste preenchimento** no padrão da PROMO (as pastas de [configuração > organizar](producoes.md#-organizar)): cada item novo (as versões, as precomps e os arquivos do template) vai para a pasta configurada, criada se faltar. as pastas e os itens que já estavam no projeto ficam como estavam (uma pasta vazia do designer também fica); saem só as pastas novas que ficaram vazias, como a do `.aep` importado. o botão **Organizar** da barra continua organizando o projeto inteiro.
6. adicionar as comps à fila de render.
7. definir os caminhos de output.
8. rodar o script do template (`_script.js`), se existir ([abaixo](#script-do-template-_scriptjs)).

### o nome da comp pelo layer `script_template_name`

sem script nenhum, o template também pode decidir o nome das comps: o **último layer** da comp principal sendo um layer de **texto** chamado `script_template_name`, o texto dele vira o nome da comp. sem esse layer, o nome segue o padrão (`PREFIXO - INFORMAÇÕES SUFIXO`).

- o nome sai em maiúsculas e sem acentos.
- o padeiro lê o texto depois de preencher os layers editáveis: com uma **expressão** no texto do layer, o nome pode juntar os campos do jeito que o template quiser.
- vale também para o **renomear** da barra: as comps (`◖`) e os outputs da fila (`◗`) com esse layer recebem o nome dele.
- deixe o layer como **guide layer** (ou com o olho desligado): ele está lá só para o nome, não aparece no render.
- com o nome vindo do layer, o sufixo das [variações de layout](criador.md#variações-de-layout) **não** entra sozinho: se precisar, a expressão monta (exemplo 3).

**exemplos** (a expressão vai no *Source Text* do layer `script_template_name`):

**1 · o nome com os campos em outra ordem**: o cargo antes do nome.

```js
"RDP - " + thisComp.layer("CARGO").text.sourceText + " " + thisComp.layer("NOME").text.sourceText
```
→ `RDP - APRESENTADORA ANA MARIA`

**2 · só a primeira linha de um texto de várias linhas**

```js
"VINHETA - " + thisComp.layer("TITULO").text.sourceText.split("\r")[0]
```
→ `VINHETA - PROXIMA` (de `PRÓXIMA` / `SEGUNDA`)

**3 · o lado da variação de layout no nome** (o menu `layout`, opção 1 = esquerda)

```js
var lado = thisComp.layer("CTRL").effect("layout")("Menu").value == 1 ? "ESQ" : "DIR";

"TARJA - " + thisComp.layer("NOME").text.sourceText + " " + lado
```
→ `TARJA - JOAO BOSCO ESQ` e `TARJA - JOAO BOSCO DIR`

**4 · um nome fixo com o campo que varia**: o mesmo nome para todas as versões, mudando só o número.

```js
"PLACAR RODADA " + thisComp.layer("RODADA").text.sourceText
```
→ `PLACAR RODADA 12`

### script do template (`_script.js`)

um template pode ter um script ao lado dele, com o mesmo nome: `RODAPE CONVIDADO.aet` → `RODAPE CONVIDADO_script.js`. o padeiro roda esse script **no fim do preenchimento**, depois de criar e organizar as comps e montar a fila de render (ou de concluir sem fila). serve para o que é específico de um template: mexer num efeito a partir do texto, mudar a cor de um label, ajustar um output da fila, ou fazer o preenchimento inteiro de um jeito próprio.

- o script roda dentro do After Effects, em **ExtendScript** (JavaScript antigo, ES3: `var`, `function`, sem `let`, `const`, arrow functions ou template strings), com acesso a tudo do After Effects (`app`, `app.project`…).
- um erro no script aparece no painel com o código `#PAD_021`; o preenchimento fica feito, e o painel fica aberto para mostrar o erro.
- o padeiro avisa no painel quando o script rodou: '*script do template executado: …*'.

#### as variáveis

| variável | o que tem | exemplo |
| --- | --- | --- |
| `templateData` | a configuração do template (o `_config.json`, já com os valores padrão do que faltar) | `templateData.configName` → `'CONVIDADO'` |
| `inputTextArray` | o input do painel, uma posição por **bloco** (separados por linha vazia), já na caixa do template | `['ANA MARIA\nAPRESENTADORA', 'JOÃO\nCONVIDADO']` |
| `newCompsArray` | as versões criadas, na ordem do preenchimento (cada bloco × cada variação de layout) | `newCompsArray[0].name` → `'RDP - ANA MARIA APRESENTADORA'` |
| `newOutputsArray` | os módulos de output criados na fila de render (um por comp e pasta de output). **vazio** quando o preenchimento termina sem fila | `newOutputsArray[0].file` |

**`templateData`** tem os campos do `_config.json`:

| campo | o que é |
| --- | --- |
| `configName` | o que é (ex: `'CONVIDADO'`) |
| `atracao` | a atração: `{ name, path, out }` |
| `compName` | o nome da comp principal do template |
| `prefix` | o prefixo do nome das comps (ex: `'RDP'`); com `ignore` no prefixo, o padeiro não duplica nem preenche nada (veja o exemplo 5) |
| `refTime` | o tempo de referência, em segundos (o frame do preview) |
| `textCase` | a caixa: `'upperCase'`, `'lowerCase'`, `'titleCase'` ou `'freeCase'` |
| `separator` | o separador de campos, como texto literal (`\|`, `.` e `(` valem por eles mesmos; maiúscula ou minúscula tanto faz; `'\n'` = quebra de linha) |
| `inputLayers` | os layers editáveis: `[{ layerIndex, method }]` (`method`: `'textContent'` ou `'layerName'`) |
| `inputFx` | as variações de layout, se houver: `{ layerIndex, fxName, optionIndex, options, kind }` |
| `exemple` / `tip` | o exemplo de preenchimento e as dicas |
| `importPath` / `outputPath` | a pasta de import e as pastas de output (`outputPath` é uma lista) |

> 🚩 *obs:*\
> • para separar os campos de um bloco, use o mesmo separador do template: `inputTextArray[0].split(templateData.separator == '\n' ? /[\n\r]/ : templateData.separator)`.\
> • com variações de layout, `newCompsArray` tem uma versão por bloco **e** por opção: com 2 blocos e as opções `E` e `D`, são 4 versões (bloco 1 E, bloco 1 D, bloco 2 E, bloco 2 D).\
> • as variáveis são as mesmas do padeiro antigo (v1): os scripts que já existem continuam funcionando.

#### exemplos

**1 · a cor do label e uma etiqueta nas versões criadas**

```js
for (var i = 0; i < newCompsArray.length; i++) {
	newCompsArray[i].label = 9; // verde
	newCompsArray[i].comment = 'EXPORTAR · ' + templateData.configName;
}
```

**2 · desligar o fundo quando o 2º campo vem vazio** (ex: só o nome, sem o cargo)

```js
var sep = templateData.separator == '\n' ? /[\n\r]/ : templateData.separator;
var porVersao = newCompsArray.length / inputTextArray.length; // as variações de layout

for (var i = 0; i < newCompsArray.length; i++) {
	var infos = inputTextArray[Math.floor(i / porVersao)].split(sep);
	var fundo = newCompsArray[i].layer('FUNDO CARGO');

	if (fundo && (infos.length < 2 || infos[1].replace(/\s/g, '') == '')) fundo.enabled = false;
}
```

**3 · o tamanho do texto pelo número de letras** (nome longo fica menor)

```js
for (var i = 0; i < newCompsArray.length; i++) {
	var layer = newCompsArray[i].layer(templateData.inputLayers[0].layerIndex);
	var doc = layer.property('ADBE Text Properties').property('ADBE Text Document').value;

	if (doc.text.length > 24) {
		doc.fontSize = doc.fontSize * 0.8;
		layer.property('ADBE Text Properties').property('ADBE Text Document').setValue(doc);
	}
}
```

**4 · o output da fila com a data no nome do arquivo**

```js
var d = new Date();
var data = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2);

for (var i = 0; i < newOutputsArray.length; i++) {
	var om = newOutputsArray[i];
	var nome = om.file.name.replace(/(\.[^.]+)$/, '_' + data + '$1');

	om.file = new File(om.file.parent.fsName + '/' + nome);
}
```

**5 · um template que se preenche sozinho** (prefixo com `ignore`)

com `ignore` no prefixo, o padeiro importa o template e roda o script, sem duplicar nem preencher: o script faz tudo, com o input do painel. nesse caso, `newCompsArray` tem só a comp principal do template (é ela que entra na fila de render, se houver fila).

```js
var base = newCompsArray[0]; // a comp principal do template

for (var v = 0; v < inputTextArray.length; v++) {
	var comp = base.duplicate();
	var linhas = inputTextArray[v].split(/[\n\r]/);

	comp.name = 'PLACAR - ' + linhas.join(' ');
	comp.layer('TIME A').property('ADBE Text Properties').property('ADBE Text Document').setValue(linhas[0]);
	comp.layer('TIME B').property('ADBE Text Properties').property('ADBE Text Document').setValue(linhas[1] || '');
}
```

### editor de config

> ![editor de config](images/templates-config.webp)

o lápis ao lado do template abre um formulário para o `_config.json`: atração (a mesma busca do [criador](criador.md), obrigatória), o que é, comp principal, prefixo, tempo de referência, caixa de texto, separador, exemplo, dicas, layers editáveis (com a ordem), variações de layout (`inputFx`) e pastas de import e output. em um template sem config, o mesmo botão cria o arquivo.

> 🚩 *obs:*\
> • o formulário mostra o nome final da comp com o exemplo e confere tudo antes de salvar.\
> • chaves do arquivo que o formulário não conhece são preservadas.\
> • ao salvar, o aviso aparece acima do input (no mesmo lugar do aviso das fontes), com o caminho do arquivo relativo à pasta de templates.

<br>

---

<br>

## a forminha

**A FORMINHA** é o preenchimento **leve**: duplica a **comp aberta** e preenche os **layers de texto selecionados**, uma versão por bloco do input. não precisa de template, não importa nada e não grava nenhum arquivo: tudo acontece no projeto aberto.

abre pelo botão **Duplicar**, na gaveta **Templates** da barra.

<p align="center"><img src="images/forminha.webp" alt="A FORMINHA, com as partes numeradas" width="460"></p>

| | |
| :---: | --- |
| ❶ | **a comp aberta**: o nome de hoje, com o trecho que muda marcado (a dica explica a regra do nome) |
| ❷ | **os layers de texto selecionados**, numerados na ordem em que recebem as linhas (de cima para baixo na comp); o de contorno azul está no nome da comp |
| ❸ | **a caixa**: `AA`, `aa` e `Aa` passam todo o texto do input para caixa alta, baixa ou de título |
| ❹ | **o input**: linha vazia separa os blocos. com 1 layer, o bloco inteiro (pode ter várias linhas) vai para ele; com 2 ou mais, vale **uma linha por layer**, como n'A FORMA. o **separador**, no campo ao lado da caixa, é para um layer com várias linhas |
| ❺ | **o nome da comp** de cada versão, **editável** |
| ❻ | **a situação**: ✓ tudo certo ou ⚠ atenção, com o motivo na dica |
| ❼ | **Duplicar**: cria as comps (`Ctrl/Cmd+Enter`) |

1. abra a comp e selecione os layers de texto que mudam de uma versão para a outra. a janela acompanha a seleção (o botão redondo do rodapé lê de novo na hora).
2. digite o input. cada bloco vira uma linha da tabela, com o texto dele em chips e o nome que a versão vai ter.
3. confira os nomes (dá para trocar qualquer um) e clique em **Duplicar**. as versões ficam na mesma pasta do projeto que a comp original, que não muda.
4. a janela mostra o **andamento**: a barra de progresso e, na tabela, cada comp na fila (–), sendo criada (o anel girando) e criada (✓). no fim, o botão ao lado de cada uma abre a comp; a **seta** do rodapé volta para um preenchimento novo, com o input limpo.
5. saiu errado? **Desfazer: N** tira do projeto as comps que acabaram de ser criadas e devolve o texto, para corrigir e duplicar de novo.

### desfazer o lote

- **o que sai** → só as comps criadas neste clique em **Duplicar**, mesmo que tenham mudado de nome. as que você já apagou não contam, e outra comp com o mesmo nome fica.
- **num passo só** → o `Ctrl/Cmd+Z` do After, depois do Desfazer, traz as versões de volta. sem o botão, cada comp é um passo (elas são criadas uma por vez, para a barra andar): o `Ctrl/Cmd+Z` desfaz uma por vez.
- **versões já em uso** → se alguma já está em outra comp ou na fila de render, o primeiro clique só avisa onde; o segundo, em até 4 segundos, confirma. ela sai de lá também.
- **versões em que alguém mexeu** → se alguma mudou depois de criada, o primeiro clique avisa quantas e o segundo confirma. conta como mudança:
  - na comp: o nome, o tamanho, a duração, a taxa de quadros e o número de layers;
  - em cada layer: a ordem, o nome próprio, a fonte, ligado ou não, a entrada e a saída, a mesclagem, o matte e o parent; os efeitos (quais, e se estão ligados) e a quantidade de máscaras;
  - na transformação: o valor, a expressão e as chaves (o tempo e o valor das 20 primeiras e da última);
  - no texto: o que está escrito, a fonte, o corpo, a cor, o contorno, o alinhamento e o espaçamento.

  **não conta** o parâmetro de um efeito, a forma de uma máscara, os animadores do texto, os layer styles, os marcadores, a curva entre as chaves e o que muda dentro de uma precomp. renomear no projeto um item usado nas versões também não, nem trocar só o nome citado em `comp("…")`, `footage("…")` ou `layer("…")` dentro de uma expressão (o After troca esse nome sozinho quando o item é renomeado). o `Ctrl/Cmd+Z` do After traz tudo de volta.
- **uma versão ficou no projeto** → se o After não deixar tirar, ou não reconhecer mais uma delas, a janela diz qual e por quê. dá para clicar em Desfazer de novo ou apagar no painel Project.
- **outro projeto aberto** → o botão recusa (`PAD_160`) e não mexe em nada. abra o projeto do lote e clique de novo.
- **até quando** → o botão vale enquanto o resultado está na tela. depois, resta o `Ctrl/Cmd+Z` do After.
- **uma versão não foi criada** → o motivo aparece por extenso embaixo da barra, e o Desfazer conta só as criadas.

### o input

- **a linha vazia** → a linha que só tem espaço ou tab (comum no texto colado de uma planilha) também separa os blocos. o mesmo texto dá as mesmas versões aqui e n'A FORMA. para deixar vazio um layer do meio, use o separador (veja *parte vazia*, abaixo).
- **a dica** → quando sobra ou falta uma linha, uma dica embaixo do input diz em que bloco e o que fica de fora. enquanto você digita, ela não fala do bloco onde está o cursor. ela some quando o texto se acerta. **Duplicar** continua liberado: esconder um layer pode ser de propósito.
- **texto com várias linhas** → o texto de um layer pode ter quantas linhas quiser. com **1 layer**, cada bloco inteiro vai para ele. com **2 ou mais**, escreva um separador (ex: `---`) no campo ao lado da caixa e separe o texto de cada layer com uma linha só com ele:

  ```
  JOÃO GOMES
  DA SILVA
  ---
  CANTOR

  IVETE SANGALO
  ---
  CANTORA
  ```

  o último separador usado neste computador volta na próxima vez: quem já usava o `---` continua com ele. **vazio** (o padrão) ou com a palavra `linha`, vale uma linha por layer. num texto antigo com linhas `---`, a dica liga o separador com um clique.
- **parte vazia** → uma parte sem texto entre dois separadores (ou antes do primeiro) fica no lugar dela: o layer dela é **escondido** e os textos seguintes continuam nos layers certos.
- **linhas ou partes a menos** → o layer que fica sem texto é **escondido** naquela versão (como no preencher).
- **linhas ou partes a mais** → as que sobram são **ignoradas** e aparecem riscadas entre os chips da versão.
- **os avisos** → ficam no ícone de cada linha da tabela, com o motivo na dica: linha ignorada, layer escondido, nome que já existia.

### o nome das versões

- **pelo nome da comp** → o padeiro compara o nome da comp com o texto dos layers selecionados. cada trecho do nome que é o texto de um layer vira a parte que muda; o resto (o prefixo, o separador) fica como está. `RDP - ANA MARIA` com o layer "ANA MARIA" selecionado dá `RDP - JOAO GOMES`; com dois layers no nome (`RDP - ANA MARIA APRESENTADORA`), os dois trechos mudam. o layer escondido (sem linha) sai do nome.
- **sem trecho nenhum** → se o nome da comp não tem o texto de nenhum layer selecionado, a versão leva o nome da comp, o separador e a primeira linha do bloco.
- **a regra do renomear** → o texto que entra no nome passa pela regra da [configuração > renomear](producoes.md#-renomear) (caixa, acentos, separador). o texto do layer fica como foi digitado: `João Gomes` no layer, `RDP - JOAO GOMES` no nome.
- **nome que já existe** → ganha um sufixo (`_2`, `_3`…), avisado no ícone da linha.
- **o layer de nome** → a comp com o layer [`script_template_name`](#o-nome-da-comp-pelo-layer-script_template_name) leva o texto dele, como no preencher. o campo do nome aparece vazio ("pelo layer de nome"), porque o texto só existe depois de preencher.
- **o nome digitado é absoluto** → o que você digitar no campo do nome vale como está: sem a regra, sem sufixo e por cima até do layer de nome. a seta ao lado volta ao nome sugerido.

> 🚩 *obs:*\
> • a forminha não cria fila de render, não confere fontes e não roda script de template: para isso, use o preencher.\
> • a comparação do nome ignora a caixa e os acentos, mas o texto do layer precisa estar inteiro no nome da comp. um nome abreviado à mão (`RDP - ANA M`) não é reconhecido, e a versão cai na regra "sem trecho nenhum".

## 📍 teclado

| tecla | o que faz |
| --- | --- |
| `↓` (na busca) | vai para o primeiro item da lista |
| `↑` `↓` | andam na lista; `↑` no primeiro item volta para a busca |
| `←` `→` | fecham e abrem as pastas (na pasta aberta, `→` entra nela) |
| `Enter` | seleciona o template e leva para o input; na busca, seleciona o primeiro encontrado |
| `Ctrl/Cmd+Enter` | preenche |
| `Ctrl/Cmd+Z` (no texto) | desfaz (inclusive o exemplo do template que substituiu o texto) |
| `Ctrl/Cmd+Shift+Z` ou `Ctrl+Y` (no texto) | refaz |
| `Esc` | no input, volta para a lista; na lista, desmarca o template; na busca, limpa |
| `Ctrl/Cmd+F` | foca a busca |
| letras | com a lista em foco, vão para a busca |

<br>

---

<br>

## 🚨 atenção!

`CONFIRA SEMPRE AS COMPOSIÇÕES CRIADAS, SEU CONTEÚDO E O CAMINHO DO OUTPUT!`

os layouts dos templates podem variar para exibir ou omitir campos, então o resultado final pode ficar diferente do preview.

> 📋 *exemplo:*\
> as versões criadas podem ter layers omitidos por falta de conteúdo ou elementos com cores diferentes das do preview.

cada template deve ter uma imagem com o **mesmo nome exato** do template seguido de '*_preview.png*' e um arquivo de configuração '*_config.json*'.

> 📋 *exemplo:*\
> um template *"FOTO_CONVIDADO.aet"* deve estar acompanhado de *"FOTO_CONVIDADO_preview.png"* e *"FOTO_CONVIDADO_config.json"*.

sem um caminho de output (ou se a pasta não existir) e sem separador, valem os padrões internos:

> • **output padrão** → '*~/Desktop*'.\
> • **separador padrão** → '*---*'.

a quebra de linha '*\n*' também pode ser o separador: útil para dividir o mesmo texto em layers com formatações diferentes.

> 📋 *exemplo:*\
> o nome *"Lima\nDuarte"*, em duas linhas, com *"Lima"* em uma fonte light e *"Duarte"* em uma fonte bold.

<br>

---

<br>

## ✨ dicas

a menos que o template use a caixa de texto '**livre**', não se preocupe com **maiúsculas** e **minúsculas**: o padeiro converte o texto.

> 📋 *exemplo:*\
> "*cauã raymond*", "*CAUÃ RAYMOND*" ou "*cAuÃ raYMOnd*" viram "*Cauã Raymond*" em um template com '*titleCase*'.

um `◖ clique DUPLO` em qualquer template da lista importa o template na hora, para editar manualmente.

templates sem config (ou sem layers editáveis) não podem ser preenchidos pelo input, mas ainda podem ser **importados** e **preenchidos manualmente** no After Effects.
