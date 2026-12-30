/*

---------------------------------------------------------------
> a tabela das checagens (quem lê é o rodar.js)
---------------------------------------------------------------

Uma linha por checagem de extension/scripts/. Teste novo: uma linha aqui (o check-bateria.js falha sem ela).

  script     o nome, sem o .js
  cobre      os arquivos que, mudados, pedem esta checagem, a partir da raiz do repositório (* dentro da pasta, ** com as
             pastas de dentro). ela mesma conta sempre
  tempo      segundos, num contêiner de 4 núcleos: dá a ordem (a mais longa começa antes) e o prazo (5 vezes o
             tempo, no mínimo 2 minutos; o prazo: troca)
  navegador  usa o Playwright: fica fora do --rapidas
  sozinha    mede tempo ou conta com o relógio: roda sem nenhuma outra ao lado
  telas      passa pelas telas de ui-states.js: quando só uma janela mudou, só as telas dela
  geral      lê o repositório inteiro: não conta como a cobertura de um arquivo (check-bateria.js)
  parte      { cobre, env, nome }: quando só estes arquivos mudaram, roda com este env (uma parte dos casos)

*/

// 'util bar' → os caminhos deles
const de = (pasta, fim) => (nomes) => nomes.split(' ').map((n) => pasta + n + fim);
const js = de('extension/client/js/', '.js');
const css = de('extension/client/css/', '.css');
const pagina = de('extension/client/', '.html');
const regra = de('extension/regras/', '.js');

// o host: o texto de qualquer arquivo dele, e os testes que carregam a cadeia do host/index.jsx inteira (qualquer arquivo
// dela pode quebrar qualquer um, e são rápidos)
const HOST = ['extension/host/**', 'extension/regras/**'];
const TEXTO_DO_HOST = HOST.concat('extension/scripts/read-source.js');
const INSTALADOR = 'INSTALAR O PADEIRO.jsx';
const MANIFEST = 'extension/CSXS/manifest.xml';
const MOCK = js('mock-host modo-de-teste').concat('extension/scripts/ui-states.js');

// no .js, só o que muda a tela de lugar pede as de layout: com o --layout
const LAYOUT = ['extension/client/css/**', 'extension/client/*.html', 'extension/scripts/ui-states.js', MANIFEST];

const CHECAGENS = [
	// ----- a leitura do código e dos documentos -----
	{ script: 'check-bateria', tempo: 1, geral: true, cobre: ['extension/**'] },
	{ script: 'test-rodar', tempo: 13, cobre: ['extension/scripts/rodar.js', 'extension/scripts/bateria.js'] },
	{ script: 'check-glossario', tempo: 4, geral: true, cobre: ['extension/**', 'README.md', 'GLOSSARY.md', 'docs/*.md', INSTALADOR] },
	{ script: 'check-ternary', tempo: 1, cobre: TEXTO_DO_HOST.concat(INSTALADOR, 'extension/scripts/*.jsx') },
	{ script: 'check-alertas', tempo: 1, cobre: TEXTO_DO_HOST.concat(INSTALADOR) },
	{ script: 'check-codigos-de-erro', tempo: 1, cobre: TEXTO_DO_HOST.concat('README.md') },
	{ script: 'check-funcoes-do-host', tempo: 1, cobre: TEXTO_DO_HOST.concat('extension/client/js/*.js') }, // só os da pasta js, não os de configuracao/

	// ----- as regras e o host, no Node -----
	{ script: 'test-regras', tempo: 1, cobre: ['extension/regras/**', 'extension/host/index.jsx'] },
	{ script: 'test-scripts-de-template', tempo: 1, cobre: HOST },
	{ script: 'test-preenchimento', tempo: 1, cobre: HOST },
	{ script: 'test-montagem', tempo: 1, cobre: HOST },
	{ script: 'test-avisos-do-host', tempo: 1, cobre: HOST },
	{ script: 'test-arquivos-do-host', tempo: 2, cobre: HOST.concat(INSTALADOR) },
	{ script: 'test-coletar-e-migrar', tempo: 4, cobre: HOST },
	{ script: 'test-configuracao-da-equipe', tempo: 4, cobre: HOST.concat(INSTALADOR) },
	{ script: 'test-arquivista-no-host', tempo: 4, cobre: HOST.concat(js('files util')) },
	{ script: 'test-importar-aaf', tempo: 1, cobre: HOST.concat(js('aaf'), 'extension/scripts/aaf/**') },
	{ script: 'test-mac-e-windows', tempo: 7, cobre: HOST.concat('extension/client/css/**', js('bar bridge keys util'), pagina('index light productions'), 'extension/scripts/install-*') },

	// ----- pedaços do painel, no Node -----
	{ script: 'test-contraste-e-setas', tempo: 1, cobre: ['extension/client/css/**', 'extension/client/js/**', 'extension/client/*.html'] },
	{ script: 'test-fontes-do-projeto', tempo: 1, cobre: regra('fontes-do-projeto').concat(js('fontbank')) },
	{ script: 'test-contrato-dos-webhooks', tempo: 2, cobre: HOST.concat(js('attractions search-index'), 'extension/scripts/contrato/**') },
	{ script: 'test-salvar-por-secao', tempo: 8, cobre: regra('juntar-secoes configuracao').concat(js('configuracao/juntar configuracao/rascunho'), pagina('productions')) },
	{ script: 'test-painel', tempo: 65, cobre: js('app attractions bar bridge confeiteiro config-editor converter finder fontbank janela-de-configuracao keys mock-host projetista promeiro search-index util') },

	// ----- as janelas, no navegador -----
	{ script: 'test-desempenho', tempo: 100, navegador: true, sozinha: true, cobre: ['extension/client/icons/**'].concat(js('mock-host modo-de-teste app arvore-de-templates bridge copiar-output finder fontbank fonts local-index projetista util bar catador'), regra('ultimo-render pasta-lixo'), ['extension/host/loader.jsx', 'extension/host/templates.jsx', 'extension/host/fontes.jsx', 'extension/host/env.jsx', 'extension/host/lib/disco.js']) },
	{ script: 'test-barra', tempo: 210, navegador: true, cobre: MOCK.concat(MANIFEST, js('aaf aepversion bar copiar-output icons promeiro tour'), css('bar tour'), pagina('bar'), regra('ultimo-render')) },
	{ script: 'test-fontes-e-foco', tempo: 40, navegador: true, cobre: MOCK.concat(js('bar combo clique-duplo dropdown fontbank fonts keys tooltip'), css('fonts'), pagina('fonts'), regra('fontes-do-projeto')) },
	{ script: 'test-janela-de-configuracao', tempo: 155, navegador: true, cobre: MOCK.concat(js('janela-de-configuracao sortable'), 'extension/client/js/configuracao/**', css('janela-de-configuracao'), pagina('productions'), regra('juntar-secoes')) },
	{ script: 'test-categoria', tempo: 15, navegador: true, cobre: MOCK.concat(js('janela-de-configuracao configuracao/tipos-de-projeto combo'), pagina('productions')) },
	{ script: 'test-forminha', tempo: 120, navegador: true, cobre: MOCK.concat(js('app duplicar'), css('duplicar forma'), pagina('index light')) },
	{ script: 'test-arquivista', tempo: 70, navegador: true, cobre: MOCK.concat(js('files'), css('files'), pagina('files')) },
	// abre todas as outras: é quem cobre os arquivos de uso geral
	{ script: 'test-organizacao', tempo: 275, navegador: true, cobre: MOCK.concat(js('aepversion app attractions bridge catador clique-duplo confeiteiro config-editor converter finder fonts keys labels motion promeiro-janela search-index sortable theme tooltip util versioner'), pagina('catador confeiteiro converter finder index labels promeiro versioner')) },
	{ script: 'test-ja-na-pasta', tempo: 120, navegador: true, cobre: MOCK.concat(js('projetista'), css('projetista'), pagina('projetista'), regra('pasta-lixo')) },
	{ script: 'test-output-da-subpasta', tempo: 60, navegador: true, cobre: MOCK.concat(js('projetista'), pagina('projetista')) },
	{ script: 'test-projetista', tempo: 2200, navegador: true, cobre: js('attractions projetista shape-anim').concat(css('projetista'), pagina('projetista'), regra('entrada-no-tipo nome-de-pasta pasta-mais-proxima projetos-recentes webhook-do-projeto')), parte: { cobre: js('bar'), env: { SO: 'B' }, nome: 'só os casos da barra' } },

	// ----- o layout de cada janela -----
	{ script: 'check-corners', tempo: 460, navegador: true, telas: true, cobre: LAYOUT },
	{ script: 'check-footers', tempo: 460, navegador: true, telas: true, cobre: LAYOUT },
	{ script: 'check-focus-crop', tempo: 460, navegador: true, telas: true, cobre: LAYOUT },
	{ script: 'check-overlap', tempo: 460, navegador: true, telas: true, cobre: LAYOUT },
	{ script: 'check-scroll-corners', tempo: 460, navegador: true, telas: true, cobre: LAYOUT },
	{ script: 'check-selecao', tempo: 460, navegador: true, telas: true, cobre: LAYOUT }
];

// fora da bateria, também do --tudo: pedem o que não está no repositório, ou mexem fora daqui
const FORA = {
	'conferir-webhooks-reais': 'chama os webhooks de verdade: à mão, com o endereço no argumento',
	'e2e-promeiro': 'pede o repositório TEXTAO (PROMEIRO=)',
	'e2e-janela': 'pede o repositório TEXTAO (PROMEIRO=)'
};

module.exports = { CHECAGENS, FORA };
