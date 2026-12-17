# 🔤 O TIPÓGRAFO · fontes

[← O PADEIRO](../README.md)

o padeiro cuida das fontes dos projetos sozinho: as fontes de cada projeto aberto vão para um **banco de fontes** na rede e para a **pasta de fontes do projeto** (`02_ARQUIVOS/FONTS`), em segundo plano, sem travar o After Effects. quando falta uma fonte, o botão **fontes** da barra resolve.

**quando ele confere** → só quando o projeto **muda** (abrir, salvar, trocar de projeto) e no clique em **Fontes**, nunca de tempos em tempos: quem está animando uma comp sem texto não espera nada. o tamanho do banco não pesa nessa conferência (o padeiro olha só as fontes do projeto, uma a uma, pelo nome). para desligar de vez neste computador, a chave '*conferir as fontes sozinho*' (configuração > fontes, neste computador): aí tudo fica só no clique em Fontes. a janela de fontes guarda a lista do banco neste computador e só relê quando o banco muda.

> requer o After Effects 2024 ou mais novo.

<br>

## 📍 banco de fontes

> 🧪 *teste:* `extension/scripts/teste-banco-de-fontes.jsx` (Arquivo > Scripts > Executar arquivo de script…) instala as fontes de uma pasta, cria a comp TESTE BANCO DE FONTES com um layer de texto por fonte e salva o projeto: a barra envia as fontes para o banco.

a pasta do banco fica na [configuração > fontes](producoes.md). com o campo vazio, vale a pasta **padrão**: `BANCO DE FONTES`, no mesmo nível da pasta `extension` do padeiro na rede (ao lado do código e da configuração da equipe); ela é criada no primeiro envio. **não mexa na subpasta `_registro`**: é por ela que o padeiro acha cada fonte, as versões e as trocas. os bancos de antes (o `.json` ao lado da fonte) continuam valendo e vão para a subpasta aos poucos, no próximo envio de cada fonte. nela, cada fonte é guardada pelo nome PostScript (`GloboSans-Bold.otf`), com um registro `.json` na subpasta `_registro` (assim quem mexe no banco pelo Finder vê só as fontes): família, estilo e as versões (quem enviou, de que computador e projeto, quando).

- **o envio** → enquanto a barra está aberta, as fontes usadas no projeto aberto que ainda não estão no banco (ou na pasta de fontes do projeto) são copiadas, uma por vez. vale para todas: as instaladas, as do sistema e as do Adobe Fonts.
- **outra versão** → um arquivo diferente com o mesmo nome PostScript vai ao lado, com a data no nome (`GloboSans-Bold@20261106-1402.otf`): nada é sobrescrito, e a mais recente é a que instala.
- **neste computador** → dá para desligar o envio das fontes deste computador (configuração > fontes, embaixo). a equipe também escolhe os destinos: copiar para o banco e copiar para a pasta do projeto, cada um com o seu switch (configuração > fontes, em cima). instalar a partir do banco continua valendo.
- nada sobe em massa: o banco cresce com as fontes dos projetos que são abertos.

<br>

## 📍 o botão fontes (barra)

fica na gaveta **projeto** da barra (com Projetos e Coletar).

a bolinha no botão:

- 🟠 **laranja** → falta algo: uma fonte que não está neste computador, ou que ainda não está no banco ou na pasta do projeto (o envio está a caminho). o balão diz quantas e o quê.
- 🟢 **verde** → todas instaladas, no banco e na pasta do projeto.

`◖ clique esquerdo` → **resolver**. com todas as fontes instaladas, só avisa que está tudo ok (sem erro, mesmo sem banco ou sem pasta de fontes). faltando alguma: instala primeiro da pasta de fontes do projeto (poucas e perto, o mais rápido) e, o que ainda faltar, do banco; a que não for achada em nenhum dos dois abre a janela de fontes, para trocar. depois de instalar, o padeiro espera o After Effects enxergar as fontes novas (até uns 15 segundos) e passa os textos que estavam com a fonte substituída para a de verdade: o desenho atualiza na hora, sem reiniciar.

`◗ clique direito` → **O TIPÓGRAFO**, a janela de **fontes do projeto**.

<br>

## 📍 fontes do projeto (janela)

a janela se chama **O TIPÓGRAFO** (como O ACESSORISTA e O CATADOR).

<table><tr><td width="50%"><img src="images/tipografo.webp" alt="O TIPÓGRAFO, com as partes numeradas"></td><td><img src="images/anim/tipografo.webp" alt="O TIPÓGRAFO trocando a fonte que falta pela busca"></td></tr></table>

| | | |
| :---: | --- | --- |
| ❶ | **o projeto** | quantas fontes e em quantos layers. |
| ❷ | **a amostra** | cada fonte escrita nela mesma (sem a fonte neste computador, "prévia indisponível"). |
| ❸ | **✓** | instalada, no banco e na pasta do projeto. |
| ❹ | **↑** | instalada, subindo para o banco e para a pasta do projeto (a seta anima enquanto copia). |
| ❺ | **↓** | não está neste computador, mas está no banco: o Resolver instala (a seta desce enquanto instala). |
| ❻ | **substituir por** | a troca, com a busca: as sugestões (mesma família e peso), o banco e as instaladas, com a prévia. |
| ❼ | **copiar as fontes** | copia todas as fontes do projeto para uma pasta. |
| ❽ | **Resolver** | instala o que está no banco e troca o que foi escolhido (desfaz com um Cmd+Z, ou Ctrl+Z no Windows). |

no topo, o projeto e quantas fontes e layers. uma linha por fonte: o nome, quantos layers usam, a amostra escrita na própria fonte e o estado (o ícone; o texto no balão):

| | estado | o que acontece |
|---|---|---|
| ✓ | ok | instalada, no banco e na pasta do projeto |
| ↑ | enviando | instalada, a caminho do banco ou da pasta do projeto |
| ↓ | instala do banco | não está neste computador, mas está no banco: **Resolver** instala |
| ↓ | instala da pasta do projeto | não está neste computador, mas o arquivo está na pasta de arquivos do projeto: **Resolver** instala |
| ✕ | sem arquivo | não está neste computador nem no banco: escolha outra para trocar |

- **a pasta de arquivos do projeto** → a fonte que falta é procurada também na pasta de arquivos da atração (`02_ARQUIVOS`, com a grafia que existir: `02ARQUIVOS`, `02 ARQUIVOS`) e nas subpastas dela, até 4 níveis (`02ARQUIVOS/FONT/FONTS`). o arquivo pode ter outro nome: vale o nome PostScript de dentro dele ou o nome do arquivo sem espaços e hífens (`Supra W03 BoldRoundedItalic.ttf` = `SupraW03-BoldRoundedItalic`). a amostra já aparece, pelo arquivo, antes de instalar.
- **trocar** → clique na linha: abre a busca (só os nomes, rápida) com as **sugestões** (a troca que a equipe já usou para essa fonte e a mesma família, o peso mais perto primeiro), as que estão **no banco** (instalam ao trocar) e as **instaladas**. embaixo, a prévia da fonte marcada. a fonte sem arquivo já abre assim, com a sugestão escolhida; apagar o campo desfaz a troca.
- **Resolver** → instala as que faltam (primeiro da pasta de fontes do projeto, depois do banco, e as escolhidas que estão só no banco) e troca as escolhidas no projeto inteiro, de uma vez (um `Ctrl/Cmd+Z` desfaz). a troca fica lembrada no banco: da próxima vez que a mesma fonte faltar, em qualquer computador, ela já vem como sugestão.
- **andamento** → com a janela aberta, a seta do estado anima: sobe enquanto a fonte é copiada para o banco e a pasta do projeto, desce enquanto é instalada.
- **a pasta com o T (canto esquerdo do rodapé)** → copia todas as fontes do projeto para uma pasta qualquer (coletar as fontes).
- **⋯** → abrir o banco, ajuda e recarregar.

> 🚩 *obs:*\
> • uma fonte recém-instalada pode demorar um instante para o After Effects enxergar: se a troca disser "a fonte nova ainda não está instalada", clique em **Resolver** de novo.
