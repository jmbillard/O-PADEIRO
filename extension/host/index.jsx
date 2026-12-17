/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> O PADEIRO — host (ExtendScript) da extensão CEP
---------------------------------------------------------------

Avaliado a pedido dos painéis (client/js/bridge.js → host/loader.jsx), direto da pasta na rede.
Junta as libs (host/lib) e expõe a API que os painéis chamam através de PADX_call.

*/

var PADX_VERSION = '2.1.0';
var PADX_HOST_PATH = new File($.fileName).parent.fsName;

#include "env.jsx"

#include "lib/JSON lib.js"
#include "lib/PROT lib.js"

// a config do template (regra compartilhada, ADR 0005): o String.replaceSpecialCharacters e o toTitleCase
// (lib/PROT lib.js) chamam esta regra
#include "../regras/config-do-template.js"
// os tokens do caminho e o nome do .aep (regra compartilhada, ADR 0005): antes da tabela de seções, que confere os
// tokens dos tipos de projeto
#include "../regras/tokens-do-caminho.js"
// a tabela de seções da configuração (regra compartilhada, ADR 0005): antes das libs, que tiram dela os padrões
#include "../regras/configuracao.js"
// a linha de comando do curl (regra compartilhada): o padCurl de lib/functions/web lib.js monta por ela
#include "../regras/curl.js"

#include "lib/globals.js"

#include "lib/functions/string lib.js"
#include "lib/functions/file system lib.js"
#include "lib/functions/layers lib.js"
// a regra do renomear (compartilhada, ADR 0005) vem antes de rename lib.js, que a usa ao carregar
#include "../regras/regra-do-renomear.js"
#include "lib/functions/rename lib.js"
#include "lib/functions/project lib.js"
#include "lib/functions/metadata lib.js"
#include "lib/functions/web lib.js"
#include "lib/functions/fonts lib.js"
#include "lib/acessorista.js"
// as funções globais que os scripts de template (_script.js) do padeiro antigo chamam: depois das libs, que elas usam
#include "lib/scripts-de-template.js"

// as regras compartilhadas com o painel e o teste em Node (ADR 0005)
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
// o webhook do projeto: o envio ao n8n do projeto criado, aberto ou alterado (project.jsx)
#include "../regras/webhook-do-projeto.js"
// os projetos recentes: o registro de cada .aep aberto, sem repetir (projectRegistro, project.jsx)
#include "../regras/projetos-recentes.js"
// o último render: qual item da fila é (PADX.ultimoRender, api.jsx); o resto (o texto e a imagem) é do painel
#include "../regras/ultimo-render.js"
// as fontes que faltam, achadas na pasta de arquivos do projeto (02ARQUIVOS/FONT…): padProjectFontsFolder, fontbank.jsx
#include "../regras/fontes-do-projeto.js"
// o nome da pasta nova d'O PROJETISTA (sem . nem .., sem \ : * ? " < > |): o painel limpa antes de mandar o caminho
#include "../regras/nome-de-pasta.js"

#include "api.jsx"
#include "finder.jsx"
#include "productions.jsx"
#include "promeiro.jsx"
#include "project.jsx"
#include "coletar.jsx"
#include "migrate.jsx"
#include "render.jsx"
#include "files.jsx"
#include "light.jsx"
#include "confeiteiro.jsx"
#include "fontbank.jsx"
#include "brand.jsx"
