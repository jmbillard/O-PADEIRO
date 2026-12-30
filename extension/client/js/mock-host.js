/*

---------------------------------------------------------------
> host de mentira (só para desenvolver o painel no navegador)
---------------------------------------------------------------

Só entra em ação fora do After Effects (sem window.__adobe_cep__). Abra
client/index.html no navegador para ajustar o visual e o fluxo sem o AE.
Use '?mock=slow' para respostas mais lentas e '?mock=fail' para simular erros.

*/

(function () {
	'use strict';

	if (window.__adobe_cep__) return;

	var mode = (location.search.match(/mock=(\w+)/) || [])[1] || '';
	// o ano das pastas de mentira: o de agora (com o ano escrito, os testes quebrariam na virada)
	var ANO = new Date().getFullYear();

	// a tabela de seções da configuração (regras/configuracao.js, ADR 0005): o host de teste lê e grava as seções da
	// equipe por ela, como o host. Nas páginas que não carregam a regra (as que o painel não precisa dela no After), o
	// host de teste a põe logo depois de si, antes dos scripts do painel
	if (!window.PAD_CONFIGURACAO) {
		if (!window.PAD_TEXTO) document.write('<script src="../regras/texto.js"><\/script>');
		if (!window.PAD_TOKENS_DO_CAMINHO) document.write('<script src="../regras/tokens-do-caminho.js"><\/script>');
		document.write('<script src="../regras/configuracao.js"><\/script>');
	}

	// índice local de mentira (o de verdade lê as pastas pelo Node): guardado no localStorage
	{
		window.PAD_LOCAL_INDEX = {
			available: function () { return true; },
			building: function () { return false; },
			load: function () {
				var d = JSON.parse(localStorage.getItem('pad.mock.lidx') || 'null');

				return d ? { generated: d.generated, count: d.items.length, roots: d.roots, items: d.items } : null;
			},
			info: function () {
				var d = JSON.parse(localStorage.getItem('pad.mock.lidx') || 'null');

				return d ? { exists: true, generated: d.generated, count: d.items.length, bytes: d.items.length * 38 } : { exists: false };
			},
			build: function (file, folders, opts) {
				var names = ['JORNALISMO', 'GLOBO REPORTER', 'G REPORTER', 'REPORTER RECORD', 'REPORTER ESPECIAL', 'NOVELAS', 'A NOBREZA DO AMOR', 'SHOWS', 'FESTIVAL DE INVERNO', 'FILMES', 'TITULOS', '_N_', 'NAO NAO OLHE', 'PROGRAMAS', 'MAIS VOCE', '2026', '01 PROJETOS', 'LETTERINGS'];
				var items = [];

				folders.forEach(function (root) {
					items.push({ name: root.split('/').pop(), path: root, depth: 0, file: false });
					names.forEach(function (n, i) {
						var parent = i % 3 === 0 ? root : root + '/' + names[Math.max(0, i - 1)];

						items.push({ name: n, path: parent + '/' + n, depth: parent === root ? 1 : 2, file: false });
					});
				});

				return new Promise(function (resolve) {
					var n = 0;
					var t = setInterval(function () {
						n += 6;
						if (opts && opts.onProgress) opts.onProgress(Math.min(n, items.length), '');
						if (n < items.length) return;
						clearInterval(t);
						localStorage.setItem('pad.mock.lidx', JSON.stringify({ generated: new Date().toISOString(), roots: folders, items: items }));
						resolve({ count: items.length });
					}, 120);
				});
			}
		};
	}
	var delay = mode === 'slow' ? 900 : 260;
	// o fim do coletar com arquivos ausentes (?mock=fail): o aviso amarelo d'O CATADOR e da barra (coletar.jsx)
	var MOCK_COLETAR_WARNINGS = ['#PAD_093 - 12 arquivos ausentes (não coletados): Screenshot 2026-11-23 at 15.39.02.png, sumiu.mov, logo antigo.ai, fundo.psd, trilha.wav e mais 7.'];

	// o endereço do PROMeiro de teste (a seção 'promeiro' da configuração da equipe, na aba BUSCAR; sem nada guardado,
	// o que o teste do PROMeiro põe em 'pad.mock.promeiroUrl': mockSemente). na janela PROMeiro · produções com
	// '?mock=janela' (ou 'janelapendente'), um PROMeiro de mentira, aqui mesmo (abaixo)
	var MOCK_JANELA = /^janela/.test(mode);

	function mockPromeiroUrl() {
		if (MOCK_JANELA) return 'http://promeiro.teste';

		return mockLer('promeiro').url;
	}

	// o PROMeiro de mentira da janela PROMeiro · produções (jmbillard/TEXTAO#148): as rotas do Padeiro que a janela lê,
	// com a chave ligada à designer de teste ('?mock=janela') ou pendente ('?mock=janelapendente'). js/promeiro.js
	// pergunta a ele no lugar da rede. claquetes e nomes inventados
	if (MOCK_JANELA) {
		var JANELA_PENDENTE = mode === 'janelapendente';
		var JANELA_LISTA = [
			{ producao: 'pJan1', claq: 'DOMINGAO 29/11 SP', atr: 'Domingão com Huck', card: 'cJan1', praca: 'SP', etapa: 'entrada', pronto: true, estado: 'pronto para abrir', pasta: 'L:\\DOMINGAO\\PROJETOS' },
			{ producao: 'pJan2', claq: 'VERAO NA ORLA 01/12 SP', praca: 'SP', etapa: 'entrada', pronto: false, estado: 'sem pasta' },
			{ producao: 'pJan3', claq: 'PRAIA LIMPA 02/12 SP', praca: 'SP', etapa: 'entrada', pronto: false, estado: 'sem atração' },
			{ producao: 'pJan4', claq: 'NOITE DE JAZZ 28/11 SP', atr: 'Noite de Jazz', card: 'cJan4', praca: 'SP', etapa: 'produzindo', pronto: true, estado: 'pronto para abrir', pasta: 'L:\\NOITE DE JAZZ\\PROJETOS' },
			{ producao: 'pJan5', claq: 'BAILE DA ILHA 30/11 RJ', atr: 'Baile da Ilha', card: 'cJan5', praca: 'RJ', etapa: 'produzindo', pronto: true, estado: 'pronto para abrir', pasta: 'L:\\BAILE DA ILHA\\PROJETOS' },
			{ producao: 'pJan6', claq: 'CARNAVAL 03/12 RJ', praca: 'RJ', etapa: 'entrada', pronto: true, estado: 'pronto para abrir', pasta: 'L:\\CARNAVAL\\PROJETOS' }
		];
		var JANELA_ARTES = [
			{ nome: 'LETTERING ABERTURA', fogo: 3, feita: true, marcada: { por: 'Dora Teste', em: '2026-11-27T10:00:00.000Z' } },
			{ nome: 'RODAPÉ CONVIDADO', fogo: 1, feita: false, marcada: null },
			{ nome: 'CARTÃO FINAL', fogo: 2, feita: false, marcada: null }
		];
		var JANELA_COM_DORA = { pJan4: true };

		// cada Produção como o PROMeiro de mentira guarda (as ações da janela, #149, mudam aqui)
		var JANELA = {};

		JANELA_LISTA.forEach(function (p) {
			var artes = p.producao === 'pJan4' || p.producao === 'pJan1' ? JANELA_ARTES : [{ nome: 'LETTERING', fogo: 1, feita: false, marcada: null }, { nome: 'CARTÃO', fogo: 1, feita: false, marcada: null }];

			JANELA[p.producao] = { etapa: p.etapa, designers: JANELA_COM_DORA[p.producao] ? ['Dora Teste'] : [], artes: JSON.parse(JSON.stringify(artes)), ultima: null };
		});

		var janelaProducao = function (p) {
			var j = JANELA[p.producao];

			return {
				id: p.producao, praca: p.praca, etapa: j.etapa, claquete: p.claq, versao: p.producao === 'pJan4' ? '(AH)' : '(PNAH)', pronto: p.pronto, estado: p.estado, pasta: p.pasta,
				designers: j.designers.slice(), comVoce: j.designers.indexOf('Dora Teste') >= 0, artes: JSON.parse(JSON.stringify(j.artes)),
				contagem: { feitas: j.artes.filter(function (a) { return a.feita; }).length, total: j.artes.length }
			};
		};

		// as ações (a última de cada Produção desfaz): o pegar (aviso), a arte, o fogo, entregar e voltar
		var janelaAcao = function (rota, p, body) {
			var j = JANELA[p.producao];
			var antes = { etapa: j.etapa, designers: j.designers.slice() };
			var comDora = j.designers.indexOf('Dora Teste') >= 0;
			var arte = body.arte ? j.artes.filter(function (a) { return a.nome === body.arte; })[0] : null;

			if (rota === 'aviso') {
				if (j.etapa === 'entrada') j.etapa = 'produzindo';
				if (!comDora && j.etapa !== 'entregue') j.designers.push('Dora Teste');
			} else if (rota === 'arte') {
				if (!comDora) return { status: 403, body: { erro: 'Só quem está na Produção marca as artes dela.' } };
				if (!arte) return { status: 404, body: { erro: 'Essa arte não está na Produção.' } };
				arte.feita = !!body.feita;
				arte.marcada = arte.feita ? { por: 'Dora Teste', em: new Date().toISOString() } : null;

				return null;
			} else if (rota === 'fogo') {
				if (!arte) return { status: 404, body: { erro: 'Essa arte não está na Produção.' } };
				arte.fogo = body.nivel || (arte.fogo === 3 ? 1 : arte.fogo + 1);

				return null;
			} else if (rota === 'entregar') {
				if (j.etapa === 'entregue') return { status: 409, body: { erro: 'Essa Produção já está em Entregue.' } };
				j.etapa = 'entregue';
			} else if (rota === 'voltar') {
				if (j.etapa === 'produzindo' && !comDora) return { status: 403, body: { erro: 'Só quem está na Produção volta com ela para a Entrada.' } };
				j.designers = j.designers.filter(function (d) { return d !== 'Dora Teste'; });
				if (j.etapa === 'entregue' || !j.designers.length) j.etapa = 'entrada';
			} else if (rota === 'desfazer') {
				if (!j.ultima) return { status: 409, body: { erro: 'Não há ação sua para desfazer nesta Produção.' } };
				j.etapa = j.ultima.etapa;
				j.designers = j.ultima.designers;
				j.ultima = null;

				return null;
			}

			j.ultima = antes;

			return null;
		};

		window.PAD_MOCK_PROMEIRO = function (method, path, key, body) {
			var json = function (status, body) {
				return { status: status, body: body };
			};

			// sem rede (#150, ui-states.js: window.PAD_MOCK_SEM_REDE = true): nada chega
			if (window.PAD_MOCK_SEM_REDE) throw new Error('sem rede (modo de teste)');
			var one = /^\/api\/padeiro\/producoes\/([^/]+)$/.exec(path);
			var rota = method === 'POST' ? (/^\/api\/padeiro\/(aviso|arte|fogo|entregar|voltar|desfazer)$/.exec(path) || [])[1] : '';

			if (path === '/api/padeiro/eu') return json(200, { estado: JANELA_PENDENTE ? 'pendente' : 'ligada', designer: JANELA_PENDENTE ? null : { nome: 'Dora Teste' } });
			if (JANELA_PENDENTE) return json(403, { erro: 'A chave do Padeiro está aguardando um administrador do PROMeiro ligar ao designer.', estado: 'pendente' });
			if (path === '/api/padeiro/producoes') return json(200, { trello: JANELA_LISTA.filter(function (x) {
				return JANELA[x.producao].etapa !== 'entregue';
			}).map(function (x) {
				return Object.assign({}, x, { etapa: JANELA[x.producao].etapa });
			}) });

			var id = one ? decodeURIComponent(one[1]) : rota && body ? String(body.producao || '') : '';
			var p = JANELA_LISTA.filter(function (x) {
				return x.producao === id;
			})[0];

			if (!p) return json(404, { erro: 'Essa Produção não está mais aberta no PROMeiro.' });

			if (rota) {
				var recusa = janelaAcao(rota, p, body || {});

				if (recusa) return recusa;
				if (rota === 'aviso') return json(200, { producao: p.producao, etapa: JANELA[p.producao].etapa, designers: JANELA[p.producao].designers, eventos: ['etapa', 'designer-entrou'], trello: [] });

				return json(200, { feito: { eventos: [rota], trello: [] }, producao: janelaProducao(p) });
			}

			return json(200, { producao: janelaProducao(p) });
		};
	}

	function wait(ms) {
		return new Promise(function (resolve) {
			setTimeout(resolve, ms);
		});
	}

	function previewSvg() {
		var svg =
			'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
			'<stop offset="0" stop-color="#67b7ff"/><stop offset="1" stop-color="#5649e9"/></linearGradient></defs>' +
			'<rect width="640" height="360" fill="url(#g)"/><rect x="60" y="230" width="520" height="70" rx="12" fill="#fff" opacity=".92"/>' +
			'<text x="90" y="276" font-family="Arial" font-weight="700" font-size="34" fill="#202636">NOME DO PROGRAMA</text></svg>';

		return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
	}

	// a data de criação: dois templates novos (dos últimos 15 dias), o resto antigo; os dois com a atração Tela Quente
	// no config (o Preencher templates da janela PROMeiro filtra por ela)
	var DAY = 86400000;
	var NEW = { 'TARJA JOGO': 2, 'CARTAO ENTREVISTADO': 6 };
	var tpl = function (name, folder, extra) {
		return Object.assign({ type: 'item', text: name + '.aep', uri: '/mock/' + folder + '/' + name + '.aep', fsName: '/mock/' + folder + '/' + name + '.aep', created: Date.now() - (NEW[name] || 90) * DAY }, extra || {});
	};

	var tree = {
		type: 'node',
		text: 'TEMPLATES PADEIRO',
		children: [
			{ type: 'node', text: 'TARJAS', children: [tpl('TARJA SIMPLES', 'TARJAS'), tpl('TARJA DUPLA', 'TARJAS'), tpl('TARJA JOGO', 'TARJAS', { atracao: 'Tela Quente' })] },
			{ type: 'node', text: 'RODAPES / ESPORTES', children: [tpl('RODAPE PLACAR', 'RODAPES'), tpl('RODAPE ESCALACAO', 'RODAPES')] },
			{ type: 'node', text: 'CARTOES', children: [tpl('CARTAO DE VISITA', 'CARTOES'), tpl('CARTAO ENTREVISTADO', 'CARTOES', { atracao: 'Tela Quente' })] },
			tpl('LETTERING SOLTO', 'TEMPLATES PADEIRO'),
			tpl('ASSINATURA JORNAL', 'TEMPLATES PADEIRO')
		]
	};

	(function tag(node, prefix) {
		node.__id = prefix;

		node.children.forEach(function (child, i) {
			if (child.type === 'node') tag(child, prefix + '/' + i);
		});
	})(tree, 'node:');

	var configs = {
		'TARJA SIMPLES': {
			configName: 'TARJA SIMPLES',
			exemple: 'JOÃO BOSCO\nREPÓRTER\n\nMARIA SOUZA\nEDITORA',
			tip: 'digite o nome e o cargo em 2 linhas.\nuse 1 linha vazia para criar mais de 1 versão do mesmo template.',
			outputPath: ['//servidor/EDIT_IN_PLACE/PROMO/OUTPUT/TARJAS']
		},
		'TARJA DUPLA': { configName: 'TARJA DUPLA', exemple: 'TÍTULO\nSUBTÍTULO', tip: 'título na 1ª linha, subtítulo na 2ª.', outputPath: ['~/Desktop'] },
		'LETTERING SOLTO': { configName: 'LETTERING', exemple: 'TEXTO', tip: 'digite o texto do lettering.', outputPath: ['~/Desktop'] },
		// sem output: o preenchimento não põe na fila de render (o seletor do preset some do rodapé)
		'ASSINATURA JORNAL': { configName: 'ASSINATURA JORNAL', exemple: 'JORNAL DA GLOBO', tip: 'digite o nome do jornal.', outputPath: [] }
	};

	var run = null;

	// os presets de render do After de teste (os templates de output module), na ordem do After (o primeiro é o
	// H.264 preferido); ?mock=sempreset: o primeiro some do After antes de preencher (o preset escolhido sumiu da lista)
	var RENDER_TEMPLATES = ['H.264 - Match Render Settings - 15 Mbps', 'H.264 - Match Render Settings - 40 Mbps', 'H.264 - Match Render Settings - 5 Mbps', 'High Quality', 'High Quality with Alpha', 'Lossless', 'Lossless with Alpha', 'Apple ProRes 422 HQ', 'Apple ProRes 4444', 'GLOBO PROMO - ProRes 422 HQ 1080i59 - entrega VT sem áudio', 'AIFF 48kHz', 'Photoshop'];

	// o que o host de teste guardava antes da tabela de seções, numa chave própria do localStorage: lido na semente
	// (sem o arquivo ainda), e a gravação seguinte vai para o arquivo
	function mockAntigo(chave) {
		try {
			return JSON.parse(localStorage.getItem(chave) || 'null');
		} catch (err) {
			return null;
		}
	}

	// a configuração do host de teste: um documento por arquivo no localStorage ('pad.mock.arquivo.<nome>'), o
	// adaptador da tabela de seções. Sem nada guardado, o arquivo da equipe começa com a semente abaixo (com a barra, o
	// banco de fontes, a aparência e os tipos de projeto da equipe que o host de teste guardava antes em 'pad.mock.bar',
	// 'pad.mock.fonts', 'pad.mock.appearance' e 'pad.mock.tiposDeProjeto' (antes 'pad.mock.project'), se houver; as
	// capturas de tela põem os tipos de projeto em 'pad.mock.tiposDeProjeto'; os testes do PROMeiro põem o endereço
	// dele em 'pad.mock.promeiroUrl')
	function mockSemente() {
		var bar = mockAntigo('pad.mock.bar');
		var fonts = mockAntigo('pad.mock.fonts');
		var appearance = mockAntigo('pad.mock.appearance');
		var tiposDeProjeto = mockAntigo('pad.mock.tiposDeProjeto') || mockAntigo('pad.mock.project');

		var doc = {
			PRODUCTIONS: [
				{ name: 'DIA-A-DIA', templatesPath: '//srv-hp.exemplo.local/VFX/imagem/drive_l/Fileserver_3/INSTITUCIONAL/_adm-designers/TEMPLATES/TEMPLATES PADEIRO', icon: 'tv' },
				{ name: 'Ω MINHA PASTA', templatesPath: '~/Downloads/TEMP_PADEIRO', icon: null },
				{ name: 'Ω TESTES (vazia)', templatesPath: '//servidor/TESTES', icon: 'alvo' }
			],
			DRIVES: {
				drives: [{ letter: 'L', path: '//srv-sp.exemplo.local/VFX/imagem/drive_l' }, { letter: 'T', path: '//srv-design.exemplo.local/cdesign' }, { letter: 'V', path: '//srv-sp.exemplo.local/EDIT_IN_PLACE' }],
				shares: [{ share: 'VFX', server: 'srv-sp.exemplo.local' }, { share: 'share_exemplo', server: '192.0.2.13' }],
				defaultServer: 'srv-sp.exemplo.local'
			},
			RENAME: window.PAD_CONFIGURACAO.padrao('regraDoRenomear'), // a regra do renomear da equipe, como vem de fábrica
			ORGANIZE: {
				folders: [
					{ name: '01 COMPS', parent: '', content: 'render' },
					{ name: '02 PRECOMPS', parent: '', content: 'precomps' },
					{ name: '03 ARQUIVOS', parent: '', content: '' },
					{ name: 'VIDEOS', parent: '03 ARQUIVOS', content: 'videos' },
					{ name: 'IMAGENS', parent: '03 ARQUIVOS', contents: ['imagens', 'sequencias'] },
					{ name: 'AUDIO', parent: '03 ARQUIVOS', content: 'audio' },
					{ name: 'SOLIDOS', parent: '03 ARQUIVOS', content: 'solidos' },
					{ name: 'DADOS', parent: '03 ARQUIVOS', content: 'dados' },
					{ name: 'MISSING', parent: '', content: 'missing' }
				],
				renderComments: ['EXPORT', 'LOGO GLOBO', 'TEMPLATE'],
				autoComment: 'EXPORTAR',
				dataExtensions: ['.csv', '.json', '.jsx', '.mgjson', '.tsv', '.txt'],
				commentSubfolders: true,
				fileTags: ['FUNDO', 'LOGO', 'FOTO', 'TRILHA', 'LOC']
			},
			LINKS: [
				{ name: 'apontamento de projetos', url: 'https://exemplo.sharepoint.com/planilha', icon: '' },
				{ name: 'github', url: 'https://github.com/jmbillard/O-PADEIRO', icon: '' }
			],
			SEARCH: {
				url: 'https://n8n.exemplo.com/webhook/buscar',
				caminhosFixos: [
					{ name: '#INGEST', path: '//srv-cpp-sp.exemplo.local/REDE_EXEMPLO/PROJETOS_EXEMPLO/#INGEST' },
					{ name: 'BASES VALENDO', path: '//srv-cpp-sp.exemplo.local/REDE_EXEMPLO/PROJETOS_EXEMPLO/BASES/VALENDO' }
				]
			},
			COLETAR: {
				folders: [
					{ name: '01_PROJETOS', parent: '', contents: ['projeto'] },
					{ name: '02_ARQUIVOS', parent: '', contents: [] },
					{ name: 'FONTS', parent: '02_ARQUIVOS', contents: ['fontes'] },
					{ name: 'IMAGENS', parent: '02_ARQUIVOS', contents: ['imagens', 'sequencias'] },
					{ name: 'VÍDEOS', parent: '02_ARQUIVOS', contents: ['videos'] },
					{ name: 'AUDIOS', parent: '02_ARQUIVOS', contents: ['audio'] },
					{ name: 'DADOS', parent: '02_ARQUIVOS', contents: ['dados'] },
					{ name: '03_SAIDA', parent: '', contents: ['saidas'] },
					{ name: 'PREVIEWS', parent: '03_SAIDA', contents: [] },
					{ name: '04_REFS', parent: '', contents: [] },
					{ name: '05_EXTERNOS', parent: '', contents: ['externos'] }
				]
			},
			// os webhooks da equipe (o padrão do código é vazio: ficam só no arquivo da equipe), com endereços de mentira
			REGISTRO_DE_USO: { mode: 'webhook', webhook: 'https://n8n.exemplo.com/webhook/log_db_padeiro' },
			WEBHOOK_DO_PROJETO: { url: 'https://n8n.exemplo.com/webhook/projeto' },
			PROJETOS_RECENTES: { ligado: true, leitura: 'https://n8n.exemplo.com/webhook/projetos-recentes' },
			WEBHOOKS_DO_PROJETISTA: { filmes: 'https://n8n.exemplo.com/webhook/filmes', sumiu: 'https://n8n.exemplo.com/webhook/projetos-recentes-sumiu' }
		};

		if (bar) doc.BAR = bar;
		if (fonts) doc.FONTS = fonts;
		if (appearance) doc.APPEARANCE = appearance;
		if (tiposDeProjeto) doc.TIPOS_DE_PROJETO = tiposDeProjeto;
		if (localStorage.getItem('pad.mock.promeiroUrl')) doc.PROMEIRO = { url: localStorage.getItem('pad.mock.promeiroUrl') };

		return doc;
	}

	// os arquivos deste computador, sem nada guardado: o que o host de teste guardava antes em 'pad.mock.machine',
	// 'pad.mock.prefs' e 'pad.mock.personalLinks' (ou, sem eles, um link deste computador de exemplo)
	function mockSementeDesteComputador(arquivo) {
		var C = window.PAD_CONFIGURACAO;

		if (arquivo === C.COMPUTADOR) return mockAntigo('pad.mock.machine');

		if (arquivo === C.PERSONALIZADO) {
			var prefs = mockAntigo('pad.mock.prefs');
			var doc = {};

			if (!prefs) return null;
			if (prefs.appearance) doc.APPEARANCE = prefs.appearance;
			if (prefs.bar) doc.BAR = prefs.bar;

			return doc;
		}

		if (arquivo === C.LINKS_DESTE_COMPUTADOR) return { LINKS: mockAntigo('pad.mock.personalLinks') || [{ name: 'meu drive', url: 'https://drive.google.com/', icon: '' }] };

		return null;
	}

	// o arquivo guardado com um nome antigo (#45: machine_config.json, personal_config.json, personal_links.json)? Com
	// ele, a semente fica de fora: a tabela lê o antigo
	function mockTemAntigo(arquivo) {
		var tabela = ['sigla', 'linksDesteComputador', 'aparenciaDesteComputador'];

		for (var i = 0; i < tabela.length; i++) {
			var s = window.PAD_CONFIGURACAO.secao(tabela[i]);

			if (s.arquivo !== arquivo) continue;

			for (var j = 0; s.arquivosAntigos && j < s.arquivosAntigos.length; j++) {
				if (localStorage.getItem('pad.mock.arquivo.' + s.arquivosAntigos[j]) != null) return true;
			}
		}

		return false;
	}

	var mockAdaptador = {
		// o aviso da leitura (regras/configuracao.js: o arquivo que não se lê, o valor que não serve), no console
		avisar: function (texto) {
			console.warn(texto);
		},
		ler: function (arquivo) {
			var text = localStorage.getItem('pad.mock.arquivo.' + arquivo);

			if (text == null && mockTemAntigo(arquivo)) return null;
			if (text == null) return arquivo === window.PAD_CONFIGURACAO.EQUIPE ? mockSemente() : mockSementeDesteComputador(arquivo);

			return JSON.parse(text);
		},
		gravar: function (arquivo, doc) {
			localStorage.setItem('pad.mock.arquivo.' + arquivo, JSON.stringify(doc));
		}
		// sem apagar, como o host: os arquivos antigos ficam no lugar no beta (regras/configuracao.js: gravar)
	};

	// uma seção da configuração (da equipe ou deste computador), limpa e completa (pela tabela)
	function mockLer(nome) {
		return window.PAD_CONFIGURACAO.ler(mockAdaptador, nome);
	}

	// a data de mentira dos arquivos (as janelas só redesenham quando muda): o próprio texto guardado
	function mockData(arquivo) {
		return String(localStorage.getItem('pad.mock.arquivo.' + arquivo));
	}

	// a sigla igual à do login (JMBILLARD, no host de teste) fica vazia, como no host
	var MOCK_LOGIN = 'JMBILLARD';

	// qual é o projeto aberto (projectCurrent.aberto): no host, um número por projeto; aqui, o arquivo dele
	function mockAberto(cur) {
		return (cur && cur.file) || '';
	}

	// o envio ao webhook do projeto, como o padEnvioDoProjeto do host (regras/webhook-do-projeto.js): momento 'criado',
	// 'aberto' ou 'alterado'; a regra decide se envia (fora do modo local, com a URL ou o endereço do PROMeiro). a:
	// { atracao, quadro, tipo, atracaoNova, card, filme }
	function mockEnvio(momento, a, pasta, output, aep) {
		var regra = window.PAD_WEBHOOK_DO_PROJETO;

		return regra ? regra.envio({
			momento: momento,
			url: mockLer('webhookDoProjeto').url,
			promeiro: !!mockPromeiroUrl(),
			modoLocal: api.searchInfo().local,
			versao: api.ping().version,
			atracao: { nome: String(a.atracao || ''), tipo: String(a.tipo || ''), nova: a.atracaoNova === true, quadro: String(a.quadro || ''), pasta: pasta, output: output, aep: aep, filme: a.filme || null, categoria: window.PAD_CONFIGURACAO.categoriaDoTipo(mockLer('tiposDeProjeto'), a.tipo) },
			card: a.card || null,
			designer: { login: MOCK_LOGIN.toLowerCase(), sigla: mockLer('sigla') || MOCK_LOGIN },
			registro: mockLer('projetosRecentes').ligado
		}) : null;
	}

	// como o padSalvarPorSecao do host (a mesma regra: regras/juntar-secoes.js). a data da última gravação fica em
	// 'pad.mock.equipeEm'. ?mock=conflict: antes da primeira gravação, outra pessoa muda o separador do renomear, às 14:40
	var mockOutraSalvou = false;

	function mockSalvarPorSecao(minhas, base) {
		var T = window.PAD_CONFIGURACAO;
		var J = window.PAD_JUNTAR_SECOES;

		if (mode === 'conflict' && !mockOutraSalvou) {
			mockOutraSalvou = true;

			var dela = mockLer('regraDoRenomear');

			dela.separator = ' _ ';
			mockAdaptador.gravar(T.EQUIPE, J.noDocumento(T, mockAdaptador.ler(T.EQUIPE), { rename: dela }, { rename: mockLer('regraDoRenomear') }).doc);
			localStorage.setItem('pad.mock.equipeEm', String(new Date().setHours(14, 40, 0, 0)));
		}

		var redeEm = Number(localStorage.getItem('pad.mock.equipeEm')) || 0;
		var r = J.noDocumento(T, mockAdaptador.ler(T.EQUIPE), minhas, base);

		if (r.gravadas.length) {
			mockAdaptador.gravar(T.EQUIPE, r.doc);
			localStorage.setItem('pad.mock.equipeEm', String(Date.now()));
			if (window.PAD_MOCK_LIST) window.PAD_MOCK_LIST.stamp += 1000;
		}

		var res = { stamp: window.PAD_MOCK_LIST ? window.PAD_MOCK_LIST.stamp : 1000, configPath: '//servidor/padeiro/O_PADEIRO_GLOBAL_config.json', gravadas: r.gravadas, conflitos: r.conflitos, redeEm: redeEm, personalizadas: mockPrefs() };

		Object.keys(T.CAMPOS_DO_PAINEL).forEach(function (campo) {
			res[campo] = T.lerDe(r.doc, T.CAMPOS_DO_PAINEL[campo]);
		});

		return res;
	}

	function mockPrefsDesteComputador() {
		var sigla = mockLer('sigla');

		return {
			sigla: sigla === MOCK_LOGIN ? '' : sigla,
			siglaDoLogin: MOCK_LOGIN,
			projects: mockLer('pastaDosProjetos'),
			outputs: mockLer('outputLocal'),
			render: mockLer('presetsDeRender'),
			productions: mockLer('producoesDesteComputador') || [],
			registroDeUsoLigado: mockLer('registroDeUsoLigado'),
			localMode: mockLer('modoLocal'),
			search: mockLer('indiceLocal'),
			fontsUpload: mockLer('fontesNoBanco'),
			fontsCheck: mockLer('fontesConferir'),
			lists: mockLer('listaDosTemplates'),
			localIndex: '/mock/indice_local.json',
			hasConfigCopy: true,
			templates: {}
		};
	}

	// os cards do Trello (o índice da busca, 'trello'): o designer ('des'), o status ('st') e a atração ligada no banco
	// ('atr'). J M Billard é o designer do usuário do mock (JMBILLARD): os cards dele vêm primeiro, com "seu". um sem
	// atração (vira atração nova), um de filme (o card do ENCANTO: como no n8n real, o card traz o id longo e o filme
	// traz o link curto, e O PROJETISTA liga os dois pelo título na claquete), um do tipo fixo (MOOD MENSAL, o mês pelo
	// card), um antigo e um finalizado (ficam de fora)
	var MOCK_FILM_CARD = '6750aa11bb22cc33dd44ee55';
	var MOCK_FILM_LINK = 'https://trello.com/c/EnC4nt01';

	function mockCards() {
		var at = function (days) {
			return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
		};

		return [
			{ claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', des: 'J M Billard', st: 'EM APROVAÇÃO', red: 'Osmar Calandra', card: '6750aa11bb22cc33dd44ee01', at: at(1) },
			{ claq: 'VEM AI(2027)', atr: 'Vem Aí', des: 'J M Billard', st: 'PRODUZINDO', card: '6750aa11bb22cc33dd44ee02', at: at(2) },
			{ claq: 'RIO SUMMER BEATS 5-12', atr: '', des: 'Lívia Paranhos', st: 'PRODUZINDO', card: '6750aa11bb22cc33dd44ee03', at: at(0) },
			{ claq: 'PREMIO 2026 CH PGM REGIONAL G5', atr: 'Prêmio Rede Globo', des: 'Dora Quintela', st: '', card: '6750aa11bb22cc33dd44ee04', at: at(0) },
			{ claq: 'Premio 2026 Ch Jor Esp Afil', atr: 'Prêmio Rede Globo', des: 'Clarice Valadares', st: 'EM APROVAÇÃO', card: '6750aa11bb22cc33dd44ee05', at: at(2) },
			{ claq: 'Premio 2026 Ch Pgm Regional Afil', atr: 'Prêmio Rede Globo', des: 'Bruno Lima', st: 'PRODUZINDO', card: '6750aa11bb22cc33dd44ee06', at: at(3) },
			{ claq: 'Premio 2026 Conteudo Rede', atr: 'Prêmio Rede Globo', des: 'Hugo Albernaz', st: 'EM APROVAÇÃO', card: '6750aa11bb22cc33dd44ee07', at: at(4) },
			{ claq: 'TELA QUENTE ENCANTO 29-11', atr: '', fil: true, des: 'Iara Montenegro', st: 'PRODUZINDO', card: MOCK_FILM_CARD, at: at(1) },
			{ claq: 'DOMINGAO 25/11', atr: 'Domingão com Huck', des: 'Lívia Paranhos', st: 'PRODUZINDO', red: 'ANA', ed: 'BETO', card: '6750aa11bb22cc33dd44ee09', at: at(2) },
			{ claq: 'JANEIRO NA GLOBO', atr: 'MOOD MENSAL', des: 'J M Billard', st: 'PRODUZINDO', card: '6750aa11bb22cc33dd44ee10', at: at(1) },
			{ claq: 'CARNAVAL 2026 ESCOLAS', atr: 'Carnaval', des: 'Hugo Albernaz', st: 'FINALIZADO', fim: true, card: '6750aa11bb22cc33dd44ee11', at: at(1) },
			{ claq: 'PREMIO 2025 VINHETA', atr: 'Prêmio Rede Globo', des: 'J M Billard', st: '', card: '6750aa11bb22cc33dd44ee12', at: at(30) }
		];
	}

	// a aparência e a barra deste computador (null = a da equipe)
	function mockPrefs() {
		return { appearance: mockLer('aparenciaDesteComputador'), bar: mockLer('barraDesteComputador') };
	}

	// o arquivista: o caminho relativo de um item (a pasta dele + o nome)
	function mockFilesJoin(dir, name) {
		return dir ? dir + '/' + name : name;
	}

	// o arquivista: a pasta from virou to; os de dentro (em qualquer nível) vão junto
	function mockFilesMoveDir(from, to) {
		(window.PAD_MOCK_FILES || []).forEach(function (x) {
			if (x.dir === from || x.dir.indexOf(from + '/') === 0) x.dir = to + x.dir.slice(from.length);
		});
	}

	// o índice da busca de mentira (o mesmo texto do download e da cópia). age: de quantas horas atrás
	function mockSearchIndex(age) {
		var H = 3600000;
		var iso = function (h) { return new Date(Date.now() - h * H).toISOString().replace(/\.\d+Z$/, 'Z'); };
		var srv = '//srv-sp.exemplo.local/EDIT_IN_PLACE/PROMO/cdesign_output/C# ABERTA & INTER';

		return JSON.stringify({
			v: 2,
			stamp: 'mock01',
			generated: iso(age || 0),
			teams: [
				{ at: iso(1), msg: '1700000000005', chat: '19:a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6@thread.v2', from: 'J M Billard', role: 'DESIGNER III', path: srv + '/ARTE SP/FAVELA POTENCIA/DUPLAS' },
				{ at: iso(2), msg: '1700000000004', chat: '19:f0e1d2c3b4a5968778695a4b3c2d1e0f@thread.v2', from: 'Teodoro Valim', role: 'DESIGNER I', path: srv + '/ARTE RJ/JORNALISMO/GLOBO REPORTER/2026/LETTERINGS/G REPORTER 6 11' },
				{ at: iso(3), msg: '1700000000003', chat: '19:f0e1d2c3b4a5968778695a4b3c2d1e0f@thread.v2', from: 'Silas Carrara', role: 'EDITOR MIDIAS AUDIOVISUAIS III', path: '//srv-cpp-hp.exemplo.local/EDIT_IN_PLACE/PROMO/edit_output/_C# ABERTA & INTER/PARA_CDESIGN/EDIT_RJ/G REPORTER 6-11 N' },
				{ at: iso(50), msg: '1700000000002', chat: '19:f0e1d2c3b4a5968778695a4b3c2d1e0f@thread.v2', from: 'Otto Barreto', role: 'DESIGNER III', path: '/Volumes/EDIT_IN_PLACE-2/PROMO/cdesign_output/C# ABERTA & INTER/ARTE RJ/PROGRAMAS/AUDITORIO/CALDEIRAO/2026/NA ORDEM CERTA' },
				{ at: iso(30), msg: '1700000000001', chat: '19:f0e1d2c3b4a5968778695a4b3c2d1e0f@thread.v2', from: 'Otto Barreto', role: 'DESIGNER III', path: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/C# ABERTA & INTER/ARTE RJ/SHOWS/POR DENTRO_NEY MATOGROSSO' }
			],
			trello: [
				{ claq: 'G REPORTER 6 11', red: 'Gilda Sampaio Leme', ed: 'Ciro Damasceno', card: '6750aa11bb22cc33dd44ff01' },
				{ claq: 'G REPORTER ESP 13 11', red: 'Yara Bettencourt', ed: 'Nestor Pimenta', card: '6750aa11bb22cc33dd44ff02' },
				{ claq: 'G REPORTER 30 10', red: 'Gilda Sampaio Leme', card: '6750aa11bb22cc33dd44ff03' },
				{ claq: 'Encontro 8/6', red: 'Lúcia Fontoura', ed: 'Davi Arantes', card: '6750aa11bb22cc33dd44ff04' },
				{ claq: 'VERT(G REPORTER/FUT) 4/11', card: '6750aa11bb22cc33dd44ff05' },
				{ claq: 'G REPORTER(Prologo) 31/10', red: 'Zélia Moura', card: '6750aa11bb22cc33dd44ff06' },
				{ claq: 'G REPORTER 29/10', red: 'Zélia Moura', ed: 'Ivo Saldanha', card: '6750aa11bb22cc33dd44ff07' },
				{ claq: 'G REPORTER 3/11 C-C', ed: 'Edgar Lobato', card: '6750aa11bb22cc33dd44ff08' },
				{ claq: 'G REPORTER(Prologo) 28/10', red: 'Zélia Moura', card: '6750aa11bb22cc33dd44ff09' },
				{ claq: 'G REPORTER 27/10', red: 'Zélia Moura', ed: 'Vera Cotrim', card: '6750aa11bb22cc33dd44ff10' }
			],
			atracoes: [
				{ name: 'Globo Repórter', cat: 'JORNALISMO', pattern: ['G REPORTER', 'GLOBO REPORTER'], proj: '//srv-sp.exemplo.local/VFX/imagem/drive_l/Fileserver_1/JORNALISMO/GLOBO REPORTER/2021-2026/01 PROJETOS', out: srv + '/ARTE RJ/JORNALISMO/GLOBO REPORTER/2026' },
				{ name: 'Festival de Inverno', cat: 'SHOWS', pattern: ['FESTIVAL'], proj: '//srv-sp.exemplo.local/VFX/imagem/drive_l/Fileserver_3/SHOWS/FESTIVAL DE INVERNO/2026/01PROJETOS', out: srv + '/ARTE RJ/SHOWS/FESTIVAL DE INVERNO RIO/2026' },
				// como veio do banco das atrações: o til separado do Mac lido como Mac Roman (LUISÃO → LUISAÃÉO); o painel conserta
				// ao ler o índice (regras/acento-do-mac.js)
				{ name: 'Pablo & Luis\u00e3o', cat: 'SERIES', pattern: ['PABLO E LUISAO'], proj: '//srv-sp.exemplo.local/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais/PABLO E LUISA\u00c3\u00c9O/01PROJETOS', out: srv + '/ARTE RJ/SERIES E SERIADOS/SERIES NACIONAIS/PABLO E LUISAO' }
			],
			filmes: [
				{ name: 'ANNA - O PERIGO TEM NOME', year: '2019', out: srv + '/ARTE RJ/FILMES/TITULOS/_A_/ANNA - O PERIGO TEM NOME' },
				{ name: 'KING’S MAN: A ORIGEM', year: '2023', out: srv + '/ARTE RJ/FILMES/TITULOS/_K_/KINGSMAN - A ORIGEM' },
				{ name: 'NÃO! NÃO OLHE!', year: '2022', out: srv + '/ARTE RJ/FILMES/TITULOS/_N_/NAO NAO OLHE' },
				{ name: '90 DECIBÉIS', year: '2025', out: srv + '/ARTE RJ/FILMES/TITULOS/_#_/90 DECIBEIS' },
				{ name: 'O REPÓRTER DA MEIA-NOITE', year: '2023', out: srv + '/ARTE RJ/FILMES/TITULOS/_R_/O REPORTER DA MEIA NOITE' }
			]
		});
	}

	// as comps selecionadas do etiquetador de teste: o nome, as pastas (da mais próxima para a raiz) e a etiqueta
	function mockComps() {
		return window.PAD_MOCK_COMPS || (window.PAD_MOCK_COMPS = [
			{ name: 'rodapé_joão silva', folders: [], etiqueta: '' },
			{ name: 'joao silva', folders: ['RODAPES'], etiqueta: '' },
			{ name: 'logo_globo_branco', folders: [], etiqueta: '' },
			{ name: 'abertura', folders: [], etiqueta: 'LOGO GLOBO v2' },
			{ name: 'CRT - AMANHA', folders: [], etiqueta: '' },
			{ name: 'tarja_patrocínio  v2', folders: ['ASSETS'], etiqueta: '' }
		]);
	}

	// o texto da fila, aparado e cortado como no host (host/promeiro.jsx padPromeiroText)
	function mockQueueText(v, max) {
		return String(v == null ? '' : v).trim().substring(0, max);
	}

	// os dados de uma ação da janela PROMeiro · produções na fila (host/promeiro.jsx padPromeiroActionData)
	function mockActionData(d) {
		var out = {};

		if (!d || typeof d !== 'object') return out;
		if (d.arte != null) out.arte = mockQueueText(d.arte, 200);
		if (d.feita === true || d.feita === false) out.feita = d.feita;
		if (d.nivel == 1 || d.nivel == 2 || d.nivel == 3) out.nivel = Number(d.nivel);
		if (d.desfaz != null) out.desfaz = mockQueueText(d.desfaz, 100);

		return out;
	}

	// lê (sem list) ou grava as ações recusadas de vez
	async function mockRefused(list) {
		if (window.padMockPromeiroRecusadas) return (await window.padMockPromeiroRecusadas(list)) || [];
		if (list === undefined) return JSON.parse(localStorage.getItem('pad.mock.promeiroRecusadas') || 'null') || [];
		if (!list.length) localStorage.removeItem('pad.mock.promeiroRecusadas');
		else localStorage.setItem('pad.mock.promeiroRecusadas', JSON.stringify(list));

		return list;
	}

	// o promeiro-pedido-<para>.json: no localStorage (o teste da janela troca pelo padMockPedido)
	async function mockPedidoLoad(para) {
		if (window.padMockPedido) return (await window.padMockPedido(para)) || null;

		return JSON.parse(localStorage.getItem('pad.mock.pedido.' + para) || 'null');
	}

	// o pedido que a página de teste já abre com ele: ?mock&tab=texts (a busca nos textos) e ?mock&path=… (o conversor)
	var mockPedidosDaUrl = {};

	function mockPedidoDaUrl(para) {
		if (!mockPedidosDaUrl[para]) {
			if (para === 'buscar' && /tab=texts/.test(location.search)) mockPedidosDaUrl[para] = { stamp: Date.now(), dados: { aba: 'texts' } };
			if (para === 'conversor' && /path=/.test(location.search)) mockPedidosDaUrl[para] = { stamp: Date.now(), dados: { path: decodeURIComponent(location.search.split('path=')[1]) } };
		}

		return mockPedidosDaUrl[para] || null;
	}

	async function mockPedidoSave(para, data) {
		if (window.padMockPedido) return window.padMockPedido(para, data);

		localStorage.setItem('pad.mock.pedido.' + para, JSON.stringify(data));
	}

	// a pasta que ainda não existe no disco de mentira: a que tem no caminho um nome de window.PAD_MOCK_NOVAS (as
	// telas e os testes da pasta nova: ui-states.js, test-projetista.js). sem a lista, toda pasta existe
	function mockNova(path) {
		var novas = (window.PAD_MOCK_NOVAS || []).map(function (n) {
			return String(n).toUpperCase();
		});

		return String(path || '').split('/').some(function (seg) {
			return novas.indexOf(seg.toUpperCase()) >= 0;
		});
	}

	var api = {
		ping: function () {
			return { app: 'After Effects (mock)', build: '24.0x1', os: 'Mac', version: '2.1.0', network: mode !== 'nonet' };
		},

		configuracaoDaEquipe: function (a) {
			// a data de mentira da configuração da equipe (o resto está na tabela de seções)
			if (!window.PAD_MOCK_LIST) window.PAD_MOCK_LIST = { stamp: 1000 };

			// ?mock=local: a lista compartilhada não está acessível (rede fora)
			if (mode === 'local' && !window.PAD_MOCK_NETBACK) {
				return { configPath: '//servidor/padeiro/O_PADEIRO_GLOBAL_config.json', shared: false, stamp: 0, productions: [], error: '#PAD_064 - lista de produções compartilhada não encontrada: //servidor/padeiro/O_PADEIRO_GLOBAL_config.json. verifique a conexão com a rede (o arquivo fica junto do padeiro).' };
			}

			return {
				configPath: '//servidor/padeiro/O_PADEIRO_GLOBAL_config.json',
				equipe: '//servidor/padeiro/O_PADEIRO_GLOBAL_config.json',
				shared: true,
				stamp: window.PAD_MOCK_LIST.stamp,
				error: null,
				registroDeUso: mockLer('registroDeUso'),
				drives: mockLer('mapaDeDrives'),
				rename: mockLer('regraDoRenomear'),
				organize: mockLer('organizar'),
				search: mockLer('buscaDeCaminhos'),
				links: mockLer('links'),
				tiposDeProjeto: mockLer('tiposDeProjeto'),
				webhookDoProjeto: mockLer('webhookDoProjeto'),
				projetosRecentes: mockLer('projetosRecentes'),
				promeiro: mockLer('promeiro'),
				coletar: mockLer('coletar'),
				fonts: Object.assign({ defaultBank: '/Volumes/VFX/imagem/drive_l/Fileserver_3/INSTITUCIONAL/_adm-designers/O PADEIRO/BANCO DE FONTES' }, mockLer('bancoDeFontes')),
				bar: mockLer('barra'),
				personalizadas: mockPrefs(),
				appearance: mockLer('aparencia'),
				productions: mockLer('producoes').map(function (p) {
					return Object.assign({}, p, { icon: p.icon || null, ignored: /^~(\/|$)|^\/(Users|home)\//.test(p.templatesPath || p.path || '') });
				}),
				localProductions: mockLer('producoesDesteComputador') || [],
				localMode: mockLer('modoLocal'),
				lists: mockLer('listaDosTemplates')
			};
		},

		appearance: function () {
			var C = window.PAD_CONFIGURACAO;

			return { stamp: mockData(C.EQUIPE) + '|' + mockData(C.PERSONALIZADO), appearance: mockLer('aparenciaDesteComputador') || mockLer('aparencia') };
		},

		// como o host: o arquivo guarda só as personalizadas (null = voltar à da equipe; sem o campo, fica como está)
		savePrefsPersonalizadas: function (a) {
			window.PAD_CONFIGURACAO.gravar(mockAdaptador, { aparenciaDesteComputador: a.appearance, barraDesteComputador: a.bar });

			return mockPrefs();
		},

		// o PROMeiro (host/promeiro.jsx): o endereço da configuração da equipe (a seção 'promeiro', na aba BUSCAR) e a
		// chave guardada neste computador (aqui, no localStorage). o login, o computador e o sistema são de mentira
		// (o teste do PROMeiro, scripts/e2e-promeiro.js, troca o localStorage pelo padMockPromeiro: o arquivo do host,
		// do lado de fora do navegador, que não perde nada entre uma janela e outra)
		promeiroInfo: async function () {
			var url = mockPromeiroUrl();

			// a janela PROMeiro · produções no modo de teste: a chave já pedida (o PROMeiro de mentira diz o estado)
			if (MOCK_JANELA) return { url: url, usuario: 'designer.teste', computador: 'MAC-TESTE-01', sistema: 'macOS 15.1', sigla: 'DORA', chave: 'chave-de-teste', estado: '', designer: '', conferido: '', local: false };

			var saved = (window.padMockPromeiro ? await window.padMockPromeiro() : JSON.parse(localStorage.getItem('pad.mock.promeiro') || 'null')) || {};
			var same = !!url && saved.url === url && !!saved.chave;

			return { url: url, usuario: 'designer.teste', computador: 'MAC-TESTE-01', sistema: 'macOS 15.1', sigla: mockLer('sigla') || MOCK_LOGIN, chave: same ? saved.chave : '', estado: same ? saved.estado || '' : '', designer: same ? saved.designer || '' : '', conferido: same ? saved.conferido || '' : '', local: !!mockLer('modoLocal') };
		},

		promeiroSave: async function (a) {
			if (MOCK_JANELA) return api.promeiroInfo();

			var data = a.chave ? { url: a.url, chave: a.chave, estado: a.estado || '', designer: a.designer || '', conferido: new Date().toISOString() } : null;

			if (window.padMockPromeiro) await window.padMockPromeiro(data || {});
			else if (!data) localStorage.removeItem('pad.mock.promeiro');
			else localStorage.setItem('pad.mock.promeiro', JSON.stringify(data));

			return api.promeiroInfo();
		},

		// a fila dos avisos do Padeiro (host/promeiro.jsx, o promeiro-fila.json): aqui, no localStorage (o teste do
		// PROMeiro troca pelo padMockPromeiroFila, a memória do teste, como a chave)
		promeiroQueue: async function () {
			var list = window.padMockPromeiroFila ? await window.padMockPromeiroFila() : JSON.parse(localStorage.getItem('pad.mock.promeiroFila') || 'null');

			return { itens: list || [] };
		},

		promeiroQueueWrite: async function (list) {
			if (window.padMockPromeiroFila) await window.padMockPromeiroFila(list);
			else if (!list.length) localStorage.removeItem('pad.mock.promeiroFila');
			else localStorage.setItem('pad.mock.promeiroFila', JSON.stringify(list));
		},

		promeiroQueueAdd: async function (a) {
			var url = mockPromeiroUrl();
			var list = (await api.promeiroQueue()).itens;
			var item = { aviso: mockQueueText(a.aviso, 100), abertoEm: mockQueueText(a.abertoEm, 40) || new Date().toISOString(), producao: mockQueueText(a.producao, 100), card: mockQueueText(a.card, 100), filme: mockQueueText(a.filme, 100), url: url };

			// as ações da janela PROMeiro · produções (#150): a rota, os dados dela e a claquete
			if (a.rota) {
				if (!/^(aviso|arte|fogo|entregar|voltar|desfazer)$/.test(mockQueueText(a.rota, 20))) return { queued: false, itens: list.length };
				item.rota = mockQueueText(a.rota, 20);
				item.dados = mockActionData(a.dados);
				item.claq = mockQueueText(a.claq, 120);
			}

			if (!url || !/^[\w.:-]{1,100}$/.test(item.aviso) || !(item.producao || item.card || item.filme)) return { queued: false, itens: list.length };
			if (list.some(function (x) {
				return x.aviso === item.aviso;
			})) return { queued: true, itens: list.length };

			list.push(item);
			await api.promeiroQueueWrite(list.slice(-100));

			return { queued: true, itens: Math.min(list.length, 100) };
		},

		promeiroQueueDrop: async function (a) {
			var gone = (a && a.avisos) || [];
			var old = (await api.promeiroQueue()).itens;
			var list = old.filter(function (x) {
				return gone.indexOf(x.aviso) < 0;
			});

			await api.promeiroQueueWrite(list);

			if (a && a.recusadas && a.recusadas.length) {
				var refused = (await mockRefused()).concat(a.recusadas.map(function (x) {
					return { acao: String(x.acao || ''), rota: String(x.rota || ''), producao: String(x.producao || ''), claq: String(x.claq || ''), dados: mockActionData(x.dados), status: Number(x.status) || 0, erro: String(x.erro || ''), em: new Date().toISOString() };
				}));

				await mockRefused(refused.slice(-20));
			}

			return { itens: list.length, tirados: old.length - list.length };
		},

		// as ações da janela recusadas de vez (host/promeiro.jsx, o promeiro-recusadas.json): aqui, no localStorage (o
		// teste da janela troca pelo padMockPromeiroRecusadas, a memória do teste)
		promeiroRecusadas: async function (a) {
			var list = await mockRefused();

			if (a && a.limpar) await mockRefused([]);

			return { itens: list };
		},

		// os pedidos da janela PROMeiro · produções às outras janelas (host/promeiro.jsx, promeiro-pedido-<para>.json):
		// aqui, no localStorage (o teste da janela, scripts/e2e-janela.js, troca pelo padMockPedido: o arquivo do host,
		// do lado de fora do navegador, que uma janela vê na hora em que a outra grava)
		// a resposta (atende: o destino do pedido atendido) marca o pedido como atendido, como o host (#61)
		promeiroPedir: async function (a) {
			var stamp = Date.now();
			var data = { stamp: stamp, dados: a.dados || {} };

			if (!/^[a-z-]{1,20}$/.test(String(a.para || ''))) throw new Error('#PAD_123 - pedido da janela PROMeiro sem destino: ' + a.para);
			await mockPedidoSave(a.para, data);

			if (a.atende != null && data.dados.pedido) {
				var atendido = await mockPedidoLoad(a.atende);

				if (atendido && atendido.stamp === data.dados.pedido && !atendido.atendido) await mockPedidoSave(a.atende, Object.assign({}, atendido, { atendido: true }));
			}

			return { stamp: stamp };
		},

		promeiroPedido: async function (a) {
			var data = (await mockPedidoLoad(a.para)) || mockPedidoDaUrl(a.para) || { stamp: 0, dados: {} };

			return { stamp: data.stamp, dados: data.dados, atendido: data.atendido === true, now: Date.now() };
		},

		prefsDesteComputador: function () {
			return mockPrefsDesteComputador();
		},

		// como o host: só os campos enviados mudam (o arquivo deste computador é regravado inteiro pela tabela)
		savePrefsDesteComputador: function (a) {
			(a.productions || []).forEach(function (p, i) {
				if (!p.name !== !p.path) throw new Error('#PAD_098 - produção deste computador ' + (i + 1) + ': precisa de um nome e de uma pasta.');
			});

			var campos = { pastaDosProjetos: a.projects, outputLocal: a.outputs, presetsDeRender: a.render, registroDeUsoLigado: a.registroDeUsoLigado, indiceLocal: a.search, fontesNoBanco: a.fontsUpload, fontesConferir: a.fontsCheck, listaDosTemplates: a.lists };
			var valores = { producoesDesteComputador: a.productions != null ? a.productions : mockLer('producoesDesteComputador') || [] };

			Object.keys(campos).forEach(function (k) {
				if (campos[k] != null) valores[k] = campos[k];
			});

			if (a.sigla != null) {
				var sigla = window.PAD_CONFIGURACAO.limpar('sigla', a.sigla);

				valores.sigla = sigla === MOCK_LOGIN ? '' : sigla;
			}
			if (a.localMode != null) valores.modoLocal = a.localMode === true;

			window.PAD_CONFIGURACAO.gravar(mockAdaptador, valores);

			return mockPrefsDesteComputador();
		},

		barLinks: function () {
			var list = window.PAD_MOCK_LIST;

			var linksDesteComputador = mockLer('linksDesteComputador');

			var bar = mockLer('barraDesteComputador') || mockLer('barra'); // as janelas do navegador não dividem o host de mentira: a configuração fica no localStorage
			var links = mockLer('links');

			return { items: bar.items, hidden: bar.hidden, stamp: (list ? list.stamp : 1) + '|' + JSON.stringify(linksDesteComputador) + '|' + JSON.stringify(bar) + '|' + JSON.stringify(links), links: links, linksDesteComputador: linksDesteComputador, localMode: !!(mockLer('modoLocal') || localStorage.getItem('pad.mock.offline')), localForced: mockLer('modoLocal') };
		},

		linksDesteComputador: function () {
			return { links: mockLer('linksDesteComputador') };
		},

		// como o host: a mesma limpeza dos links da equipe
		saveLinksDesteComputador: function (a) {
			try {
				window.PAD_CONFIGURACAO.gravar(mockAdaptador, { linksDesteComputador: a.links || [] });
			} catch (err) {
				throw new Error(err.message.replace('#PAD_087 - links:', '#PAD_087 - meus links:'));
			}

			return { links: mockLer('linksDesteComputador') };
		},

		saveConfiguracaoDaEquipe: async function (a) {
			await wait(delay);

			if (window.PAD_MOCK_SEM_REDE) throw new Error('#PAD_185 - sem a rede: nada foi salvo na equipe.');
			if (a.secoes) return mockSalvarPorSecao(a.secoes, a.base || {});
			if (mode === 'conflict') throw new Error('#PAD_065 - a lista foi alterada por outra pessoa depois que você abriu o editor. use "recarregar" e refaça as alterações.');

			// as seções da tabela, como o host: limpas (a mensagem da limpeza sai sem gravar nada) e gravadas de uma vez;
			// as que não vierem ficam como estão
			var equipe = window.PAD_CONFIGURACAO.EQUIPE;
			var doc = window.PAD_CONFIGURACAO.aplicar(mockAdaptador.ler(equipe), window.PAD_CONFIGURACAO.secoesDoPainel(a));

			mockAdaptador.gravar(equipe, doc);
			localStorage.setItem('pad.mock.equipeEm', String(Date.now()));
			window.PAD_MOCK_LIST.stamp += 1000;

			return { stamp: window.PAD_MOCK_LIST.stamp, productions: doc.PRODUCTIONS, registroDeUso: mockLer('registroDeUso'), drives: mockLer('mapaDeDrives'), rename: mockLer('regraDoRenomear'), organize: mockLer('organizar'), search: mockLer('buscaDeCaminhos'), links: mockLer('links'), tiposDeProjeto: mockLer('tiposDeProjeto'), webhookDoProjeto: mockLer('webhookDoProjeto'), projetosRecentes: mockLer('projetosRecentes'), promeiro: mockLer('promeiro'), coletar: mockLer('coletar'), bar: mockLer('barra'), appearance: mockLer('aparencia'), fonts: Object.assign({ defaultBank: '/Volumes/VFX/imagem/drive_l/Fileserver_3/INSTITUCIONAL/_adm-designers/O PADEIRO/BANCO DE FONTES' }, mockLer('bancoDeFontes')), personalizadas: mockPrefs(), configPath: '//servidor/padeiro/O_PADEIRO_GLOBAL_config.json' };
		},

		// o arquivo exportado fica no localStorage (a mesma regra do host)
		exportarConfiguracaoDaEquipe: async function (a) {
			await wait(delay);

			var r = window.PAD_CONFIGURACAO.paraExportar(mockAdaptador.ler(window.PAD_CONFIGURACAO.EQUIPE));

			localStorage.setItem('pad.mock.exportada', JSON.stringify(r.doc));

			return { path: a.path, fora: r.fora, tirados: r.tirados };
		},

		// TARJA DUPLA tem duas fontes faltando (até "instalar")
		templateFonts: async function (a) {
			await wait(120);

			var missing = /DUPLA/.test(a.uri) && !window.PAD_MOCK_FONTS ? ['GlobotipoTexto-BoldItalic.otf', 'GlobotipoTexto-ThinItalic.otf'] : [];

			return { hasFolder: true, total: 3, missing: missing };
		},

		// as quatro origens (from: files, projectFolder, template, project), como no host
		fontsInstall: async function (a, avisos) {
			if (a.from == 'files') return { installed: a.files.length, already: 0, errors: [], others: [], unconfirmed: [] };
			if (a.from == 'projectFolder') return { installed: 0, already: 0, errors: [], others: [], unconfirmed: [], none: true };

			if (a.from == 'template') {
				await wait(delay * 2);
				window.PAD_MOCK_FONTS = true;

				return { hasFolder: true, total: 3, missing: [] };
			}

			await wait(delay);
			avisos.push('3 fonte(s) enviadas para instalação.');

			return null;
		},

		templateLists: function (a) {
			var all = JSON.parse(sessionStorage.getItem('mock.templateLists') || '{}');

			return all[a.production] || { favorites: [], recents: [], renderPresets: {} };
		},

		templateTreeCache: function (a) {
			return { text: sessionStorage.getItem('mock.tree.' + a.production) || '' };
		},

		saveTemplateTreeCache: function (a) {
			sessionStorage.setItem('mock.tree.' + a.production, a.text);

			return { ok: true };
		},

		saveTemplateLists: function (a) {
			var all = JSON.parse(sessionStorage.getItem('mock.templateLists') || '{}');

			all[a.production] = { favorites: a.favorites, recents: a.recents, renderPresets: a.renderPresets || {} };
			sessionStorage.setItem('mock.templateLists', JSON.stringify(all));

			return { ok: true };
		},

		readProducoesFile: function () {
			return { productions: [{ name: 'IMPORTADA 1', icon: '', templatesPath: '//servidor/IMP1' }, { name: 'IMPORTADA 2', icon: '', templatesPath: '//servidor/IMP2' }] };
		},

		writeProducoesFile: function (a) {
			return { path: a.path };
		},

		canonicalPath: function (a) {
			return { path: a.path };
		},

		checkFolders: async function (a) {
			await wait(150);

			return {
				exists: a.paths.map(function (p) {
					return !/TESTES|inexistente/.test(p);
				})
			};
		},

		setProducao: function (a) {
			window.PAD_MOCK_PRODUCTION = a.name;

			return { name: a.name };
		},

		// os presets de render deste After (o seletor do rodapé do painel de templates e os d'O FORNO, na configuração)
		renderPresets: function () {
			var r = mockLer('presetsDeRender');

			window.PAD_MOCK_RENDER_PRESETS_CALLS = (window.PAD_MOCK_RENDER_PRESETS_CALLS || 0) + 1; // para os testes: quantas leituras

			return { renderTemplates: RENDER_TEMPLATES.slice(), preferredTemplate: RENDER_TEMPLATES[0], 'final': r['final'] || '', preview: r.preview || '' };
		},

		// o instalador (Shift + clique direito no pãozinho): só registra a chamada, para os testes
		runInstaller: function () {
			window.PAD_MOCK_INSTALLER_CALLS = (window.PAD_MOCK_INSTALLER_CALLS || 0) + 1;

			return { path: '//servidor/padeiro/INSTALAR O PADEIRO.jsx' };
		},

		logoGlobo: async function (a) {
			await wait(200);

			return { name: 'LOGO GLOBO', comp: 'PROMO_LOGO' };
		},

		renderQueue: async function (a) {
			await wait(delay);

			if (mode === 'fail') throw new Error('#PAD_113 - render: selecione as comps no painel de projeto (ou abra uma comp).');

			return a && a.preview
				? { count: 2, folder: 'T:/PROGRAMAS/INTERPOL/03_SAIDA/PREVIEWS', local: false, preview: true, names: ['ABERTURA_prev_v03', 'VINHETA_prev_v01'], warnings: [] }
				: { count: 2, folder: 'O:/OUTPUT/INTERPOL/2026/SERVICO', local: false, preview: false, names: ['ABERTURA', 'VINHETA'], warnings: [] };
		},

		openProjectFolder: function () {
			return { path: '/mock/projeto' };
		},

		lastOutputFolder: function () {
			return { path: '/Volumes/EDIT_IN_PLACE/PROMO/OUTPUT/TARJAS' };
		},

		openLastOutput: function () {
			return { path: '/mock/output' };
		},

		// O CONTINUÍSTA (Copiar output): o último lote de renders da fila. ?mock=win: o designer no Windows;
		// ?mock=mac1 ou win1: um arquivo só (sem o preview); ?mock=faltando: o preview não está no disco;
		// ?mock=semrender: a fila vazia; ?mock=sequencia: o render final numa sequência de PNG; ?mock=local: o render
		// num disco deste computador (sem o caminho do Windows); ?mock=lote ou winlote: dois renders no lote (a
		// CHAMADA 1 com o preview e a CHAMADA 2), 3 arquivos; ?mock=teto: o lote com 2 renders de fora pelo teto;
		// ?mock=fila30, fila31 ou winfila30: uma fila com esse número de comps, cada uma com o render final e o preview,
		// escolhidas pela regra de verdade (com faltando no nome, ex. filafaltando30: nenhum preview no disco)
		ultimoRender: async function () {
			await wait(delay);

			if (mode === 'semrender') throw new Error('#PAD_125 - a fila de render está vazia (ou sem arquivo do render): renderize antes de copiar.');

			var mac = '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/';
			var win = '\\\\srv-sp.exemplo.local\\EDIT_IN_PLACE\\PROMO\\cdesign_output\\PROGRAMAS\\DOMINGAO COM HUCK\\2026\\';
			var sistema = /win/.test(mode) ? 'Win' : 'Mac';
			var fila = /fila\D*(\d+)$/.exec(mode);

			if (fila) return mockFila(Number(fila[1]), sistema, mac, win);

			var arquivos = [
				{ nome: 'DOMINGAO COM HUCK CHAMADA 1.mov', preset: 'ProRes 422 HQ', largura: 1920, altura: 1080 },
				{ nome: 'DOMINGAO COM HUCK CHAMADA 1_preview.mp4', preset: 'H.264 preview', largura: 1280, altura: 720 }
			].slice(0, /1$/.test(mode) ? 1 : 2).map(function (a) {
				return Object.assign(a, { caminho: (sistema === 'Win' ? win : mac) + a.nome, mac: mac + a.nome, win: win + a.nome, segundos: 900 / 29.97, fps: 29.97 });
			});

			if (mode === 'sequencia') {
				arquivos[0] = Object.assign(arquivos[0], { nome: 'DOMINGAO COM HUCK CHAMADA 1_[#####].png', preset: 'PNG Sequence', caminho: mac + 'DOMINGAO COM HUCK CHAMADA 1_[#####].png', mac: mac + 'DOMINGAO COM HUCK CHAMADA 1_[#####].png', win: win + 'DOMINGAO COM HUCK CHAMADA 1_[#####].png', sequencia: true });
			}
			if (mode === 'local') {
				arquivos.forEach(function (a) {
					a.caminho = a.mac = '/Users/designer/Desktop/RENDER/' + a.nome;
					a.win = '';
				});
			}

			var itens = [{ indice: 3, comp: 'DOMINGAO COM HUCK CHAMADA 1', feito: true }];

			if (/lote|teto/.test(mode)) {
				itens.push({ indice: 4, comp: 'DOMINGAO COM HUCK CHAMADA 2', feito: true });
				arquivos.push(Object.assign({}, arquivos[0], { nome: 'DOMINGAO COM HUCK CHAMADA 2.mov', caminho: (sistema === 'Win' ? win : mac) + 'DOMINGAO COM HUCK CHAMADA 2.mov', mac: mac + 'DOMINGAO COM HUCK CHAMADA 2.mov', win: win + 'DOMINGAO COM HUCK CHAMADA 2.mov', segundos: 450 / 29.97, item: 4 }));
			}

			return { sistema: sistema, item: itens[itens.length - 1], itens: itens, fora: mode === 'teto' ? 2 : 0, arquivos: arquivos };
		},

		projectShape: function () {
			return { folders: [
				{ name: '01_PROJETOS', depth: 0, contents: ['projeto'] },
				{ name: '02_ARQUIVOS', depth: 0, contents: [] },
				{ name: 'AUDIOS', depth: 1, contents: ['audio'] },
				{ name: 'DADOS', depth: 1, contents: ['dados'] },
				{ name: 'FONTS', depth: 1, contents: ['fontes'] },
				{ name: 'IMAGENS', depth: 1, contents: ['imagens', 'sequencias'] },
				{ name: 'VÍDEOS', depth: 1, contents: ['videos'] },
				{ name: '03_SAIDA', depth: 0, contents: ['saidas'] },
				{ name: 'PREVIEWS', depth: 1, contents: [] },
				{ name: '04_REFS', depth: 0, contents: [] },
				{ name: '05_EXTERNOS', depth: 0, contents: ['externos'] }
			] };
		},

		// voltar e desfazer (fila de render): o projeto como antes de preencher
		fillSignal: function () {
			return {};
		},

		fillUndo: async function () {
			await wait(500);

			return { removed: 4 };
		},

		// depois de instalar: o After Effects enxerga as novas e as camadas passam para elas (no teste: nada faltando)
		fontsSync: function () {
			return { supported: true, replaced: 0, missing: [] };
		},

		copyFonts: async function () {
			await wait(delay);

			return { path: '/mock/FONTS' };
		},

		// o etiquetador: a regra do renomear (regras/regra-do-renomear.js, a mesma do host) com a regra guardada (a tabela de seções) nas comps
		// de teste. data.names: os nomes que ficaram (o After só devolve a contagem)
		renameComps: async function () {
			await wait(delay);

			if (mode === 'fail') throw new Error('#PAD_032 - selecione as comps ou pastas que serão renomeadas.');

			var rule = mockLer('regraDoRenomear');
			var comps = mockComps();

			comps.forEach(function (c) {
				var r = window.PAD_REGRA_DO_RENOMEAR.rename(rule, c.name, { folders: c.folders, etiqueta: c.etiqueta });

				c.name = r.name;
				if (r.etiqueta) c.etiqueta = r.etiqueta;
			});

			return { count: comps.length, names: comps.map(function (c) { return c.name; }) };
		},

		renameOutputs: function (a, avisos) {
			avisos.push('#PAD_033 - 1 output(s) da fila não foram renomeados (já renderizados ou bloqueados).');

			return null;
		},

		// ?mock=nosel: nenhuma comp selecionada nem com etiqueta (a barra pergunta antes de organizar)
		organizeCheck: function () {
			return mode === 'nosel' ? { comps: 6, selected: 0, tagged: 0 } : { comps: 6, selected: 2, tagged: 3 };
		},

		organizeProject: function () {
			return { count: 14 };
		},

		// etiquetas: 3 itens selecionados e algumas etiquetas no projeto
		tagsSelection: function () {
			return { selection: window.PAD_MOCK_SEL == null ? 3 : window.PAD_MOCK_SEL };
		},

		tagsInfo: function () {
			var counts = window.PAD_MOCK_TAGS || (window.PAD_MOCK_TAGS = { EXPORTAR: 4, TEMPLATE: 1, EDIT: 2, RODAPE: 6, CARTAO: 2, LETTERING: 3, TARJA: 1, ASSINA: 1, FUNDO: 3, LOGO: 2, FOTO: 5, TRILHA: 1 });
			var list = function (names) {
				return names.map(function (n) {
					return { name: n, count: counts[n] || 0 };
				});
			};

			return {
				selection: window.PAD_MOCK_SEL == null ? 3 : window.PAD_MOCK_SEL,
				groups: [
					{ id: 'render', tags: list(['EXPORTAR', 'LOGO GLOBO', 'TEMPLATE']) },
					{ id: 'edit', tags: list(['EDIT']) },
					{ id: 'formats', tags: list(['RODAPE', 'CARTAO', 'LETTERING', 'CONFRONTO', 'TARJA', 'PASSAGEM', 'ASSINA', 'FOTO', 'REF']) },
					{ id: 'files', tags: list(['FUNDO', 'LOGO', 'FOTO', 'TRILHA', 'LOC']) }
				],
				folders: { render: '01 COMPS', edit: '' }
			};
		},

		tagsApply: function (a) {
			var text = String(a.text || '').trim().toUpperCase();

			var tag = text.split(':')[0].trim();

			if (tag) window.PAD_MOCK_TAGS[tag] = (window.PAD_MOCK_TAGS[tag] || 0) + 3;

			return { count: 3 };
		},

		tagsClearAll: function () {
			window.PAD_MOCK_TAGS = {};

			return { count: 31 };
		},

		// a busca de caminhos: ?mock=v1 simula o webhook fora do ar; ?mock=lidx, o índice local (buscar); ?mock=nocopy,
		// o modo local sem cópia do índice neste computador. o modo local é o da máquina (ou a rede fora:
		// pad.mock.offline); ?mock=modolocal liga só nesta janela
		searchInfo: function () {
			var C = window.PAD_CONFIGURACAO;
			var guardado = (mockAdaptador.ler(C.COMPUTADOR) || {}).search != null; // sem o índice local guardado, ?mock=lidx liga um
			var ms = guardado || !/mock=lidx/.test(location.search) ? mockLer('indiceLocal') : { mode: 'local', folders: ['/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/C# ABERTA & INTER/ARTE RJ', '/Volumes/VFX/imagem/drive_l/Fileserver_3'], foldersOnly: true, daily: true };

			return {
				mode: ms.mode,
				folders: ms.folders,
				foldersOnly: ms.foldersOnly,
				daily: ms.daily,
				localIndex: '/mock/indice_local.json',
				// os webhooks dos filmes, dos projetos recentes e do .aep que sumiu, como o host: só do arquivo da equipe (sem
				// a seção, vazios); a rede de mentira responde (mockRequest)
				films: mockLer('webhooksDoProjetista').filmes,
				recentes: mockLer('projetosRecentes').ligado ? mockLer('projetosRecentes').leitura : '',
				sumiu: mockLer('webhooksDoProjetista').sumiu,
				recentesLigado: mockLer('projetosRecentes').ligado,
				naoConfiguradas: C.naoConfiguradas(mockAdaptador),
				url: 'https://n8n.exemplo.com/webhook/buscar',
				copia: '/tmp/' + C.COPIA_DA_BUSCA.arquivo,
				copiasAntigas: C.COPIA_DA_BUSCA.arquivosAntigos.map(function (n) { return '/tmp/' + n; }), // os nomes de antes da cópia (lidos quando não há a de agora)
				local: !!(mockLer('modoLocal') || localStorage.getItem('pad.mock.offline') || mode === 'modolocal' || mode === 'nocopy'),
				platform: 'Mac',
				caminhosFixos: ((window.PAD_MOCK_LIST && mockLer('buscaDeCaminhos').caminhosFixos) || [
					{ name: '#INGEST', path: '//srv-cpp-sp/REDE_EXEMPLO/PROJETOS_EXEMPLO/#INGEST' },
					{ name: 'BASES VALENDO', path: '//srv-cpp-sp/REDE_EXEMPLO/PROJETOS_EXEMPLO/BASES/VALENDO' }
				]).map(function (r) {
					var m = /^\/\/([^\/]+)\/([^\/]+)/.exec(r.path);

					return { name: r.name, path: r.path, server: m ? m[1] : '', share: m ? m[2] : '' };
				})
			};
		},

		// a cópia do índice (modo local, sem o Node do painel): a de 2 dias atrás
		searchCopy: function () {
			if (/mock=nocopy/.test(location.search)) return { text: '', modified: 0 };

			return { text: mockSearchIndex(48), modified: Date.now() - 48 * 3600000 };
		},

		searchDownload: async function () {
			await new Promise(function (r) { setTimeout(r, 300); });

			if (/mock=v1/.test(location.search)) throw new Error('#PAD_058 - não foi possível carregar o índice.');

			return { downloaded: true, text: mockSearchIndex() };
		},
		openPath: async function (a, avisos) {
			await wait(150);

			if (a.path.indexOf('INGEST') >= 0) avisos.push('#PAD_PATH_001 - a pasta não foi encontrada ou não está acessível:\n' + a.path);
		},

		textCompList: function () {
			if (/nocomp/.test(location.search)) return { comps: [] };

			return { comps: [{ id: 1, name: 'RDP - CONVIDADO' }, { id: 2, name: 'TARJA - JOAO BOSCO' }, { id: 3, name: 'LETTERING AMAZÔNIA' }, { id: 4, name: 'FUNDO' }, { id: 5, name: 'ASSINATURA' }] };
		},

		textIndexChunk: async function (a) {
			await wait(delay);

			var all = {
				1: [{ label: '#2  nome', text: 'Cássio Gabus Mendes\nAtor', enabled: true, refTime: 2 }, { label: '#3  info', text: 'AMAZÔNIA: a floresta que respira', enabled: false, refTime: 2 }],
				2: [{ label: '#1  nome', text: 'João Bosco', enabled: true, refTime: 1 }, { label: '#2  cargo', text: 'Repórter', enabled: true, refTime: 1 }],
				3: [{ label: '#1  titulo', text: 'Amazonia Viva', enabled: true, refTime: 3 }],
				4: [],
				5: [{ label: '#1  assina', text: 'Globo Repórter — sexta, 22h30', enabled: true, refTime: 0 }]
			};
			var names = { 1: 'RDP - CONVIDADO', 2: 'TARJA - JOAO BOSCO', 3: 'LETTERING AMAZÔNIA', 4: 'FUNDO', 5: 'ASSINATURA' };
			var entries = [];

			a.ids.forEach(function (id) {
				all[id].forEach(function (e, i) {
					entries.push(Object.assign({ compId: id, compName: names[id], layerIndex: i + 1 }, e));
				});
			});

			return { entries: entries, errors: [] };
		},

		confeiteiroReady: function () {
			if (/nocomp/.test(location.search)) throw new Error('#PAD_031 - abra a comp principal do template antes de criar um novo template.');

			return { ok: true };
		},

		confeiteiroState: function () {
			if (/nocomp/.test(location.search) && !window.PAD_MOCK_COMP) return { hasComp: false };

			return { hasComp: true, compId: 7, compName: 'TARJA TEMPLATE', time: 2, frameRate: 29.97, selected: [{ id: 101, index: 1, name: 'nome', isText: true, text: 'Cássio Gabus\rMendes' }, { id: 102, index: 2, name: 'cargo', isText: true, text: 'Ator' }] };
		},

		confeiteiroCapture: async function () {
			await wait(delay);
			window.PAD_MOCK_COMP = true;

			return { compId: 7, compName: 'TARJA TEMPLATE', time: 2, frameRate: 29.97, preview: previewSvg(), selected: [{ id: 101, index: 1, name: 'nome', isText: true, text: 'Cássio Gabus\rMendes' }, { id: 102, index: 2, name: 'cargo', isText: true, text: 'Ator' }, { id: 103, index: 3, name: 'fundo', isText: false, text: '' }] };
		},

		confeiteiroFonts: async function () {
			await wait(delay);

			return {
				fonts: [
					{ name: 'Georgia-Bold', family: 'Georgia', style: 'Bold', location: window.PAD_MOCK_FONT_FILE || '/Library/Fonts/Georgia Bold.ttf', source: 'local' },
					{ name: 'Gotham-Book', family: 'Gotham', style: 'Book', location: '', source: 'adobe' },
					{ name: 'GloboSans-Condensed', family: 'Globo Sans', style: 'Condensed', location: '', source: 'missing' }
				]
			};
		},

		confeiteiroSelection: function () {
			return { hasComp: true, selected: [{ id: 101, index: 1, name: 'nome', isText: true, text: 'Cássio Gabus\rMendes' }, { id: 103, index: 3, name: 'fundo', isText: false, text: '' }] };
		},

		// banco de fontes: as fontes do projeto (o estado vem pronto: no navegador não há Node para conferir)
		fontsProject: function () {
			return window.PAD_MOCK_FONTS || {
				supported: true, bank: '/Volumes/VFX/BANCO DE FONTES', copyToBank: true, copyToProject: true, uploadDesteComputador: true, projectFonts: '/Volumes/VFX/PROGRAMAS/DOMINGAO/02 ARQUIVOS/FONTS', project: 'DOMINGAO COM HUCK SERVICO.aep', sigla: 'JMBILLARD', machine: 'MAC',
				fonts: [
					{ name: 'GloboSans-Bold', family: 'Globo Sans', style: 'Bold', location: '/Library/Fonts/GloboSans-Bold.otf', missing: false, layers: 4, state: 'ok' },
					{ name: 'GothamBook', family: 'Gotham', style: 'Book', location: '', missing: true, layers: 2, state: 'install', bankFile: '/Volumes/VFX/BANCO DE FONTES/GothamBook.otf' },
					{ name: 'GloboTipoCondensada-Black', family: 'GloboTipo Condensada', style: 'Black', location: '', missing: true, layers: 1, state: 'nofile' }
				]
			};
		},

		fontsInstalled: function () {
			if (window.PAD_MOCK_INSTALLED) return window.PAD_MOCK_INSTALLED;

			var fonts = [['Globo Sans', ['Regular', 'Bold', 'Black']], ['GloboTipo Condensada', ['Regular', 'Bold', 'Heavy']], ['GloboTipo Texto', ['Regular', 'Bold', 'Black']], ['Inter', ['Regular', 'Medium', 'Bold']], ['Montserrat', ['Regular', 'Black']], ['Georgia', ['Regular', 'Bold']]];
			var out = [];

			fonts.forEach(function (f) {
				f[1].forEach(function (st) {
					out.push({ name: f[0].replace(/\s+/g, '') + '-' + st, family: f[0], style: st });
				});
			});

			return { count: out.length, fonts: out };
		},

		// ?mock=localfiles: o projeto com arquivos neste computador (a bolinha do coletar fica laranja)
		coletarStatus: function () {
			if (mode === 'nocoletar') return { state: '', total: 0, local: 0, names: [], kinds: {}, ready: false }; // sem para onde coletar

			return mode === 'localfiles' ? { state: 'out', total: 12, local: 2, names: ['logo.png', 'trilha.wav'], kinds: { imagens: 1, audio: 1 } } : { state: 'ok', total: 12, local: 0, names: [], kinds: {} };
		},

		fontsReplace: function (a) {
			return { done: a.swaps, failed: [] };
		},

		// ?mock=nofx: nada selecionado no Effect Controls; ?mock=fxcount: o total de opções não pôde ser lido;
		// ?mock=fxcheck: um Checkbox Control (desligado e ligado)
		confeiteiroPickEffect: function () {
			if (mode === 'nofx') throw new Error('#PAD_097 - selecione no Effect Controls da comp principal o efeito do layout (Dropdown Menu Control ou Checkbox Control).');
			if (mode === 'fxcheck') return { layerId: 104, layerIndex: 4, layerName: 'CTRL', fxName: 'com logo', optionIndex: 1, count: 2, kind: 'checkbox' };

			return { layerId: 104, layerIndex: 4, layerName: 'CTRL', fxName: 'layout', optionIndex: 1, count: mode === 'fxcount' ? 0 : 2, kind: 'menu' };
		},

		confeiteiroToggleLayer: function () {
			return { selected: true };
		},

		confeiteiroLayers: function (a) {
			return { layers: a.layerIds.map(function (id) { return id === 103 && /missing/.test(location.search) ? null : { id: id, index: id - 100, name: 'layer ' + id, isText: id !== 103, text: { 101: 'Cássio Gabus\rMendes', 102: 'Ator' }[id] || '' }; }) };
		},

		confeiteiroTest: async function () {
			await wait(delay);

			return { compId: 7, compName: 'TARJA TEMPLATE', time: 2, frameRate: 29.97, preview: previewSvg(), selected: [] };
		},

		confeiteiroSave: async function (a) {
			await wait(delay);

			if (/cancel/.test(location.search)) return { saved: false };

			// ?mock=mesmo-nome: a pasta já tem o TARJA TEMPLATE.aep; ?mock=sem-template: só a configuração e o preview.
			// window.PAD_MOCK_PERGUNTA troca pedaços da pergunta (o template, troca, herda, passaAUsar, chave)
			var igual = /mesmo-nome|sem-template/.exec(location.search);
			var pergunta = Object.assign({ path: '/mock/TARJA/TARJA TEMPLATE.aet', nome: 'TARJA TEMPLATE', template: igual && igual[0] === 'mesmo-nome' ? 'TARJA TEMPLATE.aep' : '', troca: ['configuracao', 'preview'], herda: [], passaAUsar: [], chave: 'antes' }, window.PAD_MOCK_PERGUNTA);

			if (igual && (a.confirmado || {}).chave !== pergunta.chave) return { saved: false, pergunta: pergunta };

			window.PAD_MOCK_SAVED = a;

			return { saved: true, path: '/mock/TARJA/TARJA TEMPLATE_config.json', base: '/mock/TARJA/TARJA TEMPLATE', folder: '/mock/TARJA' };
		},

		confeiteiroRenderPreview: async function (a) {
			await wait(delay * 4); // a renderização leva um tempo

			return { path: a.base + '_preview.mp4' };
		},

		convertPaths: function (a) {
			var text = String(a.text).trim().replace(/^["']+|["']+$/g, '');

			if (a.from === 'mac') {
				var parts = text.replace(/^\/Volumes\//, '').split('/');

				return { mac: text, win: '\\\\srv-sp.exemplo.local\\' + parts.join('\\'), os: 'Mac' };
			}

			return { win: text, mac: '/Volumes/' + text.replace(/^\\\\[^\\]+\\/, '').replace(/\\/g, '/'), os: 'Mac' };
		},

		openConvertedPath: function (a) {
			if (/naoexiste/.test(a.text)) throw new Error('pasta não encontrada (o volume / servidor está acessível?)');

			return { exact: !/parcial/.test(a.text), path: a.text };
		},

		copyText: function () {
			return { ok: true };
		},

		openTextResult: function () {
			return { ok: true };
		},

		selectedProducao: function () {
			return { name: window.PAD_MOCK_PRODUCTION || 'DIA-A-DIA', stamp: mode === 'local' && !window.PAD_MOCK_NETBACK ? 0 : window.PAD_MOCK_LIST ? window.PAD_MOCK_LIST.stamp : 1000 };
		},

		listDir: async function (a) {
			await wait(mode === 'slow' ? 350 : 220);

			function find(node, id) {
				if (node.__id === id) return node;

				for (var i = 0; i < (node.children || []).length; i++) {
					var found = node.children[i].type === 'node' ? find(node.children[i], id) : null;

					if (found) return found;
				}

				return null;
			}

			var node;

			if ((mode === 'unmounted' || mode === 'slowmount') && !window.PAD_MOCK_MOUNTED && !a.uri) return { exists: false, path: a.path, name: '', entries: [] };
			if (a.uri) node = find(tree, a.uri);
			else if (/TESTES/.test(a.path)) node = { type: 'node', text: 'TESTES', children: [] };
			else if (/TEMP_PADEIRO/.test(a.path)) return { exists: false, path: a.path, name: '', entries: [] };
			else node = tree;

			return {
				exists: true,
				path: a.path || a.uri,
				name: node.text,
				entries: node.children.map(function (child) {
					return child.type === 'node' ? { type: 'folder', name: child.text, uri: child.__id } : { type: 'item', name: child.text, uri: child.uri, fsName: child.fsName, created: child.created, atracao: child.atracao || '' };
				})
			};
		},

		// ?mock=unmounted: a pasta de templates no volume desmontado; monta depois de um tempo
		mountInfo: function () {
			return { mountable: true, volume: 'VFX' };
		},

		// ?mock=slowmount: monta, mas o volume só aparece uns segundos depois (o host responde que não montou)
		mountPath: async function () {
			await wait(1600);

			if (mode === 'slowmount') {
				setTimeout(function () {
					window.PAD_MOCK_MOUNTED = true;
				}, 3500);

				return { mounted: false };
			}

			window.PAD_MOCK_MOUNTED = true;

			return { mounted: true };
		},

		templateInfo: async function (a) {
			await wait(mode === 'slow' ? 1600 : 80);

			var name = a.uri.split('/').pop().replace(/\.aep$/, '');
			var cfg = configs[name];
			var info = { uri: a.uri, name: name, folder: a.uri.replace(/\/[^/]+$/, ''), preview: name === 'TARJA DUPLA' ? null : previewSvg(), video: window.PAD_MOCK_VIDEO && name === 'TARJA SIMPLES' ? window.PAD_MOCK_VIDEO : null, hasConfig: !!cfg, hasScript: false, hasInputLayers: false, defaults: { configName: 'NOME DA CONFIGURAÇÃO', exemple: 'INFORMAÇÃO 1\nINFORMAÇÃO 2', tip: 'coloque aqui as instruções de preenchimento deste template.', compName: 'COMP TEMPLATE', prefix: 'TARJA', refTime: 2, separator: '\n', textCase: 'upperCase', inputLayers: [], importPath: '~/Downloads', outputPath: ['~/Desktop'] }, config: null, configError: null };

			if (cfg) {
				info.config = Object.assign({ compName: 'COMP TEMPLATE', prefix: 'TARJA', separator: '\n', textCase: 'upperCase', refTime: 2, importPath: '~/Downloads', inputLayers: [{ layerIndex: 1, method: 'textContent' }, { layerIndex: 2, method: 'textContent' }] }, JSON.parse(JSON.stringify(cfg)));
				info.hasInputLayers = true;
			}

			return info;
		},

		normalizePath: function (a) {
			return { path: a.path };
		},

		saveTemplateConfig: async function (a) {
			await wait(delay);

			if (mode === 'fail') throw new Error('não foi possível gravar o arquivo de configuração: sem permissão');

			configs[a.uri.split('/').pop().replace(/\.aep$/, '')] = a.config;

			return { path: a.uri.replace(/\.aep$/, '_config.json') };
		},

		importTemplate: function (a) {
			return { name: a.uri.split('/').pop() };
		},

		fillBegin: function (a) {
			var items = window.PAD_CONFIG_DO_TEMPLATE.blocos(a.text);
			var jobs = items.map(function (t, n) {
				return { n: n, f: 0, label: t.split(/[\n\r]+/).join(' / ') };
			});

			run = { jobs: jobs, names: jobs.map(function (j) { return 'TARJA - ' + j.label.replace(/ \/ /g, ' ').toUpperCase(); }) };

			return { total: jobs.length, jobs: jobs, templateName: 'TARJA SIMPLES.aep' };
		},

		fillStep: async function (a) {
			await wait(delay);

			if (mode === 'fail' && a.index === 1) throw new Error('#PAD_021 - layer 2 não encontrado no template');

			return { name: run.names[a.index] };
		},

		fillFinish: function () {
			var presets = mode === 'sempreset' ? RENDER_TEMPLATES.slice(1) : RENDER_TEMPLATES.slice();

			return { count: run.jobs.length, renderTemplates: presets, preferredTemplate: presets[0], outputPath: ['//servidor/EDIT_IN_PLACE/PROMO/OUTPUT/TARJAS', '~/Desktop'], warnings: [] };
		},

		queueBegin: function (a) {
			run.template = a.outputTemplate;
			window.PAD_MOCK_QUEUE_PRESET = a.outputTemplate; // para os testes: o preset com que a fila foi criada

			return { total: run.jobs.length, outputs: ['/Volumes/EDIT_IN_PLACE/PROMO/OUTPUT/TARJAS', '~/Desktop'], warnings: mode === 'fail' ? ['#PAD_019 - output não pode ser acessado: /Volumes/EDIT_IN_PLACE/PROMO/OUTPUT/TARJAS'] : [] };
		},

		queueStep: async function (a) {
			await wait(delay / 2);

			return { name: run.names[a.index], outputs: ['/Volumes/EDIT_IN_PLACE/PROMO/OUTPUT/TARJAS', '~/Desktop'] };
		},

		runEnd: function () {
			run = null;

			return { script: null };
		},

		// ?mock=nooutput: a pasta de output não pode ser acessada (aparece 2 vezes, como na rede)
		openOutputs: function (a) {
			if (mode === 'nooutput') return { opened: 0, missing: a.paths.map(function (p) { return p.replace(/^\/\/[^\/]+/, '/Volumes'); }) };

			return { opened: 1, missing: [] };
		},

		projectTypes: function () {
			return {
				tipos: mockLer('tiposDeProjeto').tipos.map(function (c) {
					return Object.assign({ reachable: !/^~|^\/Users\//.test(c.path) && !/OFFLINE/i.test(c.path) }, c);
				}),
				fallback: mockLer('pastaDosProjetos') || '~/Desktop'
			};
		},

		// janela de projeto em etapas (?mock=created: projeto já criado)
		// ?mock=saved: projeto salvo sem os dados do padeiro
		// window.PAD_MOCK_KEY: a chave do projeto aberto ('caminho|salvo em', ou 'novo' sem arquivo), como a do host
		projectStatus: function () {
			var key = window.PAD_MOCK_KEY ? { key: window.PAD_MOCK_KEY } : {};

			if (window.PAD_MOCK_CUR || mode === 'created') return Object.assign({ state: 'ok' }, key);

			if (mode === 'converted') return { state: 'out', why: 'convertido de uma versão antiga do After e ainda não salvo' };

			return Object.assign({ state: mode === 'saved' || mode === 'items' || mode === 'outside' ? 'missing' : '' }, key);
		},

		projectCurrent: function () {
			var c = window.PAD_MOCK_CUR || (window.PAD_MOCK_CUR = mode === 'created' ? { oQueE: '', designer: 'JMBILLARD', criado: '2026-11-12', output: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/C# ABERTA & INTER/ARTE RJ/FILMES/TITULOS/_N_/NAO NAO OLHE', editores: [{ sigla: 'JMBILLARD', day: '2026-11-12' }, { sigla: 'TMOTA', day: '2026-11-15' }], atracao: 'Tela Quente', root: '/Volumes/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS/_N_/NAO NAO OLHE', file: '/Volumes/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS/_N_/NAO NAO OLHE/01 PROJETOS/NAO NAO OLHE.aep' } : null);

			// ?mock=outside: com os dados do padeiro, mas salvo na Área de Trabalho
			if (!c && mode === 'outside') return { created: false, outside: true, oQueE: 'CONVIDADOS', designer: 'JMBILLARD', siglaDoLogin: 'JMBILLARD', atracao: 'Domingão com Huck', output: '', root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO, file: '/Users/jmbillard/Desktop/teste.aep', fileName: 'teste.aep', hasItems: true, sigla: 'JMBILLARD' };
			// ?mock=converted: projeto antigo que o After converteu ao abrir (sem arquivo), com os dados do padeiro
			if (!c && mode === 'converted') return { created: false, outside: true, unsaved: true, oQueE: 'PACOTE GRAFICO', designer: 'JMBILLARD', siglaDoLogin: 'JMBILLARD', atracao: 'Premio Multishow', criado: '2024-10-02', editores: [{ sigla: 'JMBILLARD', day: '2024-10-02' }], salvo: { sigla: 'JMBILLARD', day: '2024-10-02' }, output: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PREMIO MULTISHOW', root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/PREMIO MULTISHOW', file: '', fileName: '', modified: 0, hasItems: true, sigla: 'JMBILLARD' };
			if (!c && mode === 'saved' && window.PAD_MOCK_SAVED === undefined) window.PAD_MOCK_SAVED = '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/A CLINICA/01 PROJETOS/A CLINICA TESTE.aep';
			if (!c && window.PAD_MOCK_SAVED) return { created: false, oQueE: '', designer: 'JMBILLARD', siglaDoLogin: 'JMBILLARD', atracao: '', output: '', root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/A CLINICA', file: window.PAD_MOCK_SAVED, fileName: 'A CLINICA TESTE.aep', hasItems: true, sigla: 'JMBILLARD' };
			if (!c) return { created: false, oQueE: '', designer: 'JMBILLARD', siglaDoLogin: 'JMBILLARD', atracao: '', root: '', file: '', fileName: '', hasItems: true, sigla: 'JMBILLARD' };

			return Object.assign({ created: true, siglaDoLogin: 'JMBILLARD', fileName: c.file.split('/').pop(), modified: Date.now() - 47 * 60000, hasItems: true, sigla: 'JMBILLARD', aberto: mockAberto(c) }, c);
		},

		// as pastas de um nível (ATRAÇÃO/PASTA/… e o output): uma árvore de exemplo pelo fim do caminho
		// os quadros com a estrutura do padeiro em outros anos (o exemplo: os de 2025 na organização nova)
		// list === false (o Node do painel lê): só os caminhos, como o host (project.jsx)
		projectQuadros: function (a) {
			if (a.list === false) return { rootFs: String(a.root || ''), hereFs: String(a.here || ''), sub: '01_PROJETOS', depth: Math.max(1, Math.min(3, a.depth || 1)), listed: false };

			return { names: /DOMINGAO COM HUCK$/.test(String(a.root || '')) ? ['DANÇA DOS FAMOSOS', 'QUEM VEM PRA CANTAR', 'THE WALL', 'VOCÊ DECIDE'] : [] };
		},

		projectFolders: function (a) {
			var root = String(a.path || '').replace(/\/+$/, '');

			if (!a.plain) root = root.replace(/\/0?1[ _]?PROJETOS?$/i, '');
			// como o host: list === false só converte o caminho (o Node do painel lê); names, os nomes que o Node leu
			if (a.list === false) return { root: root, rootName: root.split('/').pop(), exists: null, folders: [], rootFs: root, listed: false };
			if (a.names) {
				return { root: root, rootName: root.split('/').pop(), exists: true, rootFs: root, listed: true, folders: api.pastasUteis({ names: a.names, plain: a.plain }).names.map(function (n) {
					return { name: n, path: root + '/' + n };
				}) };
			}

			var TREE = {
				['DOMINGAO COM HUCK/' + ANO]: ['DANÇA DOS FAMOSOS', 'DOMINGÃO RECORD', 'QUEM QUER SER UM MILIONÁRIO', 'VIDEOSHOW', 'TE VI NA TV', 'ARQUIVO CONFIDENCIAL', 'PATRÕES'],
				['DOMINGAO COM HUCK/' + ANO + '/DANÇA DOS FAMOSOS']: ['ESTREIA', 'FINAL', 'SEMIFINAL'],
				['DOMINGAO COM HUCK/' + ANO + '/DANÇA DOS FAMOSOS/FINAL']: ['2025'],
				'CHEF DE ALTO NIVEL': ['REPESCAGEM'],
				// o output da atração nova dos testes de tela (ui-states.js): as subpastas da lista do output
				'OUT/PROGRAMAS/TESTE NOVO': ['CHAMADAS', 'VINHETAS', '01_PROJETOS'],
				['cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/' + ANO]: ['CHAMADAS', 'DANÇA DOS FAMOSOS', 'VIRADA'],
				['cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/DANÇA DOS FAMOSOS']: ['SEMANA 1', 'SEMANA 2'],
				// a organização nova (PROJETOS/…/{atracao}/{ano}): os quadros de outro ano viram exemplos
				'PROJETOS/PROGRAMAS/DOMINGAO COM HUCK': [String(ANO - 1), String(ANO)],
				['PROJETOS/PROGRAMAS/DOMINGAO COM HUCK/' + (ANO - 1)]: ['DANÇA DOS FAMOSOS', 'QUEM VEM PRA CANTAR', 'THE WALL', 'VOCÊ DECIDE'],
				['PROJETOS/PROGRAMAS/DOMINGAO COM HUCK/' + ANO]: ['THE WALL'],
				// o tipo de caminho fixo (CARNAVAL {ano}): as pastas das atrações que já estão nele (projeto do tipo, nos testes)
				['CARNAVAL/CARNAVAL ' + ANO]: ['APOTEOSE', 'BLOCO DA PRAÇA', 'FOGOS DUTRA', 'GLO NA RUA', 'GLOBELEZA'],
				// o quadro do tipo fixo com pastas dentro (o chip entra e mostra as pastas dele, como digitar à mão)
				['CARNAVAL/CARNAVAL ' + ANO + '/APOTEOSE']: ['ABERTURA', 'DESFILE'],
				// o filme que já tem projeto: as pastas da estrutura (a claquete recolhe e vai para os .aep)
				'_A_/ANNA - O PERIGO TEM NOME (2019)': ['03BOARDS', '05SAIDA', '06EXTERNOS'],
				'_A_/ANNA - O PERIGO TEM NOME': ['03BOARDS', '05SAIDA', '06EXTERNOS']
			};
			var names = [];

			Object.keys(TREE).forEach(function (k) {
				if (root.slice(-k.length - 1) === '/' + k) names = TREE[k];
			});

			return { root: root, rootName: root.split('/').pop(), exists: !mockNova(root), folders: names.map(function (n) {
				return { name: n, path: root + '/' + n };
			}) };
		},

		// os nomes de pasta que entram nas listas (sem as escondidas, de autosave, OLD… e, fora do output, a de projetos)
		pastasUteis: function (a) {
			return { names: (a.names || []).filter(function (n) {
				return !/^\./.test(n) && !/auto[\s._-]*save|^old$/i.test(n) && (a.plain || !/^(0?1[ _]?)?PROJETOS?$/i.test(n));
			}) };
		},

		// antes de montar (macOS): no navegador de teste, nenhum servidor a montar
		servidoresParaMontar: function () {
			return { servidores: [] };
		},

		servidorFora: function () {
			return { ok: true };
		},

		// o registro do .aep aberto, em segundo plano (a barra): no modo de teste, nada a enviar (window.PAD_MOCK_REGISTROS
		// conta os pedidos)
		projectRegistro: function () {
			window.PAD_MOCK_REGISTROS = (window.PAD_MOCK_REGISTROS || 0) + 1;

			return { envio: null };
		},

		// as pastas das letras no formato do computador (o mock devolve como veio)
		projectFilmsParents: function (a) {
			return { paths: (a.parents || []).slice() };
		},

		// a pasta de cada filme já existe? (o mock: ANNA, numa pasta antiga sem ano, e FLORES DE AÇO já têm)
		projectFilmsDone: function (a) {
			var done = (a.items || []).map(function (it) {
				return /^(ANNA|FLORES)/i.test(it.title);
			});

			return { done: done, paths: (a.items || []).map(function (it, i) {
				if (!done[i]) return '';

				return /^ANNA/i.test(it.title) ? it.parent + '/ANNA - O PERIGO TEM NOME' : it.parent + '/FLORES DE ACO (1989)';
			}) };
		},

		projectLookup: function (a) {
			var V = '/Volumes/VFX/imagem/drive_l/Fileserver_3';
			var list = [
				{ name: 'Mais Você', pat: ['MAIS VOCE'], path: '/Volumes/SHARE_EXEMPLO/REDE_EXEMPLO/PROGRAMAS/MAIS VOCE/2021-2026' },
				{ name: 'Chef de Alto Nível', pat: ['CHEF'], path: V + '/PROGRAMAS/CHEF DE ALTO NIVEL/01 PROJETOS', out: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/CHEF DE ALTO NIVEL' },
				// com card novo no Trello (os cards ficam em mockCards)
				{ name: 'Domingão com Huck', pat: ['DOMINGAO'], path: V + '/PROGRAMAS/DOMINGAO COM HUCK/' + ANO, out: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/' + ANO },
				{ name: 'Prêmio Rede Globo', pat: ['PREMIO'], path: V + '/SHOWS/PREMIO REDE GLOBO/' + ANO, out: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/SHOWS/PREMIO REDE GLOBO/' + ANO },
				{ name: 'Vem Aí', pat: ['VEM AI'], path: '/Volumes/VFX/imagem/drive_l/Fileserver_2/PROGRAMAS/VEM AI/' + ANO, out: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/VEM AI/' + ANO },
				{ name: 'Carnaval', pat: ['CARNAVAL'], path: V + '/SHOWS/CARNAVAL/' + ANO, out: '' },
				// a atração de todo fim de ano, com a pasta do ano passado no índice (test-projetista.js, P10)
				{ name: 'Festa Anual', pat: ['FESTA ANUAL'], path: V + '/INSTITUCIONAL/FIM DE ANO/' + (ANO - 1) + '/FESTA ANUAL ' + (ANO - 1), out: '' },
				{ name: 'Chef Especial', pat: ['CHEF QUEM'], path: V + '/PROGRAMAS/CHEF ESPECIAL' },
				{ name: 'Quem Ama Cuida', pat: ['QUEM AMA'], path: V + '/NOVELAS/QUEM AMA CUIDA/01PROJETOS' },
				{ name: 'Tela Quente', pat: ['TELA', 'TELA QUENTE'], path: '/Volumes/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS', film: true },
				{ name: 'Sessão da Tarde', pat: ['S TARDE', 'STARDE'], path: V + '/INSTITUCIONAL/ON AIR 2021/01PROJETOS' },
				// as da janela PROMeiro · produções (scripts/e2e-janela.js): uma sem projeto ainda, outra com o .aep do card
				{ name: 'Show da Noite', pat: ['SHOW DA NOITE'], path: V + '/SHOWS/SHOW DA NOITE/' + ANO, out: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/SHOWS/SHOW DA NOITE' },
				{ name: 'Festa na Praça', pat: ['FESTA NA PRACA'], path: V + '/SHOWS/FESTA NA PRACA/01 PROJETOS' },
				{ name: 'O Mentiroso', pat: ['MENTIROSO'], path: '', out: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/C# ABERTA & INTER/ARTE RJ/FILMES/TITULOS/_M_/O MENTIROSO', isFilm: true, year: '1997' }
			];
			var key = window.PAD_TOKENS_DO_CAMINHO.nomeDoAep; // o nome do .aep, a regra do host
			var words = key(a.claquete).split(' ');
			var out = [];
			var cards = mockCards();
			// o card de uma atração (o mais novo): o tipo fixo (MOOD MENSAL) tira o mês dele
			var cardOf = function (m) {
				var c = cards.filter(function (x) {
					return x.atr && key(x.atr) === key(m.name) && !x.fim;
				})[0];

				return c ? { claq: c.claq, red: c.red || '', ed: c.ed || '', card: c.card, at: c.at, more: 0 } : null;
			};
			// cada palavra digitada é o começo de uma palavra do texto (como O PROJETISTA procura os cards)
			var hits = function (text) {
				var hw = key(text).split(' ');

				return words.filter(Boolean).length && words.filter(Boolean).every(function (w) {
					return hw.some(function (h) {
						return h.indexOf(w) === 0;
					});
				});
			};

			list.forEach(function (m) {
				// a conta do host (regras/busca-da-atracao.js)
				var score = window.PAD_BUSCA_DA_ATRACAO.pelaClaquete(a.claquete, m.pat.concat([m.name]));

				// pela claquete de um card ligado a ela, como no índice de verdade ('summer' não; 'premio 2026 ch' sim)
				if (!score && cards.some(function (c) {
					return c.atr && key(c.atr) === key(m.name) && hits(c.claq);
				})) score = 1;
				if (score) out.push({ name: m.name, path: m.path, out: m.out || '', display: m.path, film: !!m.film, isFilm: !!m.isFilm, tipo: m.isFilm ? 'FILME · ' + m.year : '', score: score, trello: m.isFilm ? null : cardOf(m), patterns: m.pat });
			});
			out.sort(function (x, y) {
				return y.score - x.score;
			});

			return { claquete: key(a.claquete), matches: a.claquete ? out : [], cards: cards };
		},

		projectPlan: function (a) {
			var base = window.PAD_TOKENS_DO_CAMINHO.nomeDoProjeto(a); // o nome do .aep, a regra do host
			var root = a.path;
			var projectsRoot = /PROJETOS?$/i.test(root.replace(/ /g, ''));
			var H = 3600000;
			var now = Date.now();
			// os testes põem a lista da pasta de projetos em window.PAD_MOCK_EXISTING (test-ja-na-pasta.js)
			var existing = window.PAD_MOCK_EXISTING ? window.PAD_MOCK_EXISTING.map(function (f) {
				return Object.assign({ modified: now - H }, f);
			}) : /MAIS VOCE/.test(root) ? [
				{ name: 'MAIS VOCE CREDITOS', modified: now - 2 * H },
				{ name: 'MAIS VOCE TARJAS', ext: 'aet', modified: now - 5 * H },
				{ name: 'MAIS VOCE CONVIDADOS', modified: now - 50 * H },
				{ name: 'MAIS VOCE VINHETA', modified: now - 200 * 24 * H },
				{ name: 'MAIS VOCE CHROMA', modified: now - 26 * H },
				{ name: 'MAIS VOCE SERVICO PASCOA', modified: now - 9 * 24 * H },
				{ name: 'MAIS VOCE APRESENTACAO', modified: now - 40 * 24 * H },
				{ name: 'MAIS VOCE ABERTURA', modified: now - 400 * 24 * H },
				{ name: 'MAIS VOCE RECEITA DE NATAL', sub: 'RECEITAS', modified: now - 60 * H }
			] : /PREMIO REDE GLOBO/.test(root) ? [
				// um .aep por card do prêmio, alguns nas subpastas da pasta de projetos (o card de cada um destaca
				// os dele: o PREMIO 2026 CH JOR ESP G5 tem dois)
				{ name: 'PREMIO 2026 CH PGM REGIONAL G5', modified: now - 2 * H },
				{ name: 'PREMIO 2026 VINHETA', modified: now - 5 * 24 * H },
				{ name: 'PREMIO 2026 CH PGM REGIONAL AFIL', sub: 'AFILIADAS', modified: now - 26 * H },
				{ name: 'PREMIO 2026 CH JOR ESP AFIL', sub: 'AFILIADAS', modified: now - 50 * H },
				{ name: 'PREMIO 2026 CH JOR ESP G5', sub: 'CHAMADAS', modified: now - 74 * H },
				{ name: 'PREMIO 2026 CH JOR ESP G5 V2', sub: 'CHAMADAS', modified: now - 3 * H }
			] : /ANNA - O PERIGO/.test(root) ? [
				{ name: 'ANNA - O PERIGO TEM NOME (2019) CHAMADA', modified: now - 30 * H }
			] : /FLORES DE ACO/.test(root) ? [
				{ name: 'FLORES DE ACO (1989) CHAMADA', modified: now - 4 * 24 * H },
				{ name: 'FLORES DE ACO (1989) SERVICO', sub: 'VERSOES', modified: now - 4 * 24 * H - H }
			] : /FESTA NA PRACA/.test(root) ? [
				// o .aep do card da Produção (a janela PROMeiro abre ele)
				{ name: 'FESTA NA PRACA ABERTURA', modified: now - 4 * H }
			] : /MOOD MENSAL/.test(root) ? [
				// o mood do mês já começado (o card do Trello abre ele)
				{ name: 'JANEIRO NA GLOBO', modified: now - 3 * H }
			] : [];
			return { root: projectsRoot ? root.replace(/\/[^\/]+$/, '') : root, rootName: (projectsRoot ? root.replace(/\/[^\/]+$/, '') : root).split('/').pop(), rootExists: !mockNova(root), projects: projectsRoot ? root : root + '/01 PROJETOS', projectsName: projectsRoot ? root.split('/').pop() : '01 PROJETOS', projectsExists: (projectsRoot || !!window.PAD_MOCK_EXISTING || /MAIS VOCE|MOOD MENSAL|PREMIO REDE GLOBO|ANNA - O PERIGO|FLORES DE ACO/.test(root)) && !mockNova(root), projectsFs: '', listed: true, fileBase: base, fileName: base + '.aep', existing: existing, exists: existing.some(function (f) { return f.name.toUpperCase() === base && f.ext !== 'aet' && !f.sub; }), sigla: 'JMBILLARD', output: a.output || '' };
		},

		projectCreate: function (a) {
			var plan = api.projectPlan(a);

			window.PAD_MOCK_CREATE = a; // o que o painel pediu (os testes conferem: test-output-da-subpasta.js)

			if (plan.exists && !a.mode) throw new Error('#PAD_092 - já existe ' + plan.fileName + '.');

			window.PAD_MOCK_CUR = { oQueE: String(a.what || '').toUpperCase(), designer: 'JMBILLARD', atracao: a.atracao, quadro: a.quadro || '', output: a.output || '' /* sem output: não grava */, root: plan.root, file: plan.projects + '/' + (a.mode === 'increment' ? plan.fileBase + ' 2.aep' : plan.fileName) };

			// o envio ao webhook do projeto, como no host: a atração nova ou escolhida por um card. o card só vai no envio
			// (PAD_MOCK_CUR, o projeto, não o guarda: ADR 0001)
			return { file: window.PAD_MOCK_CUR.file, root: plan.root, envio: mockEnvio('criado', a, plan.root, a.output || '', window.PAD_MOCK_CUR.file) };
		},

		// o plano B do envio (o curl do host): o n8n de mentira. window.PAD_MOCK_N8N(url, corpo) → { status, texto } (os
		// testes põem o deles: guardam o que chegou e respondem, ou caem); sem ele, um n8n que cadastra a atração nova,
		// liga o card a ela e põe o designer no card
		projectWebhook: async function (a) {
			var url = mockLer('webhookDoProjeto').url;
			var corpo = a && a.envio ? a.envio.corpo : null;
			var itens = [];

			await wait(delay);
			if (!url || api.searchInfo().local || !corpo) return { status: 0, texto: '' };
			if (window.PAD_MOCK_N8N) return window.PAD_MOCK_N8N(url, corpo);

			if (corpo.atracao.nova) itens.push({ codigo: 'atracaoCadastrada', texto: corpo.atracao.nome + ' cadastrada no banco das atrações' });
			if (corpo.card && corpo.atracao.nova) itens.push({ codigo: 'cardLigado', texto: 'card ligado à atração' });
			if (corpo.card) itens.push({ codigo: 'designerEntrouNoCard', texto: 'você entrou no card' });

			return { status: 200, texto: JSON.stringify({ itens: itens }) };
		},

		// Salvar do editor: o .aep vai para a pasta de projetos da estrutura, com o nome da atração + o que é
		projectSave: function (a) {
			window.PAD_MOCK_SAVE = a; // o que o painel pediu (os testes conferem: test-output-da-subpasta.js)

			// como o host: outro projeto aberto depois que a janela leu os dados
			if (a.aberto && a.aberto !== mockAberto(window.PAD_MOCK_CUR)) throw new Error('#PAD_160 - projeto: outro projeto foi aberto no After depois que esta janela leu os dados, e nada foi mexido nele. confira os dados e salve de novo.');

			var base = window.PAD_TOKENS_DO_CAMINHO.nomeDoProjeto(a);

			if (!base) throw new Error('#PAD_090 - escolha a atração.');
			if (a.fileBase) base = a.fileBase;

			var old = (window.PAD_MOCK_CUR && window.PAD_MOCK_CUR.file) || window.PAD_MOCK_SAVED || (mode === 'outside' ? '/Users/jmbillard/Desktop/teste.aep' : '');
			var root = String(a.root || '').replace(/\/01 ?PROJETOS$/i, '');
			var file = root + '/01 PROJETOS/' + base + '.aep';

			window.PAD_MOCK_CUR = { oQueE: String(a.what || '').toUpperCase(), designer: String(a.designer || 'JMBILLARD').toUpperCase(), atracao: a.atracao, quadro: a.quadro || '', root: root, output: a.output || '', file: file };
			window.PAD_MOCK_SAVED = null;

			var cur = api.projectCurrent();

			if (old && old !== file) cur.moved = old;
			// o Alterar ligando o projeto a um card: o envio do designer no card, como no host (o card não vai no projeto)
			cur.envio = a.card ? mockEnvio('alterado', { atracao: cur.atracao, quadro: cur.quadro, tipo: a.tipo, card: a.card }, cur.root, cur.output, cur.file) : null;

			return cur;
		},

		// ?mock=unsaved: projeto ainda não salvo
		// a janela do coletar: as mídias do projeto (as imagens da documentação servem de miniatura)
		coletarList: function () {
			var D = location.pathname.replace(/\/extension\/client\/[^\/]*$/, '') + '/docs/images/';
			var R = '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/02 ARQUIVOS';

			// ?mock=muitos: 28 arquivos em cada situação (a fileira do filtro com números de dois dígitos)
			if (mode === 'muitos') {
				var many = [];

				['missing', 'local', 'net', 'ok'].forEach(function (st, k) {
					for (var i = 0; i < 28; i++) many.push({ id: 100 + k * 28 + i, name: st + '_' + i + '.png', file: '/Volumes/VFX/ANTIGO/' + st + '_' + i + '.png', kind: 'imagens', state: st, layers: 1 });
				});

				return { project: 'DOMINGAO COM HUCK SERVICO.aep', root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO, dests: { imagens: '02_ARQUIVOS/IMAGENS' }, items: many };
			}

			return {
				project: 'DOMINGAO COM HUCK SERVICO.aep',
				root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO,
				dests: { videos: '02_ARQUIVOS/VÍDEOS', sequencias: '02_ARQUIVOS/IMAGENS', imagens: '02_ARQUIVOS/IMAGENS', audio: '02_ARQUIVOS/AUDIOS', dados: '02_ARQUIVOS/DADOS' },
				items: [
					{ id: 11, name: 'logo_convidado.png', file: D + 'ae-estrutura-projeto.png', kind: 'imagens', state: 'local', layers: 2 },
					{ id: 12, name: 'trilha_abertura.wav', file: '/Users/jmbillard/Desktop/trilha_abertura.wav', kind: 'audio', state: 'local', layers: 1 },
					{ id: 13, name: 'fundo_estudio.mov', file: '/Volumes/EDIT_IN_PLACE/PROMO/BRUTOS/fundo_estudio.mov', kind: 'videos', state: 'net', layers: 3 },
					{ id: 14, name: 'textura_[0000-0120].png', file: D + 'ae-menu-output-module.png', kind: 'sequencias', state: 'net', layers: 1 },
					{ id: 15, name: 'arte_antiga.psd', file: window.PAD_MOCK_RELIGADOS ? R + '/IMAGENS/arte_antiga.psd' : '/Volumes/VFX/ANTIGO/02 ARQUIVOS/arte_antiga.psd', kind: 'imagens', state: window.PAD_MOCK_RELIGADOS ? 'ok' : 'missing', layers: 1 },
					{ id: 18, name: 'vinheta_2019.mov', file: '/Volumes/VFX/ANTIGO/vinheta_2019.mov', kind: 'videos', state: 'missing', layers: 1 },
					{ id: 16, name: 'placar.csv', file: R + '/DADOS/placar.csv', kind: 'dados', state: 'ok', layers: 1 },
					{ id: 17, name: 'barra.webp', file: D + 'barra-vertical.webp', kind: 'imagens', state: 'ok', layers: 0 }
				]
			};
		},

		// ?mock=nosetup: a primeira vez (sem a configuração da equipe): a barra abre o tour
		setupStatus: function () {
			return { needed: mode === 'nosetup' && !window.PAD_MOCK_SETUP, expected: '//servidor/padeiro/O_PADEIRO_GLOBAL_config.json', sigla: 'JMBILLARD' };
		},

		setupUseConfig: async function (a) {
			await new Promise(function (r) {
				setTimeout(r, 700);
			});

			if (!/O_PADEIRO(_GLOBAL)?_config\.json$/.test(a.path)) throw new Error('#PAD_101 - primeira vez: escolha o O_PADEIRO_GLOBAL_config.json (a configuração da equipe).');

			window.PAD_MOCK_SETUP = true;

			return { productions: 6, links: 8, drives: ['L', 'K', 'T', 'V', 'Y', 'P'], folder: '/Volumes/VFX/imagem/O PADEIRO' };
		},

		setupCreateConfig: function () {
			window.PAD_MOCK_SETUP = true;

			return { productions: 0, links: 0, drives: [], folder: '/Volumes/VFX/imagem/O PADEIRO', existed: false };
		},

		setupLocal: function () {
			window.PAD_MOCK_SETUP = true;

			return { local: true };
		},

		aeVersion: function () {
			return { major: 25, version: '25.2x45' };
		},

		importAep: function (a) {
			return { name: a.name };
		},

		importAaf: function (a) {
			var clipes = 0;
			var embutidas = a.aaf.midias.filter(function (m) { return m.embutida; }).length;

			a.aaf.comps.forEach(function (c) {
				c.video.concat(c.audio).forEach(function (faixa) { clipes += faixa.length; });
			});

			return { name: a.name, comps: a.aaf.comps.length, clipes: clipes, faltam: a.aaf.midias.length - embutidas, recusadas: 0, embutidas: embutidas, semMidia: 0, cortados: 0, cortadas: 0, meiaTaxa: 0 };
		},

		// O VERSIONADOR: ?mock=unsaved simula um projeto nunca salvo
		versionInfo: function () {
			if (mode === 'unsaved') return { major: 25, version: '25.2x45', path: '', name: '', folder: '', dirty: true };

			return { major: 25, version: '25.2x45', path: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/01 PROJETOS/DOMINGAO COM HUCK SERVICO.aep', name: 'DOMINGAO COM HUCK SERVICO.aep', folder: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/01 PROJETOS', dirty: false };
		},

		versionSave: function () {
			return { path: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/01 PROJETOS/DOMINGAO COM HUCK SERVICO.aep' };
		},

		coletarReveal: function () {
			return true;
		},

		// resolver faltando: acha o arte_antiga.psd no VFX-1 (?mock=fail: não acha)
		// a migração da pasta (O CATADOR): a pasta bagunçada de exemplo; depois de migrar, nada para mover e o
		// registro para desfazer
		// com todos os projetos (a: { all }): o que só os outros projetos usam sai dos externos
		migratePlan: async function (a) {
			var all = !!(a && a.all);

			// PAD_MOCK_SLOW (ms): a rede lenta de mentira, para ver as esperas da janela
			if (window.PAD_MOCK_SLOW) {
				await new Promise(function (r) {
					setTimeout(r, window.PAD_MOCK_SLOW);
				});
			}
			// a pasta grande de exemplo (um banco de stock): fica como está, a não ser que mandem mover
			var moveStock = !!(a && a.move && a.move.indexOf('03 EXTERNOS/STOCK') >= 0);
			var dests = [['01_PROJETOS', 0, 'projeto'], ['02_ARQUIVOS', 0, ''], ['02_ARQUIVOS/AUDIOS', 1, 'audio'], ['02_ARQUIVOS/DADOS', 1, 'dados'], ['02_ARQUIVOS/FONTS', 1, 'fontes'], ['02_ARQUIVOS/IMAGENS', 1, 'imagens'], ['02_ARQUIVOS/VÍDEOS', 1, 'videos'], ['03_SAIDA', 0, 'saidas'], ['03_SAIDA/PREVIEWS', 1, ''], ['04_REFS', 0, ''], ['05_EXTERNOS', 0, 'externos']];
			var links = window.PAD_MOCK_MIGRATED ? [] : [['01 PROJETOS', '01_PROJETOS', 'projeto', 3], ['02 ARQUIVOS', '02_ARQUIVOS/IMAGENS', 'imagens', 8], ['02 ARQUIVOS', '02_ARQUIVOS/IMAGENS', 'sequencias', 240], ['02 ARQUIVOS', '02_ARQUIVOS/VÍDEOS', 'videos', 5], ['02 ARQUIVOS', '02_ARQUIVOS/DADOS', 'dados', 2], ['02 ARQUIVOS', '05_EXTERNOS', 'externos', all ? 2 : 6], ['02 ARQUIVOS', '02_ARQUIVOS/VÍDEOS', 'videos', all ? 4 : 0], ['02_ARQUIVOS', '02_ARQUIVOS/IMAGENS', 'imagens', 6], ['02_ARQUIVOS', '02_ARQUIVOS/AUDIOS', 'audio', 3], ['02_ARQUIVOS', '02_ARQUIVOS/FONTS', 'fontes', 4], ['03 EXTERNOS', '02_ARQUIVOS/VÍDEOS', 'videos', 2], ['03 EXTERNOS', '05_EXTERNOS', 'externos', all ? 24 : 36], ['03 EXTERNOS', '02_ARQUIVOS/IMAGENS', 'imagens', all ? 12 : 0], ['03 SAIDA', '03_SAIDA', 'saidas', 19], ['04 SAIDA', '03_SAIDA', 'saidas', 12], ['03 EXTERNOS', '05_EXTERNOS', 'externos', moveStock ? 728 : 0], ['', '05_EXTERNOS', 'externos', 16], ['..', '02_ARQUIVOS/VÍDEOS', 'videos', 2]];
			var sources = {};
			var count = {};
			var total = 0;

			// as faixas do mesmo caminho e tipo somam (o exemplo de todos os projetos acrescenta a algumas)
			links = links.filter(function (l) {
				return l[3] > 0;
			}).reduce(function (list, l) {
				var same = list.filter(function (o) {
					return o[0] === l[0] && o[1] === l[1] && o[2] === l[2];
				})[0];

				if (same) same[3] += l[3];
				else list.push(l.slice());

				return list;
			}, []);

			links.forEach(function (l) {
				sources[l[0]] = (sources[l[0]] || 0) + l[3];
				count[l[1]] = (count[l[1]] || 0) + l[3];
				total += l[3];
			});

			return {
				blocked: mode === 'blocked' ? 'o .aep está salvo direto numa pasta do sistema (Área de Trabalho, Documentos, Downloads…), e a migração arruma a pasta inteira onde ele está. leve o projeto para a pasta dele (gaveta Projeto, botão Projetos) e use o Coletar: ele copia para lá os arquivos usados, estejam onde estiverem' : '', loose: mode === 'loose', interrupted: mode === 'interrupted' && !window.PAD_MOCK_MIGRATED && !window.PAD_MOCK_UNDONE, interruptedCount: 120,
				root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/INTERPOL', name: 'INTERPOL', total: total, stay: window.PAD_MOCK_MIGRATED ? 362 : 4, conflicts: window.PAD_MOCK_MIGRATED ? 0 : 2, others: window.PAD_MOCK_MIGRATED ? 0 : 2, outside: window.PAD_MOCK_MIGRATED ? 0 : 2, partial: false, all: all, undo: !!window.PAD_MOCK_MIGRATED || (mode === 'interrupted' && !window.PAD_MOCK_UNDONE), kept: window.PAD_MOCK_MIGRATED || moveStock ? 0 : 728, bulk: window.PAD_MOCK_MIGRATED ? [] : [{ path: '03 EXTERNOS/STOCK', count: 728, deep: !moveStock, keep: !moveStock }],
				sources: Object.keys(sources).sort(function (a, b) {
					if (a === '..' || b === '..') return a === '..' ? 1 : -1;

					return a === '' ? 1 : b === '' ? -1 : a.localeCompare(b);
				}).map(function (k) {
					return { name: k, count: sources[k] };
				}),
				dests: dests.map(function (d) {
					return { path: d[0], depth: d[1], type: d[2], count: count[d[0]] || 0, extra: false };
				}),
				links: links.map(function (l) {
					return { from: l[0], to: l[1], type: l[2], count: l[3], names: (l[2] === 'externos' ? ['moodboard.pdf', 'print_site.png', 'referencia_01.jpg', 'roteiro_v2.docx', 'briefing.pdf', 'paleta.ase', 'storyboard.pdf', 'print_02.png', 'print_03.png', 'email_cliente.pdf', 'ref_tipografia.jpg', 'ref_cor.jpg', 'ideias.txt', 'logo_antigo.ai', 'teste_export.mov', 'outro.png'] : ['arquivo_01.' + (l[2] === 'videos' ? 'mxf' : l[2] === 'audio' ? 'wav' : 'png'), 'arquivo_02.' + (l[2] === 'videos' ? 'mxf' : l[2] === 'audio' ? 'wav' : 'png')]).slice(0, Math.min(15, l[3])) };
				})
			};
		},

		// a leitura dos outros projetos (um por vez) e, depois de mover, o religar de cada um
		// ?mock=interrupted: uma migração que parou no meio (o diário na pasta)
		migrateState: function () {
			return { interrupted: mode === 'interrupted' && !window.PAD_MOCK_UNDONE, undo: (mode === 'interrupted' && !window.PAD_MOCK_UNDONE) || !!window.PAD_MOCK_MIGRATED };
		},

		migrateReadBegin: function () {
			window.PAD_MOCK_READ_AT = 0;

			return { total: 2 };
		},

		migrateReadStep: async function () {
			await new Promise(function (r) {
				setTimeout(r, 500);
			});

			return { done: ++window.PAD_MOCK_READ_AT, total: 2, failed: 0 };
		},

		migrateReadEnd: function () {
			return { failed: [] };
		},

		migrateOthersStep: async function () {
			await new Promise(function (r) {
				setTimeout(r, 500);
			});
			window.PAD_MOCK_OTHERS_AT = (window.PAD_MOCK_OTHERS_AT || 0) + 1;

			return { done: window.PAD_MOCK_OTHERS_AT, total: 2, failed: 0 };
		},

		migrateOthersEnd: function () {
			window.PAD_MOCK_OTHERS_AT = 0;
			window.PAD_MOCK_MIGRATED = true;

			return { projects: 2, failed: [], folders: 6 };
		},

		migrateBegin: function (a) {
			window.PAD_MOCK_MIG_AT = 0;
			window.PAD_MOCK_ALL = !!(a && a.all);

			return { total: 362 };
		},

		migrateStep: async function () {
			await new Promise(function (r) {
				setTimeout(r, window.PAD_MOCK_SLOW || 90);
			});
			window.PAD_MOCK_MIG_AT = Math.min(362, window.PAD_MOCK_MIG_AT + 60);

			return { done: window.PAD_MOCK_MIG_AT, total: 362, failed: 0 };
		},

		migrateEnd: function (a, notes) {
			// ?mock=semregistro: a migração feita, sem conseguir gravar o registro para desfazer
			if (mode === 'semregistro') notes.push('#PAD_162 - migrar: a pasta foi migrada, mas o registro para desfazer (_migracao_padeiro.json) não pôde ser gravado. não apague o _migracao_padeiro.andamento da pasta do projeto: agora só dá para desfazer por ele.');

			var all = !!window.PAD_MOCK_ALL;

			if (!all) window.PAD_MOCK_MIGRATED = true;

			return { moved: 361, failed: [], religados: 23, naoReligados: [], folders: all ? 0 : 6, queue: 2, others: all ? 2 : 0, project: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/INTERPOL/01_PROJETOS/INTERPOL_ABERTURA.aep' };
		},

		migrateUndo: async function () {
			await new Promise(function (r) {
				setTimeout(r, 600);
			});
			window.PAD_MOCK_MIGRATED = false;
			window.PAD_MOCK_UNDONE = true; // a interrompida (?mock=interrupted) também fica desfeita

			return { restored: 361, failed: [], religados: 23, naoReligados: [], mantidos: [], newer: mode === 'newer' ? ['INTERPOL VINHETA.aep'] : [] };
		},

		// a busca dos faltando: acha um (com outro de mesmo nome) e não acha o outro; ?mock=fail: nenhum
		coletarReligarFind: async function () {
			await new Promise(function (r) {
				setTimeout(r, 1200);
			});

			var still = [{ id: 18, name: 'vinheta_2019.mov' }];

			if (mode === 'fail' || window.PAD_MOCK_RELIGADOS) return { busca: 1, found: [], still: window.PAD_MOCK_RELIGADOS ? still : still.concat([{ id: 15, name: 'arte_antiga.psd' }]), partial: false };

			return { busca: 1, found: [{ id: 15, name: 'arte_antiga.psd', from: '/Volumes/VFX/ANTIGO/02 ARQUIVOS/arte_antiga.psd', to: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/02 ARQUIVOS/IMAGENS/arte_antiga.psd', how: 'busca', more: 1 }], still: still, partial: false };
		},

		coletarReligar: async function () {
			await new Promise(function (r) {
				setTimeout(r, 1400);
			});

			if (mode === 'fail') return { religados: 0, still: ['arte_antiga.psd'] };

			window.PAD_MOCK_RELIGADOS = true;

			return { religados: 1, still: [] };
		},

		// o coletar da barra, em partes (O CATADOR conta um a um)
		coletarBegin: function (a) {
			if (mode === 'unsaved' && !(a && a.path)) throw new Error('#PAD_095 - salve o projeto antes de coletar (os arquivos vão para a pasta dele), ou use o clique direito para escolher a pasta.');

			return { coleta: 1, target: '/Volumes/VFX/PROGRAMAS/DOMINGAO COM HUCK/' + ANO, ids: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22], missing: [] };
		},

		coletarStep: async function (a) {
			await new Promise(function (r) {
				setTimeout(r, 350);
			});

			return { files: a.ids.length, sequences: 0, frames: 0, skipped: [], missing: [], resta: [] };
		},

		coletarEnd: async function (a) {
			await new Promise(function (r) {
				setTimeout(r, 500);
			});

			return { folder: a.target, files: a.files, sequences: 0, frames: 0, fonts: true, saved: true, warnings: mode === 'fail' ? MOCK_COLETAR_WARNINGS : [] };
		},

		coletarProject: function (a) {
			if (mode === 'unsaved' && !a.path) throw new Error('#PAD_095 - salve o projeto antes de coletar (os arquivos vão para a pasta dele), ou use o clique direito para escolher a pasta.');

			return { folder: a.path || '/Volumes/cdesign/PROMO/JORNAIS/em ponto/EMP123456 historia ao vivo', files: 14, sequences: 2, frames: 480, fonts: true, saved: true, warnings: mode === 'fail' ? MOCK_COLETAR_WARNINGS : [] };
		},

		projectOpenFolder: function () {
			return { path: '/Volumes/cdesign' };
		},

		// os .aep existem aqui? (o mock: todos, menos o RETROSPECTIVA 2, os de PAD_MOCK_AEPS_SUMIDOS e os de um volume que não está montado)
		// window.PAD_MOCK_AEPS_PEDIDOS (uma lista): o mock guarda nela cada .aep que o painel pediu para conferir
		projectAepsExistem: function (a) {
			var paths = a.paths || [];

			if (window.PAD_MOCK_AEPS_PEDIDOS) window.PAD_MOCK_AEPS_PEDIDOS.push.apply(window.PAD_MOCK_AEPS_PEDIDOS, paths);
			var sumidos = window.PAD_MOCK_AEPS_SUMIDOS || [];
			var existem = paths.map(function (p) {
				return sumidos.indexOf(p) < 0 && !/RETROSPECTIVA 2\.aep$/.test(p) && !/^\/Volumes\/(?!VFX\/)/.test(p);
			});

			// a pasta-mãe lê, menos a de um volume que não está montado aqui
			var pastas = paths.map(function (p) {
				return !/^\/Volumes\/(?!VFX\/)/.test(p);
			});

			return { fs: paths.slice(), existem: a.list === false ? null : existem, pastas: a.list === false ? null : pastas };
		},

		// o .aep aberto pelo JÁ NA PASTA: de um card, o envio do designer no card, como no host (o .aep do teste não tem
		// os dados do padeiro: vale a atração que a janela escolheu)
		projectOpenFile: function (a) {
			window.PAD_MOCK_OPENED_FILE = a.path;

			return { file: a.path, opened: true, envio: mockEnvio('aberto', a, a.pasta || '', '', a.path) };
		},

		// O ARQUIVISTA: uma pasta de exemplo (o prefixo vem do próprio nome; dois que dariam o mesmo nome)
		// A FORMINHA (?mock=nolayers: comp aberta sem layer de texto selecionado; ?mock=namelayer: com o layer de nome)
		duplicarRead: function () {
			var layers = mode === 'nolayers' ? [] : [{ index: 2, name: 'nome', text: 'ANA MARIA' }, { index: 3, name: 'info', text: 'APRESENTADORA' }];

			if (mode === 'onelayer') layers = layers.slice(0, 1); // ?mock=onelayer: um layer só

			return {
				comp: 'RDP - ANA MARIA',
				id: 42,
				layers: layers,
				parts: layers.length ? [{ text: 'RDP - ' }, { text: 'ANA MARIA', layer: 0 }] : [{ text: 'RDP - ANA MARIA' }],
				nameLayer: mode === 'namelayer',
				separator: ' - '
			};
		},

		duplicarPlan: function (a) {
			var taken = {};
			var existing = ['RDP - ANA MARIA', 'RDP - XUXA'].concat(window.PAD_MOCK_DUPLICAR || []);

			existing.forEach(function (n) {
				taken[n.toUpperCase()] = 1;
			});

			return {
				existing: Object.keys(taken),
				names: (a.versions || []).map(function (lines) {
					if (mode === 'namelayer') return { name: '', taken: false };

					var name = 'RDP - ' + String(lines.filter(Boolean)[0] || '').replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
					var was = !!taken[name.toUpperCase()];
					var free = name;
					var n = 2;

					// o primeiro nome livre, como o padUniqueName do host (com X_2 na comp, sai X_3)
					while (taken[free.toUpperCase()]) free = name + '_' + n++;
					taken[free.toUpperCase()] = 1;

					return { name: free, taken: was };
				})
			};
		},

		// window.PAD_MOCK_DUPLICAR_ERROS: { 'JOÃO': 'o erro' } a versão com essa primeira linha não é criada;
		// PAD_MOCK_DUPLICAR_LAYER: { 'JOÃO': { name, error } } é criada, mas um layer não recebe o texto
		duplicar: function (a) {
			var first = (a.versions[0] || [])[0];
			var erro = (window.PAD_MOCK_DUPLICAR_ERROS || {})[first];
			var layer = (window.PAD_MOCK_DUPLICAR_LAYER || {})[first];

			if (erro) throw new Error(erro);

			var plan = this.duplicarPlan(a);
			var names = (a.versions || []).map(function (lines, i) {
				return a.names[i] || plan.names[i].name || 'RDP - ' + lines.join(' ').toUpperCase();
			});

			window.PAD_MOCK_DUPLICAR = (window.PAD_MOCK_DUPLICAR || []).concat(names);

			// o lote (o clique em Duplicar), para o duplicarDesfazer
			if (!window.PAD_MOCK_LOTE || window.PAD_MOCK_LOTE.id !== a.lote) window.PAD_MOCK_LOTE = { id: a.lote, names: [], ids: {} };
			window.PAD_MOCK_LOTE.names = window.PAD_MOCK_LOTE.names.concat(names);

			return { count: names.length, names: names, ids: names.map(function (n, i) {
				return (window.PAD_MOCK_LOTE.ids[n] = 100 + window.PAD_MOCK_DUPLICAR.length + i);
			}), errors: layer ? [layer] : [] };
		},

		// PAD_MOCK_OUTRO_PROJETO: outro projeto aberto; PAD_MOCK_DUPLICAR_SAIRAM: o designer já tinha apagado todas;
		// PAD_MOCK_DUPLICAR_FICAM: { 'RDP - JOAO': 'o erro' } a que não sai
		duplicarDesfazer: function (a) {
			var lote = window.PAD_MOCK_LOTE;

			if (!lote || lote.id !== a.lote) throw new Error('#PAD_175 - a forminha: este lote não dá mais para desfazer por aqui. use o ' + PAD_UTIL.undoKey + ' do After, uma versão por vez.');
			if (window.PAD_MOCK_OUTRO_PROJETO) throw new Error('#PAD_160 - a forminha: outro projeto foi aberto no meio, e nada foi mexido nele. abra o SERVICO_JOAO.aep e clique em Desfazer de novo.');

			var n = window.PAD_MOCK_DUPLICAR_SAIRAM ? 0 : lote.names.length;
			var ficam = window.PAD_MOCK_DUPLICAR_FICAM || {};
			var falhas = lote.names.filter(function (name) {
				return ficam[name];
			});

			window.PAD_MOCK_DUPLICAR = window.PAD_MOCK_DUPLICAR.filter(function (name) {
				return ficam[name] || lote.names.indexOf(name) < 0;
			});
			lote.names = falhas;

			return { desfeitas: n - falhas.length, falhas: falhas.map(function (name) {
				return { id: lote.ids[name], name: name, error: ficam[name] };
			}) };
		},

		duplicarOpen: function () {
			return true;
		},

		filesStart: function () {
			return { undo: window.PAD_MOCK_FILES_UNDO || null };
		},

		// o arquivista: a sugestão pela regra do renomear (regras/regra-do-renomear.js, suggest: a mesma do host) com a
		// regra guardada; o formato só pelo nome do item, nunca pela pasta onde ele está
		filesList: function (a) {
			var rule = mockLer('regraDoRenomear');
			var list = (window.PAD_MOCK_FILES || (window.PAD_MOCK_FILES = [
				{ dir: '', name: 'antigos', ext: '', kind: 'folder' },
				{ dir: '', name: 'Sequência fundo', ext: '', kind: 'folder' },
				{ dir: '', name: '_CRT_HOJE', ext: 'mov', kind: 'file' },
				{ dir: '', name: '_crt_amanhã', ext: 'mov', kind: 'file' },
				{ dir: '', name: 'CRT - AMANHA', ext: 'mov', kind: 'file' },
				{ dir: '', name: '_RDP_convidado João Gomes', ext: 'mov', kind: 'file' },
				{ dir: '', name: 'rodapé_anitta (final)', ext: 'mov', kind: 'file' },
				{ dir: '', name: 'LETT - VEM AI', ext: 'mov', kind: 'file' },
				{ dir: '', name: 'tarja_patrocínio  v2', ext: 'png', kind: 'file', use: true },
				{ dir: '', name: 'fundo palco', ext: 'png', kind: 'file', use: true },
				{ dir: '', name: 'ref_palco', ext: 'jpg', kind: 'file' },
				{ dir: '', name: 'logo_globo_branco', ext: 'png', kind: 'file' },
				{ dir: 'Sequência fundo', name: 'textura_ouro', ext: 'png', kind: 'seq', sep: '_', pad: 4, frames: '_[0001-0120]', count: 120, use: true },
				{ dir: 'antigos', name: '_CRT_ONTEM', ext: 'mov', kind: 'file' },
				{ dir: 'antigos', name: 'passagem glitter', ext: 'mov', kind: 'file' }
			]));
			// a pasta com um arquivo usado dentro (em qualquer nível) fica em uso, como no host
			var inside = function (folder) {
				var at = (folder.dir ? folder.dir + '/' : '') + folder.name;

				return list.some(function (x) {
					return x.use && (x.dir === at || x.dir.indexOf(at + '/') === 0);
				});
			};

			list = list.filter(function (it) {
				return a.sub || !it.dir;
			}).map(function (it) {
				if (it.kind === 'folder') it = Object.assign({}, it, { use: inside(it) });

				var s = window.PAD_REGRA_DO_RENOMEAR.suggest(rule, it.name);

				return Object.assign({ use: false }, it, { plain: s.plain, prefixed: s.prefixed });
			});

			return { path: a.path, name: String(a.path).split('/').pop(), items: list, truncated: false, undo: window.PAD_MOCK_FILES_UNDO || null };
		},

		// o registro do desfazer: as trocas de nome (ops), na ordem em que foram feitas. a pasta renomeada leva os de
		// dentro (o dir deles muda junto)
		filesRename: function (a) {
			var used = 0;
			var ops = [];
			var feitos = [];
			var rename = function (it, from, to) {
				if (it.kind === 'folder') mockFilesMoveDir(mockFilesJoin(it.dir, from), mockFilesJoin(it.dir, to));
				it.name = to;
			};

			a.items.forEach(function (r) {
				window.PAD_MOCK_FILES.forEach(function (it) {
					if (it.dir === r.dir && it.name === r.name && it.ext === r.ext) {
						if (it.use) used++;
						rename(it, r.name, r.to);
						ops.push({ dir: r.dir, ext: r.ext, kind: it.kind, from: r.name, to: r.to, use: !!it.use });
						feitos.push(r.id);
					}
				});
			});
			var prev = window.PAD_MOCK_FILES_UNDO;

			if (prev && !a.append && !(a.vez && prev.vez === a.vez)) prev = null;

			window.PAD_MOCK_FILES_UNDO = { count: ops.length + (prev ? prev.count : 0), folder: a.path, when: Date.now(), vez: a.vez, ops: (prev ? prev.ops : []).concat(ops) };

			return { count: ops.length, feitos: feitos, religados: a.religar === false ? 0 : used, errors: [], ops: ops, undo: window.PAD_MOCK_FILES_UNDO, warnings: window.PAD_MOCK_FILES_SEM_REGISTRO ? ['#PAD_172 - arquivos: o registro para desfazer não pôde ser gravado: esta renomeação não volta pelo botão de desfazer.'] : [], registrado: !window.PAD_MOCK_FILES_SEM_REGISTRO };
		},

		// o religar no fim dos lotes (um passo do Ctrl+Z): conta os usados no projeto
		filesReligar: function (a) {
			return { religados: (a.ops || []).filter(function (op) {
				return op.use;
			}).length };
		},

		// PAD_MOCK_FILES_UNDO_FAIL = n: os n primeiros itens a voltar não voltam (travados) e ficam no registro
		filesUndo: function () {
			var u = window.PAD_MOCK_FILES_UNDO;
			var fail = window.PAD_MOCK_FILES_UNDO_FAIL || 0;
			var left = [];
			var errors = [];
			var back = 0;

			if (!u) throw new Error('#PAD_114 - não há renomeação para desfazer.');
			window.PAD_MOCK_FILES_UNDO_FAIL = 0;

			u.ops.slice().reverse().forEach(function (op) {
				// a pasta de agora: as pastas renomeadas depois deste item que não voltaram (left) ainda têm o nome novo
				var dir = left.reduce(function (d, o) {
					var from = mockFilesJoin(o.dir, o.from);

					if (o.kind !== 'folder' || (d !== from && d.indexOf(from + '/') !== 0)) return d;

					return mockFilesJoin(o.dir, o.to) + d.slice(from.length);
				}, op.dir);
				var it = window.PAD_MOCK_FILES.filter(function (x) {
					return x.dir === dir && x.name === op.to && x.ext === op.ext;
				})[0];

				if (!it || fail-- > 0) {
					errors.push({ name: op.to + (op.ext ? '.' + op.ext : ''), error: it ? 'não foi possível renomear (em uso ou sem permissão)' : 'não está mais na pasta' });
					left.unshift(op);

					return;
				}
				if (it.kind === 'folder') mockFilesMoveDir(mockFilesJoin(dir, op.to), mockFilesJoin(dir, op.from));
				it.name = op.from;
				back++;
			});

			window.PAD_MOCK_FILES_UNDO = left.length ? { count: left.length, folder: u.folder, when: u.when, ops: left } : null;

			return { count: back, missing: errors.length, religados: 0, errors: errors, folder: u.folder, undo: window.PAD_MOCK_FILES_UNDO };
		},

		// as pastas que existem no modo de teste: as de cima dos tipos de projeto (ui-states.js) e a de exemplo; os testes
		// põem outras em window.PAD_MOCK_PASTAS. a conta é a mesma do host (regras/pasta-mais-proxima.js)
		pastaMaisProxima: function (a) {
			var pastas = window.PAD_MOCK_PASTAS || ['/', '/Volumes', '/Volumes/VFX', '/Volumes/VFX/PROGRAMAS', '/Volumes/OUT', '/Volumes/OUT/PROGRAMAS', '/Volumes/EXEMPLO'];

			return { path: window.PAD_PASTA_MAIS_PROXIMA.achar(a.path, function (p) {
				return pastas.indexOf(p) >= 0;
			}) };
		},

		// a pasta do PROMeiro como o Mac de teste a vê, como o host: a letra pelo mapa de drives, o caminho de rede no
		// /Volumes; a letra fora do mapa não converte ('')
		localPath: function (a) {
			var p = String(a.path || '').trim().replace(/\\/g, '/');
			var letter = /^([A-Za-z]):(\/.*)?$/.exec(p);

			if (letter) {
				var drive = (mockLer('mapaDeDrives').drives || []).filter(function (d) {
					return String(d.letter).toUpperCase() === letter[1].toUpperCase();
				})[0];

				if (!drive) return { path: '' };
				p = drive.path + (letter[2] || '');
			}

			var net = /^\/\/[^\/]+\/(.+)$/.exec(p);

			if (net) p = '/Volumes/' + net[1];

			return { path: /^\//.test(p) ? p.replace(/\/+$/, '') : '' };
		},

		openFolder: function (a) {
			(window.PAD_MOCK_OPENED = window.PAD_MOCK_OPENED || []).push(a.path);

			return true;
		}
	};

	/* ---------------------------------------------------------------
	   a fronteira do painel trocada: o call da ponte (PAD_BRIDGE) vai ao host de mentira (api, acima) e a rede e o
	   disco do Node (PAD_NODE) vão aos de mentira (abaixo). o resto do painel não sabe que está no teste
	   --------------------------------------------------------------- */

	// os endereços de mentira dos webhooks (searchInfo)
	var MOCK_URL = {
		filmes: 'https://n8n.exemplo.com/webhook/filmes',
		recentes: 'https://n8n.exemplo.com/webhook/projetos-recentes',
		sumiu: 'https://n8n.exemplo.com/webhook/projetos-recentes-sumiu'
	};

	// os filmes recentes (o webhook dos filmes): ?mock=nofilms, nenhum. o ENCANTO tem card no Trello (o 'trello' é
	// o link do mesmo card do mockCards: o card de filme leva a ele)
	function mockFilmes() {
		if (/mock=nofilms/.test(location.search)) return { filmes: [] };

		var day = function (n) {
			return new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
		};

		return { filmes: [
			{ titulo: 'Encanto', ano: 2021, exibicao: day(5), sessao: 'Tela Quente', poster: '', trello: MOCK_FILM_LINK },
			{ titulo: 'Flores de Aço', ano: 1989, exibicao: day(6), sessao: 'Sessão da Tarde', poster: '' },
			{ titulo: 'Não! Não Olhe!', ano: 2022, exibicao: '2026-12-05', sessao: 'Corujão', poster: '' },
			{ titulo: 'O Repórter da Meia-Noite', ano: 2023, exibicao: '2026-12-12', sessao: 'Supercine', poster: '' },
			{ titulo: '90 Decibéis', ano: 2025, exibicao: '2026-11-28', sessao: 'Sessão da Tarde', poster: '' },
			{ titulo: 'Nosso Lar 2: Os Mensageiros', ano: 2024, exibicao: '', sessao: '', poster: '' },
			{ titulo: 'Anna - O Perigo Tem Nome', ano: 2019, exibicao: '2026-12-19', sessao: 'Temperatura Máxima', poster: '' },
			// fora do índice da busca (cadastrado depois da última cópia): entra pelos dados do webhook
			{ titulo: 'Um Sonho de Liberdade', ano: 1994, exibicao: '2026-12-26', sessao: 'Corujão', poster: '' }
		] };
	}

	// os projetos recentes (o PROMeiro ou o webhook projetos-recentes do n8n), no formato da leitura
	// (docs/webhook-projeto.md). ?mock=semrecentes: a lista vazia; ?mock=recentesfora (ou window.PAD_MOCK_RECENTES_FALHA):
	// ninguém respondeu (data null).
	// window.PAD_MOCK_RECENTES_ITENS: [{ aep, horas }] no lugar da lista de exemplo (do JMBILLARD)
	// window.PAD_MOCK_RECENTES_ESPERA (ms): a resposta demora (o "lendo" da lista)
	async function mockRecentes() {
		if (window.PAD_MOCK_RECENTES_ESPERA) await wait(window.PAD_MOCK_RECENTES_ESPERA);
		if (window.PAD_MOCK_RECENTES_FALHA || /mock=recentesfora/.test(location.search)) return null;
		if (/mock=semrecentes/.test(location.search)) return { projetos: [] };

		var ha = function (horas) {
			return new Date(Date.now() - horas * 3600000).toISOString();
		};
		var pasta = '/Volumes/VFX/imagem/drive_l/Fileserver_3/';
		var item = function (aep, designer, sigla, login, horas, momento) {
			return { nome: aep.split('/').pop().replace(/\.aep$/i, ''), aep: pasta + aep, designer: designer, sigla: sigla, login: login, quando: ha(horas), momento: momento };
		};

		if (window.PAD_MOCK_RECENTES_ITENS) return { projetos: window.PAD_MOCK_RECENTES_ITENS.map(function (r) {
			return { nome: r.aep.split('/').pop().replace(/\.aep$/i, ''), aep: r.aep, designer: 'J M Billard', sigla: 'JMBILLARD', login: 'jmbillard', quando: ha(r.horas), momento: 'aberto' };
		}) };

		// um dia cheio: as claquetes de hoje (de vários designers, espalhadas entre a meia-noite e agora) e as dos dias
		// anteriores. os nomes dos designers são inventados
		var desdeMeiaNoite = (Date.now() - new Date().setHours(0, 0, 0, 0)) / 3600000;
		var equipe = [['Ana Souza', 'asouza'], ['Bruno Lima', 'blima'], ['Diego Ramos', 'dramos'], ['Elisa Prado', 'eprado'], ['Fábio Teixeira', 'fteixeira'], ['Gabriela Rocha', 'grocha'], ['Heitor Campos', 'hcampos']];
		var claquetes = [
			'PROGRAMAS/CHEF DE ALTO NIVEL/' + ANO + '/01_PROJETOS/CHEF DE ALTO NIVEL CH 17-12 G5', 'NOVELAS/QUEM AMA CUIDA/01PROJETOS/QUEM AMA CUIDA CH CAP 142', 'SHOWS/SHOW DA NOITE/' + ANO + '/01_PROJETOS/SHOW DA NOITE CH 20-12 SP',
			'PROGRAMAS/CHEF DE ALTO NIVEL/' + ANO + '/01_PROJETOS/CHEF DE ALTO NIVEL CH 18-12 SP', 'SHOWS/CARNAVAL/' + ANO + '/01_PROJETOS/CARNAVAL CONTAGEM 60 DIAS', 'SHOWS/FESTA NA PRACA/01 PROJETOS/FESTA NA PRACA CH 19-12 RJ',
			'NOVELAS/QUEM AMA CUIDA/01PROJETOS/QUEM AMA CUIDA CH CAP 143', 'PROGRAMAS/CHEF DE ALTO NIVEL/' + ANO + '/01_PROJETOS/CHEF DE ALTO NIVEL CH FINAL', 'SHOWS/SHOW DA NOITE/' + ANO + '/01_PROJETOS/SHOW DA NOITE TARJAS',
			'PROGRAMAS/VEM AI/' + ANO + '/01_PROJETOS/VEM AI CH JANEIRO', 'SHOWS/CARNAVAL/' + ANO + '/01_PROJETOS/CARNAVAL CH DESFILES SP', 'PROGRAMAS/CHEF DE ALTO NIVEL/' + ANO + '/01_PROJETOS/CHEF DE ALTO NIVEL CH 19-12 G5'
		];
		var dia = [];

		// 26 de hoje: 4 seus e 22 da equipe (com os 2 seus de hoje lá embaixo, 28 aparecem)
		for (var i = 0; i < 26; i++) {
			var seu = i % 7 === 3;
			var quem = seu ? ['J M Billard', 'jmbillard'] : equipe[i % equipe.length];

			dia.push(item(claquetes[i % claquetes.length] + (i >= claquetes.length ? ' V' + (Math.floor(i / claquetes.length) + 1) : '') + '.aep', quem[0], quem[1].toUpperCase(), quem[1], desdeMeiaNoite * (0.03 + 0.92 * i / 26), i % 3 ? 'aberto' : 'criado'));
		}
		// 20 dos dias anteriores (de ontem até 6 dias atrás)
		for (var j = 0; j < 20; j++) {
			var antes = equipe[(j * 3) % equipe.length];
			var dataAntes = new Date(Date.now() - (desdeMeiaNoite + 2 + j * 7) * 3600000);
			var nomeAntes = claquetes[j % claquetes.length].replace(/ CH .*$/, '') + ' CH ' + ('0' + dataAntes.getDate()).slice(-2) + '-' + ('0' + (dataAntes.getMonth() + 1)).slice(-2) + ' ' + ['SP', 'RJ', 'G5', 'BH'][j % 4];

			dia.push(item(nomeAntes + '.aep', j % 6 ? antes[0] : 'J M Billard', j % 6 ? antes[1].toUpperCase() : 'JMBILLARD', j % 6 ? antes[1] : 'jmbillard', desdeMeiaNoite + 2 + j * 7, 'aberto'));
		}

		return { atualizado_em: new Date().toISOString(), designers: { tmota: 'Tânia Mota' }, projetos: [
			item('PROGRAMAS/DOMINGAO COM HUCK/' + ANO + '/01_PROJETOS/DOMINGAO COM HUCK CHAMADA.aep', 'J M Billard', 'JMBILLARD', 'jmbillard', 0.4, 'aberto'),
			item('SHOWS/RETROSPECTIVA/2026/01_PROJETOS/RETROSPECTIVA 2.aep', 'J M Billard', 'JMBILLARD', 'jmbillard', 1, 'criado'), // apagado do disco: o painel não mostra
			item('SHOWS/PREMIO REDE GLOBO/' + ANO + '/01_PROJETOS/PREMIO 2026 CH PGM REGIONAL G5.aep', 'J M Billard', 'JMBILLARD', 'jmbillard', 3, 'criado'),
			item('PROGRAMAS/MAIS VOCE/2026/01_PROJETOS/MAIS VOCE SERVICO.aep', 'Ana Souza', 'ASOUZA', 'asouza', 20, 'criado'),
			item('NOVELAS/TERRA E PAIXAO/01_PROJETOS/TERRA E PAIXAO VINHETA.aep', 'Bruno Lima', 'BLIMA', 'blima', 50, 'aberto'),
			item('SHOWS/RIO SUMMER BEATS/2026/01_PROJETOS/RIO SUMMER BEATS TESTE.aep', 'lpaiva', 'LPAIVA', 'lpaiva', 100, 'aberto')
		].concat(dia).sort(function (a, b) {
			return Date.parse(b.quando) - Date.parse(a.quando);
		}) };
	}

	// a resposta de mentira, como a do PAD_NODE.request
	function mockResponse(status, data) {
		var text = data === undefined ? '' : JSON.stringify(data);

		return {
			status: status,
			headers: { 'content-type': 'application/json' },
			text: function () {
				return text;
			},
			base64: function () {
				return btoa(unescape(encodeURIComponent(text)));
			}
		};
	}

	// a rede de mentira: os webhooks acima e, com '?mock=janela', o PROMeiro de mentira (PAD_MOCK_PROMEIRO). o resto vai
	// à rede de verdade (o fetch: o PROMeiro do scripts/e2e-promeiro.js)
	var realRequest = window.PAD_NODE ? PAD_NODE.request : null;

	async function mockRequest(url, opts) {
		var o = opts || {};
		var body = o.body ? JSON.parse(o.body) : null;

		if (url === MOCK_URL.filmes || url === mockLer('webhooksDoProjetista').filmes) {
			await wait(80);

			return mockResponse(200, mockFilmes());
		}
		if (url === MOCK_URL.recentes || url === mockLer('projetosRecentes').leitura) {
			await wait(80);

			var recentes = await mockRecentes();

			if (!recentes) throw new Error('sem resposta (modo de teste)');

			return mockResponse(200, recentes);
		}
		if (url === MOCK_URL.sumiu || url === mockLer('webhooksDoProjetista').sumiu) {
			(window.PAD_MOCK_SUMIU_ENVIADOS = window.PAD_MOCK_SUMIU_ENVIADOS || []).push(body.aep);

			return mockResponse(200, { apagados: 1 });
		}
		if (window.PAD_MOCK_PROMEIRO && url.indexOf(mockPromeiroUrl()) === 0) {
			var path = url.slice(mockPromeiroUrl().length);

			await wait(120);
			// o índice da busca não sai do PROMeiro de mentira: vale o do host
			if (path === '/api/padeiro/buscar') return mockResponse(503, { erro: 'o índice não está no PROMeiro de teste' });

			var res = window.PAD_MOCK_PROMEIRO(o.method || 'GET', path, (o.headers || {})['X-Chave-Do-Padeiro'], body);

			return mockResponse(res.status, res.body);
		}

		return realRequest(url, opts);
	}

	// o disco de mentira do Copiar output (o render da fila: ultimoRender): o tamanho e a data de criação de cada arquivo,
	// e os 900 quadros da sequência de PNG ('?mock=sequencia')
	var QUADRO = /_\d{5}\.png$/i;

	// a fila com n comps prontas, de 40 s cada uma e uma atrás da outra, com o final e o preview: a resposta do ultimoRender
	function mockFila(n, sistema, mac, win) {
		var prontas = [];

		for (var i = 1; i <= n; i++) prontas.push({ status: 'DONE', arquivos: 2, comeco: (i - 1) * 40000, fim: i * 40000 });

		var escolha = window.PAD_ULTIMO_RENDER.lote(prontas);
		var itens = escolha.indices.map(function (k) {
			return { indice: k + 1, comp: 'DOMINGÃO COM HUCK CHAMADA DE ESTREIA DA DANÇA DOS FAMOSOS ' + ('0' + (k + 1)).slice(-2), feito: true };
		});
		var arquivos = [];

		itens.forEach(function (it) {
			['.mov', '_preview.mp4'].forEach(function (fim, k) {
				var nome = it.comp + fim;

				arquivos.push({ nome: nome, caminho: (sistema === 'Win' ? win : mac) + nome, mac: mac + nome, win: win + nome, segundos: 900 / 29.97, fps: 29.97, largura: k ? 1280 : 1920, altura: k ? 720 : 1080, preset: k ? 'H.264 preview' : 'ProRes 422 HQ', item: it.indice });
			});
		});

		return { sistema: sistema, item: itens[itens.length - 1], itens: itens, fora: escolha.fora, arquivos: arquivos };
	}

	function mockStat(path) {
		var preview = /_preview/.test(path);
		var em = function (min) {
			return new Date(2026, 10, 27, 14, min).getTime();
		};
		var arquivo = function (size, min) {
			return Promise.resolve({ isFile: true, size: size, birthtimeMs: em(min), mtimeMs: em(min) });
		};

		if (preview && /faltando/.test(mode)) return Promise.resolve(null);
		if (QUADRO.test(path)) return arquivo(3100000, 31);
		if (/CHAMADA 2/.test(path)) return arquivo(413700000, 35);

		return arquivo(preview ? 18600000 : 827400000, preview ? 33 : 32);
	}

	function mockReaddir() {
		var names = [];

		if (mode === 'sequencia') {
			for (var i = 0; i < 900; i++) names.push('DOMINGAO COM HUCK CHAMADA 1_' + ('0000' + i).slice(-5) + '.png');
		}

		return Promise.resolve(names);
	}

	// como o PADX_call: os avisos da chamada (o padAviso do host) voltam à parte, nas notas
	async function mockCallHost(method, args) {
		var notes = [];

		await wait(80);

		if (typeof api[method] !== 'function') throw new Error('método desconhecido: ' + method);
		// as chamadas do arquivista, para os testes conferirem a ordem (ex: o religar uma vez só, no fim)
		if (/^files/.test(method)) (window.PAD_MOCK_FILES_CALLS = window.PAD_MOCK_FILES_CALLS || []).push(method);

		return { data: await api[method](args, notes), notes: notes };
	}

	window.PAD_MOCK_HOST = {
		call: async function (method, args) {
			return (await mockCallHost(method, args)).data;
		},
		callComAvisos: async function (method, args) {
			var res = await mockCallHost(method, args);

			return { messages: res.notes, data: res.data };
		}
	};

	// sem a ponte (o test-painel.js carrega só o mock e as regras), fica só o PAD_MOCK_HOST
	if (window.PAD_BRIDGE) {
		PAD_BRIDGE.call = function (method, args) {
			return window.PAD_MOCK_HOST.call(method, args || {});
		};
		PAD_BRIDGE.callComAvisos = function (method, args) {
			return window.PAD_MOCK_HOST.callComAvisos(method, args || {});
		};
		PAD_BRIDGE.closePanel = function () {
			console.log('[mock] fechar painel');
			window.PAD_MOCK_CLOSED = true; // os testes conferem (test-projetista.js)
		};
	}
	if (window.PAD_NODE) {
		PAD_NODE.request = mockRequest;
		PAD_NODE.stat = mockStat;
		PAD_NODE.readdir = mockReaddir;
	}
})();
