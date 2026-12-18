# webhook do projeto

O que **O PROJETISTA** (a janela de projeto) manda ao n8n e o que espera de volta. O padeiro avisa o n8n, em segundo
plano, quando o projeto é criado, aberto ou alterado. **Todo projeto criado e todo `.aep` aberto pelo JÁ NA PASTA**
(qualquer atração: nova, conhecida, tipo fixo, filme; com ou sem card) vai ao n8n, que **registra o projeto** (o
`.aep`, a atração, o designer e a data). Fora d'O PROJETISTA, a barra manda o mesmo registro de **todo `.aep` aberto
no After** e de todo projeto salvo pela primeira vez ([os projetos recentes](#os-projetos-recentes)). Além disso, ao
criar o projeto:

- de uma **atração nova** (uma que ainda não está no índice da busca): o n8n cadastra a atração no **banco das
  atrações**. Depois disso, a próxima busca já a acha, e o próximo designer não cria outra pasta para a mesma atração;
- de uma atração escolhida por um **card** do Trello: o n8n põe o **designer** no card (achado na tabela de
  designers) e, se a atração é nova, também liga o card à atração nova no banco.

E, com um card, também ao **abrir** um `.aep` pelo JÁ NA PASTA e ao **alterar** o projeto pelo editor (o clique direito em **Projetos**): o n8n
põe o designer no card. O editor sem card não envia nada.

Este é o primeiro webhook que pede mudanças no banco: os outros (a [busca](acessorista.md), os
[filmes recentes](webhook-filmes.md) e o [Trello](webhook-trello.md)) só leem.

## endereço

```
POST <n8n da equipe>/webhook/projeto
```

O endereço fica na configuração da equipe: configuração > **TELEMETRIA** > **webhook do projeto** > **registro** (a
chave `WEBHOOK_DO_PROJETO` do arquivo da equipe). O endereço do workflow da equipe fica só no arquivo da rede, nunca no
código: o padrão é vazio. **Vazio, nada é enviado** (é assim que se desliga o envio todo, o cadastro junto). Para desligar só o registro dos projetos recentes,
há o switch da mesma seção ([os projetos recentes](#os-projetos-recentes)). A validação é a mesma da URL do registro de
uso (`http://` ou `https://`, sem espaços, aspas nem símbolos do terminal): uma URL inválida é recusada ao salvar
(`#PAD_129`).

### com a chave do Padeiro ligada: o PROMeiro

Com a **chave do Padeiro ligada** ([docs/webhook-trello.md](webhook-trello.md#vindo-das-produções-do-promeiro)), o
mesmo envio vai ao **PROMeiro**, no lugar do n8n:

```
POST <endereço do PROMeiro>/api/padeiro/projeto
X-Chave-Do-Padeiro: <a chave deste computador>
```

O corpo é o mesmo (`{ momento, atracao, card, designer, versao }`) e a resposta também (`200 { itens: [...] }`): os
avisos não mudam. O PROMeiro grava o que o workflow gravava (o registro do projeto, a atração nova, o card ligado a
ela e o designer **da chave** no card). Sem a chave, com ela pendente ou revogada, com o PROMeiro recusando a chave
(401, 403), fora do ar ou respondendo outra coisa, o envio vai ao n8n, como antes.

Com o endereço do PROMeiro na configuração (aba **BUSCAR**), o envio é montado mesmo com o endereço do webhook vazio:
com a chave ligada, ele vai ao PROMeiro (e, se o PROMeiro não responder, aparece o aviso amarelo); sem ela, nada é
enviado (e nenhum aviso aparece).

## quando o padeiro envia

- ao **criar** qualquer projeto pela janela de projeto (momento `criado`): o registro do projeto, sempre. E também:
  - a **atração nova** (os chips dos tipos, ou o card sem atração): o cadastro (e, com o card, o card ligado e o
    designer no card);
  - a atração escolhida por um **card** (a atração do índice, o tipo fixo como MOOD MENSAL ou o filme do card): o
    designer no card;
  - a atração conhecida sem card (pela busca, o tipo fixo, o **filme da lista** de filmes recentes, mesmo o A
    PRODUZIR): só o registro (`atracao.nova: false`, `card: null`). O filme leva `atracao.filme`;
- ao **abrir** um `.aep` pelo JÁ NA PASTA (momento `aberto`), com ou sem card: o registro do projeto e, com o card, o
  designer no card. Só depois de o After abrir o `.aep` (se o designer cancela no "salvar o projeto aberto?", nada
  sai);
- ao **salvar** pelo editor do projeto já criado (o clique direito em **Projetos**) depois de trocar a atração por um card da lista (momento
  `alterado`): só para pôr o designer no card, e só depois de salvar. Se o designer escolhe o card e depois troca a
  atração do campo por outra, o card não vai;
- **não** envia ao salvar pelo editor sem card, nem quando só se olha um card na lista (no projeto novo ou no
  editor), sem criar, abrir nem salvar;
- **não** envia no **modo local**;
- **não** envia ao n8n com o endereço vazio (a chave `WEBHOOK_DO_PROJETO` gravada com `url: ""`). Sem a chave no
  arquivo da equipe, vale o padrão, que é vazio. Com a chave do Padeiro ligada, envia ao PROMeiro mesmo assim (acima).
- e, fora d'O PROJETISTA, a **barra** envia o registro de todo `.aep` aberto no After e de todo projeto salvo pela
  primeira vez, calada ([os projetos recentes](#os-projetos-recentes)).

**Criar, abrir e salvar nunca esperam nem falham pelo envio.** O projeto é criado (aberto, salvo) primeiro; o envio
sai depois, em segundo plano, pelo Node do painel (`POST` com JSON, tempo máximo de 8 s). A janela mostra o aviso e
só então fecha. Sem o Node (o plano B, ADR 0003), o host envia pelo `curl` (como o registro de uso), com o mesmo
tempo máximo.

**Abrir e alterar nunca cadastram a atração** (`atracao.nova` é sempre `false`): só ligam o projeto ao card. Mesmo
quando o card do editor não tem atração (o nome tirado da claquete e um tipo dos chips), o editor cria as pastas e
salva o `.aep` nelas, mas a atração não entra no banco das atrações: o cadastro é só ao criar o projeto pela janela.

## envio

A atração nova, sem card:

```json
{
  "momento": "criado",
  "atracao": {
    "nome": "LA NA MINHA TERRA",
    "tipo": "PROGRAMAS",
    "nova": true,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/LA NA MINHA TERRA/2026",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/LA NA MINHA TERRA",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/LA NA MINHA TERRA/2026/01_PROJETOS/LA NA MINHA TERRA CHAMADA.aep"
  },
  "card": null,
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.0 beta9"
}
```

| campo | o que é |
| --- | --- |
| `momento` | `criado` (o projeto criado), `aberto` (o `.aep` aberto pelo JÁ NA PASTA, com ou sem card) ou `alterado` (o projeto salvo pelo editor, ligado a um card). |
| `atracao.nome` | o nome da atração, como foi digitado ou tirado da claquete. |
| `atracao.tipo` | o tipo de projeto (PROGRAMAS, NOVELAS, SHOWS…), o da aba TIPOS DE PROJETO. |
| `atracao.nova` | `true`: a atração não estava no índice da busca (o n8n cadastra; só no `criado`). `false`: a atração conhecida (com card ou sem: o filme da lista também), ou qualquer `aberto` e `alterado` (o n8n só registra o projeto e, com o card, põe o designer nele). |
| `atracao.quadro` | as pastas abaixo da atração, quando o projeto foi criado num quadro (`DANCA DOS FAMOSOS/FINAL`); `""` sem quadro. |
| `atracao.pasta` | a pasta do projeto (a estrutura com `01_PROJETOS`, `02_ARQUIVOS`…), como o padeiro mostra o caminho. |
| `atracao.output` | a pasta de output, se existir; `""` quando o designer pulou o output. |
| `atracao.aep` | o caminho do `.aep` salvo (no `aberto`, o `.aep` aberto). |
| `atracao.categoria` | a categoria do tipo de projeto (aba TIPOS DE PROJETO), para o cadastro da atração nova no banco das atrações: `INSTITUCIONAL` no tipo FIM DE ANO. Só vai quando o tipo tem uma; sem ela, a chave não vai. O padeiro não confere as opções do banco. |
| `atracao.filme` | só no filme (o filme da lista de filmes recentes, do índice ou do card): `{ "ano": "2021" }`, o ano de produção que foi para a pasta e o `.aep` (o designer pode ter trocado; `""` sem ano). Fora do filme, a chave não vai. |
| `card` | o card do Trello de onde veio a atração, ou `null` (a atração escolhida sem card). |
| `card.id` | o id do card no Trello (o `card` do [índice do Trello](webhook-trello.md)). |
| `card.claquete` | a claquete do card (o `claq` do índice), para o texto dos avisos e o registro. |
| `designer.login` | o login da máquina, como o sistema o dá (o usuário do sistema). |
| `designer.sigla` | a sigla do designer (a deste computador ou, sem ela, a do login). |
| `versao` | a versão do padeiro. |

Os caminhos vêm como o padeiro os mostra: o caminho de rede (`//servidor/share/…`) ou o do Mac (`/Volumes/…`).

**O card só vai no envio** (ADR 0001: o card só aponta a atração). O padeiro não o grava nos metadados do projeto
(o XMP do `.aep`): a janela passa o card ao host só para montar o envio, junto do `.aep` salvo.

A atração conhecida escolhida sem card, pela busca (o n8n só registra o projeto):

```json
{
  "momento": "criado",
  "atracao": {
    "nome": "MAIS VOCE",
    "tipo": "",
    "nova": false,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/MAIS VOCE/2026",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/MAIS VOCE",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/MAIS VOCE/2026/01_PROJETOS/MAIS VOCE CHAMADA.aep"
  },
  "card": null,
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.1.0"
}
```

O filme escolhido na lista de filmes recentes, sem card (A PRODUZIR: a pasta é criada com o projeto; o n8n só
registra o projeto, o banco dos filmes é outro):

```json
{
  "momento": "criado",
  "atracao": {
    "nome": "Os Pequenos Vestígios",
    "tipo": "FILME",
    "nova": false,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/C# ABERTA & INTER/ARTE RJ/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)/01_PROJETOS/OS PEQUENOS VESTIGIOS (2021) CHAMADA.aep",
    "filme": { "ano": "2021" }
  },
  "card": null,
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.1.0"
}
```

A atração nova a partir de um card sem atração (o n8n cadastra, liga o card a ela e põe o designer no card):

```json
{
  "momento": "criado",
  "atracao": {
    "nome": "RIO SUMMER BEATS",
    "tipo": "SHOWS",
    "nova": true,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/SHOWS/RIO SUMMER BEATS/2026",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/SHOWS/RIO SUMMER BEATS",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/SHOWS/RIO SUMMER BEATS/2026/01_PROJETOS/RIO SUMMER BEATS TESTE.aep"
  },
  "card": { "id": "6750aa11bb22cc33dd44ee03", "claquete": "RIO SUMMER BEATS 5-12" },
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.0 beta9"
}
```

A atração conhecida escolhida por um card (o n8n só põe o designer no card; não cadastra nada):

```json
{
  "momento": "criado",
  "atracao": {
    "nome": "Domingão com Huck",
    "tipo": "",
    "nova": false,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/2026",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/2026",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/2026/01 PROJETOS/DOMINGAO COM HUCK CHAMADA.aep"
  },
  "card": { "id": "6750aa11bb22cc33dd44ee09", "claquete": "DOMINGAO 25/11" },
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.0 beta9"
}
```

Na atração conhecida, o `tipo` pode vir vazio (o índice da busca não o guarda).

O `.aep` aberto pelo JÁ NA PASTA de um card (o n8n registra o projeto e põe o designer no card; sem card, o mesmo
envio com `"card": null`, só o registro). A atração, a pasta e o output vêm do
próprio projeto aberto (os dados que o padeiro gravou nele); num `.aep` sem esses dados, vale a atração escolhida na
janela e a pasta dela, e o output vai vazio:

```json
{
  "momento": "aberto",
  "atracao": {
    "nome": "Prêmio Rede Globo",
    "tipo": "",
    "nova": false,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/SHOWS/PREMIO REDE GLOBO/2026",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/SHOWS/PREMIO REDE GLOBO",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/SHOWS/PREMIO REDE GLOBO/2026/01 PROJETOS/PREMIO 2026 CH PGM REGIONAL G5.aep"
  },
  "card": { "id": "6750aa11bb22cc33dd44ee04", "claquete": "PREMIO 2026 CH PGM REGIONAL G5" },
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.0 beta9"
}
```

O projeto salvo pelo editor (o clique direito em **Projetos**) depois de trocar a atração por um card (o n8n só põe o designer no card). A atração, a
pasta, o output e o `.aep` são os do projeto já salvo:

```json
{
  "momento": "alterado",
  "atracao": {
    "nome": "Domingão com Huck",
    "tipo": "",
    "nova": false,
    "quadro": "",
    "pasta": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/2026",
    "output": "//srv-sp/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/2026",
    "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/2026/01 PROJETOS/DOMINGAO COM HUCK SERVICO.aep"
  },
  "card": { "id": "6750aa11bb22cc33dd44ee09", "claquete": "DOMINGAO 25/11" },
  "designer": { "login": "jmbillard", "sigla": "JMBILLARD" },
  "versao": "2.0 beta9"
}
```

A resposta do `aberto` e do `alterado` é a mesma da atração conhecida por card (`designerEntrouNoCard`,
`designerJaEstavaNoCard`, `designerNaoEncontrado` ou `erro`).

## resposta

Uma lista curta do que o n8n fez, cada item com um **código** e um **texto**:

```json
{
  "itens": [
    { "codigo": "atracaoCadastrada", "texto": "LA NA MINHA TERRA cadastrada no banco das atrações" }
  ]
}
```

O padeiro mostra os textos juntos, na linha do rodapé da janela de projeto: **verde** quando todos os itens deram
certo, **amarelo** quando algum não deu. Sem `texto`, vale o texto padrão do código.

| código | cor | texto padrão | quando |
| --- | --- | --- | --- |
| `atracaoCadastrada` | verde | `<nome> cadastrada no banco das atrações` | a atração entrou no banco agora. |
| `atracaoJaExistia` | verde | `<nome> já estava no banco das atrações` | outra pessoa já tinha cadastrado: nada foi duplicado. |
| `cardLigado` | verde | `card ligado à atração` | o card ficou ligado à atração nova no banco (só com `atracao.nova` e `card`). |
| `designerEntrouNoCard` | verde | `você entrou no card` | o designer foi posto no card como membro. |
| `designerJaEstavaNoCard` | verde | `você já estava no card` | o designer já era membro do card: nada mudou. |
| `designerNaoEncontrado` | amarelo | `o n8n não achou você na tabela de designers: peça para incluírem` | nem o login nem a sigla estão na tabela de designers: o card fica sem o designer. |
| `projetoRegistrado` | verde | `projeto registrado` | o projeto foi registrado. O envio sem cadastro e sem card (a atração conhecida, o filme, o JÁ NA PASTA sem card, a barra) não mostra este item; nos outros envios, o n8n pode mandá-lo junto dos outros. |
| `erro` | amarelo | `o n8n não conseguiu fazer o pedido: confira à mão` | o workflow falhou (mande o motivo no `texto`). |

- **Também aceito:** a resposta embrulhada pelo n8n numa lista (`[{ "itens": [...] }]`) ou o JSON em texto.
- **Um código desconhecido** vira amarelo, com o texto do n8n (ou `o n8n respondeu <código>`).
- **Sem resposta** (o n8n fora, o tempo esgotado, um HTTP que não é 2xx): um aviso amarelo, dizendo o que não foi
  feito:
  - a atração nova sem card: `<nome> não foi cadastrada no banco das atrações (o n8n não respondeu): o projeto foi
    criado; avise a equipe`;
  - a atração nova por card: `<nome> não foi cadastrada no banco das atrações e você não entrou no card <claquete>
    (o n8n não respondeu): o projeto foi criado; avise a equipe`;
  - a atração conhecida por card: `você não entrou no card <claquete> (o n8n não respondeu): o projeto foi criado;
    entre no card à mão`;
  - aberto ou alterado por card: o mesmo, com `o projeto foi aberto` ou `o projeto foi salvo` no lugar de `o projeto
    foi criado`.
- **Fora do formato** (sem `itens`, a lista vazia, um item sem `codigo`, o que não é JSON): um aviso amarelo, `não deu
  para confirmar o cadastro de <nome> no banco das atrações (a resposta do n8n veio fora do formato): o projeto foi
  criado; confira na busca` (por card: `… nem a sua entrada no card <claquete> … confira na busca e no Trello`; a
  atração conhecida por card: `não deu para confirmar a sua entrada no card <claquete> … confira no Trello`; aberto ou
  alterado: com `o projeto foi aberto` ou `o projeto foi salvo`).
- **Só o registro** (o envio sem cadastro e sem card): calado, com qualquer resposta. Nem o verde do
  `projetoRegistrado`, nem o amarelo de "o n8n não respondeu" ou de "fora do formato" (a janela mostra só o `projeto
  criado` / `projeto aberto` de sempre e fecha sem esperar). O registro existe para os
  [projetos recentes](#os-projetos-recentes), em segundo plano: a falha dele não interrompe ninguém. Nos envios com
  cadastro ou card, a lista vazia continua fora do formato (o designer precisa saber se a atração entrou ou se ele
  entrou no card).

Exemplos:

```json
{ "itens": [ { "codigo": "atracaoJaExistia", "texto": "LA NA MINHA TERRA já estava no banco (cadastrada por TMOTA)" } ] }
```

```json
{ "itens": [ { "codigo": "erro", "texto": "o banco não respondeu: a atração não foi cadastrada" } ] }
```

A atração nova por card:

```json
{
  "itens": [
    { "codigo": "atracaoCadastrada", "texto": "RIO SUMMER BEATS cadastrada no banco das atrações" },
    { "codigo": "cardLigado", "texto": "card RIO SUMMER BEATS 5-12 ligado à atração" },
    { "codigo": "designerEntrouNoCard", "texto": "você entrou no card RIO SUMMER BEATS 5-12" }
  ]
}
```

A atração conhecida por card, com o designer já no card, ou fora da tabela de designers:

```json
{ "itens": [ { "codigo": "designerJaEstavaNoCard", "texto": "você já estava no card DOMINGAO 25/11" } ] }
```

```json
{ "itens": [ { "codigo": "designerNaoEncontrado", "texto": "" } ] }
```

## o card e o designer

Com `card`, o n8n:

1. **acha o designer na tabela de designers** do banco: primeiro pelo `designer.login`, depois pela `designer.sigla`
   (comparados sem acentos nem caixa). A linha da tabela dá o usuário do Trello (o id do membro). Sem linha, responde
   `designerNaoEncontrado` e não mexe no card (o cadastro da atração nova continua);
2. **põe o designer no card** (`POST /1/cards/{card.id}/idMembers`) só se ele ainda não for membro: confere antes os
   membros do card (`GET /1/cards/{card.id}/members`) e, se já estiver, responde `designerJaEstavaNoCard`. O designer
   **nunca aparece duas vezes** no card;
3. com `atracao.nova`, depois do cadastro (ou de achar a que já existia), **liga o card à atração** no banco (o `atr`
   do card no [índice do Trello](webhook-trello.md) passa a ser o nome da atração) e responde `cardLigado`.

O padeiro não lê a tabela de designers nem mostra o nome do Trello: só manda o login e a sigla.

## o registro do projeto

Em todo envio (com ou sem cadastro, com ou sem card), o n8n grava uma linha do projeto: o `atracao.aep`, a atração
(`atracao.nome`, `atracao.tipo`, `atracao.pasta`, `atracao.output` e, no filme, `atracao.filme.ano`), o designer
(`designer.login` e `designer.sigla`), o `momento`, o `card.id` (se houver), a `versao` e a data (a hora em que o
envio chegou: o padeiro não manda a data). No envio sem cadastro e sem card, responde `projetoRegistrado` (ou
`{ "itens": [] }`, o sucesso silencioso).

## a categoria da atração nova

Ao cadastrar a atração nova, o n8n (ou o PROMeiro, com a chave ligada) escolhe a categoria dela no banco das atrações
nesta ordem:

1. a `atracao.categoria`, se for uma das opções da categoria no banco (comparada sem acentos nem caixa);
2. senão, o `atracao.tipo`, se ele mesmo for uma das opções (o tipo SHOWS cai na categoria SHOWS);
3. senão, a atração fica sem categoria.

Nenhum palpite e nenhuma opção nova: uma categoria que não existe no banco não é criada.

## não duplicar

Duas pessoas podem criar a mesma atração nova antes de o índice da busca ser atualizado. O n8n confere antes de
cadastrar: se já existe no banco uma atração com o **mesmo nome** (comparado sem acentos, símbolos nem caixa: `Lá na
Minha Terra` = `LA NA MINHA TERRA`) ou com a **mesma pasta**, não cria outra e responde `atracaoJaExistia`.

## depois do cadastro

Com `atracaoCadastrada`, `atracaoJaExistia` ou `cardLigado`, a **cópia** do índice da busca neste computador fica marcada como velha
(a data dela vai um dia para trás): a próxima busca da janela de projeto baixa o índice de novo, e a atração já
aparece, se o workflow da busca ler o banco na hora. Sem o Node do painel, a cópia não é marcada (ela fica velha
sozinha, em 10 minutos).

## os projetos recentes

O PROJETISTA, ao **clicar** no campo vazio (e sozinho, ao abrir, quando a leitura termina), mostra todos os `.aep` que a equipe criou ou abriu **hoje e nos 3 dias anteriores**
(desde a meia-noite de 3 dias antes): os seus em cima (**seus**), os da equipe embaixo (**da equipe**), numa caixa que rola, com o nome do `.aep`, o nome
do designer e quando. Ao **digitar**, mostra todos os que batem com o texto, dos últimos 7 dias, no topo da lista, numa
caixa de 3,5 linhas que rola. Um clique abre o `.aep`. A lista vem do registro do projeto, que se preenche sozinho.

**Ligar e desligar:** configuração > **TELEMETRIA** > **webhook do projeto** > *registrar os projetos abertos e mostrar a
lista n'O PROJETISTA* (a chave `PROJETOS_RECENTES`, `ligado`; o padrão é ligado). Desligado, nenhum `.aep` vai ao
registro (nem pela barra, nem o criar e o abrir d'O PROJETISTA sem cadastro e sem card) e o clique no campo vazio não
abre a lista, como no modo local. O **cadastro da atração nova** e o **card** continuam: o envio que leva um deles vai
assim mesmo (`regras/webhook-do-projeto.js`, `registro: false`).

### o registro: todo `.aep` aberto, em segundo plano

Como as fontes, a barra percebe quando o projeto aberto no After muda (`watchProject`) e, a cada `.aep` novo (aberto
por qualquer caminho: o menu do After, o Finder, um duplo clique, O PROJETISTA), pede ao host o envio do registro
(`PADX.projectRegistro`) e o manda:

- o corpo é o mesmo do webhook do projeto, sempre **sem card** e com `atracao.nova: false` (a barra nunca cadastra
  atração nem mexe em card). `momento`: `criado` quando o arquivo nasceu há menos de 10 min (o projeto novo salvo
  pela primeira vez, um "salvar como"), senão `aberto`. A atração, o quadro, a pasta e o output vêm dos dados do
  padeiro no projeto; o `.aep` de fora do fluxo vai só com o caminho (`atracao.nome` vazio);
- vai ao PROMeiro com a chave ligada, senão ao n8n, pelo Node do painel (sem o plano B do `curl`, que travaria o
  After). Nada aparece: nem o sucesso, nem a falha. No modo local, e sem endereço nenhum, nada sai;
- **só da rede:** o `.aep` que está num volume da rede (`\\servidor\share`, `/Volumes/…`, ou a letra do mapa de drives) vai; o `.aep` deste computador (pasta do usuário, Área de Trabalho, `Auto-Save` do After, `(converted)`) nem sai da máquina, nem no registro da barra, nem no criar e no abrir d'O PROJETISTA (`regras/projetos-recentes.js`, `daRede`);
- **sem repetir:** o mesmo `.aep` registrado há menos de 10 min (pela barra ou pel'O PROJETISTA, que marca o que ele
  mesmo enviou) não vai de novo. As marcas ficam em `projetos-registrados.json`, na pasta de dados deste computador
  (`regras/projetos-recentes.js`, `devoRegistrar`). Salvar de novo o mesmo `.aep` não conta como troca; fechar o projeto e abrir o mesmo `.aep` de novo conta como outra abertura (a barra zera o que lembrava; a marca de 10 min é do host).

### o que o arquivo da equipe precisa ter

Os endereços do n8n e os servidores da equipe não ficam no código (o repositório é público): só no arquivo da equipe,
na rede. Sem a seção, o que depende dela fica desligado. A seção gravada vazia (ou com `ligado: false`) é desligada de
propósito; a que **falta** é a "não configurada": o host avisa uma vez por sessão (`#PAD_146`, com o nome das seções que
faltam) e O PROJETISTA diz, na lista do campo vazio, que falta o endereço da leitura (em vez de "nenhum projeto"):

```json
{
  "DRIVES": { "drives": [{ "letter": "L", "path": "//<servidor>/VFX/imagem/drive_l" }], "shares": [{ "share": "VFX", "server": "<servidor>" }], "defaultServer": "<servidor>" },
  "SEARCH": { "url": "https://<n8n da equipe>/webhook/buscar", "caminhosFixos": [] },
  "REGISTRO_DE_USO": { "mode": "webhook", "webhook": "https://<n8n da equipe>/webhook/<registro de uso>" },
  "WEBHOOK_DO_PROJETO": { "url": "https://<n8n da equipe>/webhook/projeto" },
  "PROJETOS_RECENTES": { "ligado": true, "leitura": "https://<n8n da equipe>/webhook/projetos-recentes" },
  "WEBHOOKS_DO_PROJETISTA": { "filmes": "https://<n8n da equipe>/webhook/filmes-recentes", "sumiu": "https://<n8n da equipe>/webhook/projetos-recentes-sumiu" },
  "SERVIDOR_POR_PASTA": [{ "pasta": "edit_output", "servidor": "<servidor do edit_output>" }]
}
```

- `DRIVES`: o mapa de drives (sem ele, a letra `L:\…` não é da rede, e o `.aep` nela não vai ao registro);
- `SEARCH`: o índice da busca das atrações (O PROJETISTA e O ACESSORISTA); `LOG`, o nome antigo do `REGISTRO_DE_USO`, também vale;
- `WEBHOOK_DO_PROJETO`: o registro dos projetos (o envio de cada `.aep` aberto ou criado);
- `PROJETOS_RECENTES`: a lista d'O PROJETISTA (`leitura`) e o switch;
- `WEBHOOKS_DO_PROJETISTA`: os filmes recentes e o aviso do `.aep` que sumiu (sem aba na configuração: só no arquivo);
- `SERVIDOR_POR_PASTA`: no Mac, a pasta que monta noutro servidor que o resto do compartilhamento (a `edit_output`);
  sem ela, a pasta monta pelo servidor do volume no mapa de drives. Sem pasta nenhuma assim, `[]`.

O arquivo de antes da revisão não tem `WEBHOOK_DO_PROJETO`, `PROJETOS_RECENTES` nem `WEBHOOKS_DO_PROJETISTA`. Sem elas,
o padeiro acha os endereços ao lado de outro do mesmo n8n que o arquivo tem, pelo nome do caminho (a reserva): o
`SEARCH.url` que termina em `/buscar` dá `…/projeto`, `…/projetos-recentes`, `…/projetos-recentes-sumiu` e
`…/filmes-recentes` (o mesmo a partir de `…/projeto` ou de `…/projetos-recentes`). A seção gravada, mesmo vazia, vale
mais que a reserva. Com o n8n noutros caminhos, grave as três seções.

Com a chave do Padeiro, o PROMeiro cobre o registro e as leituras; o n8n é a reserva, e só funciona com esses endereços.

### a leitura

Com a chave do Padeiro (pendente ou ligada), do PROMeiro; sem ela, revogada ou com o PROMeiro fora do ar, do n8n. O
PROMeiro que responde a lista vazia não esconde o n8n: com o endereço, ele também é lido, e vale a resposta que tem
projetos (o mesmo nos filmes recentes):

```
GET <endereço do PROMeiro>/api/padeiro/projetos-recentes
X-Chave-Do-Padeiro: <a chave deste computador>

GET <n8n da equipe>/webhook/projetos-recentes
```

O endereço do n8n fica na configuração da equipe: configuração > **TELEMETRIA** > **webhook do projeto** > **leitura**
(a chave `PROJETOS_RECENTES` do arquivo da equipe, `{ ligado, leitura }`; o workflow **PADEIRO - PROJETOS RECENTES**.
O endereço fica só no arquivo da rede: o padrão é vazio, e sem ele a lista não aparece). Os dois respondem igual:

```json
{
  "atualizado_em": "2026-12-15T14:38:55-03:00",
  "designers": { "jmbillard": "J M Billard", "jbillard": "J M Billard" },
  "projetos": [
    {
      "nome": "DOMINGAO COM HUCK CHAMADA",
      "aep": "//srv-sp/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/2026/01_PROJETOS/DOMINGAO COM HUCK CHAMADA.aep",
      "designer": "J M Billard",
      "sigla": "JMBILLARD",
      "login": "jmbillard",
      "quando": "2026-12-15T17:18:33.621Z",
      "momento": "aberto"
    }
  ]
}
```

| campo | o que é |
| --- | --- |
| `nome` | o nome do `.aep`, sem a extensão. |
| `aep` | o caminho do `.aep`, como o computador que mandou o registro o mostrou. |
| `designer` | o nome do designer no cadastro, achado pelo `login` e, sem ele, pela `sigla` (as keys dos designers no Teable e, no PROMeiro, também a chave do Padeiro ligada do mesmo login). Sem cadastro, o login da máquina. |
| `sigla`, `login` | os do registro. O PROJETISTA separa os **seus** (o login ou a sigla deste computador) dos **da equipe**. |
| `designers` | só do PROMeiro, opcional: o mapa login ou sigla (sem caixa) → nome do designer, de todas as keys (não só dos projetos da lista). O PROJETISTA usa nos dados do projeto, no "criado por" e no "quem salvou", no lugar do login que o `.aep` guarda; o n8n não manda, e aí valem os nomes dos próprios projetos da lista (`designer`, quando difere do login). Sem cadastro ou sem a leitura, o login. Só a exibição: o metadado do `.aep` não muda (`nomes` e `nomeNaTela`, `regras/projetos-recentes.js`). |
| `quando` | a hora do registro (ISO). |
| `momento` | `criado`, `aberto` ou `alterado`. |

- **Quais:** os registros dos últimos 7 dias, **um por `.aep`** (o mais novo; o mesmo arquivo no Windows e no Mac
  conta uma vez, agrupados por arquivo na consulta), o mais novo primeiro, no máximo 400.
- **O painel** lê ao abrir a janela e guarda por 1 min (`recentProjects()` em `attractions.js`), para o clique abrir a
  lista na hora; sem resposta, a lista diz que não deu para ler. Também aceito: o corpo embrulhado pelo n8n numa lista
  ou o JSON em texto.

### só o que existe: o `.aep` que sumiu

A lista esconde o `.aep` que não existe no disco **desta máquina** (`aepsEstado()` em `attractions.js`). A leitura traz
até 400, e o painel confere só **os que aparecem** (`conferirRecentes()`): os do campo vazio (hoje e os 3 dias anteriores), junto da leitura em segundo
plano, e os que batem na busca, quando ela muda. Cada `.aep` vai à rede no máximo uma vez por minuto
(`regras/projetos-recentes.js`, `aConferir`); o que nunca foi conferido aparece como veio. No clique de abrir, o painel
confere de novo (se sumiu nesse meio tempo, a linha sai com a animação e nada vai ao After). O Node do painel confere;
sem ele, o host (`PADX.projectAepsExistem`). Cada `.aep` cai em um estado:

| estado | quando | na lista | no servidor |
| --- | --- | --- | --- |
| `existe` | o arquivo está lá | aparece | fica |
| `sumiu` | a pasta-mãe lê e o arquivo não está | some | **apagado** |
| `fora` | volume não montado aqui, pasta que não lê, erro de leitura | some | fica |
| `incerto` | a rede não respondeu em 5 s | aparece | fica |

O `.aep` que some sai da lista e os vizinhos sobem para a vaga dele.

Só o `sumiu` vai ao servidor, em segundo plano, calado e **uma vez por `.aep`** (por janela; o cache de 1 min já esconde):

```
POST <endereço do PROMeiro>/api/padeiro/projetos-recentes/sumiu      (com a chave do Padeiro, pendente ou ligada)
X-Chave-Do-Padeiro: <a chave deste computador>

POST <n8n da equipe>/webhook/projetos-recentes-sumiu  (sem a chave, ou com o PROMeiro fora; o endereço é o campo
                                                     `sumiu` da chave WEBHOOKS_DO_PROJETISTA do arquivo da equipe)

{ "aep": "//srv-sp/VFX/…/01_PROJETOS/ZZ.aep" }   →   200 { "apagados": 2 }
```

Os dois apagam da tabela `projetos` **todos** os registros desse `.aep`, comparando o caminho como a leitura compara (o
mesmo arquivo no Windows e no Mac é um só, sem caixa nem acento). O servidor só confere o formato (um caminho que
termina em `.aep`; senão `400`) e não vê o disco: quem prova que sumiu é o Padeiro. O endereço do n8n fica na
configuração da equipe, em `webhooksDoProjetista.sumiu` (`extension/regras/configuracao.js`; o workflow **PADEIRO -
PROJETO SUMIU**).

## onde está no código

- `extension/regras/webhook-do-projeto.js`: a regra do envio (`envio`, quando enviar e com quê) e da resposta
  (`avisos`, os avisos e a cópia velha). Os casos ficam em `extension/scripts/test-regras.js`.
- `extension/regras/configuracao.js`: a seção `webhookDoProjeto` (`WEBHOOK_DO_PROJETO`), o endereço e a validação; a
  `categoria` de cada tipo de projeto (`limparTiposDeProjeto`) e `categoriaDoTipo`, que o host usa no envio.
- `extension/host/webhook-do-projeto.jsx`: o host monta o envio (`padEnvioDoProjeto`), porque é ele que sabe o `.aep` salvo ou
  aberto e os dados gravados no projeto, e o devolve junto: `PADX.projectCreate` (criado), `PADX.projectOpenFile`
  (aberto, com ou sem card, se o After abriu o `.aep`) e `PADX.projectSave` (alterado, só com o card). O card entra só
  no envio, não nos metadados. `PADX.projectWebhook` é o plano B pelo `curl`.
- `extension/client/js/projetista.js`: `createArgs()` manda o tipo, se a atração é nova, o card escolhido (`{ id,
  claquete }`, só para o envio) e o filme (`filmeDoEnvio()`: `{ ano }`); `openPicked()` (o JÁ NA PASTA) manda o
  card, o filme e a atração escolhida; `editorSave()`
  (o editor) manda o card escolhido na lista do editor (`edCardDoEnvio()`: só enquanto a atração do campo for a do
  card). `startEnvio()` / `webhookDoProjeto()` enviam (`PAD_NODE.postJson()`, o Node do painel) e `waitAvisos()` mostra os
  avisos (`showAvisos()`) antes de a janela fechar.
- `extension/client/js/promeiro.js`: `project()`, o envio ao PROMeiro com a chave ligada (`null`: vale o n8n);
  `sendEnvio()`, n'O PROJETISTA, pergunta a ele primeiro.
- `extension/client/js/search-index.js`: `markStale()`, a cópia marcada como velha.
- `extension/client/productions.html` e `js/configuracao/telemetria.js`: o campo na aba TELEMETRIA.
- `extension/client/js/mock-host.js`: `projectWebhook`, o n8n de mentira do modo de teste (`window.PAD_MOCK_N8N`), e
  `mockRecentes`, os projetos recentes de mentira (a rede de mentira do `PAD_NODE`, `mockRequest`).
- os projetos recentes: `extension/regras/projetos-recentes.js` (sem repetir, a leitura, os seus e os da equipe, a
  hora); `PADX.projectRegistro` em `extension/host/webhook-do-projeto.jsx` (o envio da barra); `syncRegistro()` em
  `extension/client/js/bar.js` (o envio em segundo plano); `recentProjects()` em `extension/client/js/attractions.js`
  e `recentProjects()` em `extension/client/js/promeiro.js` (a leitura).

Nada disto foi testado no After Effects de verdade ainda.
