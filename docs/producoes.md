# 🗂️ O PRODUTOR · configuração

[← O PADEIRO](../README.md)

a janela **O PRODUTOR** (a configuração) (`⋯` → '*Configuração*', no painel de templates) tem as abas direto no degradê à esquerda, como a lista do painel de templates, com recarregar, salvar (disquete) e o `⋯` no rodapé. a aba aberta fica com um contorno fino.

<p align="center"><img src="images/anim/produtor.webp" alt="O PRODUTOR: as abas (cada ícone anima ao passar)" width="900"></p>

![O PRODUTOR, com as partes numeradas](images/produtor.webp)

| | | |
| :---: | --- | --- |
| ❶ | **links** | os links da barra (o primeiro, como na barra). |
| ❷ | **as ferramentas** | uma aba por ferramenta, na ordem da barra (templates, fontes, tipos de projeto, coletar, renomear, organizar, buscar). |
| ❸ | **rede e o resto** | os drives da rede (rede), o registro de uso (telemetria), a aparência e o layout. |
| ❹ | **deste computador** | só deste computador: a sigla, as pastas, o modo local. |
| ❺ | **recarregar** | lê a configuração do arquivo de novo. |
| ❻ | **salvar** | grava (`Ctrl/Cmd+S`). |
| ❼ | **onde é salvo** | 🌐 da equipe (na rede, vale para todo mundo) ou 👤 deste computador. |

as abas ficam em três grupos, separados por uma linha:

| grupo | abas |
| --- | --- |
| **links** | links (o primeiro, como na barra) |
| **ferramentas** | templates, fontes, tipos de projeto, coletar, renomear, organizar, buscar |
| **o resto** | rede, telemetria, aparência, layout, deste computador |

**nas listas** → os pontinhos à esquerda reordenam; a **lixeira**, à direita da linha e fora dos campos, exclui a linha (a tampa levanta ao passar o mouse). os campos de caminho mostram o fim do caminho.

**onde cada coisa é salva** → as ferramentas, os links e a rede são 🌐 **da equipe** (no `O_PADEIRO_GLOBAL_config.json` da rede: vale para todo mundo). aparência, layout e a aba deste computador são 👤 **deste computador** (na pasta de dados do usuário: não muda nada para os outros).

**👤 deste computador** → numa aba da equipe, as opções que são só suas ficam embaixo de uma linha com o bonequinho e **DESTE COMPUTADOR**:

| aba | deste computador |
| --- | --- |
| templates | produções deste computador · output local |
| fontes | enviar as fontes deste computador · conferir as fontes sozinho |
| tipos de projeto | pasta dos projetos · presets de render |
| buscar | de onde vêm os caminhos (webhook ou índice local) |
| links | meus links |
| telemetria | enviar o meu registro de uso |

uma faixa no topo de cada aba repete onde ela é salva (🌐 *da equipe · salvo na rede · embaixo, deste computador* ou 👤 *deste computador · salvo aqui*).

**a aparência e o layout da equipe** → a aparência e o layout têm os da equipe, na rede: é o que aparece para quem não personalizou. nas abas **aparência** e **layout**, a faixa diz '*usando o da equipe*' até a primeira mudança; depois, '*personalizado*', com o botão '*voltar ao da equipe*'. para mudar os da equipe, use **⋯ > editar a aparência e o layout da equipe**: as duas abas passam a editar os da rede (a faixa fica azul) até '*voltar aos deste computador*'.

> 🚩 é tudo gravado pelo **disquete** (no rodapé do cartão das abas) ou `Ctrl/Cmd+S`; um ponto amarelo no disquete (e o aviso '*alterações não salvas*', no topo à direita) avisa que há alterações não salvas. o disquete grava tudo de uma vez: o que é da equipe na rede e o que é deste computador aqui (o aviso diz o que foi para onde).

> 🚩 o que é **deste computador** (a aba deste computador, presets de render, meus links, aparência e layout personalizados, as partes '*deste computador*') salva **sozinho**, um instante depois de cada mudança, separado do que é da equipe: um problema numa aba da equipe não segura o seu ajuste. se um campo seu ainda estiver pela metade (uma produção deste computador sem a pasta, por exemplo), o ponto no disquete continua e o **Salvar** diz o que falta.

## 📍 duas pessoas editando

o disquete manda para a rede só as abas da equipe que **você** mudou. o que outra pessoa salvou nas outras abas fica como está e aparece na sua janela.

se as duas mudaram a mesma aba, o resto é salvo e essa não: ela continua com o ponto de alterada, e um aviso no topo dela diz que mudou na rede. pare o mouse no aviso para ver quais abas estão em conflito e até quando a rede mudou (o padeiro não sabe quem mudou).

- **para ficar com a da rede** → recarregar (dois cliques).
- **para gravar a sua por cima** → salve de novo. o padeiro pede para confirmar, e só o segundo salvar, depois de uma pausa, grava. se a rede mudou outra vez, ele avisa de novo e não grava.

## 📍 o rascunho do que não foi salvo

fechou a janela sem clicar no disquete? o que você mudou nas abas da equipe fica guardado **neste computador**. ao abrir o PRODUTOR de novo, uma faixa diz de quando é o rascunho e quais abas mudaram:

- **recuperar** → põe as mudanças de volta nos campos. nada vai para a rede até o disquete. se outra pessoa mudou a mesma aba nesse meio-tempo, o aviso do conflito aparece (veja *duas pessoas editando*). uma aba que você já mudou nesta abertura não é trocada: ela continua no rascunho.
- **descartar** (dois cliques) → apaga o rascunho.

o rascunho fica no armazenamento da extensão: **limpar o cache do After apaga o rascunho**. antes de limpar, salve no disquete.

ele some quando você salva, descarta ou volta os campos ao que estava na rede. só vale para o arquivo da equipe em que foi feito, e não leva o que é deste computador nem as chaves de acesso. com duas janelas abertas, cada uma guarda o seu.

> 🚩 *obs:* se o computador não tiver onde guardar, o padeiro avisa (`#PAD_186`): salve antes de fechar a janela.

## 📍 templates

a aba **templates** é a lista de produções. uma **produção** é uma pasta que contém (ou vai conter) templates do padeiro, organizados em subpastas como a equipe preferir.

a lista de produções é **uma só para a equipe**: o arquivo `O_PADEIRO_GLOBAL_config.json`, na pasta do padeiro na rede. (as versões antigas usavam `O_PADEIRO_config.json`: na primeira vez, o padeiro copia esse arquivo com o nome novo, e daí em diante a versão nova grava só o `O_PADEIRO_GLOBAL_config.json`. Com o arquivo antigo ainda na pasta e algum computador numa versão anterior do padeiro, a configuração da equipe pode voltar para a antiga: por isso, antes de atualizar a equipe, confira que o `O_PADEIRO_GLOBAL_config.json` está lá e que ninguém mais usa o padeiro legado, e então tire o `O_PADEIRO_config.json` da pasta.) quando alguém muda a lista, os painéis de todo mundo atualizam sozinhos.


1. clique em '*+ nova produção*'.
2. escolha um ícone (opcional: o ícone dentro do campo do nome abre a biblioteca de ícones; ele aparece no seletor de produção do painel de templates), digite o nome e escolha a pasta de templates pelo ícone de pasta dentro do campo (o ponto à esquerda do caminho fica verde quando a pasta existe). a **lixeira**, à direita da linha (fora do campo), exclui a produção.
3. clique no **disquete** (ou `Ctrl/Cmd+S`).

- **reordenar** → arraste uma produção pelos pontinhos à esquerda (`↑` `↓` com o puxador em foco também movem).
- **buscar** (a barra no topo da aba) → mostra só as produções com o termo no nome ou no caminho.
- **carregar de um arquivo / salvar uma cópia** (os botões com setas, ao lado da busca) → a seta para baixo carrega a lista de produções de um arquivo (no formato da configuração da equipe; clique no disquete para salvar; com a lista mudada e não salva, pede o segundo clique); a seta para cima salva uma cópia da lista completa, com os ícones, em outro arquivo.
- **recarregar** → lê a configuração de novo, descartando o que não foi salvo (dois cliques; o rascunho também some). o que você digitar enquanto a rede responde fica. sem a rede, nada é descartado: o que não foi salvo fica no rascunho.
- **⋯** → exportar a configuração da equipe, ajuda (esta página) e recarregar o painel.
- **exportar a configuração da equipe** (no **⋯**) → grava num arquivo `.json` tudo o que está salvo na rede agora (todas as abas da equipe, no mesmo formato do arquivo dela). o que é deste computador, as chaves de acesso e as alterações não salvas ficam de fora. um item que não serve (um link sem endereço, uma produção sem nome) também não sai, e o aviso diz qual. o arquivo leva os endereços dos webhooks: guarde só na rede da equipe.

> 🚩 *obs:*\
> • a ordem da lista é a do seletor de produção (no rodapé do painel de templates): arraste pelos pontinhos à esquerda de cada produção para reordenar (com o filtro ativo, o arraste fica escondido).\
> • o caminho do arquivo da lista aparece no fim da lista de produções.\
> • os ícones vêm da **biblioteca de ícones** (a pasta `extension/client/icons/`, a mesma dos tipos de projeto da aba TIPOS DE PROJETO). uma produção com um ícone antigo (imagem) continua com ele até você escolher outro.\
> • se outra pessoa salvou a configuração depois que você abriu o editor, o padeiro **não** sobrescreve o trabalho dela: veja *duas pessoas editando*, acima. uma cópia da lista anterior fica em `O_PADEIRO_GLOBAL_config.bak.json`.\
> • ao salvar, o arquivo novo é gravado à parte, conferido e só então entra no lugar do de antes: se a rede cair no meio, a lista de antes continua valendo para todos.\
> • se o arquivo da equipe não puder ser lido, o padeiro não salva por cima (`#PAD_143`): guarde o arquivo com outro nome e renomeie o `.bak.json` para `O_PADEIRO_GLOBAL_config.json`.\
> • sem acesso ao arquivo compartilhado (rede fora), não há lista: os painéis avisam e voltam a ler sozinhos quando a rede voltar.

**👤 deste computador** (embaixo, só suas):

- **produções deste computador** → produções **só suas**, com pastas deste computador, independentes das da equipe (nada é copiado da rede). cada linha tem o nome e a pasta (a pastinha escolhe, a **lixeira** à direita exclui; os pontinhos reordenam); '*+ nova produção deste computador*' acrescenta. aparecem no seletor de produção do painel de templates depois das da equipe, no grupo **neste computador**, com o bonequinho. o nome não pode repetir o de uma produção da equipe.
  > 🚩 *obs:* produções da equipe com caminho deste computador (`~/...`, `/Users/...`, `C:\...` ou uma letra fora do mapa de drives) são **ignoradas**: não aparecem para ninguém (na lista da equipe, ficam riscadas). quem tinha escolhido uma pasta para elas ganhou uma produção deste computador com essa pasta.
- **output local** → a pasta deste computador para onde vão os renders da fila quando a pasta de output do template não pode ser acessada. vazia, a Área de Trabalho.
- **lista de templates** → as seções do topo do [painel de templates](templates.md#fixados-e-recentes): **recentes** (quantos templates aparecem, de 0 a 30; padrão 5) e **novos** (criados há até quantos dias, de 0 a 90; padrão 15). 0 esconde a seção. vale ao reabrir o painel de templates.
<br>

---

<br>

## 📍 fontes

a aba **fontes** (🌐 equipe) aponta o **[banco de fontes](fontes.md#-banco-de-fontes)**: a pasta da equipe na rede para onde são copiadas as fontes dos projetos abertos e de onde o botão **Fontes** da barra instala as que faltam.

- **banco de fontes** → a pasta do banco na rede (digite o caminho ou escolha na pastinha ao lado). vazia, vale a **padrão**, `BANCO DE FONTES`, no mesmo nível da pasta `extension` do padeiro na rede (o campo mostra qual). embaixo, quantas fontes o banco já tem, ou o aviso de que a pasta não está acessível agora.
- **copiar as fontes para o banco** → ligada (o padrão), as fontes de cada projeto aberto são copiadas sozinhas, em segundo plano, para o banco. desligada, nenhum computador copia para o banco; instalar a partir dele continua valendo.
- **copiar as fontes para a pasta do projeto** → ligada (o padrão), as fontes de cada projeto aberto são copiadas sozinhas, em segundo plano, para a pasta de fontes do projeto. desligada, nenhum computador copia para a pasta.

**👤 deste computador** (embaixo, só suas):

- **enviar as fontes deste computador** → desligada, as fontes deste computador não são copiadas para o banco nem para a pasta do projeto (instalar a partir do banco continua valendo).
- **conferir as fontes sozinho** → ligada, a barra confere as fontes do projeto (a bolinha e o envio) quando ele é aberto ou salvo; desligada, só no clique em **Fontes**.

> 🚩 *obs:* o que o banco guarda e como cada fonte é registrada está em [O TIPÓGRAFO · banco de fontes](fontes.md#-banco-de-fontes).
<br>

---

<br>

## 📍 tipos de projeto

a aba **tipos de projeto** define os **tipos de projeto** da atração nova: os **chips** que aparecem embaixo da busca d'[O PROJETISTA](projeto.md#-projeto-novo-numa-tela).

- **tipos de projeto** → cada tipo num cartão:
  - **NOME** → o nome, com o **ícone** dentro do campo (clique para trocar); a **lixeira**, fora do campo, exclui o tipo;
  - **PROJETO** → o caminho da pasta da atração nova, com tokens;
  - **OUTPUT** → o caminho da pasta de output dela, com tokens (opcional: sem ele, a janela não propõe a pasta de output). com `{o_que_e}`, a pasta acompanha o que se digita (`…/VTs/{atracao}/{o_que_e}` → `…/VTs/VT REUNIAO/CHAMADA`); sem o que é, esse pedaço some. **espaços a mais não passam**: em todo caminho de output (aqui, n'O PROJETISTA e nas pastas de output dos templates), dois ou mais espaços seguidos viram um e os espaços em volta das barras e nas pontas somem, ao salvar e na hora de usar. o `{atracao}` não é obrigatório em nenhum dos dois caminhos.

  embaixo de cada caminho, a prévia; a pastinha escolhe a pasta do tipo (o `/{atracao}` entra no fim). os pontinhos reordenam (a ordem é a dos chips).
- **tokens** → clique num token para pôr no caminho em foco (onde está o cursor):

  | token | vira |
  | --- | --- |
  | `{atracao}` | o nome da atração nova, sem acentos, em maiúsculas. sem ele, o tipo é a própria atração (MOOD MENSAL: digitar *mood* n'O PROJETISTA já leva para a pasta do mês) |
  | `{ano}` | o ano atual (`2026`) |
  | `{mes}` | o mês atual (`01` a `12`) |
  | `{mes_extenso}` | o mês atual por extenso, em maiúsculas e sem acento (`NOVEMBRO`, `MARCO`) |
  | `{proximo_mes}` | o próximo mês por extenso (`DEZEMBRO`; em dezembro, `JANEIRO`) |
  | `{proximo_mes_num}` | o número do próximo mês (`12`; em dezembro, `01`) |
  | `{ano_proximo_mes}` | o ano do próximo mês (em dezembro, o ano que vem) |
  | `{tipo}` | o nome do tipo de projeto (o nome antigo do token continua valendo nos caminhos já salvos) |
  | `{letra}` | a primeira letra do nome, sem o artigo (*Os Três Patetas* → `T`; números → `#`) |
  | `{o_que_e}` | o **o que é**, digitado n'O PROJETISTA depois da atração (`SERVICO`). vale só no **OUTPUT** e no **ARQUIVO**: a pasta do projeto é decidida antes de ele existir |
  | `{designer}` | a sigla do designer deste computador (`JMBILLARD`), a da aba **deste computador** (o nome antigo do token, `{usuario}`, continua valendo nos caminhos já salvos) |

  ex: `…/SHOWS/{atracao}/{ano}` → `…/SHOWS/DOMINGAO/2026` (na configuração, a prévia mostra `ATRACAO` no lugar do nome); `…/FILMES/TITULOS/_{letra}_/{atracao}` → `…/_T_/OS TRES PATETAS`.
- **arquivo** → opcional: o nome do `.aep` da atração criada pelo tipo, com os mesmos tokens (MOOD MENSAL: `{proximo_mes} NA GLOBO` → `DEZEMBRO NA GLOBO.aep`; o o que é entra depois). com `{o_que_e}`, o o que é entra **no lugar do token**, não no fim: `{o_que_e} DO {atracao}` → `CHAMADA DO VT REUNIAO.aep`. vazio: a atração (ou o último nível) + o que é. a atração que já existe no índice fica com o nome dela.
- **categoria** → opcional: a categoria da atração nova no banco das atrações (FIM DE ANO → `INSTITUCIONAL`), que vai no [envio do projeto](webhook-projeto.md#a-categoria-da-atração-nova). texto livre: a lista embaixo do campo sugere as categorias das atrações da cópia do índice da busca (setas e Enter escolhem, Esc fecha), e a prévia diz se a atração nova entra nela ou se a categoria está fora das do banco (a prévia vem ao escolher da lista ou ao sair do campo, nunca no meio da digitação). quem recebe o envio grava só uma categoria que o banco já tem; fora delas, vale o tipo, se ele for uma; senão, a atração fica sem. sem a cópia do índice, o campo fica sem a lista e sem a prévia.
- **{letra}** → só um token do caminho, como os outros: os filmes seguem o mesmo fluxo de todos os tipos (o `.aep` é a atração + o que é).
- **ícone** → o escolhido no seletor (clique no ícone, dentro do campo do nome): todos os desenhos do padeiro, estáticos. vale nos chips da janela de projeto. o tipo novo começa com a pasta.
- a ordem na janela de projeto: primeiro a atração que já existe (achada pelo nome, na pasta dela); se não existe ou é nova, o chip do tipo; se nenhum serve, **projeto sem tipo…** (livre). sem tipos de projeto na configuração, só o livre.
- **webhook do projeto** → o endereço fica na aba [telemetria](#-telemetria), com os projetos recentes; embaixo dos tipos, só a linha que aponta para lá.


**👤 deste computador** (embaixo):

- **presets de render** → os dois presets de render do **seu** After Effects que o botão **Render** da barra (O FORNO) usa: **render final** (o clique: na pasta de output do projeto, com o nome da comp) e **preview** (o clique direito: na pasta de previews das saídas, `COMP_prev_v01`, `_v02`…, sem substituir o anterior). cada pessoa tem a sua lista de presets, por isso ficam só neste computador. sem preset escolhido, a fila usa o padrão do After. se a pasta não puder ser acessada (rede fora, modo local, projeto sem output ou ainda não salvo), o render vai para o [output local](#-templates) deste computador (vazio: a Área de Trabalho). a lista é lida do After quando a aba abre.
- **pasta dos projetos** → para onde vai o projeto de uma atração nova quando a pasta do tipo não pode ser acessada (rede fora ou modo local), na estrutura `{tipo}/{atracao}`. vazia, a Área de Trabalho.

> 🚩 *obs:* uma atração que já existe (achada pelo nome) continua indo para a pasta dela; os caminhos dos tipos valem só para a atração nova.
<br>

---

<br>

## 📍 coletar

a aba **coletar** define a **estrutura de pastas de cada projeto**: onde o botão **coletar** (na barra) copia os arquivos usados e onde a janela de projeto (**O PROJETISTA**) salva o `.aep`. é uma árvore no mesmo jeito da aba organizar. vem com a estrutura padrão:

```
01_PROJETOS        ← o .aep (tipo projeto)
02_ARQUIVOS
   FONTS           ← fontes
   IMAGENS         ← imagens e sequências de imagens
   VIDEOS          ← vídeos
   AUDIOS          ← áudio
   DADOS           ← dados (json, csv, txt...)
03_SAIDA           ← finais para avaliação (tipo saídas; criada vazia)
   PREVIEWS        ← previews (criada vazia)
04_REFS            ← referências (criada vazia)
05_EXTERNOS        ← o que não é usado pelo projeto (tipo arquivos externos; criada vazia)
```

a raiz da estrutura é a pasta do projeto: a de cima da pasta do tipo **projeto** (`01_PROJETOS`). pastas sem tipo (como `02_ARQUIVOS` e `04_REFS`) também são criadas. '*usar a estrutura padrão*' (abaixo dos tipos) troca a árvore por esta.

- **árvore** → as mesmas regras do organizar: arrastar, renomear, '*+ nova pasta*', **×** para excluir.
- **nomes** → o padrão da promo: só letras maiúsculas, números, `_` e `-`, sem acento nem cedilha. o campo já corrige enquanto digita (`Vídeos` → `VIDEOS`).
- **tipos de arquivo** → projeto (.aep), vídeos, sequências de imagens, imagens, áudio, dados e fontes. arraste cada tipo para a pasta que deve recebê-lo. cada tipo tem uma cor, a mesma da aba organizar e da migração.
- **saídas e arquivos externos** → não são coletados: dizem para onde a [migração](../README.md#migrar-a-pasta-para-a-estrutura-nova) do CATADOR leva os renders (`03_SAIDA`) e o que o projeto não usa (`05_EXTERNOS`). a pasta deles é sempre criada com a estrutura. o tipo que fica na raiz (riscado) **não é coletado** (o projeto, fora da árvore, fica na própria pasta do projeto).
- **sequências de imagens** → copiadas inteiras (os quadros do trecho usado no projeto), cada uma numa subpasta com o nome dela (`render_0001.png` → `render`). a interpretação do item (fps, alpha) é mantida.
- **sempre salva** → depois de copiar, os itens apontam para as cópias e o projeto é salvo.
<br>

---

<br>

## 📍 renomear

a aba **renomear** define como o botão **renomear** (na barra) padroniza os nomes das comps. vem preenchida com os formatos de sempre; outra equipe ajusta para os formatos dela. a mesma regra vale para o **[O ARQUIVISTA](../README.md#arquivos)**, nos nomes dos arquivos e das pastas (lá, o formato vem só do nome do próprio arquivo ou pasta).

- **testar** (no topo) → digite o nome de uma comp e veja na hora como ela fica com a tabela em edição.
- **formato do nome** → a **caixa de texto** (CAIXA ALTA, caixa baixa, Título ou como está), o **separador** entre o prefixo e o nome (` - `; os espaços contam) e **remover caracteres especiais** (ligado, tira acentos e símbolos: **JOÃO!** vira **JOAO**). a caixa e os acentos valem para a parte descritiva; o prefixo do formato fica como foi escrito. o separador também é o dos nomes criados pelos templates.
- **formatos** → o **prefixo** do formato, a **etiqueta** da comp e os **termos** que identificam o formato no nome da comp (ou da pasta dela): digite um termo e a vírgula (ou Enter) para virar um chip; o `×` do chip (ou backspace no campo vazio) tira. ex: `RDP` · `RODAPE` · `rodapé, rdp`: **rodapé_joão silva** → **RDP - JOAO SILVA**.
- **nomes fixos** → a comp que tem o termo no nome (ou na etiqueta) passa a se chamar sempre o mesmo nome. ex: **LOGO GLOBO**.

> 🚩 *obs:*\
> • a ordem importa: vale o primeiro formato encontrado. arraste pelos pontinhos para reordenar.\
> • os termos são palavras: maiúsculas e acentos não importam (`rodape` reconhece **Rodapé**), e o plural com S também vale (`tarja` reconhece **TARJAS**). plurais irregulares entram como outro termo (`cartao, cartoes`).\
> • a etiqueta do formato também é usada pelo **organizar**.
<br>

---

<br>

## 📍 organizar

a aba **organizar** define a árvore de pastas que o botão **organizar** (na barra) monta no projeto. vem preenchida com a árvore de sempre (`01 COMPS`, `02 PRECOMPS`, `03 ARQUIVOS` com `VIDEOS`, `IMAGENS`, `AUDIO`, `SOLIDOS` e `DADOS`, e `MISSING`).

a aba tem duas colunas: à esquerda, a **árvore do projeto** (no azul); à direita, os **tipos de item** e os ajustes.

- **árvore** → clique no nome para renomear a pasta. arraste a pasta pelos pontinhos: **sobre outra pasta**, ela entra; **entre duas pastas** (aparece uma linha), fica no mesmo nível; sobre **raiz do projeto**, volta para a raiz. '*+ nova pasta*' (no lado branco, abaixo dos tipos) cria uma pasta na raiz; o **×** (passe o mouse) exclui.
- **tipos de item** → comps de render, comps editáveis, outras comps, vídeos, imagens, sequências de imagens (na pasta das imagens, por padrão), áudio, sólidos, dados e arquivos ausentes. arraste um tipo (o cartão da direita ou a etiqueta na árvore) para a pasta que deve recebê-lo; uma pasta pode receber mais de um tipo. cada cartão mostra onde o tipo está. o **×** da etiqueta (ou soltar o tipo na raiz) tira o tipo da pasta.
- **comps de render** → a comp vai para a pasta das comps de render quando a etiqueta dela contém um destes termos (ou a etiqueta de um formato da aba renomear).
- **comps editáveis** → com uma pasta para o tipo **comps editáveis** na árvore, a comp vai para ela quando a etiqueta contém um destes termos (padrão: `EDIT`, que também vale para `EDITAR`). sem essa pasta, as editáveis ficam com as outras comps.
- **etiqueta automática** → dada às comps selecionadas sem etiqueta (ao organizar) e às versões criadas ao preencher um template. precisa conter um dos termos de render.
- **extensões de dados** → arquivos tratados como dados (`.csv`, `.json`...).
- **etiquetas dos arquivos** → as etiquetas dos footages na janela de etiquetas do **O CONTRARREGRA** (`◗` no organizar): a etiqueta vira subpasta (padrão: FUNDO, LOGO, FOTO, ESCUDOS, BANDEIRAS, TRILHA, LOC). os campos de termos desta aba mostram cada termo como um **chip**.
- **etiquetas viram subpastas** → ligado, comps e arquivos com etiqueta ficam numa subpasta com o nome dela (ex: `01 COMPS / RODAPE`). na árvore, cada pasta que recebe itens mostra isso numa subpasta tracejada, '*etiquetas viram subpastas*'.

> 🚩 *obs:*\
> • renomear uma pasta leva as subpastas junto; excluir uma pasta sobe as subpastas e os tipos dela para a pasta de cima.\
> • o tipo que não está em nenhuma pasta fica na raiz do projeto (aparece na linha **raiz do projeto**).\
> • `Esc` cancela um arrasto; perto das bordas, a árvore rola sozinha.\
> • a pasta dos arquivos ausentes só é criada quando há algum arquivo ausente.
<br>

---

<br>

## 📍 buscar

a aba **buscar** ajusta a busca de caminhos (**O ACESSORISTA**) e as atrações da [janela de projeto](projeto.md).

- **webhook** → o endereço do workflow **PROMO - BUSCAR**, que devolve o índice pronto (Teams, Trello, atrações e filmes). vazio, vale o padrão (`…/webhook/buscar`).
- **caminhos fixos** → pastas que aparecem sempre na busca (a origem **CAMINHOS FIXOS** do acessorista, com o ícone de servidor e até 10 por busca), para todo mundo. cada linha tem um **nome** e um **caminho** (do Mac, `/Volumes/...`, ou da rede do Windows, `\\servidor\share\...`); a pastinha escolhe a pasta, a **lixeira** à direita exclui a linha e os pontinhos reordenam. o servidor e o share saem do próprio caminho (ou do mapa da aba **rede**), e o volume é montado ao abrir.

- **promeiro** → o endereço do **PROMeiro** (a seção `promeiro` da configuração da equipe). com ele, cada computador pede a sua **chave do Padeiro** sozinho; aprovada por um administrador (PROMeiro › cadastros › padeiros), o grupo **NO TRELLO** d'O PROJETISTA mostra as Produções em entrada e produzindo, e abrir ou criar o projeto pelo card avisa o PROMeiro. **vazio, nada fala com o PROMeiro** (o padrão): tudo continua pelo n8n. um endereço inválido é recusado ao salvar (`#PAD_124`). veja [cards do Trello na claquete](webhook-trello.md#vindo-das-produções-do-promeiro).

**👤 chave do promeiro** (deste computador, embaixo) → o estado da chave deste computador: **pendente** (falta um administrador aprovar), **ligada** a um designer, o PROMeiro que não respondeu, ou sem o endereço. a chave fica na configuração deste computador (`computador_promeiro.json`).

**👤 de onde vêm os caminhos** (deste computador, embaixo) → o que o [acessorista](acessorista.md) e a [janela de projeto](projeto.md) usam aqui:
  - **webhook da equipe** → o índice do webhook acima.
  - **índice local** → as pastas da lista (a pastinha escolhe, a **lixeira** à direita exclui), lidas com todas as subpastas e guardadas neste computador. **só pastas** deixa o índice mais leve (sem os arquivos); **atualizar sozinho uma vez por dia** refaz o índice ao abrir a busca. **indexar agora** refaz na hora e mostra a última indexação (quando, quantos itens e o tamanho).
  - uma janela do acessorista ou do projeto já aberta passa a usar a escolha nova quando você volta para ela.

> 🚩 *obs:* no [modo local](#-deste-computador), o webhook não é chamado: o acessorista e a janela de projeto usam a cópia do índice salva neste computador (ou o índice local), mostrando de quando ela é. o índice antigo (com as origens de antes e a escolha de um arquivo de índice) saiu do padeiro.
<br>

---

<br>

## 📍 links

a aba **links** (🌐 equipe) define os links que aparecem no começo da barra de todo mundo (ex: a planilha de apontamento de projetos). os seus (**👤 meus links**, embaixo, deste computador) ficam só neste computador e aparecem na barra depois dos da equipe, com um **bonequinho** no canto do ícone.

cada link tem um **nome** (aparece na dica), o **endereço** e o **ícone**: por padrão, o do próprio site (favicon). clique no ícone para escolher outra imagem (24 x 24 pixels, como o das produções); o **↺** no canto volta para o favicon. arraste pelos pontinhos para mudar a ordem; a **lixeira**, à direita da linha, exclui o link.

> 🚩 *obs:*\
> • sem favicon (site sem o arquivo ou rede fora), aparece o desenho de um link.\
> • os seus links podem ser editados e salvos mesmo sem acesso à lista da rede.
<br>

---

<br>

## 📍 rede

a aba **rede** junta o que é configurado uma vez para a equipe e quase nunca muda: o mapa dos drives.

### drives

é o mapa da rede que o padeiro usa para converter caminhos entre Windows e Mac (conversor, busca de caminhos e os caminhos dos templates). o mapa fica só na configuração da equipe, na rede (o código não traz servidor nenhum): sem ele, o padeiro não converte e avisa. outra equipe, com outros servidores, ajusta aqui.

- **drives da rede** → a letra do Windows e o caminho de rede que ela representa (`//servidor/share/pasta`). ex: `L:` → `//srv-sp.../VFX/imagem/drive_l`: `L:\PROMO\x` vira `//srv-sp.../VFX/imagem/drive_l/PROMO/x` (e `/Volumes/drive_l/PROMO/x` no Mac).
- **volumes sem letra** → volumes montados no Mac (`/Volumes/NOME`) que não têm letra no Windows: o nome do volume e o servidor onde ele está.
- **servidor padrão** → usado quando o volume não está em nenhuma das listas.

> 🚩 *obs:*\
> • a letra pode ser digitada com ou sem `:`; caminhos com `\` são convertidos para `/` ao salvar.\
> • os painéis passam a usar o mapa novo em alguns segundos, sem reiniciar o After Effects.
> • no Mac, uma pasta que fica num servidor diferente do resto do compartilhamento (o mesmo `EDIT_IN_PLACE` em dois servidores, por exemplo) vai na chave `SERVIDOR_POR_PASTA` do arquivo da equipe, sem aba no painel: `[{ "pasta": "edit_output", "servidor": "nome-do-servidor" }]`. ao montar, o caminho que tem essa pasta monta desse servidor, antes do mapa de drives.
<br>

---

<br>

## 📍 telemetria

a aba **telemetria** concentra o que sai do padeiro para fora: em cima, o 🌐 da equipe (o **registro de uso** e o **webhook do projeto**, com os projetos recentes e o cadastro da atração nova); embaixo, 👤 **deste computador**, se este computador envia o registro de uso dele.

### registro de uso (da equipe)

define onde o padeiro registra cada preenchimento (uma opção por vez; embaixo, uma linha diz o que a escolhida faz): data, produção, template, quantidade, usuário, máquina e o arquivo do template. pelo **webhook** vão também a atração do template (a da lista de atrações), os dados do projeto (quadro, o que é, pasta e output, os mesmos d'O PROJETISTA) e a versão do padeiro (`versao_padeiro`); o CSV continua com as colunas de sempre.

| opção | o que faz |
| --- | --- |
| **webhook** | envia cada registro para o endereço do campo (`http://` ou `https://`) |
| **CSV por produção** | um arquivo só por produção, `O_PADEIRO_log.csv`, na pasta de templates dela: cada preenchimento acrescenta uma nova linha (o arquivo é criado na primeira vez, com cabeçalho; separador `;`, abre direto no Excel) |
| **CSV da equipe** | um arquivo só para a equipe toda, `O_PADEIRO_log.csv`, na mesma pasta da lista de produções (`O_PADEIRO_GLOBAL_config.json`): cada preenchimento de qualquer produção acrescenta uma nova linha |
| **desligado** | não registra nada |

> 🚩 *obs:*\
> • o endereço do webhook fica guardado mesmo com o CSV ou o registro desligado: basta voltar para "webhook".\
> • se o CSV não puder ser gravado na hora (aberto no Excel, rede fora), a linha fica guardada na máquina e entra no arquivo no próximo preenchimento.

### webhook do projeto (da equipe)

faz duas coisas, em segundo plano: cada **`.aep` da rede** criado ou aberto no After vai ao **registro**, e é dele que O PROJETISTA lê os [projetos recentes](projeto.md#-projetos-recentes) (os seus e os da equipe); e, ao criar pel'O PROJETISTA o projeto de uma **atração nova**, ela é **cadastrada** no banco das atrações (a busca passa a achá-la). o mesmo envio põe o designer no **card** do Trello quando o projeto é criado, aberto (pelo JÁ NA PASTA) ou alterado pelo card. com a chave do Padeiro, o PROMeiro faz tudo no lugar do n8n. o envio e a resposta: [webhook do projeto](webhook-projeto.md).

| campo | o que faz |
| --- | --- |
| **registro** | o endereço do webhook do projeto (a seção `webhookDoProjeto`, chave `WEBHOOK_DO_PROJETO`). **vazio, nada é enviado**, nem o cadastro |
| **leitura** | o endereço de onde O PROJETISTA lê a lista dos projetos recentes, sem a chave do Padeiro (a seção `projetosRecentes`, chave `PROJETOS_RECENTES`). vazio: a lista não aparece |
| **registrar os projetos abertos e mostrar a lista n'O PROJETISTA** | ligado (o padrão). desligado, nenhum `.aep` vai ao registro e o clique no campo vazio d'O PROJETISTA não abre a lista; o **cadastro da atração nova continua**, e o card também |

a validação dos dois endereços é a mesma da URL do registro de uso: um inválido é recusado ao salvar (`#PAD_129` no webhook do projeto, `#PAD_147` na leitura dos projetos recentes).

### deste computador

'*enviar o meu registro de uso*': ligado, este computador registra cada template preenchido como a equipe definiu acima (inclusive nas produções deste computador); desligado, nada sai daqui.
<br>

---

<br>

## 📍 aparência

a aba **aparência** (👤 deste computador) define o visual de todas as janelas do padeiro **neste computador**. sem personalização, vale a da equipe (que se edita em **⋯ > editar a aparência e o layout da equipe**).

- **modo** e **fundo** → dois menus lado a lado: claro, escuro ou automático (segue o sistema); degradê ou sólido. o escuro é o inverso do claro sobre o degradê: os textos, os ícones e os contornos (barra, listas, abas, botões) ficam pretos, e o item escolhido ganha um contorno escuro. a prévia ao lado mostra as duas colunas de uma janela com as escolhas.
- **cores** → o quadradinho com o espectro mostra as duas amostras: no **degradê**, início e fim (o fundo das janelas e da barra); no **sólido**, só a primeira (a cor do fundo e dos destaques); a linha da segunda fica desabilitada e ela volta ao trocar para degradê. cada amostra fica sobre a própria cor no quadradinho: a volta em torno do centro é a **matiz** e a distância do centro é a **saturação** (no centro, sem cor; na borda, a cor pura). **arraste** a amostra por todo o quadradinho (ou clique nele para levar até ali a amostra da linha aberta); clicar numa amostra abre a linha dela. ao lado, cada amostra tem uma linha com o nome e o código (`#rrggbb`, para digitar); clique na linha para abrir o **brilho** (o trilho mostra o efeito na própria cor; o quadradinho mostra as cores no brilho da cor da linha aberta, e a amostra dela fica por cima). no degradê, o destaque (botões, títulos, seleção) é o tom do meio entre início e fim; os tons claros (seleção, avisos, bordas de foco) são calculados a partir dele. com cores claras, o padeiro ajusta a leitura sozinho: o destaque usado em textos escurece até dar para ler (no modo escuro, clareia), e os textos e ícones sobre o degradê (barra, abas, botões) trocam o branco por um tom escuro.
- **fonte** → Inter (padrão), a do sistema, Helvetica / Arial, Segoe UI, Roboto, Georgia ou monoespaçada. a fonte precisa estar instalada no computador.
- **logo da barra** → uma imagem no lugar do pãozinho (reduzida para caber, sem cortar; PNG com fundo transparente fica melhor). '*voltar ao pãozinho*' desfaz.
- **restaurar a aparência padrão** → volta tudo ao visual de sempre.

> 🚩 *obs:* enquanto você edita, só esta janela mostra a prévia; ao salvar, as outras janelas mudam em alguns segundos.

> 💡 *exemplo:* [config da PROMO GNEWS](exemplos/gnews/README.md): pastas, nomenclatura, busca e barra montadas a partir da barra antiga da promo, com o que ainda falta para chegar igual.
<br>

---

<br>

## 📍 layout

a aba **layout** (👤 deste computador) monta a **sua** barra (sem personalização, vale o da equipe), no mesmo esquema do organizar: à esquerda, no azul, a **barra em fila única** (como ela aparece); à direita, o que está **fora da barra**.

- **ordem padrão** → links | Templates | Projeto (Projetos, Fontes, Coletar, Render) | Organização (Renomear, Organizar, Arquivos) | Pastas, Buscar, Importar AEP, Logo Globo (`|` é um separador).
- **gavetas** → cada gaveta é um bloco com contorno, com o nome e quantas ferramentas mostra (`3`, ou `3 de 4` com alguma escondida). os pontinhos do título movem a gaveta inteira pela barra; os de uma ferramenta de dentro mudam a ordem **só dentro da gaveta** (uma ferramenta não sai da gaveta dela). a primeira de dentro é a do `◗` no botão da gaveta.
- **ordem** → arraste as gavetas, as ferramentas soltas e os separadores pelos pontinhos.
- **esconder** → o **×** (passe o mouse para ver) esconde uma ferramenta, a gaveta inteira (o × do título) ou os links (no topo). uma gaveta com uma ferramenta só à mostra aparece solta na barra; com nenhuma, some.
- **fora da barra** → o que foi escondido vira um bloco à direita, com o que faz (a ferramenta de uma gaveta leva o nome dela em cima); o **+** põe de volta no mesmo lugar: a ferramenta no fim da gaveta dela, a gaveta e a ferramenta solta no fim da barra (os links voltam ao começo).
- **o formato de antes** → a barra salva antes das gavetas continua valendo: cada gaveta fica no lugar da primeira ferramenta dela, com a ordem de dentro padrão.
- **separadores** → '*+ separador*' (à direita, abaixo dos blocos) acrescenta um no fim da barra; arraste para o lugar. cada separador vira uma divisória na barra; o **×** tira. um grupo sem nenhuma ferramenta some junto com a divisória.

> 🚩 *obs:* a barra acompanha em alguns segundos. separadores no começo, no fim ou dois seguidos são ignorados ao salvar.

<br>

---

<br>

## 📍 deste computador

a aba **deste computador** (👤) guarda o que é seu e não é de nenhuma ferramenta, só neste computador (as opções deste computador de cada ferramenta ficam na aba dela, embaixo, em **deste computador**):

- **designer** → o seu nome nos projetos (o token `{designer}`), ou uma sigla, se preferir. vazio, vale o login do sistema, completo. é o mesmo do bonequinho d'[O PROJETISTA](projeto.md).
- **modo local** → trabalhar **sem a rede**. é exatamente o que o padeiro faz sozinho quando a rede cai; ligar à mão só evita que ele tente a rede (bom em casa ou numa VPN lenta).
  - a configuração da equipe vem da **última cópia** guardada neste computador (atualizada sempre que o padeiro lê a configuração com a rede) e fica só para leitura.
  - só as [produções deste computador](#-templates) aparecem no painel de templates, e a busca de caminhos usa na hora a **cópia do último índice baixado** (ou o índice local), sem tentar a rede e mostrando de quando é a cópia.
  - as atrações novas vão para a [pasta dos projetos](#-tipos-de-projeto) daqui (sem ela, a Área de Trabalho).
  - **todos** os renders da fila vão para o [output local](#-templates) daqui (sem ele, a Área de Trabalho).
  - os registros de uso esperam a volta para a rede (o webhook não é chamado).
  - o ícone na ponta da barra oposta à do pãozinho (à esquerda; na vertical, no topo) mostra o modo: **servidor** na rede, **servidor com o alerta amarelo** quando a rede caiu e **notebook** no modo local ligado por você. um clique no servidor abre a aba **rede**; no notebook, esta aba. a aba deste computador também avisa quando a rede caiu.

> 🚩 *obs:* a cópia da configuração é guardada na primeira vez que o padeiro abre com a rede: sem ela, o modo local não liga (`#PAD_096`). a configuração da equipe só volta a ser editável com a rede.
<br>

---

<br>

## 📍 teclado

| tecla | o que faz |
| --- | --- |
| `Ctrl/Cmd+S` | salva a configuração |
| `Ctrl/Cmd+F` | foca o filtro |
| `↑` `↓` (em um campo) | vão para o mesmo campo da linha de cima / de baixo |
| `Esc` | limpa o filtro |
