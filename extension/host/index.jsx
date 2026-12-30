/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> O PADEIRO — host (ExtendScript) da extensão CEP
---------------------------------------------------------------

Avaliado a pedido dos painéis (client/js/bridge.js → host/loader.jsx), direto da pasta na rede.
Junta as libs (host/lib) e os módulos e expõe a API que os painéis chamam através de PADX_call.

A ordem dos #include é a das dependências, numa direção só: as regras compartilhadas, as libs, os módulos e, por último,
o api.jsx (PADX_call). Cada arquivo só chama o que veio antes dele, e nenhum módulo chama o PADX.* de outro
(check-funcoes-do-host.js confere).

*/

var PADX_VERSION = '2.1.0';
var PADX_HOST_PATH = new File($.fileName).parent.fsName;

#include "env.jsx"

#include "lib/JSON lib.js"
#include "lib/PROT lib.js"

// as regras compartilhadas com o painel e o teste em Node (ADR 0005): puras, antes de tudo
// o texto (as pontas, os acentos e os símbolos): as outras regras pedem esta ao carregar
#include "../regras/texto.js"
// a config do template: o String.replaceSpecialCharacters e o toTitleCase (lib/PROT lib.js) chamam esta regra
#include "../regras/config-do-template.js"
// os tokens do caminho e o nome do .aep: antes da tabela de seções, que confere os tokens dos tipos de projeto
#include "../regras/tokens-do-caminho.js"
// a busca da atração pela claquete (PADX.projectLookup, project.jsx): depois dos tokens, que ela usa
#include "../regras/busca-da-atracao.js"
// a tabela de seções da configuração: antes das libs, que tiram dela os padrões
#include "../regras/configuracao.js"
#include "../regras/juntar-secoes.js"
// a linha de comando do curl: o padCurl de lib/functions/web lib.js monta por ela
#include "../regras/curl.js"
// a regra do renomear: rename lib.js a usa ao carregar
#include "../regras/regra-do-renomear.js"
#include "../regras/nomes-repetidos.js"
// o preset de render: o nome curto, o H.264 preferido e a lista sem os _HIDDEN
#include "../regras/preset-de-render.js"
// caminhos e rede: da rede ou deste computador, a chave para comparar, Mac e Windows (padPath, o conversor) e o religar
// d'O CATADOR (coletar.jsx)
#include "../regras/caminhos.js"
// a pasta mais próxima que existe: onde o navegador de pastas abre (pastaMaisProxima, project.jsx)
#include "../regras/pasta-mais-proxima.js"
// o nome digitado entra no tipo (O PROJETISTA): só o painel usa; fica aqui porque toda regra do ADR 0005 entra no host
// (o test-regras confere), e ela é pequena
#include "../regras/entrada-no-tipo.js"
// as referências de comp nas expressões (comp("NOME")): o preenchimento reescreve as das precomps renomeadas
#include "../regras/referencias-de-comp.js"
// o acento do Mac lido errado (LUISAÃÉO → LUISÃO): o envio do webhook do projeto conserta o texto antes de mandar
#include "../regras/acento-do-mac.js"
// o webhook do projeto: o envio ao n8n do projeto criado, aberto ou alterado (webhook-do-projeto.jsx)
#include "../regras/webhook-do-projeto.js"
// os projetos recentes: o registro de cada .aep aberto, sem repetir (projectRegistro, webhook-do-projeto.jsx)
#include "../regras/projetos-recentes.js"
// o último render: qual item da fila é (PADX.ultimoRender, barra.jsx); o resto (o texto e a imagem) é do painel
#include "../regras/ultimo-render.js"
// as fontes que faltam, achadas na pasta de arquivos do projeto (02ARQUIVOS/FONT…): padProjectFontsFolder, fontes.jsx
#include "../regras/fontes-do-projeto.js"
// o nome da pasta nova d'O PROJETISTA (sem . nem .., sem \ : * ? " < > |): o painel limpa antes de mandar o caminho
#include "../regras/nome-de-pasta.js"
// a pasta que não entra nas listas (autosave, logs, OLD…): as listas de pastas, o coletar e a migração
#include "../regras/pasta-lixo.js"
// o destino de cada arquivo na migração da pasta (a escada do padMigrateBuild): migrate.jsx
#include "../regras/destino-na-migracao.js"

// as libs: não chamam nenhum módulo
#include "lib/globals.js"
#include "lib/functions/string lib.js"
#include "lib/functions/file system lib.js"
#include "lib/disco.js"
#include "lib/functions/layers lib.js"
#include "lib/functions/rename lib.js"
#include "lib/projeto-aberto.js"
#include "lib/functions/project lib.js"
#include "lib/functions/metadata lib.js"
#include "lib/functions/web lib.js"
#include "lib/functions/fonts lib.js"
// as funções globais que os scripts de template (_script.js) do padeiro antigo chamam: depois das libs, que elas usam
#include "lib/scripts-de-template/arquivos-e-pastas.js"
#include "lib/scripts-de-template/camadas.js"
#include "lib/scripts-de-template/texto-e-busca.js"
#include "lib/scripts-de-template/numeros-e-cores.js"
#include "lib/scripts-de-template/animacao.js"
#include "lib/scripts-de-template/gerais.js"
#include "lib/scripts-de-template/fontes-e-renomear.js"

// os módulos: cada um chama as libs e os módulos de antes
#include "configuracao.jsx"
#include "lib/acessorista.js"
#include "estrutura.jsx"
#include "dados-do-padeiro.jsx"
#include "registro-de-uso.jsx"
#include "fontes.jsx"
#include "janela-de-configuracao.jsx"
#include "templates.jsx"
#include "finder.jsx"
#include "promeiro.jsx"
#include "webhook-do-projeto.jsx"
#include "project.jsx"
#include "coletar.jsx"
#include "migrate.jsx"
#include "desfazer-a-migracao.jsx"
#include "preencher.jsx"
#include "render.jsx"
#include "files.jsx"
#include "duplicar.jsx"
#include "confeiteiro.jsx"
#include "importar-aaf.jsx"
#include "barra.jsx"
#include "brand.jsx"

// a porta de entrada do painel (PADX_call): por último
#include "api.jsx"
