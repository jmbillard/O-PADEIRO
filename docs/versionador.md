# 🕰️ O VERSIONADOR · versões do After

[← O PADEIRO](../README.md)

a ferramenta **importar** da barra: traz um projeto do After de qualquer versão, ou um AAF do Premiere e do Avid, para o projeto aberto e salva o projeto aberto em versões mais velhas do After.

| | |
| --- | --- |
| `◖ clique esquerdo` em **importar** | escolha um projeto do After (`.aep` ou `.aet`): ele é importado no projeto aberto, **de qualquer versão**. ou um `.aaf`: a sequência dele é recriada em comps |
| `◗ clique direito` em **importar** | abre a janela **O VERSIONADOR**: salvar o projeto aberto em versões mais velhas do After |

<br>

## 📍 importar de qualquer versão

`◖ clique esquerdo` em **importar** → escolha o arquivo. se ele é de uma versão mais nova do After (ex.: salvo no 2026 e você está no 2025), o padeiro faz antes uma cópia na versão que está rodando, na pasta temporária, e importa a cópia. da mesma versão ou mais velho, importa direto. a pasta que a importação cria no painel Project leva o nome do arquivo original.

<br>

## 📍 importar um AAF

`◖ clique esquerdo` em **importar** → escolha um `.aaf` exportado do Premiere ou do Avid. o padeiro recria no After o que estiver nele, numa pasta com o nome do arquivo:

- **as comps** → uma por sequência, com o nome, a taxa, a duração e o timecode dela. o tamanho é o que cobre mais quadros nas faixas de vídeo (o AAF não guarda o da sequência), já em pixel quadrado: a mídia de 1440x1080 em 16:9 dá uma comp de 1920x1080. a sequência só de som usa a taxa do timecode ou, sem ele, 30.
- **os layers** → um por clipe, com os cortes no lugar, na ordem das faixas: o vídeo em cima, o som embaixo. o vídeo entra mudo quando o AAF tem faixas de som.
- **as mídias** → cada arquivo uma vez só. o padeiro procura no caminho que o AAF guarda (convertido entre Windows e Mac pelo mapa de drives, como n'O CATADOR) e, sem achar, na pasta do `.aaf`. o acento escrito dos dois jeitos (Mac e Windows) conta. a que falta vira um **placeholder** com o nome e a duração dela: clique direito nele > Replace Footage (Substituir metragem) e os cortes continuam no lugar.
- **o trecho que a mídia não tem** → o arquivo achado é mais curto do que a edição usava (trocado, ou com o timecode da fita): o clipe que passa do fim é cortado ali, e o que começa fora dele fica num placeholder. o resto entra normalmente, e o aviso conta quantos.
- **o que fica de fora** → efeitos, títulos, correção de cor e mudança de velocidade. a transição vira um corte. a mídia embutida no AAF não é extraída: vira placeholder. o aviso no fim diz o que faltou e o que ficou de fora.

> 🚩 *obs:*\
> • só entra o que está no AAF: se o Premiere exportou a sequência já renderizada (um arquivo de vídeo só), vem um clipe só, sem os cortes. para ter os cortes, exporte sem renderizar o vídeo (sem '*mixdown*').\
> • o Premiere escreve 60 quadros onde a sequência é 59,94: a comp usa a taxa da mídia, e o clipe continua no mesmo quadro.\
> • limites do After: a comp vai até 3 horas (o resto é cortado) e até 99 quadros por segundo (acima disso ela fica com a metade da taxa, com os cortes no mesmo tempo).\
> • o `.aaf` nunca é alterado, e o `Ctrl+Z` / `Cmd+Z` tira tudo o que entrou.

<br>

## 📍 salvar em versões mais velhas (a janela)

![O VERSIONADOR, com as partes numeradas](images/versionador.webp)

| | | |
| :---: | --- | --- |
| ❶ | **o projeto aberto** | o nome e a versão do After em que ele está aberto. |
| ❷ | **as versões** | as 3 anteriores à que está aberta (no AE 25: 24, 23 e 22; no AE 26: 25, 24 e 23). clique para marcar e desmarcar: cada versão marcada vira uma cópia. |
| ❸ | **a pasta** | já vem com a pasta do projeto. troque digitando ou pela pasta do campo. |
| ❹ | **salvar antes** | as cópias saem do arquivo salvo: ligado, o projeto é salvo antes (com as mudanças que estiverem abertas). |
| ❺ | **Salvar** | cria as cópias e conta quantas são. |

- **o nome** → o do projeto com o sufixo da versão: `DOMINGAO COM HUCK SERVICO_AE24.aep` (um `.aet` continua `.aet`). já existindo, a cópia é substituída, mas só depois de um segundo clique: o botão vira "Substituir: N" e o aviso diz qual cópia já está na pasta. a conferência vale a de depois de salvar o projeto, antes de cada cópia: a que apareceu depois (de um colega), a que não deu para ler e a que seria o próprio projeto aberto não são substituídas, e a gravação só entra se o nome está livre.
- **as versões marcadas** ficam guardadas neste computador como "1, 2 ou 3 para trás": abrindo o After de outra versão, a escolha acompanha.
- **projeto nunca salvo** → salve uma vez (Arquivo > Salvar) antes de criar as cópias.
- **⋯** (rodapé) → abrir a pasta das cópias, ajuda (esta página) e recarregar.

<br>

> 🚩 *obs:*\
> • a conversão troca só o número da versão no cabeçalho do arquivo (como o [AEP-Downgrader](https://github.com/itsAnchorpoint/AEP-Downgrader) e o [AESHIFT](https://github.com/mason-reed24/aeshift-after-effects-tool)): efeitos, expressões e recursos que só existem na versão nova podem faltar ou dar aviso ao abrir na mais velha. **confira antes de usar em produção**.\
> • o original nunca é alterado.\
> • vai até o After Effects 2020 (AE 20).
