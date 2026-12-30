/*

---------------------------------------------------------------
> O PROJETISTA — um projeto novo pela atração, numa tela, e o editor
---------------------------------------------------------------

Projeto nunca salvo: uma tela, em três passos.
  1 QUAL ATRAÇÃO? → o campo busca no índice da busca e mostra, na mesma caixa, os grupos sempre nesta ordem: NO
            TRELLO (os cards, os do designer desta máquina primeiro), FILMES (a produzir primeiro), ATRAÇÕES, a NOVA
            (os chips dos tipos) e projeto sem tipo… (até 4 por grupo). as regras ficam num ponto só: pickGroups()
  2 ONDE? → a pasta do projeto, com as regras automáticas em chips trocáveis (o ano, o ano do filme, o mês do tipo
            fixo); a cada barra (ATRAÇÃO/PASTA/…), as pastas daquele nível
  3 ABRIR OU CRIAR? → JÁ NA PASTA (os .aep da pasta de projetos e das subpastas dela; os do card em destaque) e o
            o que é (o .aep é o último nível, ou a atração, + isso); o output é criado junto
Projeto salvo: o editor (atração buscada, designer, o que é, as pastas e Salvar, que leva o .aep para a pasta de
projetos com o nome certo).

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var poll = PAD_BRIDGE.poll; // as consultas repetidas dos relógios (só leitura)

	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/docs/projeto.md';
	// espera depois da última tecla para procurar a atração: digitando direto, a lista não muda a cada letra (só na
	// pausa); a busca é na memória e volta logo
	var LOOKUP_MS = 250;
	var MARCA_VISTA_MS = 250; // o tempo de ver a marca que chegou depois do Enter
	var ENTER_ESPERA_MS = 15000; // o Enter e o Tab esperam a lista até isso (a rede lenta); depois, só o aviso
	var ESPERA_VISTA_MS = 300; // o Enter que espera mais que isso mostra que está procurando
	var SERVIDOR_FORA = /não responde: ele só abre na rede da Globo/; // o aviso do host (lib/acessorista.js) quando não monta
	var FOLDER_SVG = PAD_UTIL.iconMarkup('pasta');
	// a pastinha do campo de caminho do guia, à direita do caminho: o sinal de que o clique troca a pasta
	var SIGN_SVG = '<svg class="wz-path-sign" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z" /></svg>';
	var OPEN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h9v9M18 6 7 17" /></svg>';
	var PLUS_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>';
	var SKIP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" /><path d="m7 17 10-10" /></svg>';
	var OUTPUT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 18V7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" /><path d="M12 11v5M9.5 13.5 12 16l2.5-2.5" /></svg>';
	var TRELLO_SVG = '<svg class="card-logo" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5" /><rect x="7" y="7" width="4" height="9.5" rx="1" /><rect x="13" y="7" width="4" height="5.5" rx="1" /></svg>';
	var FILM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4" /></svg>';
	var WARN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>';
	var SEARCH_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></svg>';
	var USER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5" /><path d="M5 19.5c.8-3.4 3.6-5.5 7-5.5s6.2 2.1 7 5.5" /></svg>';

	// o que foi escolhido até aqui
	var flow = {
		claquete: '',
		matches: [],
		pick: null, // o destino: { name, path, display, out, quadro (as pastas abaixo da atração), segs }
		attr: null, // a atração do caminho (com a barra)
		walk: null, // as pastas do caminho (walkPath)
		what: ''
	};
	// card: o card do Trello escolhido (só aponta a atração: ADR 0001); cardNova: o card sem atração (a atração nova
	// com o nome tirado da claquete, { name, base }); paraEsteAno: as pastas do ano passado que o chip do ano trouxe para
	// este (noAnoDoProjeto); yearBy: 'card' quando o ano do projeto veio da claquete do card
	var state = { screen: '', current: null, lookupSeq: 0, planTimer: null, planSeq: 0, busy: false, bases: [], card: null, cardNova: null, yearBy: '', aepsByDir: {}, filmFolders: {}, paraEsteAno: {}, turn: 0, shown: 0, waiting: [] }; // turn: a última leitura do projeto pedida; shown: a que está na tela

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	var statusLine = PAD_UTIL.statusLine('proj-status', { title: true, clearAfter: 4200 });

	function status(text, kind) {
		var node = $('proj-status');

		// o servidor que só abre na rede da Globo (não respondeu: não foi montado): aviso amarelo, não erro
		if (kind === 'error' && SERVIDOR_FORA.test(String(text || ''))) {
			kind = 'warn';
			text = String(text).split('\n').filter(function (line) {
				return SERVIDOR_FORA.test(line);
			}).join(' · ');
		}
		// no rodapé da tela aberta, em cima dos botões: o aviso ocupa o lugar dele e não cobre o fim da tela
		var foot = document.querySelector('.wz-screen:not([hidden]) > .wz-foot');

		if (foot && node.parentNode !== foot) foot.insertBefore(node, foot.firstChild);
		// o verde some sozinho; o erro e o amarelo (o que não foi feito) ficam
		statusLine(text, kind);
	}

	// o aviso que o host mandou junto de uma resposta (o servidor fora da rede, que não foi montado): amarelo, no rodapé
	window.addEventListener('pad-notes', function (e) {
		var notes = e.detail && e.detail.notes ? e.detail.notes.filter(function (n) {
			return SERVIDOR_FORA.test(n);
		}) : [];

		if (!notes.length) return;
		e.preventDefault();
		status(notes.join(' · '), 'warn');
	});

	// nome de arquivo: sem acentos e símbolos, em maiúsculas (regras/tokens-do-caminho.js, a regra do host)
	var aepName = window.PAD_TOKENS_DO_CAMINHO.nomeDoAep;

	/* ---------------------------------------------------------------
	   telas
	   --------------------------------------------------------------- */

	// a janela fica do tamanho que a pessoa deixou (nunca é redimensionada): o que não cabe rola, o rodapé fica

	// foco: a janela abriu nesta tela, ou a pessoa pediu para vir a ela (o editor só recebe o foco assim: o projeto que
	// troca sozinho, com a pessoa digitando, não pode levar o Enter dela)
	function show(name, foco) {
		soltaEspera(); // o Criar ou o Salvar à espera era da outra tela
		state.screen = name;
		Array.prototype.forEach.call(document.querySelectorAll('.wz-screen'), function (sc) {
			sc.hidden = sc.id !== 'sc-' + name;
		});
		status('');

		var focus = { claquete: 'claq', editor: foco ? 'ed-atracao' : '' }[name];

		if (focus) setTimeout(function () {
			var input = $(focus);
			var ativo = document.activeElement;

			// quem já foi para um campo do editor fica nele
			if (name === 'editor' && ativo && $('sc-editor').contains(ativo)) return;
			input.focus();
			if (name === 'editor') input.setSelectionRange(input.value.length, input.value.length);
		}, 30);
	}

	/* ---------------------------------------------------------------
	   a busca das atrações e os tipos: js/attractions.js (a mesma do criador de templates)
	   --------------------------------------------------------------- */

	var ATR = window.PAD_ATTRACTIONS;
	var findAttractions = ATR.find;
	var candidates = ATR.candidates;
	var displayPath = ATR.displayPath;
	var newBases = ATR.tipos;
	var fillPattern = ATR.fillPattern;
	var BUSCA = window.PAD_BUSCA_DA_ATRACAO; // o que o Enter faz e a atração parecida (regras/busca-da-atracao.js)
	var ENTRADA = window.PAD_ENTRADA_NO_TIPO; // o nome digitado entra no tipo (regras/entrada-no-tipo.js)

	/* ---------------------------------------------------------------
	   projeto novo, numa tela
	   o caminho (ATRAÇÃO/PASTA/…): o começo busca a atração (ou uma nova, pelos chips, ou o projeto sem tipo); a cada barra, a lista
	   mostra as pastas daquele nível. o que é (o .aep é o último nível + isso) e o output (a pasta da atração e,
	   com barras, as subpastas dela). Criar projeto cria as pastas novas, a estrutura e salva o .aep
	   --------------------------------------------------------------- */

	var LIST_MAX = ATR.LIST_MAX; // quantas atrações aparecem (as mesmas do seletor; as outras ficam de fora)
	var LEVEL_MAX = 6; // quantas pastas de um nível aparecem

	// a estrutura animada (só com o campo vazio: digitando, o resto da tela ocupa o lugar). na primeira letra, a
	// estrutura fica até a lista abrir: o o que é e o output não aparecem e somem enquanto a busca não volta
	async function showShape() {
		var box = $('claq-shape');
		var empty = !$('claq').value.trim();
		var waiting = !empty && $('atr-list').hidden && !state.claqClosed && !flow.pick;

		$('claq-clear').hidden = !$('claq').value; // o × aparece com algo digitado

		box.hidden = !empty && !waiting;
		$('claq-rest').hidden = empty || waiting;
		$('claq-out').hidden = empty || waiting;
		if (waiting) return;
		if (!empty) return PAD_SHAPE_ANIM.stop(box);
		if (box._saTimer) return;

		if (!state.shape) {
			try {
				state.shape = (await call('projectShape')).folders;
			} catch (err) {
				state.shape = [];
			}
		}

		// só as pastas (sem o que cada uma recebe)
		if (!$('claq').value.trim() && state.screen === 'claquete') PAD_SHAPE_ANIM.mount(box, state.shape.map(function (f) {
			return { name: f.name, depth: f.depth, contents: [] };
		}), { root: '…' });
	}

	/* ---------- caminhos com barra: as pastas de cada nível ---------- */

	function sepOf(path) {
		return /\\/.test(path) ? '\\' : '/';
	}

	function joinPath(base, name) {
		return String(base).replace(/[\\\/]+$/, '') + sepOf(base) + name;
	}

	// a pasta de output com as subpastas criadas embaixo da pasta do projeto (o output segue a subpasta)
	function outWithSegs(out, segs) {
		return out ? segs.reduce(function (path, seg) {
			return joinPath(path, seg.name);
		}, out) : '';
	}

	// o nome da pasta nova: sem acento e em maiúsculas (a pasta que já existe com acento é achada pelo aepName e fica
	// como está), sem os caracteres que o Windows recusa sem ponto no fim e nunca .., CON, NUL… ('' : o nível não entra no caminho).
	// regras/nome-de-pasta.js
	function folderName(text) {
		return PAD_NOME_DE_PASTA.limpar(text).nome;
	}

	// o nome de um nível do caminho. slow: a pasta de cima ainda não foi lida, e a de nome que não vale (S.O.S., AUX) pode
	// existir: vai como foi digitado, e o host abre a que existe ou recusa. limpo, criaria outra ao lado
	function levelName(text, slow) {
		var r = PAD_NOME_DE_PASTA.limpar(text);

		return slow && (r.tirados || r.recusado) && !/^[. ]*$/.test(text) ? String(text).trim() : r.nome;
	}

	var NOME_DE_PASTA_AVISO = 'o nome da pasta não leva \\ : * ? " < > | nem ponto no fim, e o Windows reserva CON, NUL, COM1…: o que não vale ficou de fora';

	// algum dos nomes digitados perdeu um caractere ou não vale (.., CON…)?
	function temNomeRuim(nomes) {
		return nomes.some(function (t) {
			var r = PAD_NOME_DE_PASTA.limpar(t);

			return t && (r.tirados || r.recusado);
		});
	}

	// algum dos nomes de pasta nova não vale inteiro (.., CON, só ?*)? ele fica fora do caminho, e gravar cairia na pasta de cima
	function temRecusado(nomes) {
		return nomes.some(function (t) {
			return !!String(t).trim() && !folderName(t);
		});
	}

	// o aviso dos nomes ruins, pelas pastas lidas dos campos da tela aberta (cada campo tem o seu walk: um não apaga o aviso
	// do outro). sem nenhum, ele sai. soTira: não põe o aviso (só a leitura de um campo o põe), para não cobrir outro
	function avisaNomes(soTira) {
		var ruim = state.screen === 'editor' ? edParts().deep && state.edWalk && state.edWalk.nomeRuim
			: (claqParts().deep && flow.walk && flow.walk.nomeRuim) || (outDigitado() && !state.outSkip && state.outWalk && state.outWalk.nomeRuim);

		if (ruim) {
			if (!soTira) status(NOME_DE_PASTA_AVISO, 'warn');
		} else if ($('proj-status').textContent === NOME_DE_PASTA_AVISO) status('');
	}

	// o Criar ou o Salvar com um nome assim: nada é gravado, o aviso dele aparece e o foco vai para o campo
	function avisaRecusado(id) {
		status(NOME_DE_PASTA_AVISO, 'warn');
		$(id).focus();
	}

	/* ---------- as pastas lidas pelo Node do painel (ADR 0003): o host só converte o caminho e filtra os nomes ---------- */

	var NODE_READ_MS = 5000; // a rede lenta: passou disso, a pasta fica sem as de dentro (o After nunca espera)
	var PASTAS_ESPERA_MS = NODE_READ_MS + 1000; // o Enter e o Tab esperam as pastas do texto de agora (output, editor); depois, fica o digitado

	function nodeFsOk() {
		var fs = PAD_NODE.fs;

		return fs && fs.promises ? fs : null;
	}

	function withTimeout(promise, ms, late) {
		return Promise.race([promise, new Promise(function (resolve) {
			setTimeout(function () {
				resolve(late);
			}, ms);
		})]);
	}

	// as pastas logo dentro de dir, pelo Node: { exists, names } (exists false: não existe ou não está acessível;
	// slow: a rede não respondeu, a tempo ou com um erro: não se sabe o que há nela; denied: sem permissão para o Node, e
	// quem chama pergunta ao host)
	async function nodeDirs(fs, dir) {
		if (!dir) return { exists: false, names: [] };

		var items = await withTimeout(fs.promises.readdir(dir, { withFileTypes: true }).catch(function (err) {
			if (isMissing(err)) return null;

			return err.code === 'EACCES' || err.code === 'EPERM' ? 'denied' : 'slow';
		}), NODE_READ_MS, 'slow');

		if (items === 'denied') return { exists: false, names: [], denied: true };

		if (items === 'slow') return { exists: false, names: [], slow: true };
		if (!items) return { exists: false, names: [] };

		return { exists: true, names: items.filter(function (d) {
			return d.isDirectory();
		}).map(function (d) {
			return d.name;
		}) };
	}

	// as pastas de um nível: com o Node, ele lê e o host só converte o caminho e tira as que não entram na lista (nada
	// de ler a rede no host, que trava o After). sem o Node (o navegador de teste), o host lê. nunca monta
	async function readFolders(path, plain) {
		var fs = nodeFsOk();

		if (fs) {
			var conv = await call('projectFolders', { path: path, plain: !!plain, list: false });

			if (conv.listed === false) {
				var dirs = await nodeDirs(fs, conv.rootFs);

				if (dirs.denied) return call('projectFolders', { path: path, plain: !!plain });

				var res = dirs.names.length ? await call('projectFolders', { path: path, plain: !!plain, names: dirs.names }) : { root: conv.root, rootName: conv.rootName, folders: [] };

				return Object.assign({}, res, { exists: dirs.exists, slow: !!dirs.slow });
			}
		}

		return call('projectFolders', { path: path, plain: !!plain });
	}

	// as pastas de um nível (lidas na hora, uma vez por caminho). plain: o output (sem tirar a estrutura do coletar)
	// campo: de quem é o aviso de não deu para ler (tiraAvisoDaPasta): 'projeto', 'output' ou 'etiqueta' (a das pastas novas)
	async function listFolders(path, plain, campo) {
		var cache = state.folderCache || (state.folderCache = {});
		var key = (plain ? 'p|' : 'a|') + path;

		if (!cache[key]) {
			try {
				cache[key] = await readFolders(path, plain);
				if (cache[key].slow) {
					var slow = cache[key];

					delete cache[key]; // a rede lenta: lê de novo da próxima vez
					return slow;
				}
			} catch (err) {
				// não deu para ler: não quer dizer que a pasta não existe (o aviso, uma vez por pasta)
				var falhas = state.pastasQueFalharam || (state.pastasQueFalharam = {});

				if (!falhas[key]) {
					status(err.message, 'error');
					(state.avisoDaPasta || (state.avisoDaPasta = {}))[campo || (plain ? 'output' : 'projeto')] = $('proj-status').textContent;
				}
				falhas[key] = true;

				return { root: '', rootName: '', exists: false, folders: [], slow: true };
			}
			if (state.pastasQueFalharam) delete state.pastasQueFalharam[key];
		}

		return cache[key];
	}

	// o caminho do campo foi lido inteiro: o aviso da pasta dele que não deu para ler sai, e o da etiqueta, que é do mesmo
	// caminho (outro aviso no lugar fica; o mesmo texto, com a pasta do outro campo ainda sem ler, também; o da busca que
	// falhou, coberto por ele, volta)
	function tiraAvisoDaPasta(campo) {
		var avisos = state.avisoDaPasta || {};
		var textos = [avisos[campo], avisos.etiqueta];
		var agora = $('proj-status').textContent;

		delete avisos[campo];
		delete avisos.etiqueta;
		if (!agora || textos.indexOf(agora) < 0 || avisos.projeto === agora || avisos.output === agora) return;
		status(state.avisoDaBusca || '', state.avisoDaBusca ? 'error' : '');
	}

	function matchFolders(list, text) {
		var words = aepName(text).split(' ').filter(Boolean);

		return (list || []).filter(function (f) {
			var name = aepName(f.name);

			return words.every(function (w) {
				return name.indexOf(w) >= 0;
			});
		});
	}

	function exactFolder(list, text) {
		return (list || []).filter(function (f) {
			return aepName(f.name) === aepName(text);
		})[0] || null;
	}

	// o Enter num nível com o nome pela metade: a primeira pasta da lista (FIN → FINAL). '' quando o digitado já é uma
	// pasta (ou um exemplo) ou nada bate: aí fica o digitado. criar a pasta com o nome pela metade é na "nova pasta"
	function firstLevelName(walk, last) {
		if (!walk || !aepName(last) || exactFolder(walk.info && walk.info.folders, last) || exactFolder(walk.examples, last)) return '';

		var first = walk.shown[0] || matchFolders(walk.examples, last)[0];

		return first ? first.name : '';
	}

	// anda pelo caminho a partir de base: parts = os níveis fechados (antes da última barra), last = o que está sendo
	// digitado. o que existe é usado; o que não existe é novo (e o que vem depois dele também).
	// → { base (a pasta de partida), levels (parts), here (a do último nível fechado), hereName, info (as pastas dela; null: nova),
	//     shown (as que batem com last), segs [{ name, isNew }] (com last), path (o destino, com last), naoLida (um dos nomes
	//     é de uma pasta que não deu para ler: não se sabe se ele existe, e o Criar e o Salvar não gravam), recusado (um dos
	//     nomes novos não vale e ficou fora do caminho: também não gravam), nomeRuim (um deles perdeu
	//     um caractere ou não vale: quem guarda o walk do campo chama o avisaNomes) }
	async function walkPath(base, parts, last, plain) {
		var info = await listFolders(base, plain);
		var here = info.root || base;
		var hereName = info.rootName || here.split(/[\\\/]/).pop();
		var segs = [];
		var naoLida = false;
		var novos = []; // os nomes digitados que não são de uma pasta que existe (nem que pode existir)

		for (var i = 0; i < parts.length; i++) {
			var name = parts[i].trim();

			if (!name) continue;

			var hit = info ? exactFolder(info.folders, name) : null;
			var slow = !!(info && info.slow);
			var novo = levelName(name, slow);

			if (slow) naoLida = true;
			if (!hit && !slow) novos.push(name);
			if (hit) {
				here = hit.path;
				segs.push({ name: hit.name, isNew: false });
				info = await listFolders(here, plain);
			} else {
				if (!novo) continue; // .., CON…, ou só caracteres que não valem: o nível não entra
				here = joinPath(here, novo);
				// a pasta de cima não pôde ser lida: não se sabe se esta é nova, nem as de dentro dela
				segs.push({ name: novo, isNew: !slow });
				if (slow) info = { root: here, rootName: novo, exists: false, folders: [], slow: true };
				else info = null;
			}
			hereName = segs[segs.length - 1].name;
		}

		var lastHit = last && info ? exactFolder(info.folders, last) : null;
		var lastSlow = !!(info && info.slow);
		var lastName = levelName(last || '', lastSlow);

		if (last && lastSlow) naoLida = true;
		if (!lastHit && !lastSlow) novos.push(last || '');
		if (!(info && info.slow)) tiraAvisoDaPasta(plain ? 'output' : 'projeto');

		var digitado = last;

		if (!lastHit && !lastName) last = '';

		var path = !last ? here : lastHit ? lastHit.path : joinPath(here, lastName);
		var all = !last ? segs : segs.concat([{ name: lastHit ? lastHit.name : lastName, isNew: !lastHit && !lastSlow }]);

		return { base: info && !segs.length ? info.root || base : base, levels: parts, here: here, hereName: hereName, info: info, shown: info ? matchFolders(info.folders, digitado) : [], segs: all, path: path, naoLida: naoLida, recusado: temRecusado(novos), nomeRuim: temNomeRuim(novos) };
	}

	// a leitura que caiu por um defeito: como a pasta que não deu para ler (nada é gravado, e o próximo clique lê de novo)
	function walkSemLeitura(base, o) {
		return { base: base, levels: o.levels, here: base, hereName: '', info: null, shown: [], segs: [], path: base, naoLida: true, recusado: false, nomeRuim: false };
	}

	// o campo depois de escolher uma pasta da lista: ela entra no nível que a lista mostra (walk.levels), não no do campo,
	// que já pode estar um nível à frente (a lista de antes fica na tela até a leitura das pastas terminar): escolher de
	// novo a mesma linha dá o mesmo caminho. first: a atração, no campo que começa por ela ([]: o do output)
	function campoComAPasta(first, walk, o, name) {
		return first.concat(walk ? walk.levels : o.levels, name).join('/') + '/';
	}

	// as pastas do texto do campo (o do projeto e o do editor). dono: a atração a que elas pertencem, como está no campo
	async function walkDoCampo(attr, p) {
		var walk = await walkPath(attr.path, p.levels, p.last);

		walk.dono = aepName(p.first);
		walk.nomes = nomesDoCampo(p.parts.slice(1));

		return walk;
	}

	// os nomes entre as barras, para comparar dois textos do campo: a barra do fim, a caixa e o acento não contam. o nome que
	// não vale (.., CON, só ?*) conta como foi digitado: sem ele, o campo pareceria vazio, e a leitura, a do texto de antes
	function nomesDoCampo(parts) {
		return parts.map(function (t) {
			return folderName(t) || String(t).trim();
		}).filter(Boolean).join('/');
	}

	// a lista de pastas ainda é da atração do campo: trocada a atração (colada por cima), uma linha dela não completa nada
	function walkVale(walk, p) {
		return !!walk && walk.dono === aepName(p.first);
	}

	// a marca (a linha em realce) era do texto de antes: sai ao digitar, sem esperar a lista nova
	function tiraMarca(id) {
		Array.prototype.forEach.call(document.querySelectorAll('#' + id + ' .is-hover'), function (it) {
			it.classList.remove('is-hover');
		});
	}

	// as linhas de um nível: as pastas (o clique desce nela) e, no fim, a nova com o nome digitado
	function levelRows(list, walk, last, onPick, onNew) {
		var info = walk.info;
		var hereName = (walk.hereName || '').toUpperCase();
		var novo = levelName(last, !!(info && info.slow));

		// o nível dos quadros (logo abaixo da atração, com os exemplos de outros anos): sem falar de ano nem de pasta
		// vazia; os quadros que já existem e, embaixo, os exemplos (escolher cria o quadro com o mesmo nome)
		if (walk.examples) {
			var examples = matchFolders(walk.examples, last).filter(function (f) {
				return !walk.shown.some(function (s) {
					return aepName(s.name) === f.name;
				});
			});
			var room = LEVEL_MAX + 2;

			if (walk.shown.length) list.appendChild(ATR.group('pastas'));
			walk.shown.slice(0, room).forEach(function (f) {
				list.appendChild(ATR.row(FOLDER_SVG, f.name.toUpperCase(), '', false, function () {
					onPick(f.name);
				}, f.path));
			});
			room -= Math.min(room, walk.shown.length);
			if (examples.length && room) {
				list.appendChild(ATR.group('exemplos do que já existe'));
				examples.slice(0, room).forEach(function (f) {
					var row = ATR.row(FOLDER_SVG, f.name, '', false, function () {
						onPick(f.name);
					}, 'já existe em outro ano: escolher cria o quadro com o mesmo nome');

					row.classList.add('is-example');
					list.appendChild(row);
				});
			}
			list.appendChild(ATR.sep());
			list.appendChild(ATR.row(PLUS_SVG, 'nova pasta', novo || 'digite depois da /', false, function () {
				if (novo) onNew(novo);
			}));

			var rest = walk.shown.length + examples.length - (LEVEL_MAX + 2);

			return rest > 0 ? '+ ' + rest + (rest === 1 ? ' outro: continue digitando' : ' outros: continue digitando') : '';
		}

		// o título só com pastas para mostrar: sem nenhuma, a "nova pasta" já diz o que vai acontecer
		if (walk.shown.length) list.appendChild(ATR.group('pastas em ' + hereName));
		walk.shown.slice(0, LEVEL_MAX).forEach(function (f) {
			list.appendChild(ATR.row(FOLDER_SVG, f.name.toUpperCase(), '', false, function () {
				onPick(f.name);
			}, f.path));
		});
		if (walk.shown.length) list.appendChild(ATR.sep());
		list.appendChild(ATR.row(PLUS_SVG, 'nova pasta', novo || 'digite depois da /', false, function () {
			if (novo) onNew(novo);
		}));

		var more = walk.shown.length - LEVEL_MAX;

		return more > 0 ? '+ ' + more + (more === 1 ? ' outra pasta: continue digitando' : ' outras pastas: continue digitando') : '';
	}

	// o caminho numa linha: a pasta de partida e os níveis em destaque (em negrito). fresh: quantas pastas do fim
	// ainda não existem (newTailNow); elas vêm em azul e a linha termina com a etiqueta PASTA NOVA (ou N PASTAS NOVAS)
	function destLine(node, base, segs, tail, fresh) {
		node.textContent = '';
		node.classList.remove('is-hint');
		node.insertAdjacentHTML('afterbegin', FOLDER_SVG);

		var span = el('span');
		var head = String(base).replace(/\\/g, '/').replace(/\/+$/, '');
		var news = Math.max(fresh || 0, trailingNew(segs));
		var inHead = Math.max(0, news - segs.length); // as novas que estão na pasta de partida (a atração nova)
		var cut = head.split('/');
		var keep = inHead ? cut.slice(0, cut.length - inHead).join('/') : head;

		span.appendChild(document.createTextNode('‎' + keep));
		cut.slice(cut.length - inHead).forEach(function (name) {
			span.appendChild(document.createTextNode('/'));
			span.appendChild(el('b', 'dest-new', name));
		});
		segs.forEach(function (s, i) {
			span.appendChild(document.createTextNode('/'));
			span.appendChild(el('b', i >= segs.length - news ? 'dest-new' : null, s.name));
		});
		// a pasta de projetos do fim, mais clara: a pasta do projeto é a raiz, a que tem a estrutura dentro
		if (tail) span.appendChild(el('i', 'dest-tail', '/' + tail));
		node.appendChild(span);
		if (news) node.appendChild(newTag(news));
		node.title = head + segs.map(function (s) {
			return '/' + s.name;
		}).join('') + (tail ? '/' + tail : '');
	}

	// as pastas novas do fim dos níveis (as que não existem: criadas com o projeto)
	function trailingNew(segs) {
		var n = 0;

		while (n < segs.length && segs[segs.length - 1 - n].isNew) n++;

		return n;
	}

	// a etiqueta do fim da linha do caminho: as pastas que ainda não existem e são criadas com o projeto
	function newTag(n) {
		var tag = el('em', 'dest-new-tag', n === 1 ? 'PASTA NOVA' : n + ' PASTAS NOVAS');

		tag.title = n === 1 ? 'a pasta em azul ainda não existe: é criada com o projeto' : 'as pastas em azul ainda não existem: são criadas com o projeto';

		return tag;
	}

	// quantas pastas do fim do caminho ainda não existem, subindo até achar uma que existe (só lê: nada é criado
	// antes do Criar projeto). a leitura com erro ou lenta: null (não se sabe)
	async function newTail(path) {
		var parts = String(path || '').replace(/\\/g, '/').replace(/\/+$/, '').split('/');
		var n = 0;

		while (n < 6 && parts.length - n > 3) {
			var info = await listFolders(parts.slice(0, parts.length - n).join('/'), true, 'etiqueta');

			if (info && info.slow) return null;
			if (!info || info.exists !== false || !info.root) break;
			n++;
		}
		tiraAvisoDaPasta('etiqueta');

		return n;
	}

	// o newTail do caminho, guardado: na primeira vez, 0 e a conta em segundo plano, e redraw() quando ela chega
	function newTailNow(path, redraw) {
		var cache = state.newTails || (state.newTails = {});
		var key = PAD_CAMINHOS.chave(path);

		if (!path) return 0;
		if (cache[key] == null) {
			cache[key] = 0;
			newTail(path).then(function (n) {
				if (n === null) {
					delete cache[key]; // o próximo desenho lê de novo (este não pede outro: seria sem parar)
					return;
				}
				if (n === cache[key]) return;
				cache[key] = n;
				redraw();
			});
		}

		return cache[key];
	}

	function hintLine(node, text) {
		node.textContent = text;
		node.title = '';
		node.classList.add('is-hint');
	}

	/* ---------- o campo do projeto: a atração e as pastas ---------- */

	// as barras do campo separam as pastas, menos a de uma data da claquete (QUEM AMA 17/11: o 17/11 fica junto)
	function splitLevels(text) {
		return ENTRADA.niveis(text); // a mesma conta da regra da entrada no tipo
	}

	function claqParts() {
		var parts = splitLevels($('claq').value);

		return { first: parts[0].trim(), deep: parts.length > 1, levels: parts.slice(1, -1), last: parts[parts.length - 1].trim(), parts: parts };
	}

	// a atração do caminho já foi escolhida: a busca que falha não impede de seguir
	function atracaoEscolhida(p) {
		return p.deep && !!flow.attr && aepName(flow.attr.name) === aepName(p.first);
	}

	// o aviso da busca no rodapé, só no projeto novo e sem uma ação no ar (criando, a tela é dela). sai com a busca
	// seguinte, sem levar outro aviso que tenha entrado no lugar dele. o da pasta sem resposta (readExisting) fica na
	// frente, porque explica o botão desligado; este aparece quando ele sai (clearReadNotice)
	function avisoDaBusca(texto) {
		if (state.busy || state.screen !== 'claquete') return;
		status(texto, 'error');
		state.avisoDaBusca = $('proj-status').textContent;
		if (state.readNotice) status(state.readNotice, 'error');
	}

	function tiraAvisoDaBusca() {
		if (state.avisoDaBusca && $('proj-status').textContent === state.avisoDaBusca) status('');
		state.avisoDaBusca = '';
	}

	// a busca do lookup. com uma atração que existe já escolhida, a que falha ou não responde em 3 s não segura as pastas
	// dela (vêm do disco): → null. a nova fica sem destino até a busca responder: sem ela, não dá para saber se já existe
	async function buscaDoCampo(p, vez) {
		if (!atracaoEscolhida(p) || flow.attr.isNewAttr) return searchAll(p.first);

		try {
			return await Promise.race([searchAll(p.first), new Promise(function (resolve) {
				setTimeout(resolve, 3000, null);
			})]);
		} catch (err) {
			if (vez.vale()) {
				state.buscaFalhou = true;
				avisoDaBusca(err.message);
			}

			return null;
		}
	}

	// a atração nova escolhida sem a busca (ela falhou: attr.semConferir), agora com a resposta. a de nome igual que já
	// existe: a nova sai, e a que existe fica marcada na lista, para a pessoa decidir (o campo recolhido continua recolhido,
	// e o foco fica onde está). só parecida: o cartão avisa. → true quando a nova saiu
	function conferirNova(p) {
		var attr = flow.attr;

		if (!attr || !attr.isNewAttr || !attr.semConferir) return false;
		attr.semConferir = false;
		attr.conferida = true;

		var igual = flow.matches.filter(function (m) {
			return aepName(m.name) === aepName(attr.name);
		})[0];

		if (!igual) {
			var atracoes = atracoesDaLista(p.first, { matches: flow.matches, cards: flow.cards });

			attr.parecida = atracoes[BUSCA.parecida(attr.name, atracoes)] || null;

			return false;
		}
		flow.attr = null;
		flow.walk = null;
		state.autoSettle = false;
		state.settleAll = false;
		state.campoDoDisco = false;
		state.parecida = chaveDaAtracao(igual);
		state.marcarParecida = true;
		state.enterValeDe = Date.now() + MARCA_VISTA_MS;
		if (state.claqClosed) avisoDaBusca('#PAD_090 - escolha a atração do projeto.');

		return true;
	}

	// a busca do campo da claquete e, com a barra, as pastas da atração dele. o contexto da vez: as partes do campo (claqParts)
	var leituraDoCampo = PAD_UTIL.leituraDoDigitado({
		pausa: LOOKUP_MS,
		// a busca e a atração do caminho entram já; as pastas, só no mostrar (até lá, a lista na tela é a de antes)
		// → { comPastas, walk }
		ler: async function (vez) {
			var p = vez.contexto;
			var res = await buscaDoCampo(p, vez);

			if (!vez.vale()) return;

			flow.matches = res ? res.matches : [];
			if (res) {
				flow.cards = res.cards;
				tiraAvisoDaBusca(); // chegou depois de o Enter desistir
				state.buscaFalhou = false;
			}
			if ((res && conferirNova(p)) || !p.deep) return { comPastas: false };

			// a atração do caminho: a clicada (se ainda está na lista), a de nome igual ou a única achada
			var exact = flow.matches.filter(function (m) {
				return aepName(m.name) === aepName(p.first);
			});

			// a outra pasta (do navegador) fica enquanto o começo do campo for o nome dela
			var custom = flow.attr && (flow.attr.isCustom || flow.attr.isNewAttr || flow.attr.isFixed) && aepName(flow.attr.name) === aepName(p.first);

			if (res && !custom && (!flow.attr || !flow.matches.some(function (m) {
				return m.path === flow.attr.path;
			}))) flow.attr = exact.length === 1 ? exact[0] : flow.matches.length === 1 ? flow.matches[0] : null;
			if (flow.attr && flow.attr.noBase) flow.attr = null; // sem tipo: escolher na lista (vira atração nova)

			var walk = flow.attr ? await walkDoCampo(flow.attr, p) : null;

			// o primeiro nível abaixo da atração: os quadros de outros anos, como exemplos
			if (walk && !p.levels.length && vez.vale()) walk.examples = await quadroExamples(flow.attr, walk.info ? walk.info.folders : []);

			return { comPastas: true, walk: walk };
		},
		mostrar: function (lido, vez) {
			var p = vez.contexto;

			if (lido.comPastas) {
				flow.walk = lido.walk;
				avisaNomes();
				if (state.campoDoDisco) campoComNomesDoDisco(p);
				if (state.autoSettle && recolheSozinho(p)) return;
			}
			campoLido();
		},
		falhou: function (err, vez) {
			flow.matches = [];
			if (flow.walk && flow.walk.nomes !== nomesDoCampo(vez.contexto.parts.slice(1))) flow.walk = null; // eram as pastas do texto de antes
			if (flow.attr && flow.attr.isNewAttr && !flow.attr.conferida && !flow.attr.cardAtr) flow.attr.semConferir = true;
			state.buscaFalhou = true; // sem saber o que já existe, o Enter não cria nada: procura de novo (claqEnter)
			avisoDaBusca(err.message);
			campoLido();
		},
		apagou: function () {
			flow.matches = [];
			renderAttractions();
			updatePick();
		}
	});

	function campoLido() {
		state.procurando = false;
		renderAttractions();
		updatePick();
	}

	// escolhida na lista: sem pastas dentro, não há o que mostrar (recolhe). o filme e a atração escolhida pelo card do Trello
	// recolhem sempre: o que vale são os .aep (JÁ NA PASTA), não as pastas de dentro. → true quando recolheu
	function recolheSozinho(p) {
		// escolhida pelo card do Trello: recolhe mesmo com pastas. o chip do card sem atração segue como no projeto novo (o
		// quadro com pastas dentro mostra as pastas)
		var all = state.settleAll || (!!state.card && !state.cardNova);

		state.autoSettle = false;
		state.settleAll = false;
		// o filme e o card recolhem mesmo sem a pasta ainda (o filme novo, A PRODUZIR): ela é criada com o projeto
		if (!flow.attr || p.last || !(all || flow.attr.isFilm || (flow.walk && !(flow.walk.info && flow.walk.info.folders.length)))) return false;
		collapseClaq(!state.claqClosed); // o Enter já recolheu: o foco fica onde a pessoa está

		return true;
	}

	// pessoa: ela digitou (ou limpou o campo), e não a janela, que relê
	function lookup(pessoa) {
		showShape();
		loadFilms(); // os filmes recentes entram na busca (baixados uma vez; de novo depois de 10 min)

		var p = claqParts();

		state.lookupSeq++;
		state.novaFor = aepName(p.first);
		flow.claquete = $('claq').value.trim();
		state.claqClosed = false;
		tiraAvisoDaBusca();
		state.buscaFalhou = false;

		// a atração escolhida fica enquanto o começo do campo for o nome dela (com ou sem a barra); com a barra, as
		// pastas dela. outro texto: volta a busca das atrações
		if (!p.deep) {
			if (!(flow.attr && aepName(flow.attr.name) === aepName(p.first))) flow.attr = null;
			flow.walk = null;
		} else if (flow.walk && !walkVale(flow.walk, p)) {
			flow.walk = null; // outra atração colada por cima: as pastas da de antes saem já
			renderAttractions();
		}
		// o card escolhido vale enquanto o campo for a atração dele (ou o nome da atração nova tirado da claquete)
		if (state.card && !(flow.attr ? aepName(flow.attr.name) === aepName(p.first) : state.cardNova && aepName(state.cardNova.name) === aepName(p.first))) clearCard();

		if (pessoa) leituraDoCampo.digitou($('claq').value, p);
		else leituraDoCampo.le($('claq').value, p, true);
	}

	// procura de novo com o campo como está (recolhido, continua recolhido)
	function lookupDeNovo() {
		var fechado = state.claqClosed;

		lookup();
		if (!fechado) return;
		state.claqClosed = true;
		renderAttractions();
	}

	// a busca que estava no ar não vale mais, e nenhuma outra começa: ninguém espera por ela. → o número da que vale
	function dropLookup() {
		leituraDoCampo.larga();

		return ++state.lookupSeq;
	}

	// depois do chip do tipo: o nível que já existe no disco entra no campo com o nome da pasta (BLOCO DA PRAÇA, com o
	// acento), não com o digitado (só o nome criado sai sem acento). uma vez, na primeira leitura do que o chip montou
	function campoComNomesDoDisco(p) {
		var segs = flow.walk ? flow.walk.segs : [];
		var typed = p.levels.filter(function (n) {
			return n.trim();
		});

		state.campoDoDisco = false;
		if (p.last || !typed.length || typed.length !== segs.length) return;

		var nomes = typed.map(function (n, i) {
			return segs[i].isNew ? n : segs[i].name.toUpperCase();
		});

		if (nomes.join('/') === typed.join('/')) return;

		flow.walk.levels = nomes; // a lista é deste mesmo nível, com os nomes do disco (campoComAPasta)
		$('claq').value = [p.first].concat(nomes).join('/') + (state.claqClosed ? '' : '/');
		flow.claquete = $('claq').value.trim();
	}

	/* ---------- os filmes recentes (o webhook dos filmes): digitando, junto da busca ---------- */

	// os filmes recentes que começam com o digitado (ou com uma palavra dele) entram na busca: o filme novo ainda não
	// está no índice. o que já está ganha o ano, o pôster e a exibição
	function withRecentFilms(matches, text) {
		var q = aepName(text);
		var recent = state.films || [];

		if (q.length < 2 || !recent.length) return matches;

		var out = matches.slice();
		var add = [];

		recent.forEach(function (f) {
			var key = aepName(f.name);

			if (key.indexOf(q) !== 0 && (' ' + key).indexOf(' ' + q) < 0) return;

			var extra = filmExtra(f);
			var at = -1;

			out.forEach(function (m, i) {
				if (m.isFilm && aepName(m.name) === key) at = i;
			});

			// o filme do índice fica com o ano dele (o do índice manda); a pasta achada pelo host vale para o novo
			if (at >= 0) out[at] = Object.assign({}, out[at], extra, { year: out[at].year || f.year, tipo: 'FILME' + ((out[at].year || f.year) ? ' · ' + (out[at].year || f.year) : '') });
			else add.push(filmMatch(f));
		});

		return add.concat(out);
	}

	// o que o filme dos recentes acrescenta (o pôster, a exibição, a etiqueta e o link do card)
	function filmExtra(f) {
		return { year: f.year, poster: f.poster, exib: f.exib, exibIso: f.exibIso || '', sessao: f.sessao, done: f.done, trello: f.trello || '', recent: true };
	}

	// um filme dos recentes como uma atração achada (a pasta vem do tipo FILME: resolveFilms)
	function filmMatch(f) {
		return Object.assign({ name: f.name, tipo: 'FILME' + (f.year ? ' · ' + f.year : ''), path: f.path || '', out: '', display: f.path ? displayPath(f.path) : '', isFilm: true, score: 0 }, filmExtra(f));
	}

	// os filmes dos cards que batem com o digitado entram na busca, mesmo sem o título bater (TELA QUENTE ENCANTO →
	// ENCANTO): o card de filme leva ao filme
	function withCardFilms(matches, cards, text) {
		var out = matches.slice();

		(cards || []).forEach(function (c) {
			var f = cardFilm(c);

			if (!f || !cardHits(c, text) || out.some(function (m) {
				return m.isFilm && filmKey(m.name) === filmKey(f.name);
			})) return;
			out.push(filmMatch(f));
		});

		return out;
	}

	/* ---------- a busca, num ponto só (o projeto novo e o editor) ---------- */

	// o índice da busca (atrações, filmes e cards: js/attractions.js, ou o host no navegador de teste) e os filmes
	// recentes, com as pastas da organização nova e os tipos fixos. → { matches, cards }
	async function searchAll(text) {
		var res = await findAttractions(text);
		var cards = res.cards || [];
		var matches = withCardFilms(withRecentFilms(res.matches || [], text), cards, text);

		return { matches: withFixed(text, await toNewOrg(await resolveFilms(matches))), cards: cards };
	}

	/* ---------- os cards do Trello (o grupo NO TRELLO) ---------- */

	// o card bate com o digitado: cada palavra digitada é o começo de uma palavra da claquete, da atração ou do filme (o
	// título que a Produção traz ou o dos recentes)
	function cardHits(c, text) {
		var words = aepName(text).split(' ').filter(Boolean);
		var film = cardFilm(c);
		var hay = aepName([c.claq, c.atr, c.filmeTitulo, film ? film.name : ''].join(' ')).split(' ');

		return words.join('').length >= 2 && words.every(function (w) {
			return hay.some(function (h) {
				return h.indexOf(w) === 0;
			});
		});
	}

	// o filme do card, entre os filmes recentes (ATR.cardFilm: o link do card, o filme do pedido, o título ou a sessão e o
	// dia na claquete)
	function cardFilm(c) {
		return ATR.cardFilm(c, state.films || []);
	}

	// O card é do designer desta máquina? o login (o usuário do padeiro, ex. JMBILLARD) comparado com o designer do
	// card ('des', o nome completo, ex. "J M Billard"), os dois sem acento, em maiúsculas e sem espaços nem símbolos.
	// bate se o login for: o nome todo junto (J M BILLARD → JMBILLARD; CLARICE VALADARES → CLARICEVALADARES), as iniciais
	// de todos menos o último + o último (JMBILLARD, CVALADARES), a inicial do primeiro + um sobrenome (CVALADARES,
	// JBILLARD), o primeiro nome + um sobrenome (CLARICEVALADARES) ou o primeiro nome + a inicial de um sobrenome
	// (CLARICEV). só o primeiro nome não basta (nomes repetem). sem casar: sem "seu"
	function loginMatches(login, name) {
		var sigla = aepName(login).replace(/ /g, '');
		var words = aepName(name).split(' ').filter(Boolean);

		if (sigla.length < 3 || !words.length) return false;

		var first = words[0];
		var rest = words.slice(1);
		var ways = [words.join(''), words.slice(0, -1).map(function (w) {
			return w.charAt(0);
		}).join('') + words[words.length - 1]];

		rest.forEach(function (w) {
			ways.push(first.charAt(0) + w, first + w, first + w.charAt(0));
		});

		return ways.indexOf(sigla) >= 0;
	}

	function isMine(c) {
		return !!(c && c.des && state.current && loginMatches(state.current.sigla || state.current.siglaDoLogin, c.des));
	}

	// o nome sugerido do card sem atração: o começo da claquete, sem a data, a versão e o ano (RIO SUMMER BEATS 5-12
	// → RIO SUMMER BEATS; VEM AI(2027) → VEM AI)
	function suggestName(claq) {
		var words = String(claq || '').replace(/\([^)]*\d[^)]*\)/g, ' ').trim().split(/\s+/);
		var out = [];

		for (var i = 0; i < words.length; i++) {
			if (/\d/.test(words[i])) break;
			out.push(words[i]);
		}

		return aepName(out.join(' ')) || aepName(claq);
	}

	// o ano escrito na claquete (VEM AI(2027), PREMIO 2026 …): vira o ano do projeto, com a nota "pelo card"
	function cardYear(claq) {
		var m = /(?:^| )(20\d\d)(?: |$)/.exec(aepName(claq));

		return m ? Number(m[1]) : 0;
	}

	// o que o card aponta: o filme (cardFilm), a atração (ligada no banco, 'atr'; o tipo fixo com o mês da
	// claquete) ou nada (o card sem atração: vira atração nova, com o nome tirado da claquete). 'skip': o card de filme
	// sem o filme na lista dos recentes (fica de fora)
	function cardTarget(c, matches) {
		var film = cardFilm(c);

		if (film) {
			return { kind: 'film', film: film, attr: (matches || []).filter(function (m) {
				return m.isFilm && filmKey(m.name) === filmKey(film.name);
			})[0] || null };
		}
		if (c.fil) return { kind: 'skip' };
		if (!c.atr) return { kind: 'nova', name: suggestName(c.claq) };

		var fixed = fixedBases().filter(function (b) {
			return aepName(b.label) === c.atr;
		})[0];

		if (fixed) return { kind: 'attr', name: fixed.label, attr: Object.assign(novaAttr(fixed.label, fixed, ATR.monthOf(c.claq)), { isNewAttr: false, isFixed: true, month: ATR.monthOf(c.claq) }) };

		var attr = (matches || []).filter(function (m) {
			return !m.isFilm && aepName(m.name) === c.atr;
		})[0] || null;

		return { kind: 'attr', name: attr ? attr.name : c.atr, attr: attr };
	}

	// a atração do card que não veio na busca (o digitado só bateu com a claquete): procura pelo nome dela
	async function cardAttr(c, target) {
		if (target.attr) return target.attr;

		try {
			var res = await searchAll(target.name);

			return res.matches.filter(function (m) {
				return !m.isFilm && aepName(m.name) === aepName(target.name);
			})[0] || null;
		} catch (err) {
			return null;
		}
	}

	// há quanto tempo (hoje, ontem, há 3 dias; mais de um mês: a data)
	function relDays(ms) {
		if (!ms) return '';

		var start = new Date();

		start.setHours(0, 0, 0, 0);
		if (ms >= start.getTime()) return 'hoje';
		if (ms >= start.getTime() - 86400000) return 'ontem';

		var days = Math.ceil((start.getTime() - ms) / 86400000);

		if (days <= 30) return 'há ' + days + ' dias';

		var d = new Date(ms);
		var pad = function (n) {
			return (n < 10 ? '0' : '') + n;
		};

		return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + (d.getFullYear() === new Date().getFullYear() ? '' : '/' + d.getFullYear());
	}

	// o status do card como etiqueta (PRODUZINDO, EM APROVAÇÃO…); sem status, sem etiqueta
	function statusTag(st) {
		var key = aepName(st);

		if (!key) return null;

		var kind = /APROVA/.test(key) ? ' is-wait' : /PRODUZ|ANDAMENTO|FAZENDO/.test(key) ? ' is-doing' : '';

		return el('span', 'card-status' + kind, String(st).toUpperCase());
	}

	// o pôster do filme (ou o ícone)
	function posterBox(f) {
		var poster = el('span', 'film-poster');

		if (f && f.poster) {
			var img = el('img');

			img.alt = '';
			img.addEventListener('error', function () {
				poster.innerHTML = FILM_SVG;
			});
			// pelo Node do painel (ATR.posterSrc: o servidor dos pôsteres não deixa o <img> do CEP abrir o endereço);
			// enquanto baixa, o ícone; sem o pôster, fica o ícone
			poster.innerHTML = FILM_SVG;
			ATR.posterSrc(f.poster).then(function (src) {
				img.src = src;
				poster.innerHTML = '';
				poster.appendChild(img);
			}, function () { });
		} else {
			poster.innerHTML = FILM_SVG;
		}

		return poster;
	}

	// um card numa linha: o nome da atração em destaque (o do filme, com o pôster; o sugerido, no card sem atração),
	// a claquete embaixo (e o designer, se não é o seu), "seu" e o status como etiqueta
	function cardRow(c, target, mine, onPick) {
		var item = el('button', 'combo-item card-row' + (target.kind === 'film' ? ' is-film' : ''));
		var text = el('span', 'film-text');
		var title = el('span', 'combo-title');
		var sub = el('span', 'film-sub', String(c.claq).toUpperCase());

		item.type = 'button';
		item.setAttribute('role', 'option');
		if (target.kind === 'film') item.appendChild(posterBox(target.film));
		else item.insertAdjacentHTML('afterbegin', '<span class="card-icon">' + TRELLO_SVG + '</span>');
		if (target.kind === 'film') {
			title.textContent = target.film.name.toUpperCase();
			if (target.film.year) title.appendChild(el('span', 'film-year', ' (' + target.film.year + ')'));
		} else if (target.kind === 'nova') {
			title.textContent = target.name;
			title.appendChild(el('span', 'card-none', ' · sem atração'));
		} else {
			title.textContent = String(target.name).toUpperCase();
		}
		if (mine) title.appendChild(el('span', 'card-mine', 'seu'));
		if (!mine && c.des) sub.appendChild(el('span', 'card-who', ' · ' + c.des));
		text.appendChild(title);
		text.appendChild(sub);
		item.appendChild(text);

		var tag = statusTag(c.st);

		if (tag) item.appendChild(tag);
		item.title = target.attr && target.attr.display ? target.attr.display : '';
		item.addEventListener('mousedown', function (e) {
			e.preventDefault(); // o campo não perde o foco (a lista não fecha antes do clique)
		});
		item.addEventListener('click', onPick);

		return item;
	}

	// os .aep da pasta que batem com a claquete do card: cada palavra da claquete é o começo de uma palavra do nome do
	// arquivo (CH JOR ESP G5 → MELHOR CHAMADA DE JORNALISMO E ESPORTE G5). valem os que batem com mais palavras (todos
	// os empatados: o PREMIO 2026 CH JOR ESP G5 e o … G5 V2); quase nada em comum, nenhum. as datas (29/11) e as
	// palavras que batem com todos não contam. → [o id de cada um: SUBPASTA/NOME.aep]
	function cardFiles(claq, files) {
		var words = aepName(String(claq || '').replace(/\b\d{1,2}[\/-]\d{1,2}([\/-]\d{2,4})?\b/g, ' ')).split(' ').filter(function (w) {
			return w.length >= 2;
		});
		var list = (files || []).filter(function (f) {
			return f.ext !== 'aet';
		});

		if (!words.length || !list.length) return [];

		var hits = list.map(function (f) {
			var fw = aepName(f.name).split(' ');

			return words.filter(function (w) {
				return fw.some(function (x) {
					return x.indexOf(w) === 0;
				});
			});
		});
		var useful = words.filter(function (w) {
			var n = hits.filter(function (h) {
				return h.indexOf(w) >= 0;
			}).length;

			return n > 0 && (n < list.length || list.length === 1);
		});

		if (!useful.length) return [];

		var scores = hits.map(function (h) {
			return h.filter(function (w) {
				return useful.indexOf(w) >= 0;
			}).length;
		});
		var best = Math.max.apply(null, scores);

		if (best < Math.min(2, useful.length)) return [];

		return list.filter(function (f, i) {
			return scores[i] === best;
		}).map(fileId);
	}

	// o id de um .aep da lista: com a subpasta antes (CHAMADAS/PREMIO 2026 CH JOR ESP G5.aep), relativo à de projetos
	function fileId(f) {
		return (f.sub ? f.sub + '/' : '') + f.name + '.' + (f.ext || 'aep');
	}

	// baixa os filmes recentes (uma vez por janela) e confere quais já têm pasta (a pasta da letra). a lista aparece na
	// hora; as etiquetas (A PRODUZIR / JÁ TEM PROJETO) chegam quando a conferência termina, sem travar o After: o
	// host só converte as pastas das letras (uma vez cada) e o Node do painel lê as pastas. sem o Node, o host lê
	var FILMS_MS = 600000;

	async function loadFilms() {
		// a janela aberta por muito tempo: de 10 em 10 min, de novo (os filmes novos e as pastas criadas por outros)
		if (state.filmsLoading || (state.films && Date.now() - state.filmsAt < FILMS_MS)) return;

		state.filmsLoading = true;
		state.filmsAt = Date.now();

		// os filmes (ou as etiquetas) chegaram com algo digitado: a busca de novo, para eles entrarem na lista
		var redraw = function () {
			if ($('claq').value.trim() && document.activeElement === $('claq') && !state.claqClosed && !claqParts().deep) lookup();
		};

		try {
			var list = await ATR.recentFilms();

			await ensureBases();

			var base = filmBase();

			if (!base || !list.length) {
				state.films = [];
				return;
			}

			// já mostra (sem etiqueta), na ordem do webhook; na volta depois de 10 min, fica a lista de antes até conferir
			if (!state.films || !state.films.length) {
				state.films = list.slice();
				redraw();
			}

			// a pasta de cima da do filme: o caminho do tipo FILME até o {atracao} (…/TITULOS/_N_)
			var head = base.pattern.split('{atracao}')[0];
			var parents = list.map(function (f) {
				return fillPattern(head, f.name.toUpperCase(), base.label, f.year).replace(/[^\\\/]*$/, '').replace(/[\\\/]+$/, '');
			});
			var res = await filmsDone(list, parents);

			if (!res) return; // a conferência falhou: a lista fica sem etiquetas

			// uma pasta não pôde ser lida: os filmes dela ficam sem etiqueta, e a conferência vale só 1 min (sem
			// prazo nenhum, o redesenho daqui, que passa pela busca, a refaria sem parar)
			if (res.done.indexOf(null) >= 0) state.filmsAt = Date.now() - FILMS_MS + 60000;

			state.films = list.map(function (f, i) {
				if (res.done[i] === null) return f;

				return Object.assign({}, f, { done: !!res.done[i], path: res.paths[i] || '' });
			}).sort(function (a, b) {
				return (a.done ? 1 : 0) - (b.done ? 1 : 0); // a produzir primeiro (na ordem do webhook)
			});
		} catch (err) {
			// a leitura que falhou (o n8n fora do ar, o JSON inválido) não vale como "nenhum filme" por 10 min: fica a
			// lista de antes, o erro no console, e a busca tenta de novo depois de 1 min
			if (!state.films) state.films = [];
			state.filmsAt = Date.now() - FILMS_MS + 60000;
			console.warn('O PROJETISTA: os filmes recentes não foram lidos (' + (err && err.message ? err.message : err) + ')');
		} finally {
			state.filmsLoading = false;
			redraw();
		}
	}

	// o título como chave da pasta: sem acento, sem pontuação e sem o ano (NAO NAO OLHE e NAO NAO OLHE (2022))
	function filmKey(text) {
		return aepName(String(text || '').replace(/\(\d{4}\)/g, ' '));
	}

	// a pasta do filme entre as de mesmo título: a com o mesmo ano ou, sem ela, uma antiga sem ano. a de outro ano é
	// outro filme (um remake: ANNA (1987) não é ANNA (2019))
	function filmFolder(folders, year) {
		var same = (folders || []).filter(function (d) {
			return year && d.year === String(year);
		})[0] || (folders || []).filter(function (d) {
			return !d.year || !year;
		})[0];

		return same ? same.path : '';
	}

	// quais filmes já têm pasta: { done: [bool, ou null: a pasta da letra não pôde ser lida], paths: [a pasta ou ''] }, ou
	// null se não deu para conferir
	async function filmsDone(list, parents) {
		var fs = PAD_NODE.fs;

		if (fs && fs.promises) {
			try {
				// as pastas das letras, cada uma uma vez: o host só converte o caminho (o volume montado no Mac)
				var unique = parents.filter(function (p, i) {
					return p && parents.indexOf(p) === i;
				});
				var mounted = (await call('projectFilmsParents', { parents: unique })).paths || [];
				var pathMod = PAD_NODE.path;
				var names = {};

				await Promise.all(unique.map(async function (p, i) {
					var dir = mounted[i];
					var found = {};

					if (dir) {
						try {
							(await fs.promises.readdir(dir, { withFileTypes: true })).forEach(function (d) {
								if (!d.isDirectory()) return;

								var key = filmKey(d.name);
								var year = (String(d.name).match(/\((\d{4})\)\s*$/) || [])[1] || '';

								(found[key] = found[key] || []).push({ year: year, path: pathMod.join(dir, d.name) });
							});
							state.filmFolders[dir] = found;
						} catch (err) {
							// a pasta da letra ainda não existe: nenhum filme dela tem projeto. não deu para ler: o que se
							// leu dela antes, ou null
							if (!isMissing(err)) found = state.filmFolders[dir] || null;
						}
					}
					names[p] = found;
				}));

				var paths = list.map(function (f, i) {
					return filmFolder((names[parents[i]] || {})[filmKey(f.name)], f.year);
				});

				return { done: paths.map(function (p, i) {
					return names[parents[i]] === null ? null : !!p;
				}), paths: paths };
			} catch (err) { } // sem a conversão pelo host: tenta o caminho de antes
		}

		try {
			return await call('projectFilmsDone', { items: list.map(function (f, i) {
				return { parent: parents[i], title: f.name, year: f.year || '' };
			}) });
		} catch (err) {
			return null;
		}
	}

	// uma linha de filme: o pôster (ou o ícone), o título com o ano, a exibição e a etiqueta
	// onPick: o clique (sem ele, a linha é só para ver: o cartão do filme escolhido)
	function filmRow(f, onPick) {
		var item = el('button', 'combo-item film-row');
		var poster = posterBox(f);
		var text = el('span', 'film-text');
		var title = el('span', 'combo-title');

		item.type = 'button';
		item.setAttribute('role', 'option');
		title.textContent = f.name.toUpperCase();
		if (f.year) title.appendChild(el('span', 'film-year', ' (' + f.year + ')'));
		text.appendChild(title);
		text.appendChild(el('span', 'film-sub', f.exib ? 'exibe ' + f.exib + (f.sessao ? ' · ' + f.sessao : '') : f.sessao || 'filme'));
		item.appendChild(poster);
		item.appendChild(text);
		if (typeof f.done === 'boolean') item.appendChild(el('span', 'film-tag' + (f.done ? ' is-done' : ''), f.done ? 'JÁ TEM PROJETO' : 'A PRODUZIR'));
		item.addEventListener('mousedown', function (e) {
			e.preventDefault(); // o campo não perde o foco (a lista não fecha antes do clique)
		});
		if (onPick) item.addEventListener('click', onPick);

		return item;
	}

	/* ---------- os projetos recentes: a lista do clique no campo vazio (regras/projetos-recentes.js) ----------
	   os .aep que a equipe criou ou abriu hoje e nos 3 dias anteriores: os seus (o login ou a sigla deste computador) em cima, os da equipe
	   embaixo, todos, numa lista que rola; um clique abre o .aep. os mais antigos, até 7 dias, aparecem na busca. a
	   lista chega em segundo plano (ATR.recentProjects: lida ao abrir a janela e de novo sozinha), para o clique mostrar
	   na hora. ao abrir a janela (e ao voltar à frente), a lista abre sozinha quando a leitura termina, com o foco no
	   campo vazio (abrirRecentesSozinha). some ao digitar, no Esc e ao sair do campo */

	var RECENTES = window.PAD_PROJETOS_RECENTES;

	function loadRecentes() {
		return ATR.recentProjects().then(function () {
			redesenhaRecentes();
			abrirRecentesSozinha();
		});
	}

	// a janela abriu (ou voltou à frente) e pôs o foco no campo vazio: a lista dos recentes abre sozinha assim que a
	// leitura termina (chamada no fim da leitura e no foco do campo, o que vier por último). só uma vez por abertura
	// (state.recentesAoAbrir), e não abre: depois do Esc ou do digitado (a pessoa já respondeu), com o foco fora do
	// campo, no modo local, sem resposta da rede ou sem nenhum projeto dos últimos 4 dias (a nota fica para o clique)
	function abrirRecentesSozinha() {
		var input = $('claq');
		var lidos = ATR.recentProjectsNow();

		if (!state.recentesAoAbrir || lidos === undefined) return;
		if (state.recentes || state.busy || state.screen !== 'claquete' || flow.claquete || input.value.trim()) return;
		if (document.activeElement !== input) return;
		state.recentesAoAbrir = false;
		if (!lidos || !RECENTES.dosUltimosDias(lidos, Date.now(), RECENTES.DIAS_DO_CAMPO_VAZIO).length) return;
		state.recentes = true;
		renderAttractions();
	}

	function redesenhaRecentes() {
		if (state.recentes || (flow.claquete && $('claq').value.trim())) renderAttractions();
	}

	// os recentes que aparecem são conferidos na rede (só eles, no máximo uma vez por minuto, js/attractions.js); o que
	// se mostrar fora sai da lista na próxima volta
	function conferirOsQueAparecem(itens) {
		if (!itens.length) return;

		ATR.conferirRecentes(itens.map(function (p) {
			return p.aep;
		})).then(function (sumiu) {
			if (sumiu) redesenhaRecentes();
		});
	}

	// os recentes que batem com o digitado (o nome do .aep e as pastas de cima, sem acento e sem caixa: cada palavra
	// digitada está no texto), dos últimos 7 dias: todos, os seus antes dos da equipe
	function recentesQueBatem(text) {
		var lidos = ATR.recentProjectsNow();
		var words = aepName(text).split(' ').filter(Boolean);

		if (!lidos || !lidos.length || !words.length) return [];

		var achados = lidos.filter(function (p) {
			var dirs = String(p.aep).replace(/\\/g, '/').split('/').slice(-5);
			var hay = ' ' + aepName(p.nome + ' ' + dirs.join(' ')) + ' ';

			return words.every(function (w) {
				return hay.indexOf(w) >= 0;
			});
		});
		var g = RECENTES.separar(achados, recentesEu());

		return g.seus.concat(g.daEquipe);
	}

	// este computador: o login da máquina (o Node do painel) e a sigla do designer
	function recentesEu() {
		var login = '';

		try {
			login = PAD_NODE.os ? PAD_NODE.os.userInfo().username : '';
		} catch (err) { }

		return { login: login, sigla: state.current ? state.current.sigla || state.current.siglaDoLogin || '' : '' };
	}

	// uma linha: o .aep (o ícone do JÁ NA PASTA), o nome, e embaixo o designer e quando. o caminho aparece na linha do
	// destino enquanto o mouse está nela (o title vira data-path, como nas outras linhas da lista)
	function recenteRow(p) {
		var item = el('button', 'combo-item card-row recente-row');
		var text = el('span', 'film-text');

		item.type = 'button';
		item.setAttribute('role', 'option');
		item.title = p.aep;
		item.insertAdjacentHTML('afterbegin', '<span class="card-icon">' + FILE_ROW_SVG + '</span>');
		text.appendChild(el('span', 'combo-title', p.nome.toUpperCase()));
		text.appendChild(el('span', 'film-sub', p.designer + ' · ' + RECENTES.quandoNaTela(p.quando, Date.now())));
		item.appendChild(text);
		item.addEventListener('mousedown', function (e) {
			e.preventDefault(); // o campo não perde o foco (a lista não fecha antes do clique)
		});
		item.addEventListener('click', function () {
			openRecente(p, item);
		});

		return item;
	}

	// a lista no painel: os seus e os da equipe abertos nos últimos 4 dias, ou a nota do que houve (lendo, nada nos 4 dias, sem resposta),
	// na mesma caixa que rola dos recentes da busca (aqui, até o rodapé)
	function renderRecentes(panel) {
		var list = el('div');
		var caixa = list.appendChild(el('div', 'recentes-rolagem'));
		var lidos = ATR.recentProjectsNow();
		var nota = function (texto) {
			caixa.appendChild(ATR.group('recentes'));
			caixa.appendChild(el('p', 'combo-more recentes-nota', texto));
		};

		// o modo local (e os projetos recentes desligados pela equipe, aba TELEMETRIA) não tem a lista: o clique no campo vazio não abre nada
		if (lidos === false) {
			state.recentes = false;

			return renderAttractions();
		}

		var recentes = lidos ? RECENTES.dosUltimosDias(lidos, Date.now(), RECENTES.DIAS_DO_CAMPO_VAZIO) : [];

		if (lidos === undefined) nota('lendo os projetos da equipe…');
		else if (lidos === null && ATR.recentProjectsSemEndereco()) nota('os projetos recentes estão sem o endereço da leitura: falta a seção PROJETOS_RECENTES no arquivo da equipe');
		else if (lidos === null) nota('não deu para ler os projetos recentes agora: digite para buscar a atração');
		else if (!lidos.length && ATR.recentProjectsLidos()) nota('nenhum projeto recente da equipe está acessível neste computador: confira se os volumes da rede estão montados');
		else if (!lidos.length) nota('nenhum projeto criado ou aberto pela equipe nos últimos 7 dias');
		else if (!recentes.length) nota('nenhum projeto aberto nos últimos 4 dias: digite para buscar nos últimos 7 dias');
		else {
			var g = RECENTES.separar(recentes, recentesEu());

			conferirOsQueAparecem(recentes);
			if (g.seus.length) caixa.appendChild(ATR.group('seus'));
			g.seus.forEach(function (p) {
				caixa.appendChild(recenteRow(p));
			});
			if (g.seus.length && g.daEquipe.length) caixa.appendChild(ATR.sep());
			if (g.daEquipe.length) caixa.appendChild(ATR.group('da equipe'));
			g.daEquipe.forEach(function (p) {
				caixa.appendChild(recenteRow(p));
			});
			if (recentes.length < lidos.length) caixa.appendChild(el('p', 'combo-more recentes-nota', 'os mais antigos aparecem na busca'));
		}

		$('claq-combo').classList.add('is-open');
		if (list.innerHTML !== panel.innerHTML) ATR.resize(panel, function () {
			panel.textContent = '';
			while (list.firstChild) panel.appendChild(list.firstChild);
		});
		panel.hidden = false;
		$('claq-hint').textContent = '';
	}

	// a linha que sai fecha a vaga: some e recolhe a altura (os vizinhos deslizam); com o movimento reduzido, troca direto
	function saiLinha(row) {
		var reduzido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		if (!row || !row.animate || reduzido) return Promise.resolve();

		var h = row.offsetHeight;
		var estilo = getComputedStyle(row);

		row.style.overflow = 'hidden';

		return row.animate([
			{ height: h + 'px', opacity: 1, paddingTop: estilo.paddingTop, paddingBottom: estilo.paddingBottom },
			{ height: '0px', opacity: 0, paddingTop: '0px', paddingBottom: '0px' }
		], { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' }).finished.catch(function () { });
	}

	function closeRecentes() {
		if (!state.recentes) return;
		state.recentes = false;
		renderAttractions();
	}

	// abre o .aep do recente: o host abre e devolve o envio do registro (calado, regras/webhook-do-projeto.js)
	// o .aep conferido de novo no clique: se sumiu desde a leitura, a linha sai (a lista se completa com os próximos) e
	// nada vai ao After
	async function openRecente(p, row) {
		if (state.busy) return;
		state.busy = true;

		var found = await ATR.aepsExist([p.aep]).catch(function () {
			return null;
		});

		if (found && found[p.aep] === false) {
			ATR.recentProjectsDrop(p.aep);
			await saiLinha(row);
			state.busy = false;
			renderAttractions();

			return;
		}

		closeRecentes();

		try {
			await PAD_BRIDGE.prepararMontagem([p.aep]);

			var res = await call('projectOpenFile', { path: p.aep });

			if (!res.opened) {
				state.busy = false;
				return;
			}

			startEnvio(res);
			status('projeto aberto: ' + p.nome, 'success');
			setTimeout(function () {
				PAD_BRIDGE.closePanel();
				state.busy = false;
				state.currentKey = null;
				refresh(true);
			}, 700);
		} catch (err) {
			state.busy = false;
			status(err.message, 'error');
		}
	}

	// os filmes do índice da busca (o nome, o ano e o output): a pasta do projeto vem do tipo de filmes da
	// configuração (aba TIPOS DE PROJETO), como numa atração nova; sem ela, os filmes ficam de fora
	function filmBase() {
		var base = state.bases.filter(function (b) {
			return b.pattern && /^FILMES?( |$)/.test(aepName(b.label));
		})[0] || null;

		if (!base) return null;

		// o padrão dos filmes: a pasta e o output terminam no título com o ano (NAO NAO OLHE (2022)), mesmo que a
		// configuração ainda não tenha o {ano_producao}. sem ano, os parênteses somem (fillPattern)
		var withYear = function (p) {
			return !p || /\{ano_producao\}/.test(p) ? p : String(p).replace(/\{atracao\}([\\\/]*)$/, '{atracao} ({ano_producao})$1');
		};

		return Object.assign({}, base, { pattern: withYear(base.pattern), outPattern: withYear(base.outPattern) });
	}

	async function resolveFilms(matches) {
		if (!matches.some(function (m) {
			return m.isFilm;
		})) return matches;

		await ensureBases();

		var base = filmBase();

		return matches.map(function (m) {
			if (!m.isFilm || !base) return m;

			var name = m.name.toUpperCase();
			// o .aep do filme: o nome do tipo (aba TIPOS DE PROJETO > ARQUIVO) ou o título com o ano (NAO NAO OLHE (2022))
			var file = base.filePattern ? fillPattern(base.filePattern, name, base.label, m.year) : name + (m.year ? ' (' + m.year + ')' : '');

			// a pasta já achada (o filme dos recentes que já tem projeto): fica, e o .aep leva o ano do mesmo jeito
			if (m.path) return m.filmFile ? m : Object.assign({}, m, { filmFile: file, prodYear: m.prodYear || m.year || '', out: m.out || typeOut(base, name, m.year) });

			var path = fillPattern(base.pattern, name, base.label, m.year);
			var known = (state.films || []).filter(function (f) {
				return f.path && filmKey(f.name) === filmKey(m.name);
			})[0];

			// o filme que já tem pasta (conferida na lista dos recentes): entra nela, mesmo que seja uma antiga sem o
			// ano (NAO NAO OLHE), em vez de criar outra ao lado com o ano
			if (known && /\{atracao\}[^\\\/]*[\\\/]*$/.test(base.pattern)) {
				var folder = String(known.path).replace(/[\\\/]+$/, '').split(/[\\\/]/).pop();

				path = path.replace(/[^\\\/]+([\\\/]*)$/, function (all, tail) {
					return folder + tail;
				});
			}

			return Object.assign({}, m, { path: path, display: displayPath(path), out: m.out || typeOut(base, name, m.year), filmFile: file, prodYear: m.prodYear || m.year || '' });
		}).filter(function (m) {
			return !m.isFilm || m.path;
		});
	}

	/* ---------- a organização nova: a atração que já existe dá o nome, a pasta vem do tipo ---------- */

	// as pastas fixas do caminho do tipo, depois da raiz (PROJETOS ou o Fileserver): …/PROJETOS/ESPORTES/FUTEBOL/
	// {atracao}/{ano} → ['ESPORTES', 'FUTEBOL']. é por elas que a pasta antiga de uma atração diz de que tipo ela é
	function baseSegments(base) {
		var head = String(base.pattern || '').split('{atracao}')[0].replace(/\\/g, '/').split('/');
		var out = [];

		for (var i = 0; i < head.length; i++) {
			var seg = head[i].trim();

			if (/^(PROJETOS|FILESERVER_?\d+)$/i.test(seg)) out = [];
			else if (seg && seg.indexOf('{') < 0 && !/^\/\/|:$/.test(seg)) out.push(aepName(seg));
		}

		return out;
	}

	// o tipo de uma atração achada no índice: o que tem as pastas fixas mais parecidas com o caminho antigo
	// (…/Fileserver_3/ESPORTES/FUTEBOL/FUTEBOL 2026/… → FUTEBOL); sem nenhuma, pelo nome do tipo do índice
	function baseForMatch(m) {
		var parts = String(m.path || '').replace(/\\/g, '/').split('/').map(aepName);
		var best = null;
		var score = 0;

		state.bases.forEach(function (b) {
			if (b.offline || !b.pattern) return;

			var segs = baseSegments(b);

			if (!segs.length) return;
			for (var i = 0; i + segs.length <= parts.length; i++) {
				var hit = segs.every(function (s, k) {
					// a pasta do índice pode estar no singular ou no plural (NOVELA, NOVELAS)
					return parts[i + k] === s || parts[i + k] + 'S' === s || parts[i + k] === s + 'S';
				});

				if (hit && segs.length > score) {
					best = b;
					score = segs.length;
				}
			}
		});

		if (best) return best;

		return state.bases.filter(function (b) {
			var label = aepName(b.label);
			var tipo = aepName(m.tipo);

			return !b.offline && b.pattern && tipo && (label === tipo || label + 'S' === tipo || label === tipo + 'S');
		})[0] || null;
	}

	// as atrações achadas, com a pasta da organização nova: o caminho do tipo com os tokens (a pasta antiga fica
	// em oldPath, para os exemplos de quadros). sem tipo que sirva: noBase (escolher o tipo, como uma nova)
	async function toNewOrg(matches) {
		await ensureBases(); // também para os chips da atração nova (com ou sem atrações achadas)
		if (!matches.length) return matches;

		if (!state.bases.length) return matches; // sem tipos na configuração: o jeito de antes (a pasta do índice)

		return matches.filter(function (m) {
			return m.isCustom || m.newOrg || !isTipoFolder(m);
		}).map(function (m) {
			if (m.isCustom || m.newOrg) return m;

			var base = baseForMatch(m);
			var name = m.name.toUpperCase();

			// a atração que já tem pasta de projeto no índice: a pasta dela, como está (BBB/BBB 2026), no ano do
			// projeto; o tipo só dá o ícone e, sem output no índice, o output
			if (m.path && m.path !== m.out) {
				var here = noAnoDoProjeto(m.path, m.name, m.path, m.out, base);
				var outHere = m.out ? noAnoDoProjeto(m.out, m.name, m.path, m.out, base) : indexOut(base, name, here);

				return Object.assign({}, m, { oldPath: m.path, oldOut: m.out || '', path: here, display: displayPath(here), out: outHere, base: base, tipo: base ? base.label : m.tipo, fromIndex: true, yearFolder: yearFolderOf(here, name, yearlyBase(base)) });
			}

			if (!base) return Object.assign({}, m, { oldPath: m.path, path: '', display: 'escolha o tipo', noBase: true });

			var path = fillPattern(base.pattern, name, base.label);

			return Object.assign({}, m, { oldPath: m.path, path: path, display: displayPath(path), out: typeOut(base, name), base: base, tipo: base.label, newOrg: true });
		});
	}

	// a pasta da atração do índice (oldPath e oldOut) é a do ano passado? num tipo com {ano}, não: ela já vem sozinha para
	// o ano do projeto
	function doAnoPassado(name, oldPath, oldOut, base) {
		var now = new Date().getFullYear();
		var onde = ondeOAno(name, oldPath, oldOut);

		return !yearlyBase(base) && temAno(onde, now - 1) && !temAno(onde, now);
	}

	// de onde sai o ano da atração do índice: a pasta dela manda; sem ano nenhum nela, o output
	function ondeOAno(name, oldPath, oldOut) {
		var dela = ATR.pastasDoAno(oldPath, name).dela;

		return ATR.anosDe(dela).length ? dela : ATR.pastasDoAno(oldOut, name, null, true).dela;
	}

	function temAno(path, y) {
		return new RegExp('(^|[^0-9])' + y + '(?![0-9])').test(path || '');
	}

	// path (a pasta ou o output da atração do índice) no ano do projeto. na virada do ano, a pasta do ano passado fica
	// como está até o clique no chip do ano (state.paraEsteAno, pela pasta do índice), que leva os dois para este ano
	function noAnoDoProjeto(path, name, oldPath, oldOut, base) {
		var now = new Date().getFullYear();
		var yearly = yearlyBase(base);
		var p = ATR.pastasDoAno(path, name, base, path !== oldPath);

		if (!doAnoPassado(name, oldPath, oldOut, base)) {
			var dela = ATR.pastasDoAno(oldPath, name).dela;

			// a pasta de outro ano fica, e o output também: os dois nunca vão para anos diferentes
			return !yearly && ATR.anosDe(dela).length && !temAno(dela, now) ? path : p.antes + ATR.shiftYear(p.dela, yearly);
		}

		return state.paraEsteAno[oldPath] ? p.antes + ATR.swapYear(p.dela, now - 1, now, true) : path;
	}

	// o ano trocado no projeto novo (pelo chip ou pelo card) é só daquele projeto: outro projeto novo, o pedido da janela
	// PROMeiro e o editor começam sem ele
	function semAnoTrocado() {
		state.paraEsteAno = {};
		ATR.setYear(0);
		state.yearBy = '';
		state.folderCache = {};
		state.newTails = {};
	}

	// as atrações da busca do editor: a do projeto aberto, com a pasta gravada nele igual à do índice fora o ano (o projeto em
	// BBB 2027, o índice em BBB 2026), fica no ano da pasta gravada. escolher a mesma atração não leva o projeto para outro ano.
	// com mais de uma no índice (BBB 2026 e BBB 2027), elas ficam como estão, e a da pasta gravada entra antes
	function noAnoDoEditado(matches) {
		var saved = state.edSaved;
		var gravada = saved.pasta ? semProjetos(saved.pasta) : '';
		var daPasta = function (m) {
			return !m.isFilm && !!m.path && aepName(m.name) === saved.atracao;
		};

		if (!gravada || !saved.atracao || matches.some(function (m) {
			return daPasta(m) && semProjetos(m.path) === gravada;
		})) return matches;

		var noAnoDela = matches.map(function (m) {
			var troca = daPasta(m) ? trocaDoAno(m, saved.pasta, gravada) : null;

			if (!troca) return null;

			var here = troca(m.path);

			return Object.assign({}, m, { path: here, display: displayPath(here), out: troca(m.out || '', true) }, m.yearFolder ? { yearFolder: yearFolderOf(here, m.name.toUpperCase(), true) } : {});
		});
		var trocadas = noAnoDela.filter(Boolean);

		if (trocadas.length > 1) return [trocadas[0]].concat(matches);

		return matches.map(function (m, i) {
			return noAnoDela[i] || m;
		});
	}

	// a atração escolhida no editor é a do projeto aberto, noutro ano que não o da pasta gravada? o output é o desse ano também
	function noutroAno(m) {
		var saved = state.edSaved || {};
		var gravada = saved.pasta ? semProjetos(saved.pasta) : '';

		return !!gravada && !m.isFilm && !!m.path && aepName(m.name) === saved.atracao && semProjetos(m.path) !== gravada && !!trocaDoAno(m, saved.pasta, gravada);
	}

	// a troca de um ano por outro que leva a pasta da atração à gravada (com ou sem o ano curto junto), ou null: só da pasta da
	// atração para baixo (ATR.pastasDoAno) ou, se o ano gravado difere numa pasta de cima, no caminho todo depois do volume
	function trocaDoAno(m, pasta, gravada) {
		var achada = null;

		ATR.anosDe(m.path).forEach(function (de) {
			ATR.anosDe(pasta).forEach(function (para) {
				[false, true].forEach(function (deCima) {
					[true, false].forEach(function (curto) {
						var leva = function (a, b) {
							return function (path, saida) {
								var p = deCima ? ATR.semVolume(path) : ATR.pastasDoAno(path, m.name, m.base, saida);

								return p.antes + ATR.swapYear(p.dela, a, b, curto);
							};
						};
						var troca = leva(de, para);

						troca.volta = leva(para, de); // da gravada para a da atração
						troca.gravado = para;
						troca.escolhido = de;
						if (!achada && semProjetos(troca(m.path)) === gravada) achada = troca;
					});
				});
			});
		});

		return achada;
	}

	// a pasta para comparar: sem a de projetos no fim (o índice às vezes a traz)
	function semProjetos(path) {
		return PAD_CAMINHOS.chave(String(path).replace(/[\\\/]+$/, '').replace(/[\\\/]0?1[ _]?PROJETOS?$/i, ''));
	}

	// a pasta da atração do projeto aberto: a gravada sem as pastas do quadro no fim ('' se elas não estão lá)
	function pastaDaAtracao(cur) {
		var partes = String(cur.root || '').replace(/[\\\/]+$/, '').split(/([\\\/])/);
		var quadros = String(cur.quadro || '').split('/').filter(Boolean);

		while (quadros.length) {
			if (aepName(partes.pop()) !== aepName(quadros.pop())) return '';
			partes.pop();
		}

		return partes.join('');
	}

	// a pasta da atração do índice que é o nome dela com o ano (FESTA ANUAL 2026), num tipo com {ano}: o .aep leva o
	// nome da pasta, e o FESTA ANUAL 2026.aep que já está nela é o do projeto (fica marcado). '' nos outros casos
	function yearFolderOf(here, name, yearly) {
		var last = String(here || '').replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop();

		if (!yearly || aepName(last) === aepName(name) || aepName(last).replace(/\s+20\d\d$/, '') !== aepName(name)) return '';

		return last;
	}

	// a pasta achada é a pasta de um tipo, não uma atração: a que guarda as atrações dela (INSTITUCIONAL/VTs é o
	// tipo VT; a pasta VTs, onde todos os VTs ficavam juntos, não vira a atração VTS)
	function isTipoFolder(m) {
		var parts = String(m.path || '').replace(/\\/g, '/').replace(/\/+$/, '').split('/').map(aepName);

		return state.bases.some(function (b) {
			if (b.offline || !b.pattern) return false;

			var segs = baseSegments(b);
			var tail = parts.slice(-segs.length);
			var root = parts[parts.length - segs.length - 1] || '';

			// logo depois da raiz (PROJETOS ou o Fileserver), como no caminho do tipo
			return segs.length && tail.length === segs.length && /^(PROJETOS|FILESERVER ?\d+)$/.test(root) && segs.every(function (s, k) {
				return tail[k] === s || tail[k] + 'S' === s || tail[k] === s + 'S';
			});
		});
	}

	// a atração sem tipo que sirva: vira uma atração nova com o mesmo nome (a pessoa escolhe o tipo nos chips)
	// campo: o nome e as pastas já digitadas, que entram com o tipo
	function asNew(match, campo) {
		$('claq').value = match.name.toUpperCase();
		state.niveisDaNova = campo ? { nome: aepName(match.name), campo: campo } : null;
		flow.attr = null;
		openNova(true);
	}

	// os exemplos de quadros: os que o padeiro já criou em outros anos (o nível do {ano} do tipo, qualquer valor:
	// as pastas com a estrutura dentro), sem repetir e sem os do ano de agora. só quando o caminho do tipo tem
	// pastas depois da atração ({atracao}/{ano}); as pastas antigas da atração ficam de fora
	async function quadroExamples(attr, current) {
		if (!attr || !attr.base || attr.fromIndex) return [];

		var pattern = attr.base.pattern;
		var at = pattern.indexOf('{atracao}');
		var tail = pattern.slice(at + '{atracao}'.length).split(/[\\\/]/).filter(Boolean);

		if (at < 0 || !tail.length) return [];

		var root = fillPattern(pattern.slice(0, at + '{atracao}'.length), attr.name.toUpperCase(), attr.base.label);
		var res = { names: [] };
		var seen = {};
		var out = [];

		// as pastas com a estrutura do padeiro dentro (as antigas da atração ficam de fora): com o Node, ele lê e o host
		// só converte os caminhos (ADR 0003); sem ele, o host lê
		try {
			var fs = nodeFsOk();
			var conv = fs ? await call('projectQuadros', { root: root, depth: tail.length, here: attr.path, list: false }) : null;

			var quadros = conv && conv.listed === false ? await nodeQuadros(fs, conv) : null;

			res = quadros ? { names: quadros } : await call('projectQuadros', { root: root, depth: tail.length, here: attr.path });
		} catch (err) { }

		(current || []).forEach(function (f) {
			seen[aepName(f.name)] = true;
		});
		(res.names || []).forEach(function (n) {
			var key = aepName(n);

			if (key && !seen[key]) {
				seen[key] = true;
				out.push({ name: key, path: '', example: true });
			}
		});

		return out.sort(function (x, y2) {
			return x.name < y2.name ? -1 : 1;
		});
	}

	// os quadros pelo Node (o mesmo do host em projectQuadros): as pastas 'depth' níveis abaixo da atração e, dentro
	// delas (menos a do ano de agora), as que têm a pasta de projetos da estrutura. no máximo 120 leituras e
	// NODE_READ_MS no total: os exemplos são um atalho, não uma lista completa. null: sem permissão para o
	// Node (o host lê)
	async function nodeQuadros(fs, conv) {
		var pathMod = PAD_NODE.path;
		var until = Date.now() + NODE_READ_MS;
		var reads = 0;
		var key = function (p) {
			return String(p || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
		};
		// as pastas de dentro de cada uma (só as que entram nas listas: o host filtra os nomes, sem ler nada)
		var inside = async function (list) {
			var read = await Promise.all(list.map(function (dir) {
				if (++reads > 120 || Date.now() > until) return { names: [] };

				return nodeDirs(fs, dir);
			}));
			var all = [];

			read.forEach(function (r) {
				if (r.denied) denied = true;
				all = all.concat(r.names);
			});

			var useful = all.length ? (await call('pastasUteis', { names: all, plain: true })).names : [];

			return list.map(function (dir, i) {
				return read[i].names.filter(function (n) {
					return useful.indexOf(n) >= 0;
				}).map(function (n) {
					return { name: n, path: pathMod.join(dir, n) };
				});
			});
		};
		var level = [conv.rootFs];
		var denied = false;

		for (var d = 0; d < conv.depth; d++) {
			level = (await inside(level)).reduce(function (all, kids) {
				return all.concat(kids.map(function (k) {
					return k.path;
				}));
			}, []);
			if (!d && denied) return null;
		}

		level = level.filter(function (p) {
			return key(p) !== key(conv.hereFs);
		});

		var kids = (await inside(level)).reduce(function (all, list) {
			return all.concat(list);
		}, []);
		var names = [];

		await Promise.all(kids.map(async function (k) {
			if (Date.now() > until) return;

			var st = await withTimeout(fs.promises.stat(pathMod.join(k.path, conv.sub)).catch(function () {
				return null;
			}), Math.max(0, until - Date.now()), null);

			if (st && st.isDirectory()) names.push(k.name);
		}));

		return names;
	}

	// o ícone do tipo da atração (o mesmo da aba TIPOS DE PROJETO), ou a pasta; o filme, o do tipo de filmes
	function matchIcon(m) {
		if (m.isFilm) {
			var film = filmBase();

			return (film && PAD_UTIL.tipoIcon(film.icon)) || FILM_SVG;
		}

		return ATR.iconFor(m, state.bases);
	}

	// o ícone do campo da atração: o do tipo da atração do campo; sem ela (ainda não decidida), a lupa, nunca o de um
	// tipo qualquer
	function attrFieldIcon(input, attr) {
		var old = input.parentNode.querySelector('.field-icon');
		var markup = attr ? matchIcon(attr) : SEARCH_SVG;

		if (old.getAttribute('data-markup') === markup) return;
		old.insertAdjacentHTML('afterend', markup);
		old.nextElementSibling.classList.add('field-icon');
		old.nextElementSibling.setAttribute('data-markup', markup);
		old.parentNode.removeChild(old);
	}

	// troca o fim do campo (o nível sendo digitado) por uma pasta e abre o nível de dentro dela
	// escolher na lista (clique ou Enter): entra nela (o nome e a barra) e, com pastas dentro, a lista mostra o nível de
	// dentro para seguir no clique; sem pastas, a barra sai e o campo recolhe (segue para o o que é). Tab (keepOpen):
	// completa com a barra e fica aberto
	function enterLevel(name, keepOpen) {
		var p = claqParts();

		if (!walkVale(flow.walk, p)) return; // a lista era de outra atração
		$('claq').value = campoComAPasta([p.parts[0]], flow.walk, p, name);
		enter(keepOpen);
	}

	// campo: o texto do campo que a regra da entrada no tipo deu (TIPO/NOME/); sem ele, o nome da atração e a barra
	function enterAttraction(match, keepOpen, campo) {
		if (match.noBase) return asNew(match, campo);
		flow.attr = match;
		flow.walk = null;
		state.pathCustom = null; // escolher a atração de novo volta ao padrão
		$('claq').value = campo || match.name.toUpperCase() + '/';
		enter(keepOpen);
		// a lista mostra já a atração escolhida ("procurando as pastas…"), não a da busca de antes: o cabeçalho da
		// atração nova com o texto velho (NOVA ATRAÇÃO · SUMM com o campo em SUMMER BEATS/) não fica parado na tela
		renderAttractions();
	}

	function enter(keepOpen) {
		state.autoSettle = !keepOpen;
		$('claq').focus();
		lookup();
	}

	// recolhe o campo: a lista fecha e a barra do fim sai (o caminho fica como está). next: segue para o o que é
	function collapseClaq(next) {
		var input = $('claq');

		// a nova escolhida com a busca falhando: procura de novo por trás (conferirNova)
		if (flow.attr && flow.attr.semConferir && !leituraDoCampo.noAr()) lookup();
		input.value = input.value.replace(/\/+\s*$/, '');
		flow.claquete = input.value.trim();
		state.claqClosed = true;
		renderAttractions();
		updatePick();
		if (next) $('arq-what').focus();
	}

	// com a lista aberta, a tela fica só com ela: o "o que é", o arquivo, o JÁ NA PASTA e o output aparecem depois
	// de escolher (is-choosing)
	function renderAttractions() {
		renderAttractionList();
		$('sc-claquete').classList.toggle('is-choosing', !$('atr-list').hidden && !!$('claq').value.trim());
		if ($('claq').value.trim()) showShape(); // a busca voltou: a estrutura sai e a lista entra no lugar
	}

	function renderAttractionList() {
		var panel = $('atr-list');
		var list = el('div'); // a lista nova, montada fora da tela (embaixo, só entra no lugar da aberta se mudou)
		var p = claqParts();
		var hint = '';
		var closed = state.claqClosed; // fechada: depois do Enter

		$('claq-combo').classList.toggle('is-open', !!flow.claquete && !closed);
		attrFieldIcon($('claq'), flow.attr);
		// o campo vazio, depois do clique: os projetos recentes no lugar da estrutura animada
		$('sc-claquete').classList.toggle('is-recentes', !!state.recentes && !flow.claquete);
		if (state.recentes && !flow.claquete) return renderRecentes(panel);

		if (!flow.claquete || closed) {
			panel.hidden = true;
			$('claq-hint').textContent = '';
			return;
		}

		(function () {
			// o Enter espera a busca: a lista de antes não vale para o texto de agora
			if (state.procurando) return list.appendChild(ATR.group('procurando as pastas…'));
			if (p.deep) {
				if (!flow.attr) {
					// mais de uma atração com esse nome: escolher qual (as pastas aparecem depois)
					var found = flow.matches.slice(0, LIST_MAX);
					var ano = ATR.anoDasRepetidas(flow.matches);

					list.appendChild(ATR.group(found.length ? 'escolha a atração' : 'nenhuma atração com esse nome'));
					found.forEach(function (match) {
						var igual = !!state.parecida && chaveDaAtracao(match) === state.parecida;
						var row = list.appendChild(ATR.row(matchIcon(match), match.name.toUpperCase(), notaDaLinha(match, igual), false, function () {
							if (match.noBase) return asNew(match);
							$('claq').value = match.name.toUpperCase() + '/' + claqParts().parts.slice(1).join('/'); // o campo de agora (a lista pode ser a de antes)
							flow.attr = match;
							lookup();
						}, match.display, ano(match)));

						if (igual) marcaLinha(row, match);
					});
				} else {
					var escolhida = flow.attr;

					// o campo já tem outra atração: nada da de antes até a busca responder
					if (!flow.walk && !state.buscaFalhou && !atracaoEscolhida(p)) return list.appendChild(ATR.group('procurando as pastas…'));

					// clicar na atração escolhida confirma: fica só com ela (sem pasta abaixo) e segue para o o que é.
					// para trocar de atração: o × do campo, ou apagar o nome
					list.appendChild(ATR.row(matchIcon(flow.attr), flow.attr.name.toUpperCase(), flow.attr.tipo || '', true, function () {
						$('claq').value = escolhida.name.toUpperCase();
						flow.attr = escolhida; // o começo do campo pode ter mudado com a lista ainda na tela
						flow.walk = null;
						collapseClaq(true);
					}, flow.attr.display, ATR.anoDasRepetidas(flow.matches)(flow.attr)));
					list.appendChild(ATR.sep());
					if (!flow.walk && !state.buscaFalhou) list.appendChild(ATR.group('procurando as pastas…'));
					else if (flow.walk) hint = levelRows(list, flow.walk, p.last, enterLevel, enterLevel);
				}
				return;
			}

			// sem a barra: os grupos (NO TRELLO, FILMES, ATRAÇÕES, a NOVA e projeto sem tipo…); o clique entra na atração (a
			// barra e as pastas dela)
			var other = null;
			var achadas = { matches: flow.matches, cards: flow.cards };

			// o Enter abriu os tipos com a lista ainda sem atrações, e agora elas chegaram: vale o que ele faria com esta
			// lista (a parecida marcada, não o tipo)
			var tipoRealcado = panel.querySelector('.tipo-chip.is-hover');

			if (state.tiposSemAtracoes && tipoRealcado && !state.novaFocus && state.listaDe === $('claq').value) {
				var agora = oQueOEnterFaz(p.first);

				if (agora.passo !== 'tipos') {
					state.tiposSemAtracoes = false;
					tipoRealcado.classList.remove('is-hover');
				}
				if (agora.passo === 'marca') {
					state.parecida = chaveDaAtracao(agora.atracoes[agora.i]);
					state.marcarParecida = true;
					state.enterValeDe = Date.now() + MARCA_VISTA_MS;
				}
			}

			state.firstPick = pickGroups(list, p.first, achadas, {
				parecida: state.parecida,
				attr: function (match, keepOpen) {
					enterAttraction(match, keepOpen);
				},
				card: pickCard,
				nova: pickNovaTipo,
				tail: function () {
					// sem tipos de projeto na configuração, a atração nova é o projeto sem tipo (e, com a barra, a pasta
					// nova dentro). "outra pasta…" fica só no output, onde troca a pasta
					other = list.appendChild(ATR.row(FOLDER_SVG, 'projeto sem tipo…', 'escolha a pasta', false, pickOtherFolder));
				}
			});

			// o Enter sem atração achada abriu os tipos: o primeiro chip (sem tipos, projeto sem tipo…) fica em realce e o
			// Enter cria nele (as setas andam pelos outros)
			if (state.novaFocus) {
				state.novaFocus = false;
				state.tiposSemAtracoes = !atracoesDaLista(p.first, achadas).length;
				(list.querySelector('.tipo-chip') || other).classList.add('is-hover');
			}
			hint = ''; // sem frase de ajuda: a lista já diz o que achou
		})();

		var marcada = list.querySelector('.is-hover'); // o tipo em realce (acima)

		if (!marcada && state.marcarParecida) marcada = list.querySelector('.is-parecida');
		else if (!marcada) marcada = marcadaDeAntes(panel, list);
		if (marcada) {
			marcada.classList.add('is-hover');
			PAD_COMBO.teclado(document); // o mouse parado em cima de outra não realça uma segunda
		}

		var marcou = state.marcarParecida && marcada;

		state.marcarParecida = false;
		state.listaDe = $('claq').value;
		// a mesma lista de antes (a busca de novo, com o mesmo resultado) fica como está: nada é redesenhado
		if (list.innerHTML !== panel.innerHTML) ATR.resize(panel, function () {
			panel.textContent = '';
			while (list.firstChild) panel.appendChild(list.firstChild);
		});
		panel.hidden = false;
		$('claq-hint').textContent = hint;
		// a que o Enter marcou fica à vista (a lista longa rola; o rodapé cobre o fim da tela)
		if (marcou && panel.contains(marcada)) {
			var aVista = function () {
				if (!marcada.classList.contains('is-hover') || !panel.contains(marcada)) return;
				marcada.scrollIntoView({ block: 'nearest' });
				clearFooter(marcada);
			};

			aVista();
			setTimeout(aVista, 380); // a lista ainda crescia até o tamanho dela
		}
	}

	// a opção pelo que ela é (o que está escrito e o caminho dela), não pela posição: a lista se refaz sozinha (os
	// filmes, os recentes) com a pessoa parada numa linha
	function chaveDaOpcao(it) {
		var titulo = it.querySelector('.combo-title') || it;

		return [it.className.replace(/\s*\bis-(hover|parecida)\b/g, ''), titulo.textContent, it.classList.contains('tipo-chip') ? '' : it.getAttribute('data-path') || it.title].join('\u0001');
	}

	// a lista refeita com o mesmo texto: a marca continua na mesma opção; se ela saiu (ou há duas iguais), nenhuma fica
	// marcada, e o Enter começa de novo
	function marcadaDeAntes(panel, list) {
		var antes = panel.hidden || state.listaDe !== $('claq').value ? null : panel.querySelector('.is-hover');

		if (!antes) return null;

		var chave = chaveDaOpcao(antes);
		var iguais = Array.prototype.filter.call(list.querySelectorAll('.combo-item, .tipo-chip'), function (it) {
			return chaveDaOpcao(it) === chave;
		});

		return iguais.length === 1 ? iguais[0] : null;
	}

	/* ---------- os grupos da lista: as regras num ponto só, depois da busca (o projeto novo e o editor) ---------- */

	// A lista da busca, em grupos, sempre nesta ordem:
	//   RECENTES  → os projetos recentes (.aep) que batem com o digitado, os seus antes, todos numa caixa que rola (as
	//               atrações ficam logo abaixo dela); sem nenhum, o grupo some
	//   NO TRELLO → os cards que batem com o digitado, um por linha: os do designer desta máquina primeiro ("seu"),
	//               depois os mais novos. o card de filme mostra o pôster e leva ao filme
	//   FILMES    → os recentes A PRODUZIR (exibição mais próxima em cima), depois os que JÁ TÊM PROJETO, depois os
	//               do índice; fora os que já estão num card
	//   ATRAÇÕES  → as do índice (e os tipos fixos), com o ícone do tipo, também as que têm card seu
	//   NOVA      → só os chips dos tipos
	// e, no fim, o que a janela acrescenta (h.tail: projeto sem tipo…). cada grupo mostra até LIST_MAX linhas e, se há
	// mais, "+N outros: continue digitando". h: { attr(match), card(card, target), nova(nova, base), tail(), parecida (a
	// chaveDaAtracao da que o Enter marcou: a linha dela e os tipos avisam que ela já existe) }
	// → a ação da primeira linha (o Tab completa com ela; o card de outra pessoa fica de fora), ou null
	function pickGroups(list, text, res, h) {
		var matches = res.matches || [];
		var first = null;
		var more = function (n) {
			if (n > 0) list.appendChild(el('p', 'combo-more', '+' + n + (n === 1 ? ' outro' : ' outros') + ': continue digitando'));
		};
		var take = function (fn) {
			if (!first) first = fn;
		};

		// RECENTES: os projetos recentes que batem com o digitado, acima de tudo (o clique abre o .aep), numa caixa que
		// rola: muitos não empurram as atrações para longe
		var recentes = recentesQueBatem(text);

		conferirOsQueAparecem(recentes);
		if (recentes.length) {
			var caixa = el('div', 'recentes-rolagem');

			list.appendChild(ATR.group(recentes.length > 1 ? 'recentes · ' + recentes.length : 'recentes'));
			recentes.forEach(function (r) {
				caixa.appendChild(recenteRow(r));
			});
			list.appendChild(caixa);
			list.appendChild(ATR.sep());
		}

		// NO TRELLO
		var cards = cardsDaLista(text, res);
		// o filme que já está num card seu não aparece de novo em FILMES
		var cardedFilm = {};

		// o card de outra pessoa não esconde o filme, e o Tab nunca completa com ele (escolher o card põe você nele ao
		// criar ou salvar: só com o clique)
		cards.forEach(function (x) {
			if (!x.mine) return;
			if (x.target.kind === 'film') cardedFilm[filmKey(x.target.film.name)] = true;
		});
		if (cards.length) {
			list.appendChild(ATR.group('no trello'));
			cards.slice(0, LIST_MAX).forEach(function (x) {
				var pick = function () {
					h.card(x.c, x.target);
				};

				if (x.mine) take(pick);
				list.appendChild(cardRow(x.c, x.target, x.mine, pick));
			});
			more(cards.length - LIST_MAX);
		}

		// FILMES: a produzir, já tem projeto e os do índice (sem a lista dos recentes); a exibição mais próxima em cima
		var rank = function (m) {
			if (!m.recent) return 2;

			return m.done ? 1 : 0;
		};
		var films = matches.filter(function (m) {
			return m.isFilm && !cardedFilm[filmKey(m.name)];
		}).sort(function (a, b) {
			return rank(a) - rank(b) || (a.exibIso || '9999').localeCompare(b.exibIso || '9999');
		});

		if (films.length) {
			list.appendChild(ATR.group('filmes'));
			films.slice(0, LIST_MAX).forEach(function (m) {
				var pick = function () {
					h.attr(m);
				};
				var row = m.recent ? filmRow(m, pick) : ATR.row(matchIcon(m), m.name.toUpperCase(), m.tipo || '', false, pick, m.display);

				take(function () {
					h.attr(m, true);
				});
				if (m.recent) row.title = m.display || '';
				list.appendChild(row);
			});
			more(films.length - LIST_MAX);
		}

		// ATRAÇÕES, também a que tem card seu
		var attrs = atracoesDaLista(text, res, cards);
		var ano = ATR.anoDasRepetidas(attrs);
		var parecida = null;

		if (attrs.length) {
			if (recentes.length || cards.length || films.length) list.appendChild(ATR.group(ATR.mode() === 'local' ? 'pastas' : 'atrações'));
			attrs.slice(0, LIST_MAX).forEach(function (m) {
				var pick = function () {
					h.attr(m);
				};

				take(function () {
					h.attr(m, true); // o Tab completa e fica aberto (as pastas dela)
				});

				var marcada = !parecida && !!h.parecida && chaveDaAtracao(m) === h.parecida;
				var row = list.appendChild(ATR.row(matchIcon(m), m.name.toUpperCase(), notaDaLinha(m, marcada), false, pick, m.display, ano(m)));

				if (!marcada) return;
				parecida = m;
				marcaLinha(row, m);
			});
			more(attrs.length - LIST_MAX);
		}

		if (!cards.length && !films.length && !attrs.length && !(state.bases.length && h.nova)) list.appendChild(ATR.group(ATR.mode() === 'local' ? 'nenhuma pasta do índice local com esse nome' : 'nenhuma atração ou filme com esse nome'));
		// modo local: de quando é a cópia do índice em uso (como no acessorista)
		if (ATR.copyNote()) list.appendChild(el('p', 'combo-more', ATR.copyNote()));
		if (cards.length || films.length || attrs.length) list.appendChild(ATR.sep());

		// NOVA: só os chips dos tipos; o tipo digitado no começo (vt …) vem marcado
		if (state.bases.length && h.nova) {
			var nova = novaFromText(text);

			list.appendChild(ATR.group('nova atração'));
			catChips(list, nova, h.nova, false, parecida ? 'já existe ' + parecida.name.toUpperCase() + '. é outra atração? escolha o tipo e ' + aepName(nova.name) + ' nasce ao lado dela.' : '');
			list.appendChild(ATR.sep());
		}
		if (h.tail) h.tail();

		return first;
	}

	// os cards do grupo NO TRELLO: os que batem com o texto, os seus antes, depois os mais novos
	function cardsDaLista(text, res) {
		return (res.cards || []).filter(function (c) {
			return cardHits(c, text);
		}).map(function (c) {
			return { c: c, target: cardTarget(c, res.matches || []), mine: isMine(c) };
		}).filter(function (x) {
			return x.target.kind !== 'skip';
		}).sort(function (a, b) {
			return (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || b.c.time - a.c.time;
		});
	}

	// as linhas do grupo ATRAÇÕES, na ordem da lista. a que tem card seu fica (o card é uma peça dela, e a atração é o
	// caminho para as outras), menos a do mês do card no tipo fixo, que o card já leva (a regra de sempre, o próximo mês,
	// fica)
	function atracoesDaLista(text, res, cards) {
		var carded = {};

		(cards || cardsDaLista(text, res)).forEach(function (x) {
			if (x.mine && x.target.kind === 'attr') carded[aepName(x.target.name)] = true;
		});

		return (res.matches || []).filter(function (m) {
			return !m.isFilm && !(carded[aepName(m.name)] && m.isFixed && m.month);
		});
	}

	// a linha da que já existe (state.parecida): a nota depois do tipo e, com a marca na linha, o que o Enter faz
	function notaDaLinha(m, existe) {
		return existe ? (m.tipo ? m.tipo + ' · ' : '') + 'já\u00a0existe' : m.tipo || '';
	}

	function marcaLinha(row, m) {
		var meta = row.querySelector('.combo-meta');

		row.classList.add('is-parecida');
		meta.classList.add('is-aviso');
		// só aparece com a marca na linha. a do índice sem tipo não tem onde entrar: o Enter leva aos tipos, com o nome dela
		meta.appendChild(el('span', 'combo-meta-tecla', m.noBase ? ' · Enter escolhe o tipo' : ' · Enter entra nela'));
	}

	function chaveDaAtracao(m) {
		return [aepName(m.name), m.path || ''].join('\u0001');
	}

	/* ---------- a atração nova direto no tipo (os chips embaixo da lista) ---------- */

	// o tipo digitado no começo (o nome ou o plural dele, com mais alguma palavra depois) marca o chip; o nome
	// da atração é sempre o texto todo: "novela guerreiros" → NOVELA GUERREIROS, com o tipo NOVELA marcado
	function novaFromText(text) {
		var raw = String(text || '').trim();
		var words = raw.split(/\s+/);
		var best = null;

		// o nome do tipo (uma ou mais palavras: MOOD MENSAL; a última pode vir no plural) e mais alguma depois
		state.bases.forEach(function (b) {
			var label = aepName(b.label).split(' ');

			if (!b.pattern || words.length <= label.length || (best && best.size >= label.length)) return;

			var ok = label.every(function (w, i) {
				var typed = aepName(words[i]);

				return typed === w || (i === label.length - 1 && (typed === w + 'S' || typed + 'S' === w));
			});

			if (ok) best = { base: b, size: label.length };
		});

		// o tipo no começo só marca o chip: o nome da atração é o texto todo, como foi digitado (vt reunião →
		// VT REUNIAO em VT; novela guerreiros → NOVELA GUERREIROS em NOVELA)
		if (best) return { name: raw.toUpperCase(), base: best.base };

		return { name: raw.toUpperCase(), base: null };
	}

	// o tipo sem {atracao} no caminho é a própria atração (MOOD MENSAL → …/MOOD MENSAL/2026/12 DEZEMBRO): entra
	// na busca quando o digitado bate com o nome dela (cada palavra é o começo de uma palavra do nome), antes das
	// achadas e no lugar da de mesmo nome do índice
	function fixedBases() {
		return state.bases.filter(function (b) {
			return b.pattern && b.pattern.indexOf('{atracao}') < 0;
		});
	}

	function withFixed(text, matches) {
		var words = aepName(text).split(' ').filter(Boolean);

		if (!words.length) return matches;

		var fixed = fixedBases().filter(function (b) {
			var label = aepName(b.label).split(' ');

			return words.every(function (w) {
				return label.some(function (l) {
					return l.indexOf(w) === 0;
				});
			}) || matches.some(function (m) {
				return aepName(m.name) === aepName(b.label);
			});
		}).map(function (b) {
			// a atração do índice com o mesmo nome dá o card do Trello (se tem); o mês escrito no card (JANEIRO NA GLOBO)
			// vale mais que a data de hoje na regra do tipo (a pasta e o .aep)
			var same = matches.filter(function (m) {
				return aepName(m.name) === aepName(b.label);
			})[0];
			var card = same && same.trello ? same.trello : null;
			var month = card ? ATR.monthOf(card.claq) : null;

			var fixed = [Object.assign(novaAttr(b.label, b, month), { isNewAttr: false, isFixed: true, trello: card, month: month })];

			// o card é de outro mês (JANEIRO, em novembro): a regra de sempre (o próximo mês) continua na lista
			if (month && month.index !== (new Date().getMonth() + 1) % 12) fixed.push(Object.assign(novaAttr(b.label, b), { isNewAttr: false, isFixed: true }));

			return fixed;
		}).reduce(function (all, list) {
			return all.concat(list);
		}, []);

		if (!fixed.length) return matches;

		return fixed.concat(matches.filter(function (m) {
			return !fixed.some(function (f) {
				return aepName(f.name) === aepName(m.name);
			});
		}));
	}

	// o output de uma atração do tipo: o padrão de OUTPUT preenchido e, se ele não tem a {atracao} e o caminho do
	// projeto tem, o que o caminho tem da pasta da atração em diante (FIM DE ANO/{ano} + RETROSPECTIVA 2026): duas
	// atrações nunca caem na mesma pasta de output. sem padrão de OUTPUT, sem output
	function typeOut(base, name, year, month) {
		if (!base || !base.outPattern) return '';

		var out = fillPattern(base.outPattern, name, base.label, year, month);
		var segs = patternSegs(base);
		var from = outFrom(base);

		if (from < 0 || base.outPattern.indexOf('{atracao}') >= 0) return out;

		return out.replace(/[\\\/]+$/, '') + '/' + fillPattern(segs.slice(from).join('/'), name, base.label, year, month);
	}

	function patternSegs(base) {
		return String(base.pattern || '').replace(/\\/g, '/').split('/');
	}

	// o nível do caminho do tipo de onde o output passa a seguir a pasta do projeto: o da {atracao} ou, antes dele, o
	// primeiro com um token que o output não tem (o {ano} de …/FIM DE ANO/{ano}/{atracao} com o output …/FIM DE ANO).
	// -1: o caminho sem {atracao}
	function outFrom(base) {
		var segs = patternSegs(base);
		var at = segs.map(function (seg) {
			return seg.indexOf('{atracao}') >= 0;
		}).indexOf(true);

		if (at < 0 || base.outPattern.indexOf('{atracao}') >= 0) return at;
		for (var i = 0; i < at; i++) {
			var tokens = segs[i].match(/\{[a-z_]+\}/g) || [];

			if (tokens.some(function (t) {
				return base.outPattern.indexOf(t) < 0;
			})) return i;
		}

		return at;
	}

	// o output da atração do índice sem output no índice: a pasta de output do tipo mais o que a pasta do projeto
	// dela (here, já no ano do projeto) tem da pasta da atração em diante (…/FIM DE ANO/2026/FESTA ANUAL 2026), como
	// a atração nova (typeOut)
	function indexOut(base, name, here) {
		if (!base || !base.outPattern) return '';

		var from = outFrom(base);

		if (from < 0) return typeOut(base, name);

		var tail = String(here || '').replace(/\\/g, '/').replace(/\/+$/, '').split('/').slice(-(patternSegs(base).length - from));
		var outSegs = String(base.outPattern).replace(/\\/g, '/').split('/');
		var cut = outSegs.map(function (seg) {
			return seg.indexOf('{atracao}') >= 0;
		}).indexOf(true);
		var head = fillPattern(cut < 0 ? base.outPattern : outSegs.slice(0, cut).join('/'), name, base.label);

		return head.replace(/[\\\/]+$/, '') + '/' + tail.join('/');
	}

	// a atração nova num tipo, como uma achada: o caminho com os tokens (o ano no fim), e o que vier depois da
	// barra fica dentro dele (ATRAÇÃO/2026/QUADRO)
	function novaAttr(name, base, month) {
		var path = fillPattern(base.pattern, name, base.label, '', month);

		return { name: name, path: path, display: displayPath(path), out: typeOut(base, name, '', month), base: base, tipo: base.label, newOrg: true, isNewAttr: true };
	}

	// o caminho de um tipo para a atração nova, com a pasta da atração em diante em destaque
	function novaPathLine(node, nova, base) {
		node.textContent = '';
		if (!base) {
			node.textContent = 'escolha o tipo';
			return;
		}

		var r = entradaNoTipo(base, nova.name, flow.matches);
		var name = r.attr ? r.attr.name : '…';
		var full = displayPath(r.attr ? r.attr.path : fillPattern(base.pattern, name, base.label));

		// o tipo fixo: a pasta do tipo e, em destaque, o quadro que o nome digitado vira (sem ele, a pasta do tipo)
		if (base.pattern.indexOf('{atracao}') < 0) {
			var quadro = r.campo.split('/').slice(1).filter(Boolean).join('/');

			if (quadro) {
				node.appendChild(el('span', null, full + '/'));
				node.appendChild(el('b', null, quadro));
				return;
			}
			node.appendChild(el('span', null, full.slice(0, full.lastIndexOf('/') + 1)));
			node.appendChild(el('b', null, full.slice(full.lastIndexOf('/') + 1)));
			return;
		}

		var head = displayPath(fillPattern(base.pattern.slice(0, base.pattern.indexOf('{atracao}')), name, base.label));
		var cut = full.indexOf(head) === 0 ? head.length : full.lastIndexOf('/') + 1;

		node.appendChild(el('span', null, full.slice(0, cut)));
		node.appendChild(el('b', null, full.slice(cut)));
	}

	// onPick(nova, base): o clique num chip (sem ele, cria a atração nova na claquete). keep: os chips na ordem da
	// configuração (o escolhido não sobe). aviso: a atração parecida que já existe, na linha embaixo dos chips (com o
	// mouse num chip, o caminho dele aparece no lugar)
	function catChips(list, nova, onPick, keep, aviso) {
		var grid = el('div', 'tipo-chips');
		var line = el('p', 'tipo-path');
		var foot = el('div', 'tipo-linha');
		var bases = state.bases.filter(function (b) {
			return b.pattern;
		});

		// a digitada vem primeiro
		if (nova.base && !keep) bases = [nova.base].concat(bases.filter(function (b) {
			return b !== nova.base;
		}));
		bases.forEach(function (b) {
			var chip = el('button', 'tipo-chip' + (b === nova.base ? ' is-on' : ''));

			chip.type = 'button';
			chip.innerHTML = (PAD_UTIL.tipoIcon(b.icon) || FOLDER_SVG) + '<span></span>';
			chip.lastChild.textContent = b.label;
			chip.title = b.offline ? 'a pasta do tipo não está acessível: vai para a pasta deste computador' : '';
			chip.addEventListener('mousedown', function (e) {
				e.preventDefault(); // o campo não perde o foco
			});
			chip.addEventListener('mouseenter', function () {
				novaPathLine(line, nova, b);
				foot.classList.add('is-caminho');
			});
			chip.addEventListener('mouseleave', function () {
				novaPathLine(line, nova, nova.base);
				foot.classList.remove('is-caminho');
			});
			chip.addEventListener('click', function () {
				(onPick || pickNovaTipo)(nova, b);
			});
			grid.appendChild(chip);
		});
		novaPathLine(line, nova, nova.base);
		list.appendChild(grid);
		if (!aviso) return list.appendChild(line);

		var note = el('p', 'tipo-aviso');

		note.innerHTML = WARN_SVG;
		note.appendChild(el('span', null, aviso));
		foot.appendChild(line);
		foot.appendChild(note);
		list.appendChild(foot);
	}

	// o nome digitado entra no tipo, num ponto só (o chip do projeto novo, o do card e o do editor): a regra em
	// regras/entrada-no-tipo.js, a tabela em docs/projetista-fluxo.md. matches: as atrações achadas (a do tipo com o
	// mesmo nome é usada, sem cadastrar outra); extra: o que a atração leva a mais (a do card).
	// → { passo, campo, attr (a atração do campo; null em pedir-nome) }
	function entradaNoTipo(base, nome, matches, extra) {
		var doTipo = (matches || []).filter(function (m) {
			return !m.isFilm && !m.isFixed && !m.noBase && m.base && m.base.label === base.label;
		});
		var d = ENTRADA.decidir({ pattern: base.pattern, label: base.label, nome: nome, arquivo: !!base.filePattern, atracoes: doTipo.map(function (m) {
			return m.name;
		}), chave: aepName, pasta: folderName, nomeDaAtracao: aepName });
		var attr = null;

		if (d.forma === 'fixo') attr = Object.assign(novaAttr(base.label, base), { isNewAttr: false, isFixed: true }, extra);
		else if (d.existente) attr = Object.assign({}, doTipo.filter(function (m) {
			return m.name === d.existente;
		})[0], extra);
		else if (d.passo !== 'pedir-nome') attr = Object.assign(novaAttr(d.atracao, base), extra);

		return { passo: d.passo, campo: d.campo, attr: attr };
	}

	// o campo do projeto novo com o que a regra deu: entra (as pastas do último nível) ou, no passo o-que-e, recolhe
	function enterType(r) {
		state.settleAll = r.passo === 'o-que-e';
		state.campoDoDisco = true; // as pastas que já existem entram no campo com o nome que têm no disco (com acento)
		enterAttraction(r.attr, false, r.campo);
	}

	// escolher o tipo: a atração nova entra como uma achada (o nome e a barra; dá para seguir com os quadros)
	function pickNovaTipo(nova, base) {
		var guardados = state.niveisDaNova;
		var nome = guardados && guardados.nome === aepName(nova.name) ? guardados.campo : nova.name;
		var r = entradaNoTipo(base, nome, flow.matches);

		state.niveisDaNova = null;

		if (r.passo === 'pedir-nome') return $('claq').focus();
		if (r.attr.isNewAttr) {
			var atracoes = atracoesDaLista(claqParts().first, { matches: flow.matches, cards: flow.cards });

			ATR.pref(ATR.PREF_BASE, base.label); // o tipo da atração nova fica lembrado (o seletor dos templates usa)
			r.attr.semConferir = !!state.buscaFalhou; // sem a lista: a conferência é quando a busca responder
			r.attr.conferida = !state.buscaFalhou;
			r.attr.parecida = atracoes[BUSCA.parecida(r.attr.name, atracoes)] || null; // o aviso até criar (renderParecida)
		}
		enterType(r);

		var input = $('claq');

		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);
	}

	// abre os tipos da atração nova na lista (a linha "nova atração" com os chips), com o primeiro em realce: o Enter
	// cria nele. again: o texto do campo mudou (a busca de novo). tarde: como no marcaParecida
	function openNova(again, tarde) {
		var input = $('claq');

		state.parecida = '';
		state.novaFor = aepName(claqParts().first);
		state.novaOpen = true;
		state.novaFocus = true;
		state.enterValeDe = tarde ? Date.now() + MARCA_VISTA_MS : 0;
		state.claqClosed = false;
		if (again) lookup();
		else renderAttractions();
		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);
	}

	// o Enter com uma atração parecida na lista: a primeira linha de ATRAÇÕES marcada, com o aviso de que já existe. o
	// Enter de novo entra nela (comboKeys); a seta ou o clique num tipo cria a nova ao lado. tarde: a lista chegou depois
	// do Enter (a rede lenta), e um Enter que já vinha no caminho não vale antes de dar para ver a marca
	function marcaParecida(m, tarde) {
		var input = $('claq');

		state.parecida = chaveDaAtracao(m);
		state.marcarParecida = true;
		state.enterValeDe = tarde ? Date.now() + MARCA_VISTA_MS : 0;
		state.claqClosed = false;
		renderAttractions();
		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);
	}

	// projeto sem tipo…: o navegador de pastas. a escolhida é a pasta do projeto e o nome digitado é o
	// nome dele (o .aep é ele + o o que é); sem nome digitado, o da pasta. o campo recolhe e segue para o o que é (com
	// a barra, as pastas dela)
	function pickOtherFolder() {
		var picked = PAD_BRIDGE.pickFolder('Pasta do projeto');

		if (!picked) return $('claq').focus();

		var name = claqParts().first || picked.replace(/[\\\/]+$/, '').split(/[\\\/]/).pop();

		state.settleAll = true;
		enterAttraction({ name: name, path: picked, display: picked, out: '', tipo: 'outra pasta', isCustom: true });
	}

	/* ---------- o card escolhido (passo 2): a atração, o filme ou a atração nova tirada da claquete ---------- */

	// o card só aponta (ADR 0001): a atração (o campo mostra o nome dela, nunca a claquete), o filme (a pasta do filme)
	// ou, sem atração, uma atração nova com o nome sugerido. o ano escrito na claquete vira o ano do projeto (pelo card)
	async function pickCard(c, target) {
		var y = target.kind === 'film' ? 0 : cardYear(c.claq);

		state.card = c;
		state.cardMark = true; // o primeiro plano marca o .aep do card, se só um bate
		state.cardNova = null;
		flow.what = '';
		$('arq-what').value = '';
		if (y) {
			ATR.setYear(y);
			state.yearBy = 'card';
			state.cardYear = y;
			state.folderCache = {};
			state.newTails = {};
		}
		if (target.kind === 'nova') return startCardNova(c, target.name);

		var seq = state.lookupSeq;
		var vez = refazDestino();
		var attr = target.kind === 'film' ? target.attr : await cardAttr(c, target);

		destinoRefeito(vez);
		// o campo mudou (ou foi limpo) enquanto a atração do card era procurada: o clique não vale mais
		if (seq !== state.lookupSeq || state.card !== c) return;
		// a atração do card que a busca não acha (cadastrada depois da cópia do índice): o nome é o dela, nunca o tirado
		// da claquete, e só falta o tipo (ela já está no banco: o criar não cadastra outra)
		if (!attr && target.kind !== 'film' && c.atr) return startCardNova(c, aepName(c.atr), true);
		if (!attr) return startCardNova(c, target.kind === 'film' ? aepName(target.film.name) : suggestName(c.claq));
		state.settleAll = true;
		enterAttraction(atYear(attr));
	}

	// o card sem atração: a atração nova, com o nome tirado da claquete (editável) e os chips dos tipos embaixo do campo.
	// fromAtr: a atração do card que a busca não achou (o nome é o dela e ela não é cadastrada de novo)
	function startCardNova(c, name, fromAtr) {
		state.card = c;
		state.cardNova = { name: name, base: null, fromAtr: !!fromAtr };
		flow.attr = null;
		flow.walk = null;
		$('claq').value = name;
		flow.claquete = name;
		state.claqClosed = true;
		renderAttractions();
		updatePick();
		setTimeout(function () {
			var input = $('card-nova-name');

			if (input) {
				input.focus();
				input.select();
			}
		}, 30);
	}

	// a atração do card (fromAtr) com o nome dela no campo: é ela, já no banco (o criar não cadastra outra). o nome
	// trocado no campo vira uma atração nova
	function cardAtrKept() {
		var cn = state.cardNova;

		return !!(cn && cn.fromAtr && state.card && aepName(cn.name) === aepName(state.card.atr));
	}

	// o tipo da atração nova do card: entra nela como uma atração nova dos chips
	async function pickCardNovaType(nova, base) {
		var cn = state.cardNova;

		if (!cn) return;

		var matches = await atracoesDoNome(cn.name);

		if (state.cardNova !== cn) return;

		var r = entradaNoTipo(base, cn.name, matches, { cardAtr: cardAtrKept() });

		// o nome igual ao tipo (FIM DE ANO no FIM DE ANO) espera o nome da atração: o foco volta ao nome do card
		if (r.passo === 'pedir-nome') return $('card-nova-name').focus();
		cn.base = base;
		enterType(r);
	}

	// as atrações achadas pelo nome do card (a primeira parte, antes da barra), não as da busca de antes: o nome trocado
	// para uma atração que já existe no tipo entra nela, sem cadastrar outra
	async function atracoesDoNome(nome) {
		try {
			return (await searchAll(aepName(String(nome).split('/')[0]))).matches;
		} catch (err) {
			return flow.matches;
		}
	}

	// o nome do card trocado depois do tipo: o campo e o caminho refeitos pela mesma regra do chip, sem tirar o foco do
	// nome (o campo fica recolhido; as pastas do caminho vêm do walkPath)
	async function retypeCardNova() {
		var cn = state.cardNova;
		var seq = dropLookup();
		var vez = refazDestino(retypeCardNova);
		var matches = cn.base ? await atracoesDoNome(cn.name) : [];

		if (seq !== state.lookupSeq || state.cardNova !== cn) return;

		var r = cn.base ? entradaNoTipo(cn.base, cn.name, matches, { cardAtr: cardAtrKept() }) : null;
		// sem nome, nada a criar: nunca a pasta e o .aep do próprio tipo (CARNAVAL.aep); o Enter mostra as pastas do tipo
		var ok = r && r.passo !== 'pedir-nome' && !!aepName(cn.name);
		var campo = ok ? r.campo.replace(/\/+$/, '') : aepName(cn.name);

		$('claq').value = campo;
		flow.claquete = campo;
		flow.attr = ok ? r.attr : null;
		flow.walk = null;

		var p = claqParts();
		var walk = p.deep && flow.attr ? await walkDoCampo(flow.attr, p) : null;

		if (seq !== state.lookupSeq) return;
		flow.walk = walk;
		avisaNomes();
		destinoRefeito(vez);
		updatePick();
	}

	// o Enter no nome do card, com o tipo escolhido: o passo do chip (F3 e F4 da tabela): o campo entra com a barra e
	// mostra as pastas do último nível (sem pastas dentro, recolhe para o o que é)
	async function enterCardNova() {
		var cn = state.cardNova;
		var seq = dropLookup();
		var vez = refazDestino(enterCardNova);
		var matches = await atracoesDoNome(cn.name);

		if (seq !== state.lookupSeq || state.cardNova !== cn) return;
		destinoRefeito(vez);

		var r = entradaNoTipo(cn.base, cn.name, matches, { cardAtr: cardAtrKept() });

		if (r.passo === 'pedir-nome') return $('card-nova-name').focus();
		enterType(r);
	}

	function clearCard() {
		state.card = null;
		state.cardNova = null;
		state.cardMark = false;
		// o ano que veio da claquete do card volta para o de agora (o trocado à mão fica)
		if (state.yearBy === 'card') {
			if (ATR.projectYear() === state.cardYear) ATR.setYear(0);
			state.yearBy = '';
			state.folderCache = {};
			state.newTails = {};
		}
	}

	// o card escolhido, embaixo do campo, só como referência: a claquete, o designer (ou "seu"), a atração e o status.
	// o card sem atração ganha embaixo o nome sugerido (editável) e os chips dos tipos
	function renderCardInfo() {
		var box = $('card-info');
		var nova = $('card-nova');
		var c = state.card;
		var show = !!c && state.claqClosed;

		box.hidden = !show;
		nova.hidden = !(show && state.cardNova);
		if (!show) return;

		var key = [c.card, c.claq, flow.attr ? flow.attr.name : '', state.cardNova ? state.cardNova.name + '|' + (state.cardNova.base ? state.cardNova.base.label : '') : ''].join('|');

		if (box.dataset.key !== key) {
			var text = el('span', 'card-info-text');
			var sub = el('span', 'card-info-sub');
			var film = cardFilm(c);
			var what = film ? 'leva ao filme' : state.cardNova && !state.cardNova.fromAtr ? 'sem atração' : c.atr ? (flow.attr ? flow.attr.name : c.atr).toUpperCase() : '';

			box.dataset.key = key;
			box.textContent = '';
			box.insertAdjacentHTML('afterbegin', '<span class="card-icon">' + TRELLO_SVG + '</span>');
			text.appendChild(el('b', null, String(c.claq).toUpperCase()));
			sub.appendChild(document.createTextNode(c.des ? 'card de ' : 'card'));
			if (c.des) sub.appendChild(el('b', null, c.des));
			if (isMine(c)) sub.appendChild(el('span', 'card-mine', 'seu'));
			if (what) sub.appendChild(document.createTextNode(' · ' + what));
			text.appendChild(sub);
			box.appendChild(text);

			var tag = statusTag(c.st);

			if (tag) box.appendChild(tag);
			box.title = 'o card só aponta a atração: o nome do .aep não vem da claquete';
		}

		if (!state.cardNova) return;

		var cn = state.cardNova;
		var nkey = cn.base ? cn.base.label : '';

		// o campo do nome fica (o foco e o cursor não se perdem enquanto se digita); os chips são refeitos
		if (!nova.dataset.ready) {
			nova.dataset.ready = '1';
			nova.textContent = '';
			nova.appendChild(el('p', 'wz-title card-nova-title'));

			var field = el('div', 'has-field-icon');
			var input = el('input', 'cfg-input');

			input.id = 'card-nova-name';
			input.type = 'text';
			input.spellcheck = false;
			input.autocomplete = 'off';
			input.setAttribute('aria-label', 'Nome da atração nova');
			field.insertAdjacentHTML('afterbegin', '<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>');
			field.appendChild(input);
			nova.appendChild(field);
			nova.appendChild(el('div', 'card-nova-chips'));
			input.addEventListener('input', function () {
				if (!state.cardNova) return;
				state.cardNova.name = this.value.trim().toUpperCase(); // a barra fica: é nível, como no chip
				// com o tipo escolhido, a pasta e o .aep acompanham o nome
				retypeCardNova();
			});
			input.addEventListener('keydown', function (e) {
				if (e.key === 'Enter' && !compondo(e) && state.cardNova && state.cardNova.base) {
					e.preventDefault();
					enterCardNova();
				}
			});
		}

		var nameInput = $('card-nova-name');

		// a atração do card que a busca não achou: só falta o tipo; sem atração no card, o nome vem da claquete
		nova.querySelector('.card-nova-title').textContent = cardAtrKept() ? 'ATRAÇÃO DO CARD · ESCOLHA O TIPO' : 'NOVA ATRAÇÃO · NOME TIRADO DA CLAQUETE';

		if (document.activeElement !== nameInput && aepName(nameInput.value) !== aepName(cn.name)) nameInput.value = cn.name;
		if (nova.dataset.key === nkey + '|' + state.bases.length) return;
		nova.dataset.key = nkey + '|' + state.bases.length;

		var chips = nova.querySelector('.card-nova-chips');

		chips.textContent = '';
		catChips(chips, { name: cn.name, base: cn.base }, pickCardNovaType, true);
	}

	// a atração no ano do projeto (o chip do ano): a pasta do índice com o ano trocado (BBB 2026 → BBB 2027), a do
	// tipo refeita com o {ano}; o filme e outra pasta ficam como estão. a escolha não se perde
	function atYear(a) {
		if (!a || a.isFilm || a.isCustom) return a;
		if (a.isFixed && a.base) return Object.assign({}, a, novaAttr(a.base.label, a.base, a.month), { isNewAttr: false, isFixed: true });
		if (a.isNewAttr && a.base) return Object.assign({}, a, novaAttr(a.name, a.base));

		var name = a.name.toUpperCase();
		var out;

		if (a.fromIndex && a.oldPath) {
			var here = noAnoDoProjeto(a.oldPath, a.name, a.oldPath, a.oldOut, a.base);

			out = a.oldOut ? noAnoDoProjeto(a.oldOut, a.name, a.oldPath, a.oldOut, a.base) : a.base && a.base.outPattern ? indexOut(a.base, name, here) : a.out;

			return Object.assign({}, a, { path: here, display: displayPath(here), out: out, yearFolder: yearFolderOf(here, name, yearlyBase(a.base)) });
		}
		if (a.newOrg && a.base) {
			var path = fillPattern(a.base.pattern, name, a.base.label);

			return Object.assign({}, a, { path: path, display: displayPath(path), out: typeOut(a.base, name) });
		}

		return a;
	}

	// Enter no campo: com a barra, fica o caminho digitado (o que existe é usado, o resto é novo) e segue para o o que
	// é; sem a barra, o que a regra diz (BUSCA.enter, a tabela em docs/projetista-fluxo.md): a de nome igual (entra
	// nela), a nova no tipo digitado no começo (vt reunião), a parecida marcada na lista ou, sem nenhuma, os tipos da
	// atração nova (o Enter de novo cria no primeiro). tarde: a lista chegou depois do Enter
	function claqEnter(tarde) {
		var p = claqParts();

		if (!flow.claquete) return;

		var escolhida = atracaoEscolhida(p);

		if (state.buscaFalhou && !escolhida) {
			if (tarde) return; // a busca que ele esperava falhou: o aviso já está no rodapé
			lookup();

			return enterComALista();
		}

		var falhou = state.buscaFalhou;

		// segue sem o destino: procura de novo por trás, e ele aparece quando a busca responder
		if (falhou && !flow.walk) lookup();
		// a atração já escolhida e nada depois da barra (ou a busca que falhou): as pastas que ainda não chegaram não mudam nada
		else if (leituraDoCampo.noAr() && !(escolhida && (!p.last || falhou))) return enterComALista();

		if (p.deep) {
			if (!flow.attr) return; // escolher a atração na lista

			var first = firstLevelName(flow.walk, p.last);

			if (first) {
				$('claq').value = p.parts.slice(0, -1).join('/') + '/' + first;
				lookup();

				// a pausa e até 3 s da resposta. digitar, colar ou o Esc no meio cancela
				return leituraDoCampo.espera(LOOKUP_MS + 40 + 3000, true).then(function (res) {
					if (res !== 'largada') claqEnter(true);
				});
			}
			state.claqClosed = true;
			// a barra do fim sai (o campo fica com o caminho), menos a da atração sozinha (ATRAÇÃO/: sem ela, voltaria à busca)
			var trimmed = $('claq').value.replace(/\/+\s*$/, '');

			if (trimmed.indexOf('/') >= 0) $('claq').value = trimmed;
			renderAttractions();
			updatePick();
			return $('arq-what').focus();
		}

		var d = oQueOEnterFaz(p.first);

		if (d.passo === 'entra') return enterAttraction(flow.matches[d.i]);
		if (d.passo === 'tipo') return pickNovaTipo(d.typed, d.typed.base);
		if (d.passo === 'marca') return marcaParecida(d.atracoes[d.i], tarde);
		openNova(false, tarde);
	}

	// a regra (BUSCA.enter) com a lista de agora. → { passo, i, typed (o digitado, com o tipo do começo), atracoes }
	function oQueOEnterFaz(first) {
		var typed = state.bases.length ? novaFromText(first) : null;
		var atracoes = atracoesDaLista(first, { matches: flow.matches, cards: flow.cards });
		var nomes = function (list) {
			return list.map(function (m) {
				return m.name;
			});
		};

		return Object.assign(BUSCA.enter({ digitado: first, achadas: nomes(flow.matches), atracoes: nomes(atracoes), tipoNoComeco: !!(typed && typed.base && aepName(typed.name)) }), { typed: typed, atracoes: atracoes });
	}

	// o Enter (ou o Tab) antes de a lista do texto de agora chegar: espera por ela (nunca decide com a de antes) e vale uma
	// vez só, por mais que se repita. outra tecla, outro texto ou o campo recolhido no meio da espera: não vale mais.
	// depois é o que ele faz com a lista (sem ele, o claqEnter)
	function enterComALista(depois) {
		var pend = state.enterPendente = { texto: $('claq').value, tab: !!depois }; // o de antes, se havia, deixa de esperar

		setTimeout(function () {
			if (state.enterPendente !== pend || !leituraDoCampo.noAr() || state.claqClosed || state.screen !== 'claquete') return;
			state.procurando = true;
			renderAttractions();
		}, ESPERA_VISTA_MS);
		leituraDoCampo.espera(ENTER_ESPERA_MS, true).then(function (res) {
			if (state.enterPendente !== pend) return;

			var vale = $('claq').value === pend.texto && !state.claqClosed && state.screen === 'claquete';

			largaEnter();
			if (!vale || res === 'largada') return;
			if (res !== 'demorou') {
				(depois || claqEnter)(true);
				if (pend.enter) claqEnter(true); // o Enter que veio depois do Tab
			} else {
				// não respondeu: como a busca que falhou (o Enter de novo procura de novo). se ela ainda chegar, a lista entra
				state.buscaFalhou = true;
				flow.matches = [];
				flow.walk = null; // era do texto de antes
				renderAttractions();
				avisoDaBusca(ATR.SEM_INDICE);
			}
		});
	}

	// ninguém mais espera a lista: a de antes volta ao lugar do "procurando…"
	function largaEnter() {
		state.enterPendente = null;
		leituraDoCampo.desiste();
		if (!state.procurando) return;
		state.procurando = false;
		if (state.screen === 'claquete') renderAttractions();
	}

	// espera test() ficar verdadeiro, de 40 em 40 ms, até ms
	function waitUntil(test, ms) {
		var end = Date.now() + ms;

		return new Promise(function (resolve) {
			var tick = function () {
				if (test() || Date.now() > end) return resolve();
				setTimeout(tick, 40);
			};

			tick();
		});
	}

	/* ---------- o destino: a atração (a achada, a nova dos chips ou outra pasta) e as pastas ---------- */

	// o destino, com a pasta do projeto trocada no clique do caminho (state.pathCustom), enquanto o resto da escolha
	// for o mesmo
	function currentPick() {
		var pick = standardPick();

		if (!pick) return null;
		pick.standardKey = [pick.name, pick.path, pick.quadro].join('|');
		pick.standardPath = pick.path;
		// o pedido da janela PROMeiro com a pasta do projeto: o primeiro destino fica com ela, como a escolhida à mão
		if (state.pastaDoPedido) {
			state.pathCustom = { from: pick.standardKey, path: state.pastaDoPedido, promeiro: true };
			state.pastaDoPedido = '';
		}
		if (!state.pathCustom || state.pathCustom.from !== pick.standardKey) return pick;

		return Object.assign(pick, { path: state.pathCustom.path, display: displayPath(state.pathCustom.path), segs: [], custom: true, promeiro: !!state.pathCustom.promeiro });
	}

	// o destino do padrão: a atração (e as pastas abaixo dela) e o caminho que ela ou o tipo dão
	function standardPick() {
		var p = claqParts();

		if (p.deep && flow.attr && flow.walk) {
			var segs = flow.walk.segs;

			return { name: flow.attr.name, path: segs.length ? flow.walk.path : flow.attr.path, display: displayPath(segs.length ? flow.walk.path : flow.attr.path), out: outWithSegs(flow.attr.out, segs), outFrom: flow.attr.out || '', quadro: segs.map(function (s) {
				return s.name;
			}).join('/'), segs: segs, base: flow.walk.base, fileName: attrFileName(flow.attr), trello: flow.attr.trello || null };
		}
		// a atração escolhida, sem pastas abaixo (o campo só com o nome dela)
		if (!p.deep && flow.attr && aepName(flow.attr.name) === aepName(p.first)) return { name: flow.attr.name, path: flow.attr.path, display: displayPath(flow.attr.path), out: flow.attr.out || '', outFrom: flow.attr.out || '', quadro: '', segs: [], fileName: attrFileName(flow.attr), trello: flow.attr.trello || null };

		return null;
	}

	// o nome do .aep do tipo (aba TIPOS DE PROJETO > ARQUIVO, com tokens): na atração criada pelo tipo (a fixa, a
	// nova dos chips); a que já existe no índice fica com o nome dela, ou com o da pasta dela com o ano (yearFolderOf)
	function attrFileName(attr) {
		var filled = attr && attr.filmFile ? attr.filmFile : ''; // o filme: o título com o ano (resolveFilms)

		if (!filled && attr && attr.fromIndex && attr.yearFolder) return ATR.aepFileName(attr.yearFolder);

		if (!filled && (!attr || !attr.base || !attr.base.filePattern || attr.fromIndex)) return '';
		if (!filled) filled = fillPattern(attr.base.filePattern, attr.name, attr.base.label, '', attr.month);

		// com {o_que_e}: o token fica (o o que é entra no lugar dele, em localFile e no host); o resto já normalizado
		return filled.split(WHAT_TOKEN).map(ATR.aepFileName).join(filled.indexOf(WHAT_TOKEN) >= 0 ? ' ' + WHAT_TOKEN + ' ' : '').trim();
	}

	// {o_que_e}: o que se digita depois da atração. vale no nome do .aep (aba TIPOS DE PROJETO > ARQUIVO) e na pasta de output
	var WHAT_TOKEN = '{o_que_e}';

	// a pasta de output com o o que é no lugar do token; sem o que é, o pedaço some (…/ATRACAO/{o_que_e} → …/ATRACAO)
	function fillWhat(path) {
		var p = String(path || '');

		if (p.indexOf(WHAT_TOKEN) < 0) return p;

		var lead = /^[\\\/]+/.exec(p);

		return (lead ? lead[0] : '') + p.slice(lead ? lead[0].length : 0).split(WHAT_TOKEN).join(aepName(flow.what)).split(/[\\\/]/).map(function (seg) {
			return seg.replace(/\s+/g, ' ').trim();
		}).filter(Boolean).join(p.indexOf('/') < 0 && p.indexOf('\\') >= 0 ? '\\' : '/');
	}

	// o destino mudou: o plano (o nome do .aep, o que já existe, o output) é refeito
	function updatePick() {
		avisaNomes(true); // o campo que tinha o nome ruim mudou
		var pick = currentPick();
		var key = pick ? [pick.name, pick.path, pick.quadro || ''].join('|') : '';

		// a atração já está escolhida: o "escolha a atração do projeto" que ficou no rodapé não vale mais
		if (pick && /PAD_090/.test($('proj-status').textContent)) {
			status('');
			state.avisoDaBusca = '';
		}
		$('criar-go').disabled = !!state.espera || !pick || !!(key === state.pickKey && state.plan && state.plan.unread);
		if (key === state.pickKey) return renderDest();

		state.pickKey = key;
		clearReadNotice();
		// o plano que ainda não voltou era da escolha de antes: não vale mais (planCriar confere)
		clearTimeout(state.planTimer);
		state.planTimer = null;
		state.planSeq++;
		state.planBusy = false;
		state.openFile = ''; // outra pasta: o projeto marcado na lista sai
		state.openAuto = false;
		state.sameOff = '';
		state.filesAll = false;
		$('claq-rest').classList.remove('is-opening');
		flow.pick = pick;
		state.plan = null;

		var pedido = state.pedidoAberto || state.pedido;

		if (pedido && pick && aepName(pick.name) !== pedido.attr) cancelPedido();
		// a lista JÁ NA PASTA era da pasta de antes: sai até o plano novo chegar
		$('arq-files').hidden = true;
		if (!pick) {
			renderDest();
			renderFile();
			return renderOut();
		}

		// a pasta de output da atração (o índice ou o tipo): a de partida do campo do output. a subpasta do projeto
		// muda o output (pick.out) mas não a atração (outFrom): o output escolhido à mão fica
		var outFrom = pick.outFrom != null ? pick.outFrom : pick.out || '';

		if (state.outBaseFrom !== outFrom) {
			state.outBaseFrom = outFrom;
			state.outCustom = '';
			state.outSkip = !pick.out;
			state.outEditing = false;
			state.outOpen = false;
			$('out-in').value = '';
			outWalkSai();
		}
		renderDest();
		planCriar();
	}

	// o cartão do filme escolhido (o da lista dos recentes ou o achado na busca, com o campo fechado)
	function renderFilmCard() {
		var card = $('film-card');
		var attr = flow.pick && flow.attr && flow.attr.isFilm && state.claqClosed ? flow.attr : null;

		card.hidden = !attr;
		if (!attr) return;

		var key = [attr.name, attr.year, attr.poster, attr.exib, attr.done].join('|');

		if (card.dataset.key === key) return;
		card.dataset.key = key;
		card.textContent = '';

		var row = filmRow(attr);

		// só para conferir: sem clique
		row.disabled = true;
		row.tabIndex = -1;
		card.appendChild(row);
	}

	// a atração nova com uma parecida na lista em que o tipo foi escolhido: o aviso fica até criar. a parecida anda com a
	// atração (attr.parecida): outro nome, outra atração ou o card do Trello tiram o aviso
	function renderParecida() {
		var attr = flow.pick && flow.attr && flow.attr.isNewAttr && state.claqClosed && !state.card ? flow.attr : null;
		var m = attr && attr.parecida;

		$('parecida').hidden = !m;
		if (!m) return;
		$('parecida-nova').textContent = attr.name + ' é uma atração nova';
		$('parecida-existe').textContent = 'já existe ' + m.name.toUpperCase();
	}

	function renderDest() {
		renderParecida();
		renderFilmCard();
		renderCardInfo();
		renderPath();
		renderRules();
		// o card sem atração, antes de escolher o tipo: o resto da tela espera pelo tipo
		$('sc-claquete').classList.toggle('is-novatype', !!state.cardNova && !flow.pick && !!state.claqClosed);
	}

	function renderPath() {
		var node = $('claq-dest');
		var pick = flow.pick;
		var plan = state.plan;

		var top = $('claq-path'); // com o destino conferido, o caminho fica em cima, logo abaixo do título (o clique troca a pasta)
		var openBtn = $('claq-path-open');

		$('claq-path-row').hidden = true;
		$('claq-title').textContent = 'ATRAÇÃO';
		node.hidden = false;
		if (!flow.claquete) return hintLine(node, '');
		if (!pick) return hintLine(node, '');
		if (!plan) return hintLine(node, 'conferindo a pasta…');

		// a pasta da estrutura (a do projeto) com os níveis em destaque, e a de projetos dentro dela
		var segs = pick.segs || [];
		var root = String(plan.root).replace(/\\/g, '/');
		var cut = root.split('/');
		var head = cut.slice(0, cut.length - segs.length).join('/');

		// sem níveis: a pasta da atração (nova, numa atração nova)
		if (!segs.length && !plan.rootExists) {
			segs = [{ name: plan.rootName, isNew: true }];
			head = cut.slice(0, -1).join('/');
		}
		var fresh = plan.rootExists ? 0 : newTailNow(plan.root, renderPath);

		destLine(top, head, segs, plan.projectsName, fresh);
		top.title = 'trocar a pasta do projeto: ' + top.title + (plan.rootExists ? '' : ' (ainda não existe: é criada com o projeto)');
		if (pick.custom) top.title += pick.promeiro ? ' · a pasta do projeto no PROMeiro · escolher a atração de novo volta à do índice' : ' · pasta escolhida à mão · escolher a atração de novo volta ao padrão';
		top.insertAdjacentHTML('beforeend', SIGN_SVG);
		$('claq-path-row').hidden = false;
		$('claq-title').textContent = 'PASTA DO PROJETO';
		node.hidden = true;

		// a seta ao lado abre a pasta que já existe: a de projetos, a da estrutura ou, com pastas novas, a última
		// que existe antes delas (como a do output)
		var open = plan.projectsExists ? plan.projects : plan.rootExists ? plan.root : fresh ? root.split('/').slice(0, -fresh).join('/') : '';

		openBtn.hidden = !open;
		openBtn.dataset.open = open;
		openBtn.title = 'abrir a pasta: ' + displayPath(open);
	}

	// a pasta onde o navegador de pastas abre: a do caminho ou, se ela ainda não existe, a mais perto que existe
	// subindo pelo caminho (o host confere: regras/pasta-mais-proxima.js)
	async function nearestFolder(path) {
		if (!path) return '';

		try {
			return (await call('pastaMaisProxima', { path: path })).path || path;
		} catch (err) {
			return path;
		}
	}

	// o clique no caminho: o navegador de pastas, aberto na pasta do caminho. a escolhida passa a ser a pasta do
	// projeto (o nome do .aep e o output ficam); a pasta do padrão de novo volta ao padrão. trocar a atração, as
	// pastas abaixo dela ou o ano também volta ao padrão
	async function choosePath() {
		var pick = flow.pick;
		var picked = PAD_BRIDGE.pickFolder('Pasta do projeto', await nearestFolder(state.plan ? state.plan.root : pick.path));

		if (!picked || pick !== flow.pick) return;
		state.pathCustom = PAD_CAMINHOS.chave(picked) === PAD_CAMINHOS.chave(pick.standardPath) ? null : { from: pick.standardKey, path: picked };
		updatePick();
	}

	// o nome do .aep e se ele já existe, sem perguntar ao After: o último nível (ou a atração) + o que é (a mesma
	// conta do host); a lista dos .aep da pasta veio no plano. digitar o o que é não chama o host (ele lê a rede e
	// travava a digitação)
	function localFile(plan) {
		if (!flow.pick) return;

		var levels = String(flow.pick.quadro || '').split('/');
		var custom = flow.pick.fileName || '';
		var base = !levels[levels.length - 1].trim() && custom.indexOf(WHAT_TOKEN) >= 0
			? ATR.aepFileName(custom.split(WHAT_TOKEN).join(' ' + (flow.what || '') + ' ')) // o o que é no lugar do token
			: ATR.aepFileName((levels[levels.length - 1].trim() || custom.split(WHAT_TOKEN).join(' ') || flow.pick.name) + ' ' + (flow.what || ''));

		// o mesmo nome em outra caixa de letras também é ele (o macOS e o Windows não diferenciam: o host recusaria
		// criar). plan.sameFile: o da lista, como está na pasta (o que fica marcado e abre)
		var same = (plan.existing || []).filter(function (f) {
			return sameAep(f, base); // o .aep novo vai para o topo da pasta de projetos
		})[0];

		plan.fileBase = base;
		plan.fileName = base + '.aep';
		plan.exists = !!same;
		plan.sameFile = same ? fileId(same) : plan.fileName;
	}

	// o .aep da lista é o de nome igual ao do novo (no topo da pasta, sem olhar a caixa das letras)
	function sameAep(f, base) {
		return !f.sub && f.ext !== 'aet' && String(f.name).toUpperCase() === String(base).toUpperCase();
	}

	// os .aep e .aet da pasta de projetos e das subpastas logo dentro dela (um nível só), pelo Node do painel: a leitura
	// é assíncrona e não trava o After, nem com a rede lenta (o host faria o mesmo de uma vez, parado). ficam de fora as
	// escondidas e as pastas de autosave, logs (e a "X.aep Logs" do After), OLD, NÃO VALE e as sem nome (como no host,
	// regras/pasta-lixo.js). o nome é testado sem acento (junkName)
	var JUNK_FOLDER = { test: window.PAD_PASTA_LIXO.ehLixo };

	function junkName(name) {
		return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_-]+/g, ' ').trim();
	}

	// não existe, e não "não deu para ler" (a rede fora)
	function isMissing(err) {
		return err.code === 'ENOENT' || err.code === 'ENOTDIR';
	}

	// rejeita se uma das pastas não pôde ser lida: a lista vazia diria que não há projeto
	async function listAeps(fs, dir) {
		var pathMod = PAD_NODE.path;
		var out = [];
		var read = async function (folder, sub, depth) {
			var items;

			try {
				items = await fs.promises.readdir(folder, { withFileTypes: true });
			} catch (err) {
				if (isMissing(err)) return;
				throw err;
			}

			await Promise.all(items.map(async function (d) {
				var name = d.name;
				var full = pathMod.join(folder, name);

				if (/^\./.test(name)) return;
				if (d.isFile() && /\.ae[pt]$/i.test(name)) {
					var st = null;

					try {
						st = await fs.promises.stat(full);
					} catch (err) { }
					out.push({ name: name.replace(/\.ae[pt]$/i, ''), ext: /\.aet$/i.test(name) ? 'aet' : 'aep', sub: sub, modified: st ? st.mtimeMs : 0 });
				} else if (depth > 0 && d.isDirectory() && !JUNK_FOLDER.test(junkName(name))) {
					await read(full, name, depth - 1);
				}
			}));
		};

		await read(dir, '', 1);

		return out.sort(function (a, b) {
			return b.modified - a.modified;
		});
	}

	// põe em plan.existing os .aep da pasta de projetos e chama show a cada resposta. não deu para ler (ou a rede demora):
	// fica a última lista boa da pasta e, sem ela, plan.unread (não se sabe se já há projeto: o botão espera); a leitura é
	// refeita até dar certo ou a escolha mudar. cada tentativa tem NODE_READ_MS: a que passou disso não segura a próxima, e
	// a primeira que chegar, a velha ou a nova, encerra a leitura
	async function readExisting(fs, plan, stale, show) {
		var dir = plan.projectsFs;
		var known = state.aepsByDir[dir];
		var shown = false;
		var told = false;
		var said = $('proj-status').textContent;
		var fromHost = null; // o After lê um pedido por vez: as tentativas esperam o mesmo
		var waiting = function () {
			if (shown || stale() || state.busy) return;
			shown = true;
			plan.existing = known || [];
			plan.unread = !known;
			show();
		};
		var read = function () {
			return listAeps(fs, dir).catch(function (err) {
				// sem permissão para o Node, a leitura nunca daria certo: o host lê
				if ((err.code !== 'EACCES' && err.code !== 'EPERM') || stale()) throw err;

				if (!fromHost) {
					fromHost = call('projectPlan', planArgs({ list: true })).then(function (p) {
						return p.existing || [];
					});
					fromHost.catch(function () { }).then(function () {
						fromHost = null;
					});
				}

				return fromHost;
			});
		};
		var files = null;
		var arrived = null; // a resposta que chegou, de qualquer tentativa
		var wake = null;
		var onArrive = function (list) {
			arrived = list;
			if (wake) wake();
		};

		while (!files) {
			var attempt = read();

			attempt.then(onArrive, function () { });
			try {
				files = await withTimeout(Promise.race([attempt, new Promise(function (resolve) {
					wake = function () {
						resolve(arrived);
					};
				})]), NODE_READ_MS, null);
				if (!files) throw new Error('ETIMEDOUT: a rede não respondeu');
			} catch (err) {
				if (stale()) return;
				waiting();
				// a recusa que apareceu no meio (o host disse que o projeto já existe) fica: diz mais que a rede. o da busca que
				// falhou não explica o botão desligado
				var now = $('proj-status').textContent;
				var refused = now !== said && now !== state.avisoDaBusca && $('proj-status').classList.contains('is-error');

				if (plan.unread && !told && !state.busy && !refused) {
					told = true;
					status(err.message, 'error');
					state.readNotice = $('proj-status').textContent;
				}
				await withTimeout(new Promise(function (resolve) {
					wake = resolve;
					if (arrived) resolve();
				}), NODE_READ_MS);
				files = arrived;
			}
			if (stale()) return;
			// criando ou abrindo: a tela é da ação, e a lista, lida de novo, entra depois dela
			if (state.busy) {
				await waitUntil(function () {
					return !state.busy || stale();
				}, NODE_READ_MS);
				if (stale()) return;
				files = null;
				arrived = null;
			}
		}

		var same = shown && !plan.unread && JSON.stringify(files) === JSON.stringify(known);

		state.aepsByDir[dir] = files;
		plan.existing = files;
		plan.unread = false;
		clearReadNotice();
		if (!same) show(); // a mesma lista que já está na tela não é redesenhada
	}

	function planArgs(extra) {
		return Object.assign({ atracao: flow.pick.name, quadro: flow.pick.quadro || '', path: flow.pick.path, what: flow.what, output: flow.pick.out || '', fileName: flow.pick.fileName || '' }, extra || {});
	}

	function planCriar() {
		clearTimeout(state.planTimer);

		if (!flow.pick) return;

		var seq = ++state.planSeq;
		var pick = flow.pick;
		// o plano vale só para a escolha de agora: a escolha mudou ou saiu (o campo limpo) enquanto o host ou o Node
		// respondia, a resposta é descartada em silêncio
		var stale = function () {
			return seq !== state.planSeq || flow.pick !== pick;
		};

		state.planBusy = true; // até o plano desta escolha chegar (o Criar espera por ele)
		state.planTimer = setTimeout(async function () {
			state.planTimer = null;
			if (stale()) return;
			try {
				// com o Node do painel, os .aep da pasta são lidos aqui (sem travar o After: ADR 0003); sem ele, pelo host
				var fs = PAD_NODE.fs;
				var node = !!(fs && fs.promises);
				var plan = await call('projectPlan', planArgs({ list: !node }));

				if (stale()) return;
				// a recusa do plano de antes (a pasta de nome inválido) sai com o plano que deu certo
				if (state.planErro && $('proj-status').textContent === state.planErro) status('');
				state.planErro = '';
				if (node && plan.listed === false && plan.projectsFs) {
					await readExisting(fs, plan, stale, function () {
						applyPlan(plan);
					});
				} else applyPlan(plan);
			} catch (err) {
				if (stale()) return;
				state.planBusy = false;
				status(err.message, 'error');
				state.planErro = $('proj-status').textContent;
			}
		}, state.plan ? 140 : 0);
	}

	// o aviso da pasta que não respondeu sai quando ela responde ou a escolha muda (outro aviso no lugar dele fica; o da
	// busca que falhou, coberto por ele, volta)
	function clearReadNotice() {
		if (state.readNotice && $('proj-status').textContent === state.readNotice) status(state.avisoDaBusca || '', state.avisoDaBusca ? 'error' : '');
		state.readNotice = '';
	}

	function applyPlan(plan) {
		state.plan = plan;
		state.planBusy = false;
		// veio pelo card do Trello: os .aep que batem com a claquete ficam em destaque; só um, fica marcado (Abrir
		// projeto). nenhum: nada marcado, pronto para criar
		if (state.cardMark && state.card && flow.pick && !plan.unread) {
			var own = cardFiles(state.card.claq, plan.existing);

			state.cardMark = false;
			if (own.length === 1 && !state.openFile) state.openFile = own[0];
		}
		localFile(plan);
		renderPlan(plan);
		if (!plan.unread) followPedido();
	}

	function renderPlan(plan) {
		var meta = $('criar-meta');
		var designer = el('span');

		// o nome do .aep novo já existe na pasta: ele fica marcado no JÁ NA PASTA (Abrir projeto), a não ser que a
		// pessoa tenha desmarcado esse nome; outro nome (o o que é mudou) tira a marca que veio sozinha
		if (state.openAuto && state.openFile !== plan.sameFile) {
			state.openFile = '';
			state.openAuto = false;
		}
		if (plan.exists && !state.openFile && state.sameOff !== plan.fileBase) {
			state.openFile = plan.sameFile;
			state.openAuto = true;
		}

		meta.textContent = '';
		designer.innerHTML = USER_SVG;
		designer.appendChild(document.createTextNode(plan.sigla));
		meta.appendChild(designer);

		renderDest();
		renderFile();
		renderFiles(plan);
		renderOut();
		botaoDoProjeto();
	}

	// o botão do rodapé do projeto novo. à espera da leitura (esperaLeitura), ele diz o que vai fazer e não aceita outro clique
	function botaoDoProjeto() {
		$('criar-go').textContent = state.espera ? state.espera.texto : state.openFile ? 'Abrir projeto' : 'Criar projeto';
		// demorou: sem a escolha ainda, mas o "tente de novo" é neste botão
		if (!state.busy) $('criar-go').disabled = !!state.espera || !(flow.pick || state.demorou) || !!(state.plan && state.plan.unread);
	}

	/* ---------- as regras automáticas (passo 2): chips visíveis e trocáveis, perto do caminho ---------- */

	// o ano do projeto (o {ano} dos tipos e o ano das pastas que já existem: BBB 2026 → BBB 2027; o que começa antes
	// da virada), o ano de produção do filme (a pasta e o .aep: NAO NAO OLHE (2022)) e, no tipo fixo com mês (MOOD
	// MENSAL, ADR 0002), o mês. cada um diz de onde veio (pelo card, este ano, produção, próximo mês, trocado); o clique
	// troca sem perder a escolha
	var CAL_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M8 3.5v4M16 3.5v4M4 10h16" /></svg>';
	var MONTHS = window.PAD_TOKENS_DO_CAMINHO.MESES;
	var MONTH_TOKENS = /\{(mes|mes_extenso|proximo_mes|proximo_mes_num|ano_proximo_mes)\}/;

	function ruleChip(icon, label, note, tip, on, click) {
		var chip = el('button', 'wz-rule' + (on ? ' is-on' : ''));

		chip.type = 'button';
		chip.innerHTML = icon;
		chip.appendChild(el('b', null, label));
		chip.appendChild(el('span', null, '· ' + note));
		chip.title = tip;
		// a pasta escolhida à mão não leva o ano nem o mês: o chip fica apagado, e o clique não desfaz a escolha
		if (flow.pick && flow.pick.custom) {
			chip.disabled = true;
			chip.title = flow.pick.promeiro ? 'a pasta veio do PROMeiro' : 'a pasta foi escolhida à mão';

			return chip;
		}
		chip.addEventListener('click', click);

		return chip;
	}

	function renderRules() {
		var box = $('claq-rules');
		var attr = flow.pick && flow.attr && state.plan ? flow.attr : null;

		box.textContent = '';
		box.hidden = !attr;
		if (!attr) return;

		if (attr.isFilm) {
			var prod = Number(attr.prodYear || attr.year) || 0;
			var fy = Number(attr.year) || 0;

			if (fy) box.appendChild(ruleChip(FILM_SVG, '(' + fy + ')', fy === prod ? 'produção' : 'trocado', 'o ano de produção do filme (a pasta e o .aep): clique para trocar', fy !== prod, function () {
				var order = [prod, prod + 1, prod - 1];

				changeFilmYear(order[(order.indexOf(fy) + 1) % order.length]);
			}));

			return;
		}

		var now = new Date().getFullYear();
		var y = ATR.projectYear();
		var auto = state.yearBy === 'card' ? state.cardYear : now;
		var note = y === auto ? (state.yearBy === 'card' ? 'pelo card' : 'este ano') : 'trocado';
		var base = attr.base;
		var monthly = attr.isFixed && base && (MONTH_TOKENS.test(base.pattern) || MONTH_TOKENS.test(base.filePattern || ''));

		// a pasta do ano passado, na virada: o chip diz o ano da pasta, e o clique vai e volta (só nesta atração)
		if (!monthly && attr.fromIndex && doAnoPassado(attr.name, attr.oldPath, attr.oldOut, base)) {
			var trouxe = !!state.paraEsteAno[attr.oldPath];

			// a pasta escolhida à mão (ou a do PROMeiro) é de outro ano: o chip não diz o do índice
			if (flow.pick.custom && !temAno(ATR.pastasDoAno(flow.pick.path, attr.name, base).dela, trouxe ? now : now - 1)) return;

			box.appendChild(ruleChip(CAL_SVG, String(trouxe ? now : now - 1), trouxe ? 'trocado' : 'ano passado', 'o ano da pasta: clique para trocar (o que passou, o de agora)', trouxe, function () {
				state.paraEsteAno[attr.oldPath] = !trouxe;
				reYear();
			}));

			return;
		}
		// no tipo fixo com mês, o ano vem do mês (o próximo janeiro): o chip do mês diz os dois. sem o ano no caminho,
		// sem chip (ele não mudaria nada)
		if (!monthly && !yearInPath(attr)) return;
		if (!monthly) {
			box.appendChild(ruleChip(CAL_SVG, String(y), note, 'o ano do projeto: clique para trocar (o de agora, o que vem, o anterior)', note === 'trocado', function () {
				var order = [auto, auto + 1, auto - 1];

				changeYear(order[(order.indexOf(y) + 1) % order.length]);
			}));
		} else {
			var m = attr.month || nextMonth();
			var fromCard = state.card && attr.month && ATR.monthOf(state.card.claq) && ATR.monthOf(state.card.claq).index === attr.month.index;

			box.appendChild(ruleChip(CAL_SVG, MONTHS[m.index] + ' ' + m.year, fromCard ? 'pelo card' : attr.month ? 'trocado' : 'próximo mês', 'o mês do ' + base.label + ' (a pasta e o .aep): clique para o seguinte', !!attr.month && !fromCard, function () {
				changeMonth((m.index + 1) % 12);
			}));
		}
	}

	// o ano entra no caminho do projeto? o do tipo com {ano}; a atração do índice, se a pasta dela tem o ano de agora
	// (é ele que o chip troca: BBB 2026 → BBB 2027). a pasta do ano passado tem o chip dela (doAnoPassado)
	function yearInPath(attr) {
		if (attr.isCustom) return false;
		if (attr.fromIndex && attr.oldPath) {
			// no tipo com {ano}, também a pasta de um ano que passou (vem para o do projeto)
			if (yearlyBase(attr.base)) return ATR.anosDe(ATR.pastasDoAno(attr.oldPath, attr.name, attr.base).dela + ' ' + ATR.pastasDoAno(attr.oldOut, attr.name, attr.base, true).dela).length > 0;

			return temAno(ondeOAno(attr.name, attr.oldPath, attr.oldOut), new Date().getFullYear());
		}

		return yearlyBase(attr.base);
	}

	// o tipo tem {ano} no caminho: a pasta do projeto muda de ano
	function yearlyBase(base) {
		return !!(base && /\{ano\}/.test(base.pattern || ''));
	}

	// o próximo mês (a regra de sempre do tipo fixo): { index, year }
	function nextMonth() {
		var d = new Date();

		return { index: (d.getMonth() + 1) % 12, year: d.getFullYear() + (d.getMonth() === 11 ? 1 : 0) };
	}

	// a pasta e os .aep mudam: o plano é refeito, com as pastas do caminho (os quadros) relidas
	async function rePick() {
		var p = claqParts();

		state.pickKey = null;
		if (leituraDoCampo.noAr() && p.deep) return lookupDeNovo(); // a leitura no ar é da pasta de antes
		if (flow.attr && p.deep && flow.walk) {
			var vez = refazDestino(rePick);
			var walk = await walkDoCampo(flow.attr, p);

			if (!destinoRefeito(vez)) return; // outra troca (ou outro texto) no meio: vale a leitura dela
			flow.walk = walk;
			avisaNomes();
		}
		updatePick();
	}

	function changeYear(y) {
		ATR.setYear(y);
		reYear();
	}

	function reYear() {
		state.folderCache = {}; // as pastas do ano novo
		state.newTails = {};
		// a atração escolhida continua: só a pasta dela vai para o ano novo
		if (flow.attr) flow.attr = atYear(flow.attr);
		rePick();
	}

	// o mês do tipo fixo (o seguinte): o ano é o da próxima vez que esse mês chega
	function changeMonth(index) {
		var attr = flow.attr;
		var month = ATR.monthOf(MONTHS[index]);

		if (!attr || !attr.base) return;
		flow.attr = Object.assign({}, attr, novaAttr(attr.base.label, attr.base, month), { isNewAttr: false, isFixed: true, month: month });
		rePick();
	}

	// o ano de produção do filme: a pasta e o .aep com o outro ano; de volta ao de produção, a pasta de antes
	async function changeFilmYear(y) {
		var attr = flow.attr;
		var base = filmBase();
		var orig = attr.filmOrig || attr;

		if (!base) return;
		if (String(y) === String(orig.prodYear || orig.year)) flow.attr = orig;
		else {
			var name = attr.name.toUpperCase();
			var path = fillPattern(base.pattern, name, base.label, y);
			var file = base.filePattern ? fillPattern(base.filePattern, name, base.label, y) : name + ' (' + y + ')';

			flow.attr = Object.assign({}, orig, { year: String(y), path: path, display: displayPath(path), out: base.outPattern ? typeOut(base, name, y) : orig.out, filmFile: file, filmOrig: orig });
		}
		rePick();
	}

	// o nome do .aep (o último nível, ou a atração, + o que é); o que já existe e não vai ser aberto é salvo como … 2
	function renderFile() {
		var plan = state.plan;
		var span = $('arq-file').querySelector('span');
		var name = plan ? (plan.exists && !state.openFile ? plan.fileBase + ' 2' : plan.fileBase) : '';

		span.textContent = '';
		span.appendChild(el('b', null, name || '\u200E…')); // a marca LTR segura o '…' antes do .aep (a linha corta pelo começo)
		span.appendChild(document.createTextNode('.aep'));
	}

	/* ---------- os tipos de projeto da configuração (aba TIPOS DE PROJETO) ---------- */

	async function ensureBases() {
		if (state.basesLoaded) return;

		try {
			state.bases = await newBases();
		} catch (err) {
			state.bases = [];
		}
		state.basesLoaded = true;
	}

	/* ---------- o .aep que já existe ---------- */

	// os .aep / .aet que já estão na pasta de projetos e nas subpastas logo dentro dela (a subpasta escrita antes do
	// nome), do mais novo para o mais velho, com há quanto tempo à direita. vindo de um card, os que batem com a
	// claquete ficam no topo, em destaque (CARD). um clique marca um (de novo, desmarca): o botão do rodapé vira "Abrir
	// projeto". a confirmação é o próprio botão: nada abre no primeiro clique. o de nome igual ao do .aep novo vem
	// marcado sozinho (renderPlan)
	function renderFiles(plan) {
		var box = $('arq-files');
		var list = $('arq-files-list');
		var note = $('arq-files-note');
		var byCard = state.card ? cardFiles(state.card.claq, plan.existing) : [];
		var files = (plan.existing || []).slice().sort(function (a, b) {
			return (byCard.indexOf(fileId(b)) >= 0 ? 1 : 0) - (byCard.indexOf(fileId(a)) >= 0 ? 1 : 0) || (b.modified || 0) - (a.modified || 0);
		});
		var picked = '';

		box.hidden = !files.length;
		list.textContent = '';
		// o "mais N" fica embaixo da lista que rola, fora do degradê do fim dela
		box.querySelectorAll('.wz-files-more').forEach(function (old) {
			old.remove();
		});
		$('arq-files-title').textContent = 'JÁ NA PASTA · ' + files.length + (files.length === 1 ? ' PROJETO' : ' PROJETOS') + (state.card ? ' · ' + byCard.length + ' DO CARD' : '');

		// os do card, mais 3 (os mais recentes) e o marcado, se estiver depois; o resto num "mais N"
		var rest = 0;
		var shown = state.filesAll ? files : files.filter(function (f) {
			var id = fileId(f);

			if (byCard.indexOf(id) >= 0 || state.openFile === id) return true;

			return rest++ < 3;
		});

		if (state.card && !byCard.length && files.length) list.appendChild(el('p', 'wz-files-hint', 'nenhum .aep com a claquete do card: pronto para criar.'));
		shown.forEach(function (f, i) {
			var full = fileId(f);
			var card = byCard.indexOf(full) >= 0;
			var row = el('button', 'wz-file' + (state.openFile === full ? ' is-on' : '') + (card ? ' is-card' : '') + (sameAep(f, plan.fileBase) ? ' is-same' : ''));
			var name = el('span', 'wz-file-name');

			// os do card separados dos outros por uma linha
			if (i && !card && byCard.indexOf(fileId(shown[i - 1])) >= 0) list.appendChild(el('hr', 'wz-files-sep'));
			row.type = 'button';
			row.setAttribute('role', 'option');
			row.setAttribute('aria-selected', String(state.openFile === full));
			row.title = 'clique para abrir este projeto' + (f.modified ? ' · ' + pdStamp(f.modified) : '');
			row.innerHTML = FILE_ROW_SVG;
			if (f.sub) name.appendChild(el('small', null, f.sub + '/'));
			name.appendChild(document.createTextNode(f.name));
			name.appendChild(el('i', null, '.' + (f.ext || 'aep')));
			row.appendChild(name);
			if (card) row.appendChild(el('em', 'wz-file-tag', 'CARD'));
			row.appendChild(el('time', null, relDays(f.modified)));
			// o clique (e o Enter) abre o projeto: o mesmo que marcar e apertar Abrir projeto. não desmarca; para criar
			// outro, o "criar um novo em vez de abrir"
			row.addEventListener('click', function () {
				state.openFile = full;
				state.openAuto = false;
				renderPlan(plan);
				openPicked();
			});
			list.appendChild(row);
			if (state.openFile === full) picked = full;
		});

		if (shown.length < files.length) {
			var more = el('button', 'wz-files-more', 'mais ' + (files.length - shown.length));

			more.type = 'button';
			more.title = 'mostrar todos';
			more.addEventListener('click', function () {
				state.filesAll = true;
				renderPlan(plan);
			});
			box.insertBefore(more, list.nextSibling);
		}

		// o marcado sumiu da pasta (outra atração, a lista relida): nada marcado
		if (!picked) state.openFile = '';
		// marcado na lista (abrir), o "o que é" e o nome do arquivo novo saem: "criar um novo" volta para eles. o que
		// veio marcado pelo o que é (o nome já existe) deixa os dois à vista: é só mudar o o que é
		$('claq-rest').classList.toggle('is-opening', !!picked && !state.openAuto);
		note.hidden = !picked;
		note.textContent = '';
		if (picked) {
			var fresh = el('button', 'wz-files-new', 'criar um novo em vez de abrir');

			fresh.type = 'button';
			fresh.addEventListener('click', function () {
				if (picked === plan.sameFile) state.sameOff = plan.fileBase;
				state.openFile = '';
				state.openAuto = false;
				renderPlan(plan);
				$('arq-what').focus();
			});
			if (state.openAuto) note.appendChild(document.createTextNode('esse nome já existe · '));
			note.appendChild(fresh);
		}
	}

	var FILE_ROW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>';

	/* ---------- o aviso do Padeiro (jmbillard/TEXTAO#141) ---------- */

	// o que avisa o PROMeiro ao abrir ou criar o projeto: o card do NO TRELLO escolhido (state.card: a Produção do
	// PROMeiro, ou o card do webhook) ou o filme. pego antes de a janela recomeçar; null quando não veio por nenhum
	// deles. o card vale enquanto o campo for a atração dele (lookup: clearCard)
	function avisoTarget() {
		var c = state.card;
		var pedido = state.avisoPedido;

		if (!flow.pick) return null;
		// pela janela PROMeiro · produções: ela já pegou a Produção (o aviso foi de lá)
		if (pedido && aepName(flow.pick.name) === pedido.attr) return null;
		if (c && (c.producao || c.card)) return { producao: c.producao || '', card: c.card || '' };
		if (flow.attr && flow.attr.isFilm && aepName(flow.attr.name) === aepName(flow.pick.name)) return { film: flow.attr.name };

		return null;
	}

	// o aviso vai para a fila deste computador e de lá ao PROMeiro (js/promeiro.js): sem rede, fica para depois. o
	// filme acha a Produção dele na lista do PROMeiro (sem ela, nada). nunca dá erro na tela nem segura a janela. sem
	// a chave ligada, nada sai. o webhook do projeto (startEnvio) é outra coisa: com a chave ligada, também vai ao
	// PROMeiro, no lugar do n8n (jmbillard/TEXTAO#144)
	async function avisar(target) {
		state.avisoPedido = null;
		if (!target || !window.PAD_PROMEIRO) return;

		try {
			if (target.film) {
				var producao = await ATR.filmProduction(target.film);

				if (!producao) return;
				target = { producao: producao };
			}
			await PAD_PROMEIRO.notify(target);
		} catch (err) { }
	}

	/* ---------- o pedido da janela PROMeiro · produções (jmbillard/TEXTAO#149) ---------- */

	// Abrir projeto, na janela PROMeiro: ela pega a Produção e pede (pelo host, promeiro-pedido-projeto.json) o que o
	// clique no card do NO TRELLO faz aqui (pickCard): a atração do card (ou o filme), a pasta de projetos dela e o .aep
	// do card. com a pasta do projeto que o PROMeiro tem (dados.pasta, o caminho do Windows), a pasta é essa, convertida
	// para a deste computador (pastaDoPedido); sem ela, ou sem conversão, a do índice. Achado um .aep só do card, abre;
	// sem ele, para no o que é (followPedido). A resposta volta pelo host (projeto-feito): o arquivo, se foi criado, ou
	// o erro. O card sem atração (a atração nova: falta o tipo) ou que não leva a nada fica com a claquete
	// digitada e a pessoa termina aqui (pendente). A resposta marca o pedido como atendido no host: a janela reaberta
	// logo depois não age de novo nele (#61)
	var PEDIDO_TTL = 60000; // o pedido mais velho que isso não vale ao abrir a janela
	var pedidoVisto = 0;
	var pedidoSeq = 0; // o pedido em curso: o que começou depois vence, e o de antes sai respondendo o cancelado

	async function watchPedido(initial) {
		if (document.hidden && !initial) return;

		var req;

		try {
			req = await PAD_BRIDGE.pedido('projeto');
		} catch (err) {
			return;
		}

		if (!req.stamp || req.stamp <= pedidoVisto) return;
		pedidoVisto = req.stamp;
		if (req.atendido || (initial && req.now - req.stamp > PEDIDO_TTL)) return;

		await fromPromeiro(req.stamp, req.dados || {});
	}

	// os filmes recentes carregados (até 3 s: a janela acabou de abrir)
	async function filmsReady() {
		loadFilms();
		for (var i = 0; i < 75 && !(state.films && state.films.length) && state.filmsLoading; i++) {
			await new Promise(function (resolve) {
				setTimeout(resolve, 40);
			});
		}
	}

	// a pasta do projeto do PROMeiro como este computador a vê (o mapa de drives, no host); '' sem ela ou sem conversão
	async function pastaDoPedido(pasta) {
		if (!pasta) return '';

		try {
			return (await call('localPath', { path: String(pasta) })).path || '';
		} catch (err) {
			return '';
		}
	}

	async function fromPromeiro(stamp, d) {
		var pedido = { stamp: stamp, producao: String(d.producao || '') };
		var claq = String(d.claq || '');
		var seq = ++pedidoSeq;
		// outro pedido começou durante a espera: este sai, e a janela PROMeiro recebe o cancelado (nunca fica sem resposta)
		var passed = function () {
			if (seq === pedidoSeq) return false;
			answerPedido(pedido, { cancelado: true });

			return true;
		};

		cancelPedido(); // o pedido de antes, que ainda esperava aqui
		if (state.busy) return answerPedido(pedido, { erro: 'O PROJETISTA está ocupado: tente de novo.' });
		// o projeto aberto ainda não foi lido (a janela acabou de abrir): lê antes, para a leitura não recomeçar a tela
		if (!state.current) await refresh(true);
		if (passed()) return;

		startManualNew('');

		var res = null;
		var filmRes = null;
		var pasta = await pastaDoPedido(d.pasta);

		if (passed()) return;

		try {
			res = await searchAll(claq);
			// o filme do pedido: os recentes carregados e a busca pelo nome dele (a claquete traz a sessão e a data)
			if (d.filme) {
				await filmsReady();
				filmRes = await searchAll(String(d.filme));
			}
		} catch (err) { }

		if (passed()) return;

		var matches = ((res && res.matches) || []).concat((filmRes && filmRes.matches) || []);
		// o card da Produção na lista (o mesmo do NO TRELLO) ou, fora dela, um card com o que a janela mandou
		var c = ((res && res.cards) || []).filter(function (x) {
			return (pedido.producao && x.producao === pedido.producao) || (d.card && x.card === d.card);
		})[0] || { claq: claq, red: '', ed: '', des: '', st: '', card: String(d.card || ''), at: '', time: 0, atr: d.atr ? aepName(d.atr) : '', fil: !!d.filme, filme: String(d.filme || ''), producao: pedido.producao, words: aepName(claq).split(' ').filter(Boolean) };
		if (d.filme && !c.filme) c = Object.assign({}, c, { filme: String(d.filme) });

		var target = cardTarget(c, matches);

		// o primeiro destino da atração do card fica com a pasta do PROMeiro (currentPick)
		state.pastaDoPedido = pasta && target.kind !== 'skip' ? pasta : '';
		if (target.kind !== 'skip') {
			dropLookup(); // a busca de antes (do campo vazio) não vale mais
			await pickCard(c, target);
			if (passed()) return;
		}

		if (target.kind === 'skip' || state.cardNova || !flow.attr) {
			state.pastaDoPedido = '';
			if (target.kind === 'skip') {
				clearCard();
				$('claq').value = claq;
				lookup();
			}

			return answerPedido(pedido, { pendente: target.kind === 'skip' ? 'o filme: escolha na lista dos filmes.' : state.cardNova && state.cardNova.fromAtr ? 'a atração do card ainda não está na busca: escolha o tipo dela.' : 'a atração da claquete não foi achada: escolha o tipo da atração nova.' });
		}

		state.avisoPedido = { attr: aepName(flow.attr.name) };
		pedido.attr = aepName(flow.attr.name);
		state.pedido = pedido;
	}

	// o plano da atração do pedido chegou: com um .aep só do card, abre. sem ele, para no o que é (o nome do .aep não
	// fica o genérico da atração, que na semana seguinte daria o projeto antigo); com dois ou mais do card, no JÁ NA
	// PASTA. o Enter (ou o botão) cria ou abre e responde ao mesmo pedido; a janela PROMeiro diz para terminar aqui
	function followPedido() {
		var pedido = state.pedido;

		if (!pedido || !flow.pick || aepName(flow.pick.name) !== pedido.attr || state.busy) return;

		var own = state.card ? cardFiles(state.card.claq, state.plan.existing) : [];

		state.pedido = null;
		if (own.length === 1 && state.openFile === own[0]) {
			soltaEspera();

			return openPicked(pedido);
		}

		state.pedidoAberto = pedido;
		if (own.length > 1) {
			answerPedido(pedido, { termine: 'escolha o projeto do card no JÁ NA PASTA' });
			status('pedido da janela PROMeiro: escolha o projeto do card, ou escreva o o que é para criar outro');

			var first = $('arq-files-list').querySelector('.wz-file');

			if (first) first.focus();
		} else {
			answerPedido(pedido, { termine: 'escreva o o que é e aperte Enter' });
			status('pedido da janela PROMeiro: escreva o o que é e aperte Enter');
			$('arq-what').focus();
		}
	}

	// o pedido que parou aqui (followPedido) recebe a resposta do Criar ou do Abrir, se a atração ainda for a dele
	function takePedido() {
		var pedido = state.pedidoAberto;

		state.pedidoAberto = null;
		if (pedido && flow.pick && aepName(flow.pick.name) === pedido.attr) return pedido;
		answerPedido(pedido, { cancelado: true });

		return null;
	}

	// saiu do pedido (voltou ao projeto, começou outro ou escolheu outra atração): a janela PROMeiro sabe na hora, sem
	// esperar o tempo dela acabar
	function cancelPedido() {
		var pedido = state.pedidoAberto || state.pedido;

		state.pedidoAberto = null;
		state.pedido = null;
		answerPedido(pedido, { cancelado: true });
	}

	// a resposta à janela PROMeiro (pelo host): { arquivo, criado } | { erro } | { pendente } | { cancelado } | { termine }, que espera
	// a pessoa terminar aqui e depois manda outra resposta
	function answerPedido(pedido, r) {
		if (!pedido) return;

		call('promeiroPedir', { para: 'projeto-feito', atende: 'projeto', dados: Object.assign({ pedido: pedido.stamp, producao: pedido.producao }, r) }).catch(function () { });
	}

	// abre o projeto marcado na lista e encerra o fluxo (o After pergunta se salva o que está aberto). escolhido por um
	// card: o host devolve o envio ao webhook do projeto (o designer no card, momento aberto), que sai em segundo plano
	// depois de abrir; a janela fecha depois dos avisos. pedido: o da janela PROMeiro · produções, que recebe a resposta
	async function openPicked(pedido) {
		if (state.busy || state.espera || !state.openFile || !state.plan) return;

		// o campo mudou e as pastas dele ainda são lidas: o .aep marcado pode ser o do projeto de antes
		if (!projetoLido(false)) {
			var marcado = state.openFile;
			var escolha = state.pickKey;
			var leitura = await esperaProjeto('Abrindo…', false);

			if (leitura !== 'pronto' || state.openFile !== marcado || state.pickKey !== escolha) {
				if (leitura === 'demorou') semLeitura('aberto');
				else if (leitura && !flow.pick) pedeAtracao();

				return answerPedido(pedido, leitura === 'demorou' ? { erro: $('proj-status').textContent } : { cancelado: true });
			}
		}
		pedido = pedido || takePedido();

		var target = avisoTarget();
		var file = state.openFile;

		state.busy = true;
		$('criar-go').disabled = true;
		$('criar-go').textContent = 'Abrindo…';
		try {
			var attr = flow.attr || {};

			await PAD_BRIDGE.prepararMontagem([state.plan.projects]);

			var res = await call('projectOpenFile', { path: String(state.plan.projects).replace(/[\\\/]+$/, '') + '/' + state.openFile, atracao: flow.pick ? flow.pick.name : '', quadro: flow.pick ? flow.pick.quadro || '' : '', tipo: attr.tipo || '', pasta: state.plan.root || '', card: cardDoEnvio(), filme: filmeDoEnvio(attr) });
			var sending = startEnvio(res);

			status('projeto aberto: ' + state.openFile, 'success');
			answerPedido(pedido, { arquivo: file, criado: false });
			await avisar(target);
			$('criar-go').textContent = 'Aberto';
			state.openFile = '';
			setTimeout(async function () {
				await waitAvisos(sending);
				PAD_BRIDGE.closePanel();
				state.busy = false;
				state.currentKey = null;
				refresh(true);
			}, 700);
		} catch (err) {
			state.busy = false;
			$('criar-go').disabled = false;
			$('criar-go').textContent = 'Abrir projeto';
			status(err.message, 'error');
			answerPedido(pedido, { erro: PAD_UTIL.errorText(err.message) });
		}
	}

	/* ---------- o output: a pasta da atração e, com barras, as subpastas ---------- */

	// a pasta de partida: a escolhida no navegador ou a da atração (o caminho já montado no volume, do plano)
	function outBase() {
		return state.outCustom || fillWhat(state.plan && state.plan.output) || '';
	}

	function outParts(texto) {
		var parts = (texto == null ? $('out-in').value : texto).replace(/^\s*\/+/, '').split('/');

		return { levels: parts.slice(0, -1), last: parts[parts.length - 1].trim(), parts: parts };
	}

	// as pastas da subpasta digitada. o contexto da vez é a pasta de partida; sem nada digitado, as pastas dela
	var leituraDoOutput = PAD_UTIL.leituraDoDigitado({
		pausa: 60,
		vazio: function () {
			return false;
		},
		ler: async function (vez) {
			var o = outParts(vez.texto);
			var walk = await walkPath(vez.contexto, o.levels, o.last, true);

			walk.dono = vez.contexto;

			return walk;
		},
		mostrar: function (walk, vez) {
			var o = outParts(vez.texto);

			if (!flow.pick) return leituraDoOutput.larga(); // a escolha saiu enquanto as pastas eram lidas
			state.outWalk = walk;
			avisaNomes();

			// escolhida na lista: sem pastas dentro, a barra sai e volta a linha do output
			if (state.outAutoSettle) {
				state.outAutoSettle = false;
				if (!o.last && !(walk.info && walk.info.folders.length)) {
					$('out-in').value = $('out-in').value.replace(/\/+\s*$/, '');
					return outEdit(false);
				}
			}
			renderOut();
		},
		// a pasta que não dá para ler não cai aqui (o walk vem com naoLida): só um defeito. conta como ela, e o Criar não grava
		falhou: function (err, vez) {
			state.outAutoSettle = false;
			state.outWalk = walkSemLeitura(vez.contexto, outParts(vez.texto));
			state.outWalk.dono = vez.contexto;
			renderOut();
		}
	});

	// pessoa: ela digitou (e não a janela, que relê)
	function outLookup(open, pessoa) {
		var base = outBase();
		var typed = $('out-in').value;

		state.outOpen = open !== false;
		if (!base || state.outSkip) {
			outWalkSai();
			return renderOut();
		}
		if (pessoa) leituraDoOutput.digitou(typed, base);
		else leituraDoOutput.le(typed, base, true);
	}

	// a lista do output na tela é a deste texto?
	function outDoTexto(texto) {
		var lida = leituraDoOutput.lida();

		return !!state.outWalk && !!lida && lida.texto === texto;
	}

	// uma pasta da lista (clique ou Enter): entra nela e, com pastas dentro, mostra o nível de dentro; sem pastas, volta
	// a linha do output. Tab (keepOpen): completa com a barra e fica aberto
	function outEnterLevel(name, keepOpen) {
		if (!state.outWalk || state.outWalk.dono !== outBase()) return; // a lista era da pasta de output de antes
		outEnter(campoComAPasta([], state.outWalk, outParts(), name), keepOpen);
	}

	function outEnter(texto, keepOpen) {
		$('out-in').value = texto;
		$('out-in').focus();
		state.outAutoSettle = !keepOpen;
		outLookup(true);
	}

	// a lista do output era de outra pasta de partida (outra pasta…, outra atração): não vale mais
	function outWalkSai() {
		state.outWalk = null;
		leituraDoOutput.larga();
	}

	// "outra pasta…": o navegador de pastas, aberto na pasta do output (ou na mais perto que existe)
	async function chooseOutput() {
		var picked = PAD_BRIDGE.pickFolder('Pasta de output do projeto', await nearestFolder(outBase() || (flow.pick && flow.pick.out)));

		if (!picked) return;
		state.outCustom = picked;
		state.outSkip = false;
		$('out-in').value = '';
		outWalkSai();
		// escolhida a pasta, a lista fecha e volta a linha do output, com ela
		outLookup(false);
		outEdit(false);
	}

	function renderOut() {
		var list = $('out-list');
		var combo = $('out-combo');
		var base = outBase();
		var o = outParts();
		var open = !!state.outOpen && !!flow.pick;
		var hint = '';

		avisaNomes(true);
		// com a lista fechada, só quando há subpasta digitada: ela vai para a pasta de agora
		if (base && state.outWalk && state.outWalk.dono !== base && (open || outDigitado())) {
			state.outWalk = null;
			outLookup(!!state.outOpen); // as pastas da base de agora (sem redesenhar aqui: a lista diz "procurando…"); o Enter à espera segue
		}

		var walk = state.outWalk;

		$('out-in').disabled = !flow.pick;
		$('out-in').placeholder = base ? 'subpasta (opcional) · / para descer' : 'escolha a pasta de output';

		ATR.resize(list, function () {
			list.textContent = '';
			if (!open) return;

			if (base) {
				if (walk) hint = levelRows(list, walk, o.last, outEnterLevel, outEnterLevel);
				else list.appendChild(ATR.group('procurando as pastas…'));

				// a subpasta com o o que é (…/2026/SERVICO), de um clique
				var what = folderName(flow.what);

				if (what && !o.last && !o.levels.length) list.appendChild(ATR.row(PLUS_SVG, 'pasta com o o que é', what, false, function () {
					outEnter(what + '/'); // na raiz do output, que é onde a linha aparece
				}));
				list.appendChild(ATR.sep());
			}
			list.appendChild(ATR.row(FOLDER_SVG, 'outra pasta…', 'navegador de pastas', false, chooseOutput));
		});
		list.hidden = !open;
		combo.classList.toggle('is-open', open);
		if (open && hint) list.appendChild(el('p', 'combo-group', hint));

		// mudando: o campo e a linha do destino; senão, a linha com o escolhido
		var editing = !!state.outEditing && !!flow.pick;
		var dest = $('out-dest');
		var segs = walk && (o.last || o.levels.length) ? walk.segs : [];

		$('out-row').hidden = editing;
		combo.hidden = !editing;
		dest.hidden = !editing;
		if (!base) hintLine(dest, 'a atração não tem pasta de output: escolha uma (outra pasta…)');
		else destLine(dest, base, segs, '', newTailNow(outFull(base, segs), renderOut));

		renderOutRow(base, segs);
	}

	// a linha do output: o caminho (o clique abre a lista) e o × ao lado (sem output); apagada sem output
	function outFull(base, segs) {
		return String(base || '').replace(/\\/g, '/') + segs.map(function (seg) {
			return '/' + seg.name;
		}).join('');
	}

	function renderOutRow(base, segs) {
		var card = $('out-card');
		var muted = !flow.pick || state.outSkip || !base;
		var path = !flow.pick ? 'escolha o projeto acima' : state.outSkip ? 'sem output · clique para escolher' : !base ? 'a atração não tem: clique para escolher uma' : outFull(base, segs);
		var news = muted ? 0 : Math.max(newTailNow(path, renderOut), trailingNew(segs));
		var small = $('out-card-path');
		var cut = path.split('/');
		var old = card.querySelector('.dest-new-tag');

		card.classList.toggle('is-muted', muted);
		card.disabled = !flow.pick;
		$('out-card-icon').innerHTML = muted && flow.pick ? SKIP_SVG : OUTPUT_SVG;
		// as pastas novas do fim em azul e, depois do caminho, a etiqueta (como na pasta do projeto)
		small.textContent = '\u200E' + (news ? cut.slice(0, cut.length - news).join('/') : path);
		cut.slice(cut.length - news).forEach(function (name) {
			small.appendChild(document.createTextNode('/'));
			small.appendChild(el('b', 'dest-new', name));
		});
		small.appendChild(document.createTextNode('\u200E'));
		if (old) old.remove();
		if (news) small.parentNode.parentNode.insertBefore(newTag(news), small.parentNode.nextSibling);
		card.title = muted ? 'escolher a pasta de output' : 'trocar a pasta de output: ' + path;
		$('out-skip').hidden = muted;
		$('out-open').hidden = muted;
		$('out-open').title = 'abrir a pasta de output: ' + path;
	}

	// abre o campo do output (com a lista) e fecha de volta para a linha
	function outEdit(on) {
		state.outEditing = on;
		state.outOpen = on;
		renderOut();
		if (on) {
			var input = $('out-in');

			input.focus();
			input.setSelectionRange(input.value.length, input.value.length);
			outLookup(true);
		}
	}

	// a subpasta digitada no output ('' sem nenhuma)
	function outDigitado() {
		return nomesDoCampo($('out-in').value.split('/'));
	}

	// a subpasta do output já foi lida, na pasta de partida de agora? (sem subpasta, não há o que ler)
	function outLido() {
		var digitado = outDigitado();

		if (!digitado || state.outSkip || !outBase()) return true;

		var lida = leituraDoOutput.lida();

		return !!state.outWalk && state.outWalk.dono === outBase() && !!lida && nomesDoCampo(lida.texto.split('/')) === digitado;
	}

	// o output que vai para o projeto: a pasta de partida + as subpastas (as novas são criadas)
	function outTarget() {
		var o = outParts();

		if (state.outSkip || !outBase()) return { output: '', outputCreate: false };
		if (state.outWalk && (o.last || o.levels.length)) return { output: state.outWalk.path, outputCreate: true };

		return { output: outBase(), outputCreate: true };
	}

	/* ---------- o Criar, o Abrir e o Salvar esperam a leitura do que está nos campos ---------- */

	// o destino refeito fora da busca do campo (o ano, o mês, o card, o nome da atração do card): até ele chegar, a escolha
	// na tela é a de antes. de novo: a função que o refaz. outro refazer ou outra busca no meio: destinoRefeito dá false
	function refazDestino(deNovo) {
		state.refazendo = { seq: state.lookupSeq, deNovo: deNovo };

		return state.refazendo;
	}

	function destinoRefeito(vez) {
		var vale = state.refazendo === vez && vez.seq === state.lookupSeq;

		if (state.refazendo === vez) state.refazendo = null;

		return vale;
	}

	function destinoNoAr() {
		return !!state.refazendo && state.refazendo.seq === state.lookupSeq;
	}

	// nada no ar: a escolha, o plano e (comOutput) a subpasta do output são os do texto de agora
	function projetoLido(comOutput) {
		return !leituraDoCampo.noAr() && !destinoNoAr() && !(flow.pick && (state.planBusy || !state.plan)) && !(flow.pick && comOutput && !outLido());
	}

	// uma pasta com o nome digitado dentro não deu para ler: não se sabe se ele existe
	function projetoNaoLido(comOutput) {
		return !!(flow.pick && claqParts().deep && flow.walk && flow.walk.naoLida) || !!(comOutput && flow.pick && outDigitado() && !state.outSkip && outBase() && state.outWalk && state.outWalk.naoLida);
	}

	// espera pronto() com o botão ocupado (texto). → 'pronto', 'demorou' (passou de ENTER_ESPERA_MS) ou '' (cancelada: a
	// tela ou o projeto mudou, soltaEspera). quem chama confere state.espera antes: uma espera por vez, e o clique repetido
	// não vale. o texto que muda no meio da espera é o que vale: pronto() olha os campos de agora
	async function esperaLeitura(texto, pronto) {
		var vez = state.espera = { texto: texto };
		var fim = Date.now() + ENTER_ESPERA_MS;
		var res = '';

		botoesDaEspera();
		while (state.espera === vez && !state.busy && !res) {
			if (pronto()) res = 'pronto';
			else if (Date.now() > fim) res = 'demorou';
			else await new Promise(function (resolve) {
				setTimeout(resolve, 40);
			});
		}
		if (res === 'demorou') state.demorou = true; // o próximo clique lê de novo, em vez de esperar a mesma leitura
		if (state.espera === vez) soltaEspera();

		return res;
	}

	function soltaEspera() {
		if (!state.espera) return;
		state.espera = null;
		botoesDaEspera();
	}

	function botoesDaEspera() {
		if (state.screen === 'editor') botaoSalvar();
		else botaoDoProjeto();
	}

	// a leitura do projeto novo: a do campo, a do plano e a da subpasta do output, nesta ordem (uma depende da outra). a que
	// falhou ou não voltou é pedida de novo. → como a esperaLeitura; a pasta que não deu para ler conta como 'demorou'
	async function esperaProjeto(texto, comOutput) {
		var deNovo = state.demorou;
		var planPedido = false;

		state.demorou = false;
		if ((deNovo && leituraDoCampo.noAr()) || (!leituraDoCampo.noAr() && projetoNaoLido(false))) lookupDeNovo();
		else if (deNovo && destinoNoAr() && state.refazendo.deNovo) state.refazendo.deNovo();
		else if (deNovo && flow.pick && state.planBusy) planCriar();
		if (deNovo && !outLido()) leituraDoOutput.larga();
		if (projetoNaoLido(comOutput)) outWalkSai();

		var res = await esperaLeitura(texto, function () {
			if (leituraDoCampo.noAr() || destinoNoAr()) return false;
			if (!flow.pick) return true;
			if (!state.plan && !state.planBusy) {
				if (planPedido) return true; // o plano falhou de novo: o aviso dele já está no rodapé
				planPedido = true;
				planCriar();
			}
			if (!state.plan || state.planBusy) return false;
			if (!comOutput || outLido()) return true;
			if (!leituraDoOutput.noAr()) outLookup(!!state.outOpen);

			return false;
		});

		return res === 'pronto' && projetoNaoLido(comOutput) ? 'demorou' : res;
	}

	// feito: o que não aconteceu (criado, aberto, salvo)
	function semLeitura(feito) {
		status('#PAD_194 - a pasta não respondeu: nada foi ' + feito + '. tente de novo.', 'error');
	}

	function pedeAtracao() {
		status('#PAD_090 - escolha a atração do projeto.', 'error');
		$('claq').focus();
	}

	// o campo ('claq' ou 'out-in') com um nome de pasta que não vale, ou ''. a pasta do projeto escolhida à mão não vem do campo
	function campoRecusado() {
		if (!flow.pick) return '';
		if (!flow.pick.custom && claqParts().deep && flow.walk && flow.walk.recusado) return 'claq';

		return !state.outSkip && outBase() && outDigitado() && state.outWalk && state.outWalk.recusado ? 'out-in' : '';
	}

	function mostraRecusado() {
		var campo = campoRecusado();

		if (campo === 'out-in') outEdit(true); // recolhido, o campo do output não aparece
		avisaRecusado(campo);
	}

	/* ---------- criar ---------- */

	function createArgs() {
		// o .aep que já existe e não foi aberto: salva como … 2. tipo, atracaoNova, card e filme: só para o envio ao
		// webhook do projeto (o host o monta junto do .aep salvo: regras/webhook-do-projeto.js). o card escolhido vai só
		// no envio, nunca no projeto (ADR 0001): o host não o grava
		var attr = flow.attr || {};

		return planArgs(Object.assign({ mode: state.plan && state.plan.exists ? 'increment' : '', tipo: attr.tipo || '', atracaoNova: attr.isNewAttr === true && !attr.cardAtr, card: cardDoEnvio(), filme: filmeDoEnvio(attr) }, outTarget()));
	}

	// o filme, como vai no envio ({ ano }: o ano de produção que foi para a pasta e o .aep), ou null fora do filme
	function filmeDoEnvio(attr) {
		return attr && attr.isFilm ? { ano: String(attr.year || '') } : null;
	}

	// o card escolhido, como vai no envio ({ id, claquete }), ou null. só no envio, nunca no projeto (ADR 0001)
	function cardDoEnvio(c) {
		c = c === undefined ? state.card : c;

		return c && c.card ? { id: String(c.card), claquete: String(c.claq || '') } : null;
	}

	/* ---------- o webhook do projeto: o registro, a atração nova e o card no n8n (docs/webhook-projeto.md) ----------
	   com a chave do Padeiro ligada, o mesmo envio vai ao PROMeiro (POST /api/padeiro/projeto, js/promeiro.js), no
	   lugar do n8n, com a mesma resposta (jmbillard/TEXTAO#144); sem ela, ou com o PROMeiro recusando a chave ou fora
	   do ar, o n8n, como antes */

	var WEBHOOK = window.PAD_WEBHOOK_DO_PROJETO; // o envio e os avisos (regras/webhook-do-projeto.js)
	var WEBHOOK_TIMEOUT = 8000; // ms: o n8n que não responde nisso vira o aviso amarelo
	var WEBHOOK_READ = { success: 2200, warn: 6000 }; // ms: o aviso à vista antes de a janela fechar

	// o envio sem para onde ir: sem a chave ligada e sem a URL do n8n (nenhum aviso)
	var NADA_ENVIADO = {};

	// envia em segundo plano: com a chave ligada, ao PROMeiro (#144); senão (ou se ele não der), ao n8n, pelo Node do
	// painel primeiro e, sem ele, pelo curl do host (o plano B, ADR 0003) → a resposta (o objeto ou o texto), null
	// (sem resposta) ou NADA_ENVIADO
	async function sendEnvio(envio) {
		var doPromeiro = null;

		if (window.PAD_PROMEIRO) {
			try {
				doPromeiro = await PAD_PROMEIRO.project(envio.corpo);
			} catch (err) {
				doPromeiro = { falhou: true };
			}

			if (doPromeiro && doPromeiro.resposta) return doPromeiro.resposta;
		}

		// sem a URL do n8n: o PROMeiro que não respondeu vira o aviso amarelo; sem a chave ligada, nada foi enviado
		if (!envio.url) return doPromeiro ? null : NADA_ENVIADO;

		try {
			if (PAD_NODE.available()) return await PAD_NODE.postJson(envio.url, envio.corpo, { timeout: WEBHOOK_TIMEOUT });

			var res = await call('projectWebhook', { envio: envio });

			return res && res.status >= 200 && res.status < 300 ? res.texto : null;
		} catch (err) {
			return null;
		}
	}

	// o envio e a resposta virando os avisos → { avisos, copiaVelha }. a atração entrou no banco: a cópia do índice fica
	// velha (a próxima busca baixa o índice de novo e já a acha). nunca rejeita
	async function webhookDoProjeto(envio) {
		var resposta = await sendEnvio(envio);

		if (resposta === NADA_ENVIADO) return { avisos: [], copiaVelha: false };

		var lido = WEBHOOK.avisos(resposta, envio);
		var fs = PAD_NODE.fs;

		if (lido.copiaVelha && fs) {
			try {
				window.PAD_SEARCH_INDEX.markStale(fs, await call('searchInfo'));
			} catch (err) { }
		}

		return lido;
	}

	// os avisos na linha do rodapé: verde quando todos deram certo, amarelo quando algum não. antes: um texto que fica
	// na frente (o "salvo como" do clique direito de Projetos)
	function showAvisos(lido, antes) {
		var warn = lido.avisos.some(function (a) {
			return a.kind !== 'success';
		});

		status((antes ? [antes] : []).concat(lido.avisos.map(function (a) {
			return a.texto;
		})).join(' · '), warn ? 'warn' : 'success');

		return warn ? 'warn' : 'success';
	}

	// o envio que o host devolveu (criar, abrir, salvar) sai em segundo plano → a promessa dos avisos, ou null (nada a
	// enviar)
	function startEnvio(res) {
		return res && res.envio && WEBHOOK ? webhookDoProjeto(res.envio) : null;
	}

	// mostra os avisos do envio e os deixa à vista um instante (antes de a janela fechar); sem envio, ou sem aviso (o
	// registro do projeto com a resposta de itens vazio: o sucesso silencioso), não espera
	async function waitAvisos(sending, antes) {
		if (!sending) return;

		var lido = await sending;

		if (!lido.avisos.length) return;

		var kind = showAvisos(lido, antes);

		await new Promise(function (resolve) {
			setTimeout(resolve, WEBHOOK_READ[kind]);
		});
	}

	async function create(args) {
		if (state.busy || state.espera) return;

		// o campo, o plano ou o output ainda não foram lidos: a escolha na tela pode ser a do texto de antes
		if (!projetoLido(true) || projetoNaoLido(true)) {
			var leitura = await esperaProjeto('Criando…', true);

			if (leitura === 'demorou') return semLeitura('criado');
			if (!leitura || (flow.pick && !state.plan)) return; // cancelada, ou o plano falhou (o aviso dele está no rodapé)
			if (campoRecusado()) return mostraRecusado();
			// a leitura achou o .aep deste nome: ele fica marcado, e é a pessoa que decide (abrir ou criar um novo)
			if (state.openFile) return;
		}
		if (!flow.pick) return pedeAtracao();
		if (campoRecusado()) return mostraRecusado();
		if (state.plan && state.plan.unread) return; // o Enter: o botão ainda espera a leitura da pasta (readExisting)

		var done = false;
		var pedido = takePedido();

		state.busy = true;
		$('criar-go').disabled = true;
		$('criar-go').textContent = 'Criando…';

		try {
			var target = avisoTarget();
			var cargs = args || createArgs();

			await PAD_BRIDGE.prepararMontagem([cargs.path, cargs.output]);

			var res = await call('projectCreate', cargs);
			// a atração nova ou escolhida por um card: o aviso ao n8n, em segundo plano (a criação já terminou e não
			// espera por ele)
			var sending = startEnvio(res);
			// o que o host não conseguiu (a pasta de output nova): fica à vista, e a janela vira o editor do projeto criado
			var falhou = (res.warnings || []).map(PAD_UTIL.errorText).join(' · ');

			// a ação final fecha a janela: a confirmação fica um instante à vista (o botão diz "Criado") e ela fecha.
			// com o envio, ela fecha depois de mostrar os avisos dele (no máximo o tempo do envio + a leitura).
			// onde não dá para fechar (o navegador de teste), a janela vira o editor do projeto criado
			done = true;
			status('projeto criado: ' + res.file.split(/[\\\/]/).pop(), 'success');
			answerPedido(pedido, { arquivo: res.file.split(/[\\\/]/).pop(), criado: true });
			// o instante do "Criado" é a confirmação que o designer vê antes de a janela fechar: a cor cheia, com a bolinha
			$('criar-go').innerHTML = '<span class="bolinha-ok" aria-hidden="true"></span>Criado';
			$('criar-go').classList.add('is-criado');
			await avisar(target);
			setTimeout(async function () {
				await waitAvisos(sending, falhou);
				if (!falhou) PAD_BRIDGE.closePanel();
				state.busy = false;
				$('criar-go').classList.remove('is-criado');
				$('criar-go').textContent = 'Criar projeto';
				await refresh(true);
				if (falhou) status(falhou, 'warn');
			}, 1300);
		} catch (err) {
			status(err.message, 'error');
			answerPedido(pedido, { erro: PAD_UTIL.errorText(err.message) });
		} finally {
			if (!done) {
				state.busy = false;
				$('criar-go').disabled = !flow.pick;
				$('criar-go').textContent = 'Criar projeto';
			}
		}
	}

	/* ---------------------------------------------------------------
	   editor (projeto criado)
	   --------------------------------------------------------------- */

	// o editor: a atração (buscada como no projeto novo) e o designer, o que é, e as pastas (o caminho no campo,
	// a pastinha troca). Salvar grava os dados e leva o .aep para a pasta de projetos da estrutura, com o nome da
	// atração + o que é. um projeto salvo sem os dados do padeiro (adopt) entra direto aqui: a busca roda sozinha
	// com o nome do arquivo e a primeira atração achada já vem marcada (o resto do nome vai para o o que é).
	function renderEditor(cur, adopt) {
		var key = (adopt ? 'a|' : 'c|') + (cur.file || (cur.unsaved ? 'convertido|' + cur.atracao : '') + '|' + (cur.aberto || ''));

		$('ed-hint').hidden = !adopt;
		// com os dados, mas salvo fora da pasta dele (ex: "salvar como" na Área de Trabalho): Salvar leva o .aep de volta
		// convertido: o After abriu um projeto antigo e converteu, sem salvar; os dados do padeiro vieram junto
		var hint = 'salvo sem os dados do padeiro: confira e salve.';

		if (!cur.file && !cur.unsaved && !cur.atracao) hint = 'o projeto ainda não foi salvo: escolha a atração, e Salvar grava o .aep na pasta abaixo.';
		else if (cur.unsaved) hint = 'projeto convertido de uma versão antiga do After, ainda não salvo: estes são os dados que ele já tinha. Salvar grava o .aep na pasta abaixo.';
		else if (cur.outside) hint = 'o projeto está salvo fora da pasta dele: Salvar leva o .aep para a pasta abaixo.';
		$('ed-hint').textContent = hint;
		$('ed-designer').placeholder = cur.siglaDoLogin || 'designer';
		edEditors(cur);

		// os campos só são preenchidos quando o projeto muda: a atualização a cada 1,5 s não apaga o que está
		// sendo digitado (nem a pasta escolhida e ainda não salva)
		if (state.editorKey !== key) {
			state.editorKey = key;
			// os campos são outros: a busca do projeto de antes não vale, e o Enter só salva depois de a pessoa mexer
			leituraDoEditor.larga();
			soltaEspera(); // o Salvar à espera era do projeto de antes
			state.edAuto = false;
			state.edInteragiu = false;
			state.edRes = null;
			// os tipos da configuração: o nome do .aep do tipo fixo (edTypeName) depende deles
			ensureBases().then(edFile);
			state.edPicked = '';
			state.edAttr = null;
			state.edCard = null;
			state.edWalk = null;
			state.edLevelsDone = !!cur.quadro;
			state.edRoot = cur.root || '';
			state.edOutput = cur.output || '';
			state.edOutputAuto = false; // o output veio da atração escolhida aqui (e segue a subpasta), não do projeto nem da mão
			state.edOutputHand = false; // o output escolhido à mão aqui: trocar a atração não muda
			// o gravado no projeto (quadro: o último nível, o começo do nome do .aep; pasta: a da atração, sem o quadro)
			state.edSaved = { atracao: aepName(cur.atracao || ''), quadro: aepName(String(cur.quadro || '').split('/').pop()), output: cur.output || '', root: cur.root || '', niveis: String(cur.quadro || '').split('/').filter(Boolean), pasta: pastaDaAtracao(cur) };
			semAnoTrocado(); // o projeto novo que estava sendo montado saiu da tela
			$('ed-designer').value = cur.designer;
			$('ed-atr-list').hidden = true;
			$('ed-combo').parentNode.classList.remove('is-listing');

			state.edKeep = '';
			if (cur.atracao) {
				// o que é: o gravado (padeiro:oQueE) ou, sem ele, o que vem depois da atração no nome do arquivo. um
				// nome fora desse padrão (projeto antigo) fica como está até a atração ou o que é mudarem
				// com pastas abaixo da atração: ATRAÇÃO/PASTA/… no campo, e o .aep é o último nível + o que é
				var atr = aepName(String(cur.quadro || '').split('/').pop() || cur.atracao);
				var year = !cur.quadro && (String(cur.fileName || '').match(/\((\d{4})\)/) || [])[1];
				// o filme: o ano entre parênteses depois do título (NAO NAO OLHE (2022) CHAMADA) fica ao salvar
				var fname = aepName(String(cur.fileName || '').replace(/\.aep$/i, '').replace(/\(\d{4}\)/, ' '));

				edSetYear(year && fname.indexOf(atr) === 0 ? year : '', cur.atracao);
				var what = cur.oQueE || (fname.indexOf(atr + ' ') === 0 ? fname.slice(atr.length + 1) : '');

				$('ed-atracao').value = cur.atracao.toUpperCase() + (cur.quadro ? '/' + cur.quadro.toUpperCase() : '');
				$('ed-what').value = what;
				if (!cur.oQueE && fname && fname !== atr && fname.indexOf(atr + ' ') !== 0) state.edKeep = String(cur.fileName).replace(/\.aep$/i, '');
			} else {
				var base = String(cur.fileName || '').replace(/\.aep$/i, '');

				edSetYear('', '');
				$('ed-atracao').value = base.toUpperCase();
				$('ed-what').value = '';
				if (base) edLookup(base, true);
			}
			edMarcar();
		}
		pathValue($('ed-root'), state.edRoot || cur.file || '');
		pathValue($('ed-output'), state.edOutput);
		$('ed-root').title = cur.file || '';
		edFile();
	}

	// a edição sem salvar: o que está nos campos do editor difere do que foi lido do projeto (ou da atração que a
	// busca sozinha marcou, no projeto salvo sem os dados)
	function edEstado() {
		return [$('ed-atracao').value, $('ed-what').value, $('ed-designer').value, state.edRoot || '', state.edOutput || ''].join('\u0001');
	}

	function edMarcar() {
		state.edBase = edEstado();
		state.edRootHand = false; // a pasta do projeto escolhida à mão aqui (editorMove)
		state.edPastaDe = state.edCampoDe = aepName(edParts().first); // a atração do campo, e a da pasta do projeto
	}

	function edPendente() {
		return typeof state.edBase === 'string' && edEstado() !== state.edBase;
	}

	// o campo da atração do editor: ATRAÇÃO ou ATRAÇÃO/PASTA/… (as pastas abaixo dela, como no projeto novo)
	function edParts() {
		var parts = $('ed-atracao').value.split('/');

		return { first: parts[0].trim(), deep: parts.length > 1, levels: parts.slice(1, -1), last: parts[parts.length - 1].trim(), parts: parts, rest: parts.slice(1).map(function (x) {
			return x.trim();
		}).filter(Boolean) };
	}

	// o começo do nome do .aep, quando é o último nível do quadro gravado: enquanto a atração do campo for a gravada.
	// as pastas escolhidas no editor não entram no nome (só mudam onde o .aep fica)
	function edNameLevel() {
		var saved = state.edSaved;

		return saved.quadro && aepName(edParts().first) === saved.atracao ? saved.quadro : '';
	}

	/* ---------- os dados do projeto (só para ver): o que o padeiro gravou no .aep ---------- */

	var PD_FILE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>';
	var PD_OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 18V7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" /><path d="M12 11v5M9.5 13.5 12 16l2.5-2.5" /></svg>';

	// 2026-11-12 → 12/11/2026
	function pdDay(day) {
		var d = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || '');

		return d ? d[3] + '/' + d[2] + '/' + d[1] : day || '';
	}

	// a data e a hora de um salvamento: 17/11/2026 14:32
	// um dia (AAAA-MM-DD) do jeito que se fala: HOJE, ONTEM ou, mais para trás, a data (sem o ano, no ano de agora)
	function pdFriendlyDay(day) {
		var d = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || '');

		if (!d) return day || '';

		var now = new Date();
		var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
		var that = new Date(+d[1], +d[2] - 1, +d[3]).getTime();

		if (that === today) return 'HOJE';
		if (that === today - 86400000) return 'ONTEM';

		return d[3] + '/' + d[2] + (+d[1] === now.getFullYear() ? '' : '/' + d[1]);
	}

	// um salvamento com a hora (antes do dia): 14:32 HOJE, 09:10 ONTEM ou a hora e a data
	function pdFriendlyStamp(ms) {
		var d = new Date(ms);
		var pad = function (n) {
			return (n < 10 ? '0' : '') + n;
		};
		var day = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

		return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' ' + pdFriendlyDay(day);
	}

	function pdStamp(ms) {
		var d = new Date(ms);
		var pad = function (n) {
			return (n < 10 ? '0' : '') + n;
		};

		return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
	}

	// o designer de um login (ou sigla) do metadado do projeto: o nome do cadastro, na mesma caixa alta do login; sem cadastro
	// (ou sem a leitura dos recentes), o login. Só a exibição: o metadado do .aep não muda
	function pdQuem(sigla) {
		var nome = RECENTES.nomeNaTela(ATR.designerNamesNow(), sigla);

		return nome.toLowerCase() === String(sigla).toLowerCase() ? sigla : nome.toUpperCase();
	}

	// quem salvou, o mais recente primeiro: quem salvou por último (padeiro:salvo) em cima; depois pelo dia e, no
	// mesmo dia, pela ordem das linhas (a de baixo salvou depois)
	function pdEditors(cur) {
		var last = cur.salvo && cur.salvo.sigla;

		return (cur.editores || []).map(function (e, i) {
			return { sigla: e.sigla, day: e.day, time: e.time || '', at: i };
		}).sort(function (a, b) {
			if ((a.sigla === last) !== (b.sigla === last)) return a.sigla === last ? -1 : 1;
			if (a.day !== b.day) return a.day < b.day ? 1 : -1;

			return b.at - a.at;
		});
	}

	// um caminho, com o fim em destaque, e a seta à direita, que abre a pasta (o clique no caminho troca nas outras
	// telas; aqui, só de leitura, não faz nada)
	function pdPath(icon, path, open, label) {
		var row = el('div', 'pd-path-row');
		var line = el('div', 'pd-path');
		var go = el('button', 'wz-path-button');
		var shown = displayPath(path);
		var cut = shown.replace(/\/+$/, '').lastIndexOf('/') + 1;
		var span = el('span');

		line.title = label + ': ' + shown;
		line.innerHTML = icon;
		line.appendChild(el('em', 'pd-path-label', label));
		span.appendChild(document.createTextNode('\u200E' + shown.slice(0, cut)));
		span.appendChild(el('b', null, shown.slice(cut)));
		line.appendChild(span);
		go.type = 'button';
		go.title = 'abrir a pasta: ' + shown;
		go.setAttribute('aria-label', 'abrir a pasta: ' + shown);
		go.innerHTML = OPEN_SVG;
		go.addEventListener('click', open);
		row.appendChild(line);
		row.appendChild(go);

		return row;
	}

	// abre a pasta de output (ou, se ela ainda não existe, a mais perto que existe: o host procura)
	async function openOutput(path) {
		try {
			await PAD_BRIDGE.prepararMontagem([path]);

			var res = await call('openOutputs', { paths: [path] });

			if (res && res.missing && res.missing.length) status('#PAD_019 - output não pode ser acessado: ' + res.missing[0], 'error');
		} catch (err) {
			status(err.message, 'error');
		}
	}

	function renderDados(cur) {
		var body = $('pd-body');
		var has = !!cur.atracao;
		var head = el('div', 'pd-head');
		var name = el('div');
		var state2 = el('span', 'pd-state' + (cur.created ? '' : ' is-warn'), cur.created ? 'NA PASTA DELE' : cur.unsaved ? 'NÃO SALVO' : cur.outside ? 'FORA DA PASTA' : 'SEM OS DADOS');
		var folder = String(cur.file || '').replace(/[\\\/][^\\\/]*$/, '');

		body.textContent = '';
		head.innerHTML = PD_FILE;
		name.appendChild(el('b', null, cur.fileName || 'projeto sem arquivo'));
		name.appendChild(el('small', null, folder ? '\u200E' + displayPath(folder) : 'ainda não foi salvo')); // a marca LTR: a linha corta pelo começo
		head.appendChild(name);
		head.appendChild(state2);
		body.appendChild(head);
		$('pd-copy').disabled = !has;

		if (!has) {
			var empty = el('div', 'pd-empty');

			empty.appendChild(el('b', null, 'Este projeto ainda não passou pel\'O PROJETISTA'));
			empty.appendChild(document.createTextNode('Sem atração, pasta nem output gravados. Volte e salve para dar os dados a ele.'));
			body.appendChild(empty);

			return;
		}

		var rows = el('div', 'pd-rows');
		// tip: a data inteira, na dica (o texto diz HOJE, ONTEM)
		var row = function (k, v, small, tip) {
			var value = el('span', 'pd-v', v);

			if (small) value.appendChild(el('small', null, small));
			if (tip) value.title = tip;
			rows.appendChild(el('span', 'pd-k', k));
			rows.appendChild(value);
		};

		body.appendChild(el('p', 'wz-title', 'PROJETO'));
		row('atração', String(cur.atracao).toUpperCase());
		if (cur.oQueE) row('o que é', String(cur.oQueE).toUpperCase());
		if (cur.designer) row('criado por', pdQuem(cur.designer), pdFriendlyDay(cur.criado), pdDay(cur.criado));
		// o último salvamento do arquivo, com a hora: os editores abaixo são por dia (salvar de novo no mesmo dia não
		// muda a lista), e é aqui que se vê que o projeto foi salvo agora
		if (cur.modified) row('salvo em', pdFriendlyStamp(cur.modified), '', pdStamp(cur.modified));
		body.appendChild(rows);

		var editors = pdEditors(cur);

		if (editors.length) {
			var people = el('div', 'pd-people');

			body.appendChild(el('p', 'wz-title', 'QUEM SALVOU'));
			body.appendChild(el('p', 'pd-note', 'uma linha por pessoa, com o último dia em que ela salvou.'));
			editors.forEach(function (e, i) {
				var line = el('div', 'pd-person' + (i ? '' : ' is-last'));

				line.appendChild(el('i'));
				line.appendChild(document.createTextNode(pdQuem(e.sigla)));
				if (!i) line.appendChild(el('em', null, 'ÚLTIMO'));
				var friendly = pdFriendlyDay(e.day);
				var when2 = el('small');
				// a hora, à esquerda, nos de hoje: a do último vem da data do arquivo; a dos outros ficou gravada quando
				// outra pessoa salvou depois deles
				var hour = friendly !== 'HOJE' ? '' : !i && cur.modified && / HOJE$/.test(pdFriendlyStamp(cur.modified)) ? pdFriendlyStamp(cur.modified).slice(0, 5) : e.time;

				if (hour) when2.appendChild(el('b', null, hour));
				when2.appendChild(document.createTextNode(friendly));
				when2.title = pdDay(e.day) + (hour ? ' ' + hour : ''); // a data inteira, na dica
				line.appendChild(when2);
				people.appendChild(line);
			});
			body.appendChild(people);
		}

		body.appendChild(el('p', 'wz-title', 'PASTAS'));
		if (cur.root) body.appendChild(pdPath(FOLDER_SVG, cur.root, async function () {
			try {
				await call('projectOpenFolder');
			} catch (err) {
				status(err.message, 'error');
			}
		}, 'pasta do projeto'));
		if (cur.output) body.appendChild(pdPath(PD_OUT, cur.output, function () {
			openOutput(cur.output);
		}, 'output'));
		else body.appendChild(el('p', 'wz-hint', 'sem pasta de output'));
	}

	// os dados em texto, para colar no Teams ou num e-mail
	function dadosText(cur) {
		var lines = [cur.fileName || '', 'atração: ' + String(cur.atracao).toUpperCase()];

		if (cur.oQueE) lines.push('o que é: ' + String(cur.oQueE).toUpperCase());
		if (cur.designer) lines.push('criado por: ' + pdQuem(cur.designer) + (cur.criado ? ' em ' + pdDay(cur.criado) : ''));

		var editors = pdEditors(cur).map(function (e) {
			return pdQuem(e.sigla) + ' ' + pdDay(e.day);
		});

		if (editors.length) lines.push('salvo por: ' + editors.join(' · '));
		if (cur.modified) lines.push('último salvamento: ' + pdStamp(cur.modified));
		if (cur.root) lines.push('pasta do projeto: ' + displayPath(cur.root));
		if (cur.output) lines.push('output: ' + displayPath(cur.output));

		return lines.join('\n');
	}

	async function copyDados() {
		var text = dadosText(state.current || {});
		var area = el('textarea');
		var copied = false;

		area.value = text;
		area.setAttribute('readonly', '');
		area.style.position = 'fixed';
		area.style.opacity = '0';
		document.body.appendChild(area);
		area.select();
		try {
			copied = document.execCommand('copy');
		} catch (err) { }
		area.remove();

		try {
			if (!copied) await call('copyText', { text: text });
			status('dados do projeto copiados.');
		} catch (err2) {
			status(err2.message, 'error');
		}
	}

	function openDados() {
		if (!state.current) return;
		show('dados');
		renderDados(state.current);

		// os nomes dos designers chegam com a leitura dos recentes (em segundo plano): se vierem depois de abrir a tela,
		// ela se refaz uma vez; sem rede, ficam os logins
		var antes = JSON.stringify(ATR.designerNamesNow());

		ATR.recentProjects().then(function () {
			if (state.screen === 'dados' && state.current && JSON.stringify(ATR.designerNamesNow()) !== antes) renderDados(state.current);
		});
	}

	// volta para o editor (o refresh redesenha)
	function closeDados() {
		state.screen = '';
		state.currentKey = null;
		refresh(true);
	}

	// quem já salvou o projeto, o mais recente primeiro: 'salvo por: TMOTA 16/11 · JMBILLARD 14/11'
	function edEditors(cur) {
		var list = pdEditors(cur);
		var text = list.map(function (e) {
			var day = pdFriendlyDay(e.day);

			return e.sigla + (day ? ' ' + day.toLowerCase() : '');
		}).join(' · ');

		$('ed-editors').hidden = !text;
		$('ed-editors').textContent = text ? 'salvo por: ' + text : '';
		$('ed-editors').title = text ? 'quem já salvou este projeto e o último dia de cada um' : '';
	}

	// o ano de produção do filme no nome do .aep: vale enquanto a atração do campo for o filme (sem pastas abaixo)
	function edSetYear(year, name) {
		state.edYear = year ? String(year) : '';
		state.edYearFor = year ? aepName(name) : '';
	}

	function edYearBase() {
		var p = edParts();

		if (!state.edYear || edNameLevel() || aepName(p.first) !== state.edYearFor) return '';

		return ATR.aepFileName(p.first + ' (' + state.edYear + ') ' + $('ed-what').value);
	}

	// o nome do .aep pelo tipo (aba TIPOS DE PROJETO > ARQUIVO), como no projeto novo: a atração escolhida que é de um tipo com
	// ARQUIVO próprio (a nova dos chips, o tipo fixo) ou o projeto aberto de um tipo fixo (MOOD MENSAL: o mês vem do
	// nome de hoje do .aep, JANEIRO NA GLOBO, não da data de hoje). sem o quadro gravado no nome; '' quando não vale
	function edTypeName() {
		var p = edParts();
		var what = $('ed-what').value;
		var custom = '';

		if (edNameLevel()) return '';
		if (state.edAttr && aepName(state.edAttr.name) === aepName(p.first)) custom = attrFileName(state.edAttr);
		else if (!state.edAttr) {
			var cur = state.current || {};
			var base = fixedBases().filter(function (b) {
				return b.filePattern && aepName(b.label) === aepName(p.first);
			})[0];
			var month = ATR.monthOf(String(cur.fileName || '')) || ATR.monthOf(String(cur.root || ''));

			if (base) custom = attrFileName(Object.assign(novaAttr(base.label, base, month), { isNewAttr: false, isFixed: true, month: month }));
		}
		if (!custom || state.edAttr && state.edAttr.isFilm) return '';

		return custom.indexOf(WHAT_TOKEN) >= 0 ? ATR.aepFileName(custom.split(WHAT_TOKEN).join(' ' + what + ' ')) : ATR.aepFileName(custom + ' ' + what);
	}

	// o nome do .aep: o de hoje fora do padrão, o filme com o ano, o do tipo ou o começo (o quadro gravado, ou a
	// atração) + o que é
	function edName() {
		return state.edKeep || edYearBase() || edTypeName() || aepName((edNameLevel() || edParts().first) + ' ' + $('ed-what').value);
	}

	function edFile() {
		var name = edName();
		var now = state.current ? String(state.current.fileName || '').replace(/\.aep$/i, '') : '';
		var span = $('ed-file').querySelector('span');

		// a atração foi digitada ou escolhida: o "escolha a atração" não vale mais (com a barra, só a escolhida). com o texto que
		// o Salvar recusou (edAvisoDe), fica
		if (name && (edParts().deep ? state.edAttr || state.edLevelsDone : !edSoDigitada() || $('ed-atracao').value !== state.edAvisoDe) && /PAD_090/.test($('proj-status').textContent)) status('');
		span.textContent = '';
		span.appendChild(el('b', null, name || '…'));
		span.appendChild(document.createTextNode('.aep'));
		$('ed-file').title = now && name && aepName(now) !== aepName(name) ? 'hoje: ' + now + '.aep' : '';
	}

	// a busca da atração no editor: a mesma do projeto novo (searchAll) e a mesma lista (pickGroups: NO TRELLO,
	// FILMES, ATRAÇÕES e a NOVA); auto (o nome do arquivo) já marca a primeira. com a barra: a atração (a clicada, a
	// de nome igual ou a única achada) e as pastas do nível digitado. o contexto da vez: { p (null na auto), first (o que se
	// busca), auto, soPastas (o Enter completou o nome: a atração já é a certa, e as pastas são aceitas) }
	var leituraDoEditor = PAD_UTIL.leituraDoDigitado({
		pausa: LOOKUP_MS,
		vazio: function (vez) {
			return !aepName(vez.contexto.first);
		},
		ler: async function (vez) {
			var c = vez.contexto;

			if (!c.soPastas) await edBusca(vez);
			if (!vez.vale() || !c.p || !c.p.deep || !state.edAttr) return null;

			return walkDoCampo(state.edAttr, c.p);
		},
		mostrar: function (walk, vez) {
			var c = vez.contexto;

			if (c.p && c.p.deep) {
				state.edWalk = walk;
				avisaNomes();
				if (c.soPastas) return edAcceptLevels();
				if (state.edAutoSettle) {
					var all = state.edSettleAll; // o chip do tipo no passo o-que-e: recolhe mesmo com pastas
					var settle = !c.p.last && walk && (all || !(walk.info && walk.info.folders.length));

					state.edAutoSettle = false;
					state.edSettleAll = false;
					// só a atração (o chip do tipo, sem pasta abaixo): fica escolhida, como na lista
					if (settle && !walk.segs.length) return edPick(state.edAttr);
					if (settle && edAcceptLevels()) return;
				}
			}

			if (c.auto && state.edRes.matches.length) {
				edPick(state.edRes.matches[0], c.first);

				return edMarcar(); // a atração que a busca sozinha marcou não é edição da pessoa
			}
			// a busca sozinha (o nome do arquivo) sem nenhuma atração: a lista não abre, ficam o nome e o aviso
			if (c.auto) state.edTyped = true;
			edRenderList();
		},
		// a busca que falha e a pasta que não dá para ler não caem aqui (edFalhou, naoLida): só um defeito. conta como elas, e
		// o Salvar não grava
		falhou: function (err, vez) {
			var p = vez.contexto.p;

			state.edAuto = false;
			state.edFalhou = true;
			state.edAutoSettle = false;
			state.edSettleAll = false;
			if (p && p.deep) {
				state.edLevelsDone = false;
				state.edWalk = walkSemLeitura(state.edAttr ? state.edAttr.path : '', p);
				state.edWalk.dono = aepName(p.first);
			}
			edRenderList();
		},
		apagou: function () {
			leituraDoEditor.larga(); // sem atração no campo, nenhuma lista foi lida
			state.edAuto = false;
			state.edRes = { matches: [], cards: [] };
			edRenderList();
		}
	});

	// a busca (edRes) e, com a barra, a atração dela (edAttr). a que falha não lança: fica sem achadas, com o edFalhou
	async function edBusca(vez) {
		var p = vez.contexto.p;
		var res;
		var falhou = false;

		try {
			res = await searchAll(vez.contexto.first);
			res.matches = noAnoDoEditado(res.matches);
		} catch (err) {
			falhou = true;
			res = { matches: [], cards: [] };
		}

		if (!vez.vale()) return;

		state.edRes = res;
		state.edAuto = false;
		state.edFalhou = falhou;
		if (!p || !p.deep) return;

		var exact = res.matches.filter(function (m) {
			return aepName(m.name) === aepName(p.first);
		});
		// a atração nova (dos chips) e o tipo fixo ficam enquanto o começo do campo for o nome deles
		// (e a escolhida, com a busca que falhou: as pastas dela vêm do disco)
		var custom = state.edAttr && (falhou || state.edAttr.isNewAttr || state.edAttr.isFixed || state.edAttr.isCustom) && aepName(state.edAttr.name) === aepName(p.first);

		if (!custom && (!state.edAttr || !res.matches.some(function (m) {
			return m.path === state.edAttr.path;
		}))) state.edAttr = exact.length === 1 ? exact[0] : res.matches.length === 1 ? res.matches[0] : null;
	}

	// auto: a busca sozinha (text: o nome do arquivo). pessoa: ela digitou (e não a janela, que relê)
	function edLookup(text, auto, pessoa) {
		var typed = $('ed-atracao').value;
		var p = auto ? null : edParts();
		var c = { p: p, first: p ? p.first : text, auto: !!auto };

		state.edAuto = !!auto; // a busca sozinha no ar: o Enter não salva antes de a atração dela aparecer

		if (!p || !p.deep) {
			if (!(state.edAttr && p && aepName(state.edAttr.name) === aepName(c.first) && state.edPicked)) state.edAttr = null;
			edWalkSai();
		} else if (state.edWalk && !walkVale(state.edWalk, p)) {
			edWalkSai(); // outra atração colada por cima: as pastas da de antes saem já
			edRenderList();
		}
		if (pessoa) leituraDoEditor.digitou(typed, c);
		else leituraDoEditor.le(typed, c, true);
	}

	// as pastas da lista eram de outra atração (ou o campo não tem mais a barra): nenhuma leitura feita vale
	function edWalkSai() {
		state.edWalk = null;
		leituraDoEditor.larga();
	}

	// a lista do editor na tela é a deste texto?
	function edDoTexto(texto) {
		var lida = leituraDoEditor.lida();

		return !!lida && lida.texto === texto;
	}

	function edRenderList() {
		var list = $('ed-atr-list');
		var p = edParts();
		var typed = aepName(p.first);
		var open = !!typed && !state.edPicked && !state.edTyped && !(p.deep && state.edLevelsDone);
		var res = state.edRes || { matches: [], cards: [] };

		ATR.resize(list, function () {
			list.textContent = '';

			if (p.deep) {
				if (!state.edAttr) {
					var m = res.matches.slice(0, LIST_MAX);
					var ano = ATR.anoDasRepetidas(res.matches);

					list.appendChild(ATR.group(m.length ? 'escolha a atração' : 'nenhuma atração com esse nome'));
					m.forEach(function (match) {
						list.appendChild(ATR.row(matchIcon(match), match.name.toUpperCase(), match.tipo || '', false, function () {
							state.edAttr = match;
							$('ed-atracao').value = match.name.toUpperCase() + '/' + p.parts.slice(1).join('/');
							edLookup($('ed-atracao').value, false);
						}, match.display, ano(match)));
					});
					return;
				}

				var escolhida = state.edAttr;

				// o campo já tem outra atração: nada da de antes até a busca responder
				if (!state.edWalk && aepName(escolhida.name) !== typed) return list.appendChild(ATR.group('procurando as pastas…'));

				// clicar na atração escolhida fica só com ela (sem pasta abaixo), como no projeto novo
				list.appendChild(ATR.row(matchIcon(state.edAttr), state.edAttr.name.toUpperCase(), state.edAttr.tipo || '', true, function () {
					edPick(escolhida);
				}, escolhida.display, ATR.anoDasRepetidas(res.matches)(escolhida)));
				list.appendChild(ATR.sep());
				if (!state.edWalk) return list.appendChild(ATR.group('procurando as pastas…'));
				levelRows(list, state.edWalk, p.last, edEnterLevel, edEnterLevel);
				return;
			}

			// a mesma lista do projeto novo; no fim, o projeto novo com o que foi digitado (nova atração, tipo e
			// pasta, como num projeto do zero)
			state.edFirst = pickGroups(list, p.first, res, {
				attr: edEnterAttraction,
				card: edPickCard,
				nova: function (nova, base) {
					edEnterType(entradaNoTipo(base, nova.name, res.matches));
				},
				tail: function () {
					list.appendChild(ATR.row(PLUS_SVG, 'começar projeto novo', '', false, function () {
						startManualNew(typed);
					}));
				}
			});
		});
		list.hidden = !open;
		attrFieldIcon($('ed-atracao'), state.edAttr);
		$('ed-combo').classList.toggle('is-open', open);
		$('ed-combo').parentNode.classList.toggle('is-listing', open);
	}

	// um card na lista do editor: como no projeto novo, ele só aponta a atração (o filme; sem atração, o nome sugerido
	// vai para o campo e a lista mostra os tipos da atração nova). o ano da claquete vale para a pasta. o card fica
	// guardado (edCard) só para o envio ao Salvar (o designer no card, momento alterado), enquanto a atração do campo
	// for a dele; escolher o card, sem salvar, não envia nada. o Alterar nunca cadastra a atração nova do card: só
	// liga o projeto ao card (o cadastro é só ao criar o projeto)
	async function edPickCard(c, target) {
		var picked = state.edCard = { card: cardDoEnvio(c), name: target.kind === 'nova' ? target.name : '' };

		if (target.kind === 'nova') {
			$('ed-atracao').value = target.name;
			state.edPicked = '';
			state.edTyped = false;
			state.edKeep = '';
			edLookup(target.name, false);
			edFile();
			return;
		}

		var attr = target.kind === 'film' ? target.attr : await cardAttr(c, target);
		var y = target.kind === 'film' ? 0 : cardYear(c.claq);
		var keep = ATR.projectYear();

		// a atração do card que a busca não acha: o nome dela no campo, com os tipos na lista (o Alterar não cadastra)
		if (!attr && target.kind !== 'film' && c.atr) {
			picked.name = aepName(c.atr);
			$('ed-atracao').value = picked.name;
			state.edPicked = '';
			state.edTyped = false;
			state.edKeep = '';
			edLookup(picked.name, false);
			edFile();
			return;
		}
		if (!attr) return;
		if (y) {
			ATR.setYear(y);
			attr = atYear(attr);
			ATR.setYear(keep === new Date().getFullYear() ? 0 : keep);
		} else attr = noAnoDoEditado([attr])[0];
		picked.name = attr.name;
		edEnterAttraction(attr);
	}

	// o card do envio do Alterar: o escolhido na lista, se a atração do campo ainda é a dele; senão, null
	function edCardDoEnvio(atracao) {
		var c = state.edCard;

		return c && c.card && aepName(c.name) && aepName(c.name) === aepName(atracao) ? c.card : null;
	}

	// o chip do tipo no editor: a mesma regra do projeto novo (entradaNoTipo). o campo entra com o que ela deu e as
	// pastas do último nível aparecem; sem pastas dentro, ou no passo o-que-e, a lista recolhe
	function edEnterType(r) {
		if (r.passo === 'pedir-nome') return $('ed-atracao').focus();
		state.edAttr = r.attr;
		state.edPicked = '';
		state.edTyped = false;
		state.edKeep = '';
		state.edSettleAll = r.passo === 'o-que-e';
		$('ed-atracao').value = r.campo;
		$('ed-atracao').focus();
		state.edLevelsDone = false;
		state.edAutoSettle = true;
		edLookup(r.campo, false);
		edFile();
	}

	// a atração da lista (clique ou Tab), como no projeto novo (enterAttraction): o campo ganha a barra e a lista mostra
	// as pastas dela; sem pastas dentro, a barra sai e fica só a atração. Tab (keepOpen): fica aberta
	function edEnterAttraction(match, keepOpen) {
		edPick(match);
		if (!match.path) return;
		$('ed-atracao').value = match.name.toUpperCase() + '/';
		$('ed-atracao').focus();
		state.edPicked = '';
		state.edLevelsDone = false;
		state.edAutoSettle = !keepOpen;
		edLookup($('ed-atracao').value, false);
	}

	// uma pasta da lista (clique ou Enter): entra nela e, com pastas dentro, mostra o nível de dentro; sem pastas, a
	// barra sai e a lista recolhe. Tab (keepOpen): completa com a barra e fica aberto
	function edEnterLevel(name, keepOpen) {
		var p = edParts();

		if (!walkVale(state.edWalk, p)) return; // a lista era de outra atração
		$('ed-atracao').value = campoComAPasta([p.parts[0]], state.edWalk, p, name);
		$('ed-atracao').focus();
		state.edLevelsDone = false;
		state.edAutoSettle = !keepOpen; // decide quando as pastas do caminho novo forem lidas
		edLookup($('ed-atracao').value, false);
		edFile();
	}

	// fica o caminho digitado (o que existe é usado, o resto é novo): o .aep vai para a estrutura dentro do último
	// nível ao salvar, com o mesmo nome
	function edAcceptLevels() {
		var attr = state.edAttr;
		var walk = state.edWalk;

		if (!attr || !walk || walk.recusado) return false; // recusado: o texto fica como está, e o Salvar não grava

		var segs = walk.segs;

		state.edLevelsDone = true;
		state.edPastaDe = aepName(attr.name);
		state.edRoot = segs.length ? walk.path : attr.path;
		state.edRootHand = false;
		pathValue($('ed-root'), displayPath(state.edRoot));
		$('ed-atracao').value = attr.name.toUpperCase() + segs.map(function (s) {
			return '/' + s.name.toUpperCase();
		}).join('');
		// o output segue a subpasta, dentro da pasta de output da atração (o escolhido à mão fica)
		edOutputOf(attr, segs);
		edRenderList();
		edFile();

		return true;
	}

	// escolheu: o nome oficial, a pasta da atração (o .aep vai para a de projetos dela ao salvar) e a de output
	// dela, se o projeto ainda não tem. com o nome do arquivo (typed), o que sobra depois da atração é o o que é.
	function edPick(match, typed) {
		if (!match) return;

		var rest = aepName(typed || '');
		var atr = aepName(match.name);

		state.edPicked = match.path || match.name;
		state.edAttr = match; // digitando a barra depois, as pastas são desta
		if (atr !== state.edSaved.atracao) state.edKeep = ''; // a mesma atração não troca o nome
		edSetYear(match.isFilm ? match.year : '', match.name);
		$('ed-atracao').value = match.name.toUpperCase();
		if (typed && !$('ed-what').value && rest.indexOf(atr + ' ') === 0) $('ed-what').value = rest.slice(atr.length + 1);
		if (match.path) {
			state.edPastaDe = atr;
			state.edRoot = match.path;
			state.edRootHand = false;
			pathValue($('ed-root'), displayPath(match.path));
		}
		edOutputOf(match, []);
		edRenderList();
		edFile();
	}

	// a atração ou a pasta trocada no editor: o output vira o dela (com as pastas abaixo da atração, segs, como no projeto novo),
	// a não ser que tenha sido escolhido à mão aqui. de volta à pasta gravada, ou à atração gravada sem pasta abaixo (ou sem
	// output nela), volta o output gravado. a mesma atração noutro ano: outputDoAno. sem output na atração, fica sem output
	function edOutputOf(m, segs) {
		if (state.edOutputHand) return;

		var saved = state.edSaved || { atracao: '', output: '' };
		var out = outWithSegs(m.out || '', segs);

		if (saved.output && aepName(m.name) === saved.atracao) {
			if (noutroAno(m)) out = outputDoAno(m, segs) || saved.output;
			else if (!segs.length || !out || semProjetos(state.edRoot) === semProjetos(saved.root)) out = saved.output;
		}
		// o gravado fica como está; sem output na atração nova, fica sem output (nunca o da atração de antes)
		state.edOutput = out;
		state.edOutputAuto = !!out && out !== saved.output;
		pathValue($('ed-output'), displayPath(state.edOutput));
	}

	// a mesma atração noutro ano: o output padrão dela (o do ano gravado, com as pastas do quadro) vai para o ano escolhido, e
	// a subpasta que ele tinha a mais fica (…/2026/PROMO → …/2027/PROMO). '' com um output fora do padrão: esse não muda
	function outputDoAno(m, segs) {
		var saved = state.edSaved;
		var gravada = semProjetos(saved.pasta);
		var troca = trocaDoAno(m, saved.pasta, gravada);
		// o output da atração no ano gravado: o do índice, se ele tem essa pasta, ou o da escolhida com o ano trocado
		var padroes = ((state.edRes && state.edRes.matches) || []).filter(function (x) {
			return !x.isFilm && aepName(x.name) === saved.atracao && !!x.path && semProjetos(x.path) === gravada;
		}).map(function (x) {
			return x.out;
		}).concat(troca(m.out || '', true)).filter(Boolean);

		// o que mais se parece com o gravado: com o índice sem o ano no output (…/BBB), o 2025 de …/BBB/2025 é o ano, não uma subpasta
		var padrao = padroes.map(function (base) {
			return { base: base, resto: pastasDepoisDe(saved.output, base) };
		}).filter(function (x) {
			return x.resto;
		}).sort(function (x, y) {
			return x.resto.length - y.resto.length;
		})[0];

		if (!padrao) return '';

		var resto = padrao.resto;
		// a escolhida sem output no índice: o do ano gravado, no ano dela
		var out = m.out || troca.volta(padrao.base, true);

		// nenhum output do índice com o ano gravado: a pasta do ano vai para o ano escolhido (se o output dele já não o tem)
		if (resto[0] === String(troca.gravado)) {
			resto = resto.slice(1);
			if (!ATR.anosDe(ATR.pastasDoAno(out, m.name, m.base, true).dela).length) out = joinPath(out, String(troca.escolhido));
		}

		var quadro = saved.niveis;
		var segue = quadro.length > 0 && quadro.every(function (nome, n) {
			return aepName(resto[n]) === aepName(nome);
		});

		// o output que seguia o quadro segue o de agora; o que não seguia fica com a subpasta dele
		if (segue || !resto.length) out = outWithSegs(out, segs);

		return (segue ? resto.slice(quadro.length) : resto).reduce(joinPath, out);
	}

	// as pastas de path depois de base ([] quando são a mesma), ou null se path não está nela
	function pastasDepoisDe(path, base) {
		var alvo = PAD_CAMINHOS.chave(String(base).replace(/[\\\/]+$/, ''));
		var resto = [];

		path = String(path).replace(/[\\\/]+$/, '');
		while (path) {
			if (PAD_CAMINHOS.chave(path) === alvo) return resto;

			var m = /^(.*?)[\\\/]+([^\\\/]+)$/.exec(path);

			if (!m) return null;
			resto.unshift(m[2]);
			path = m[1];
		}

		return null;
	}

	// o caminho no campo, mostrando o fim (a parte que muda); a marca LTR no começo deixa a barra inicial (/Volumes/…) no lugar
	// a seta que abre a pasta (ed-root-open, ed-output-open) some sem caminho
	function pathValue(input, value) {
		input.value = value ? '\u200E' + value : ''; // sem caminho, o placeholder aparece
		input.title = value;
		$(input.id + '-open').hidden = !value;
	}

	// o que está no campo, sem a marca (o fallback do salvamento lê o campo)
	function pathOfInput(input) {
		return input.value.replace(/\u200E/g, '');
	}

	// as pastas escolhidas só valem ao salvar
	function editorOutput() {
		var picked = PAD_BRIDGE.pickFolder('Pasta de output do projeto', state.edOutput || state.edRoot); // abre na de agora

		if (!picked) return;

		state.edOutput = picked;
		state.edOutputAuto = false;
		state.edOutputHand = true;
		pathValue($('ed-output'), picked);
		status('Salvar grava a pasta de output no projeto.', '');
	}

	function editorMove() {
		var picked = PAD_BRIDGE.pickFolder('Nova pasta do projeto', state.edRoot || (state.current && state.current.file ? state.current.file.replace(/[\\\/][^\\\/]*$/, '') : '')); // abre na de agora

		if (!picked) return;

		state.edRoot = picked;
		state.edRootHand = true;
		pathValue($('ed-root'), picked);
		status('Salvar leva o .aep para essa pasta.', '');
	}

	// o Enter num campo do editor salva quando há o que salvar: a pessoa mexeu (ou passou pelos campos) neste projeto, e a
	// busca sozinha já disse a atração. com Ctrl (ou Cmd), como o botão: sempre
	function enterSalva(e) {
		if (e.ctrlKey || e.metaKey || (!state.edAuto && (state.edInteragiu || edPendente()))) return editorSave();
	}

	// as pastas digitadas no campo já foram lidas? (as aceitas, e o campo sem elas, não esperam nada)
	function edLido() {
		return !edParts().deep || !!state.edLevelsDone || edDoTexto($('ed-atracao').value);
	}

	function botaoSalvar() {
		var ocupado = !!state.espera || !!state.edSalvando;

		$('ed-save').textContent = ocupado ? 'Salvando…' : 'Salvar';
		$('ed-save').disabled = ocupado;
	}

	// outra atração só digitada, sem escolher na lista? a pasta e o output na tela ainda são os de antes: o nome mudaria e o
	// projeto ficaria na pasta antiga. a do projeto (ou a que a busca sozinha marcou), não mexida ou digitada de novo, vale.
	// com a pasta do projeto escolhida à mão, também: é nela que ele fica
	function edSoDigitada() {
		var first = aepName(edParts().first);
		var escolhida = state.edPicked || (state.edLevelsDone && state.edAttr && aepName(state.edAttr.name) === first);

		return !!first && !escolhida && !state.edRootHand && !(first === state.edCampoDe && first === state.edPastaDe);
	}

	// → true quando o Salvar pode seguir com o que está no campo. antes das pastas do texto de agora, ele espera por elas;
	// sem elas (não respondeu, não deu para ler ou não se sabe de qual atração são), nada é gravado e o aviso fica no rodapé
	async function edPodeSalvar() {
		var semResposta = function () {
			return edParts().deep && ((!state.edLevelsDone && state.edFalhou && !state.edAttr) || !!(state.edWalk && state.edWalk.naoLida));
		};
		var res = 'pronto';

		if (state.demorou && !edLido()) leituraDoEditor.larga(); // a que não voltou é pedida de novo
		state.demorou = false;
		if (semResposta()) {
			leituraDoEditor.larga(); // falhou: lê de novo
			state.edLevelsDone = false;
		}
		if (!edLido()) res = await esperaLeitura('Salvando…', function () {
			if (edLido()) return true;
			if (!leituraDoEditor.noAr()) edLookup($('ed-atracao').value, false);

			return false;
		});
		if (!res) return false;
		if (res === 'demorou' || semResposta()) {
			semLeitura('salvo');

			return false;
		}

		if (edParts().deep && !state.edLevelsDone && (state.edAttr && state.edWalk ? state.edWalk.recusado : temRecusado(edParts().rest))) {
			avisaRecusado('ed-atracao');

			return false;
		}

		// as pastas digitadas e ainda não aceitas: fica o digitado (o que existe é usado, o resto é novo)
		if (edParts().deep ? state.edLevelsDone || edAcceptLevels() : !edSoDigitada()) return true;
		// outra atração, só digitada ou, com a barra, que a busca não achou (ou achou mais de uma)
		if (edParts().deep && aepName(edParts().first) === state.edSaved.atracao) return true;
		state.edTyped = false;
		state.edAvisoDe = $('ed-atracao').value;
		edRenderList();
		status('#PAD_090 - escolha a atração do projeto.', 'error');
		$('ed-atracao').focus();

		return false;
	}

	// salvar: grava os dados, leva o .aep para a pasta dele com o nome certo e fecha a janela
	async function editorSave() {
		// salvando, ou os avisos do envio ainda à vista: o projeto já foi salvo
		if (state.busy || state.espera) return;

		// o projeto que esta tela mostra: o host recusa se o designer abriu outro depois da última leitura (#PAD_160)
		var aberto = state.current && state.current.aberto;

		if (!await edPodeSalvar() || state.busy) return;

		var p = edParts();
		var atracao = p.first;
		var quadro = p.rest.join('/');

		if (!aepName(atracao)) {
			status('#PAD_090 - escolha a atração do projeto.', 'error');
			$('ed-atracao').focus();
			return;
		}

		state.busy = true; // outro clique não salva de novo, e a atualização a cada 1,5 s não redesenha
		state.edSalvando = true;
		botaoSalvar();
		try {
			// o nome do .aep: o de hoje fora do padrão (edKeep), o filme com o ano ou o do tipo (MOOD MENSAL: o tipo fixo
			// mantém o nome pelo padrão dele, com o mês do nome de hoje); senão, o host faz a atração + o que é. com pastas
			// abaixo, o nome vai pronto (edName): o host faria o último nível + o que é, e no editor a pasta não troca o nome.
			// tipo e card: só para o envio ao webhook do projeto (o card escolhido na lista: o designer no card); o host
			// não grava o card no projeto (ADR 0001)
			await PAD_BRIDGE.prepararMontagem([state.edRoot || pathOfInput($('ed-root')), state.edOutput]);

			var cur = await call('projectSave', { atracao: atracao, quadro: quadro, what: $('ed-what').value.trim(), designer: $('ed-designer').value, root: state.edRoot || pathOfInput($('ed-root')), output: state.edOutput, outputCreate: !!state.edOutputAuto, fileBase: quadro || edNameLevel() ? edName() : state.edKeep || edYearBase() || edTypeName(), tipo: state.edAttr ? state.edAttr.tipo || '' : '', card: edCardDoEnvio(atracao), aberto: aberto });
			// ligado a um card: o aviso ao n8n, em segundo plano (o projeto já foi salvo)
			var sending = startEnvio(cur);
			var moved = cur.moved ? 'salvo como ' + cur.fileName + '. o arquivo antigo continua em ' + cur.moved + '.' : '';
			// o que o host não conseguiu (a pasta de output nova): fica à vista, com a janela aberta
			var falhou = (cur.warnings || []).map(PAD_UTIL.errorText).join(' · ');

			delete cur.envio;
			state.editorKey = null;
			state.current = cur;
			state.shown = ++state.turn; // a leitura pedida antes do Salvar, com atraso, não traz o projeto de antes
			renderEditor(cur);
			// salvo com outro nome ou em outro lugar: o arquivo antigo continua lá (a janela fica aberta para avisar)
			if (moved) status(moved, 'success');
			if (sending) await waitAvisos(sending, moved);
			if (falhou) status([falhou, moved].filter(Boolean).join(' · '), 'warn');
			else if (!moved) PAD_BRIDGE.closePanel();
		} catch (err) {
			status(err.message, 'error');
		} finally {
			state.busy = false;
			state.edSalvando = false;
			botaoSalvar();
		}
	}

	// do editor: o fluxo de projeto novo começa à mão (a atração não foi achada), com o nome digitado. o editor
	// não volta sozinho enquanto isso (o refresh respeita o manual); '‹ voltar ao projeto' volta para ele
	function startManualNew(typed) {
		var cur = state.current;

		// a lista do editor fecha (na volta, o editor vem limpo)
		$('ed-atr-list').hidden = true;
		$('ed-combo').classList.remove('is-open');
		$('ed-combo').parentNode.classList.remove('is-listing');
		startProjetoNovo(typed);
		state.manualNew = state.currentKey;
		// sem projeto aberto, não há para onde voltar (o nunca salvo aberto no editor pelo clique direito, sim)
		$('claq-back').hidden = !(cur && (cur.file || cur.unsaved || cur.created || state.editorSemArquivo === state.currentKey));
		$('claq-back-space').hidden = !$('claq-back').hidden;
		lookup();
	}

	// volta para o editor do projeto aberto (o refresh trata como projeto trocado: redesenha o editor)
	function leaveManualNew() {
		cancelPedido();
		state.manualNew = null;
		state.currentKey = null;
		$('claq-back').hidden = true;
		$('claq-back-space').hidden = false;
		refresh(true, true);
	}

	// a janela voltou à frente com o foco em lugar nenhum: a busca (a tela do projeto novo) já o recebe, para digitar
	// direto. a lista dos recentes abre quando a leitura termina (abrirRecentesSozinha). Outra tela, ou o foco já num campo, ficam como estão
	function focusBusca() {
		var ativo = document.activeElement;

		if (state.screen === 'claquete' && (!ativo || ativo === document.body)) $('claq').focus();
	}

	function startProjetoNovo(typed) {
		soltaEspera(); // o Criar à espera era do projeto que estava sendo montado
		state.refazendo = null;
		state.avisoPedido = null;
		cancelPedido();
		flow.matches = [];
		flow.pick = null;
		flow.attr = null;
		flow.walk = null;
		flow.claquete = '';
		flow.what = '';
		state.novaOpen = false;
		state.novaFocus = false;
		state.parecida = '';
		state.enterPendente = null;
		state.procurando = false;
		state.niveisDaNova = null;
		state.claqClosed = false;
		state.pickKey = null;
		state.plan = null;
		state.outBaseFrom = null;
		semAnoTrocado();
		state.pathCustom = null;
		state.pastaDoPedido = '';
		state.outCustom = '';
		state.outSkip = false;
		outWalkSai();
		state.outOpen = false;
		state.editorKey = null;
		$('claq').value = typed || '';
		$('arq-what').value = '';
		$('out-in').value = '';
		renderAttractions();
		updatePick();
		show('claquete');
		showShape();
		ensureBases();
		// o índice já carrega ao abrir a tela: a primeira tecla não espera por ele
		candidates().catch(function () { });
	}

	/* ---------------------------------------------------------------
	   acompanha o projeto aberto
	   --------------------------------------------------------------- */

	// force: a leitura de agora. foco: a pessoa pediu para vir ao editor (sem ele, só a janela que abre põe o foco lá)
	async function refresh(force, foco) {
		if (state.busy && !force) return;

		var turn = ++state.turn;
		var cur;

		try {
			// forçada (depois de uma ação, ou de um pedido): a leitura de agora, nunca uma que já estava esperando. se a
			// resposta dela se perde, a do relógio, pedida depois e já na tela, serve: quem pediu não fica esperando
			cur = force ? await Promise.race([poll('projectCurrent', {}, true), new Promise(function (resolve) {
				state.waiting.push({ turn: turn, resolve: resolve });
			})]) : await poll('projectCurrent');
		} catch (err) {
			return;
		}

		// a resposta atrasada de uma leitura anterior à que está na tela, ou a do relógio que chegou no meio de uma ação
		if (!cur || turn < state.shown || (state.busy && !force)) return;

		state.shown = turn;
		state.waiting = state.waiting.filter(function (w) {
			if (w.turn < turn) w.resolve(null);

			return w.turn > turn;
		});

		var key = cur.created ? 'c|' + cur.file : (cur.unsaved ? 'u|' + cur.atracao + '|' + (cur.aberto || '') : 'n|' + cur.file);
		var changed = !state.current || state.currentKey !== key;
		var semArquivo = !cur.file && !cur.unsaved && !cur.created;

		// o clique direito de Projetos (modo 'alterar') num projeto nunca salvo e sem os dados do padeiro: o editor,
		// vazio, fica enquanto o projeto aberto for o mesmo (Salvar grava o .aep na pasta da atração). sem isso, o
		// refresh voltava ao projeto novo
		if (state.alterarPedido) {
			state.alterarPedido = false;
			state.editorSemArquivo = semArquivo ? key : null;
		} else if (state.editorSemArquivo && (state.editorSemArquivo !== key || !semArquivo)) state.editorSemArquivo = null;

		state.current = cur;
		state.currentKey = key;
		ATR.setDesigner(cur.sigla || cur.siglaDoLogin); // o {designer} dos caminhos dos tipos de projeto

		// começou o projeto novo à mão (do editor): fica no fluxo enquanto o projeto aberto for o mesmo
		if (state.manualNew) {
			if (state.manualNew === key && !changed) return;
			state.manualNew = null;
			$('claq-back').hidden = true;
			$('claq-back-space').hidden = false;
		}

		// vendo os dados do projeto: fica na tela (atualizada) enquanto o projeto aberto for o mesmo
		if (state.screen === 'dados' && !changed) return renderDados(cur);

		var abriu = !state.screen;
		var antes = state.screen === 'editor' ? state.editorKey : null;

		if (cur.created) {
			if (state.screen !== 'editor') show('editor', foco || abriu);
			renderEditor(cur);
			soltaFoco(antes);
		} else if ((cur.file || cur.unsaved || state.editorSemArquivo === key) && (changed || !state.screen || state.screen === 'editor')) {
			// salvo, mas sem os dados do padeiro (ou fora da pasta dele): direto no editor (a atração é o nome do
			// arquivo, a pasta é a dele). nunca salvo, pelo clique direito: o editor vazio
			if (state.screen !== 'editor') show('editor', foco || abriu);
			renderEditor(cur, true);
			soltaFoco(antes);
		} else if (changed || !state.screen || state.screen === 'editor') {
			startProjetoNovo();
		}
	}

	// o editor passou sozinho para outro projeto (antes: a chave do que estava nele): o que a pessoa digitava era do
	// outro, e o campo solta o foco
	function soltaFoco(antes) {
		var ativo = document.activeElement;

		if (antes && antes !== state.editorKey && ativo && $('sc-editor').contains(ativo)) ativo.blur();
	}

	// o modo pedido pela barra (promeiro-pedido-projetista.json): 'fluxo' (o clique esquerdo de Projetos) começa um
	// projeto novo, como o do menu; 'alterar' (o clique direito) volta sempre para o editor do projeto aberto, de
	// qualquer tela (com os dados do padeiro ou não, salvo ou nunca salvo). Sem pedido, a janela segue os dados do
	// projeto aberto (o refresh)
	var MODO_TTL = 15000; // o pedido mais velho que isso não vale ao abrir a janela
	var modoVisto = 0;

	// → true quando agiu num pedido
	async function watchModo(initial) {
		if (document.hidden && !initial) return false;

		var req;

		try {
			req = await PAD_BRIDGE.pedido('projetista');
		} catch (err) {
			return false;
		}

		if (!req.stamp || req.stamp <= modoVisto) return false;
		modoVisto = req.stamp;
		// o pedido velho nunca vale, na primeira leitura ou na que vem depois de uma que falhou
		if (req.now - req.stamp > MODO_TTL) return false;

		var modo = req.dados && req.dados.modo;
		var typed = $('claq').value;

		// o clique direito sempre abre o editor do projeto aberto, até o nunca salvo (refresh: editorSemArquivo)
		if (modo === 'alterar') state.alterarPedido = true;
		await refresh(true, modo === 'alterar');
		// o editor com edição sem salvar: o clique esquerdo não troca de tela (a janela já veio à frente, com a edição)
		if (modo === 'fluxo' && state.screen === 'editor' && edPendente()) {
			status('salve a edição antes de começar um projeto novo.', '');

			return true;
		}
		// no meio do fluxo (escolhendo a pasta, o nome…), o clique esquerdo não apaga o que já foi feito
		if (modo === 'fluxo' && (!state.screen || state.screen === 'editor' || state.screen === 'dados')) startManualNew('');
		// o que a pessoa digitou no projeto novo enquanto a leitura não vinha fica
		if (modo === 'alterar' && (!$('claq').value || $('claq').value === typed) && (state.manualNew || state.screen !== 'editor')) leaveManualNew();

		return true;
	}

	/* ---------------------------------------------------------------
	   início
	   --------------------------------------------------------------- */

	// as setas andam pela lista aberta (a marcada fica em destaque); Enter escolhe a marcada; Tab completa com a
	// marcada ou, sem nenhuma, com a primeira (complete() → true quando completou). registrado antes do Enter do
	// campo: com uma marcada, o Enter do campo não roda
	// pending() → true enquanto a busca do campo ainda não respondeu (a lista nem abriu): o Tab espera por ela
	function comboKeys(id, listId, complete, pending) {
		var list = $(listId);
		// a atração já escolhida (no topo da lista das pastas) fica fora: as setas andam pelas opções (os chips
		// dos tipos da atração nova também). o mouse, com uma marcada, leva a marca também para ela
		var rows = function () {
			return Array.prototype.filter.call(list.querySelectorAll('.combo-item, .tipo-chip'), function (it) {
				return it.offsetParent !== null;
			});
		};
		var items = function () {
			return rows().filter(function (it) {
				return !(it.classList.contains('combo-item') && it.classList.contains('is-on')) || it.classList.contains('is-hover');
			});
		};

		PAD_COMBO.keys($(id), {
			list: list,
			rows: rows,
			markRow: function (row) {
				state.tiposSemAtracoes = false;
				rows().forEach(function (it) {
					it.classList.toggle('is-hover', it === row);
				});
			},
			isOpen: function () {
				return !list.hidden;
			},
			closedKey: function (e) {
				return e.key === 'Tab' && !e.shiftKey && !!pending && pending();
			},
			count: function () {
				return items().length;
			},
			current: function () {
				return items().findIndex(function (it) {
					return it.classList.contains('is-hover');
				});
			},
			mark: function (at) {
				var all = items();

				state.enterValeDe = 0; // a pessoa já viu a lista
				state.tiposSemAtracoes = false; // e o tipo marcado agora é escolha dela
				all.forEach(function (it, i) {
					it.classList.toggle('is-hover', i === at);
				});
				if (at >= 0) {
					all[at].scrollIntoView({ block: 'nearest' });
					clearFooter(all[at]);
				}
			},
			enter: function (at, e) {
				if (at < 0 || compondo(e)) return;
				e.preventDefault();
				e.stopImmediatePropagation();
				if (e.repeat || Date.now() < (state.enterValeDe || 0)) return; // a tecla presa, ou a marca que acabou de chegar
				items()[at].click();
			},
			tab: function (at, e) {
				if (at >= 0) {
					e.preventDefault();
					items()[at].click();
				} else if (complete && complete()) e.preventDefault();
			}
		});
	}

	// o rodapé fica por cima do fim da tela: o que está atrás dele (a opção marcada pelas setas, a lista que
	// acabou de abrir) sobe até aparecer
	function clearFooter(node) {
		var screen = node.closest('.wz-screen');
		var foot = screen && screen.querySelector('.wz-foot');

		if (!foot) return;

		var over = node.getBoundingClientRect().bottom + 8 - foot.getBoundingClientRect().top;
		var scroller = screen;

		while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
		if (over > 0 && scroller) scroller.scrollTop += over;
	}

	// a tecla que só fecha a composição do acento (a tecla morta, o teclado do macOS)
	function compondo(e) {
		return e.isComposing || e.keyCode === 229;
	}

	// o Enter logo depois de um Tab que ainda espera a lista (tabComALista): vale depois de ele completar. → true quando ficou
	// para depois
	function depoisDoTab(id, fn) {
		var pend = state.tabPendente;

		if (!pend || pend.id !== id || pend.texto !== $(id).value) return false;
		pend.depois = fn;

		return true;
	}

	function onEnter(id, fn) {
		$(id).addEventListener('keydown', function (e) {
			if (e.key === 'Enter' && !compondo(e)) {
				e.preventDefault();
				if (!e.repeat) fn(e); // a tecla presa não é um segundo Enter
			}
		});
	}

	// as setas e o Tab nas listas de sugestões (antes dos Enter dos campos)
	function bindListas() {
		// setas e Tab nas listas (antes dos Enter dos campos)
		var claqComplete = function () {
			var p = claqParts();

			// digitou e deu Tab antes de a busca responder: espera a resposta, como o Enter, e completa com o que ela achar
			if (leituraDoCampo.noAr()) {
				enterComALista(function () {
					if ((state.buscaFalhou && !atracaoEscolhida(claqParts())) || !claqComplete()) $('claq').focus(); // nada para completar: o foco fica no campo
				});

				return true;
			}

			if (p.deep && flow.attr && flow.walk && flow.walk.shown.length) enterLevel(flow.walk.shown[0].name, true);
			else if (!p.deep && state.firstPick && !$('atr-list').hidden) state.firstPick(); // a primeira linha da lista (o card, o filme ou a atração)
			else return false;

			return true;
		};

		comboKeys('claq', 'atr-list', claqComplete, function () {
			return leituraDoCampo.noAr();
		});
		// o output e o editor: só com a lista do texto de agora; antes dela, o Tab espera a leitura (completar com a de
		// antes apagaria o que se digitou depois). outro texto ou outro campo no meio da espera: não vale mais
		var tabComALista = function (id, leitura, atual, procura, completa) {
			var typed = $(id).value;

			if (atual(typed)) return completa();
			if (state.tabPendente && state.tabPendente.id === id && state.tabPendente.texto === typed) return true; // o de antes já espera

			var pend = state.tabPendente = { id: id, texto: typed, depois: null }; // depois: o Enter que veio logo a seguir (depoisDoTab)

			procura(typed);
			leitura.espera(PASTAS_ESPERA_MS, true).then(function (res) {
				if (state.tabPendente !== pend) return;
				state.tabPendente = null;
				if (res === 'largada' || $(id).value !== typed || document.activeElement !== $(id)) return;
				if (atual(typed)) completa();
				if (pend.depois) pend.depois();
			});

			return true;
		};

		comboKeys('out-in', 'out-list', function () {
			if (!outBase()) return false;

			return tabComALista('out-in', leituraDoOutput, function (typed) {
				return outDoTexto(typed) && state.outWalk.dono === outBase();
			}, function () {
				outLookup(true);
			}, function () {
				if (!state.outWalk.shown.length) return false;
				outEnterLevel(state.outWalk.shown[0].name, true);

				return true;
			});
		});

		var edComplete = function () {
			var p = edParts();

			if (p.deep && state.edAttr && state.edWalk && state.edWalk.shown.length) edEnterLevel(state.edWalk.shown[0].name, true);
			else if (!p.deep && state.edFirst && !$('ed-atr-list').hidden) state.edFirst();
			else return false;

			return true;
		};

		comboKeys('ed-atracao', 'ed-atr-list', function () {
			return tabComALista('ed-atracao', leituraDoEditor, edDoTexto, function (typed) {
				edLookup(typed, false);
			}, edComplete);
		});
	}

	// o campo da claquete: a lista das atrações e dos recentes, o × e o voltar
	function bindClaquete() {
		// o caminho de cada linha da lista (a atração, a pasta) aparece na linha do destino, embaixo, enquanto o
		// mouse está nela: sem balão por cima das outras linhas. roda antes do tooltip.js (que escuta no document)
		$('atr-list').addEventListener('mouseover', function (e) {
			var item = e.target.closest && e.target.closest('.combo-item');

			if (!item) return;
			if (item.hasAttribute('title')) {
				item.setAttribute('data-path', item.getAttribute('title'));
				item.removeAttribute('title');
			}

			var path = item.getAttribute('data-path');

			if (path && state.hoverPath !== path) {
				state.hoverPath = path;
				hintLine($('claq-dest'), path.length > 58 ? '…' + path.slice(-57) : path); // o fim do caminho é a parte que muda
			}
		});
		$('atr-list').addEventListener('mouseleave', function () {
			if (!state.hoverPath) return;
			state.hoverPath = '';
			renderDest();
		});

		// os projetos recentes: abrem no clique no campo vazio (e sozinhos quando a leitura da abertura termina) e somem ao digitar, no Esc
		// e ao sair do campo
		$('claq').addEventListener('click', function () {
			state.recentesAoAbrir = false; // a pessoa já clicou: o clique decide
			if (state.recentes || $('claq').value.trim() || state.screen !== 'claquete') return;
			state.recentes = true;
			loadRecentes();
			renderAttractions();
		});
		// o clique no título, no separador ou na nota da lista não tira o foco do campo (a lista não fecha)
		$('atr-list').addEventListener('mousedown', function (e) {
			if (state.recentes) e.preventDefault();
		});
		$('claq').addEventListener('input', function () {
			state.recentes = false;
			state.recentesAoAbrir = false;
			state.campoDoDisco = false; // o que a pessoa digita depois do chip fica como foi digitado
			// a marca era do texto de antes: sai já, sem esperar a lista nova
			state.parecida = '';
			state.enterPendente = null;
			state.procurando = false;
			state.niveisDaNova = null;
			tiraMarca('atr-list');
		});
		$('claq').addEventListener('keydown', function (e) {
			if (e.key === 'Escape') state.recentesAoAbrir = false; // o Esc antes da leitura terminar: não abre depois
			if (e.key !== 'Escape' || !state.recentes) return;
			e.preventDefault();
			e.stopPropagation();
			closeRecentes();
		});
		// o foco que chega ao campo (a janela que abre, ou volta à frente) abre a lista, se a leitura já terminou
		$('claq').addEventListener('focus', abrirRecentesSozinha);
		$('claq').addEventListener('blur', function () {
			if (document.hasFocus()) state.recentesAoAbrir = false; // o foco foi para outro lugar da janela
			setTimeout(function () {
				if (!$('claq-combo').contains(document.activeElement)) closeRecentes();
			}, 150);
		});
		$('claq').addEventListener('input', function () {
			lookup(true);
		});
		// o × no fim do campo: limpa e volta para o começo (a busca e a animação das pastas)
		$('claq-clear').addEventListener('click', function () {
			var input = $('claq');

			input.value = '';
			flow.attr = null;
			lookup(true);
			input.focus();
		});
		$('claq-back').addEventListener('click', leaveManualNew);
		$('parecida-usar').addEventListener('click', function () {
			var m = flow.attr && flow.attr.parecida;

			if (!m || state.busy) return;

			// as pastas digitadas depois da barra continuam
			var niveis = claqParts().parts.slice(1).map(function (x) {
				return x.trim();
			}).filter(Boolean);

			state.settleAll = !!niveis.length && !m.noBase; // já escolhidas: recolhe de novo, mesmo com pastas dentro
			state.campoDoDisco = true;
			enterAttraction(atYear(m), false, [m.name.toUpperCase()].concat(niveis).join('/') + '/'); // o ano do projeto pode ter mudado depois da busca
		});
		onEnter('claq', function () {
			// numa pasta, logo depois de um Tab que ainda espera a lista: vale depois de ele completar. no nome da atração, o
			// Enter fica no lugar do Tab e só marca: ninguém entra numa atração que não viu marcada
			if (state.enterPendente && state.enterPendente.tab && claqParts().deep) state.enterPendente.enter = true;
			else claqEnter(false);
		});
		// outra tecla enquanto o Enter espera a lista: a pessoa seguiu adiante
		$('claq').addEventListener('keydown', function (e) {
			if (e.key !== 'Enter' && !(e.key === 'Tab' && !e.shiftKey) && !/^(Shift|Control|Alt|Meta|CapsLock)$/.test(e.key)) largaEnter();
		});
		// Esc com a lista aberta: recolhe, como o clique fora (o resto da tela volta)
		$('claq').addEventListener('keydown', function (e) {
			if (e.key !== 'Escape' || $('atr-list').hidden || state.claqClosed || !flow.claquete) return;
			e.preventDefault();
			e.stopPropagation();
			collapseClaq(false);
		});
		// clique fora do campo e da lista: recolhe (a lista fecha, a barra do fim sai)
		$('claq').addEventListener('blur', function () {
			setTimeout(function () {
				if ($('claq-combo').contains(document.activeElement) || state.claqClosed || !flow.claquete) return;
				collapseClaq(false);
			}, 150);
		});
		// voltando ao campo: a lista abre de novo
		$('claq').addEventListener('focus', function () {
			// vazio: só baixa os filmes recentes (eles aparecem na busca, digitando)
			if (!flow.claquete) return loadFilms();
			if (!state.claqClosed) return;

			state.claqClosed = false;
			if (state.marcarParecida) state.enterValeDe = Date.now() + MARCA_VISTA_MS; // a marca só aparece agora
			renderAttractions();
		});
	}

	// os dados do projeto (o ⓘ do editor)
	function bindDados() {
		$('ed-info').addEventListener('click', openDados);
		$('pd-back').addEventListener('click', closeDados);
		$('pd-copy').addEventListener('click', copyDados);
		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape' && state.screen === 'dados') closeDados();
		});
	}

	// o arquivo: o que é, o JÁ NA PASTA, a pasta do projeto e o botão do rodapé
	function bindArquivo() {
		// o que é (o nome do .aep muda enquanto digita; o de nome repetido fica marcado no JÁ NA PASTA); Enter faz o
		// que o botão do rodapé faz (criar ou abrir)
		$('arq-what').addEventListener('input', function () {
			state.openFile = ''; // digitar o o que é é criar: o projeto marcado na lista sai
			state.openAuto = false;
			flow.what = this.value;
			// só o nome do .aep muda: conta aqui, sem o host (o plano é refeito quando a pasta muda)
			if (state.plan && flow.pick) {
				localFile(state.plan);
				renderPlan(state.plan);
			}
		});
		onEnter('arq-what', function () {
			if (state.openFile) openPicked();
			else create();
		});

		// JÁ NA PASTA: as setas andam pelas linhas (o Enter abre, pelo clique do botão)
		$('arq-files-list').addEventListener('keydown', function (e) {
			if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;

			var rows = Array.prototype.slice.call(this.querySelectorAll('.wz-file'));
			var next = rows[rows.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)];

			if (!next) return;
			e.preventDefault();
			next.focus();
		});
		$('claq-path').addEventListener('click', choosePath);
		$('claq-path-open').addEventListener('click', function () {
			if (this.dataset.open) call('openFolder', { path: this.dataset.open }).catch(function (err) {
				status(err.message, 'error');
			});
		});

		$('criar-go').title = PAD_KEYS.modLabel + '+Enter'; // o atalho vale nos campos (onEnter): a dica como nas outras janelas
		$('criar-go').addEventListener('click', function () {
			if (state.openFile) openPicked();
			else create();
		});
	}

	// o output: o campo, a lista das pastas e os botões
	function bindOutput() {
		// o output: digitar (e as barras) abre as pastas; Enter fica com o digitado; de novo, cria
		$('out-in').addEventListener('input', function () {
			tiraMarca('out-list');
			outLookup(true, true);
		});
		$('out-in').addEventListener('focus', function () {
			state.outSkip = false;
			outLookup(true);
		});
		// saindo do campo (ou Enter, ou Esc): fica o digitado e volta a linha do output
		$('out-in').addEventListener('blur', function () {
			setTimeout(function () {
				if ($('out-combo').contains(document.activeElement) || !state.outEditing) return;
				outEdit(false);
			}, 150);
		});
		var outEnterKey = async function () {
			if (depoisDoTab('out-in', outEnterKey)) return;

			var typed = $('out-in').value;

			// a lista do texto de agora (a leitura sai depois da tecla e lê a rede): nunca a de antes
			if (outBase() && !state.outSkip && !outDoTexto(typed)) {
				outLookup(state.outOpen);
				if (await leituraDoOutput.espera(PASTAS_ESPERA_MS, true) === 'largada' || $('out-in').value !== typed) return;
			}

			var o = outParts();
			var first = outLido() ? firstLevelName(state.outWalk, o.last) : ''; // não respondeu: fica o digitado

			// o nome pela metade: a primeira pasta da lista
			if (first) $('out-in').value = o.parts.slice(0, -1).concat([first]).join('/');
			$('out-in').value = $('out-in').value.replace(/\/+\s*$/, '');
			outLookup(false);
			outEdit(false);
		};

		onEnter('out-in', outEnterKey);
		$('out-in').addEventListener('keydown', function (e) {
			if (e.key !== 'Escape') return;
			e.preventDefault();
			leituraDoOutput.desiste(); // o Enter ou o Tab à espera não completa mais
			outEdit(false);
		});
		$('out-card').addEventListener('click', function () {
			outEdit(true);
			// a lista do output abre no fim da tela: sobe para a última opção (outra pasta…) aparecer
			setTimeout(function () {
				if (!$('out-list').hidden) clearFooter($('out-list'));
			}, 380);
		});
		$('out-open').addEventListener('click', async function () {
			// a subpasta de agora, não a da última leitura
			if (!outLido()) {
				if (!leituraDoOutput.noAr()) outLookup(!!state.outOpen);
				await leituraDoOutput.espera(PASTAS_ESPERA_MS);
				if (!outLido()) return;
			}
			openOutput(outTarget().output);
		});
		$('out-skip').addEventListener('click', function () {
			state.outSkip = true;
			$('out-in').value = '';
			outWalkSai();
			renderOut();
		});
	}

	// o editor do projeto aberto
	function bindEditor() {
		$('ed-save').title = PAD_KEYS.modLabel + '+Enter'; // o Enter com Ctrl (ou Cmd) salva (enterSalva)
		$('ed-save').addEventListener('click', editorSave);
		$('ed-move').addEventListener('click', editorMove);
		$('ed-output-pick').addEventListener('click', editorOutput);
		$('ed-root').addEventListener('click', editorMove);
		$('ed-output').addEventListener('click', editorOutput);
		// o caminho é só para ler: o clique não foca o campo (focado, ele perde o corte com … pelo começo e mostra um
		// pedaço do meio). pelo teclado, a pastinha ao lado faz o mesmo
		['ed-root', 'ed-output'].forEach(function (id) {
			$(id).addEventListener('mousedown', function (e) {
				e.preventDefault();
			});
		});
		$('ed-root-open').addEventListener('click', function () {
			call('projectOpenFolder').catch(function (err) {
				status(err.message, 'error');
			});
		});
		$('ed-output-open').addEventListener('click', function () {
			openOutput(state.edOutput);
		});
		['ed-what', 'ed-designer'].forEach(function (id) {
			onEnter(id, enterSalva);
		});
		// a pessoa mexeu no editor (enterSalva): digitou, clicou ou andou pelos campos
		['input', 'mousedown', 'keydown'].forEach(function (tipo) {
			$('sc-editor').addEventListener(tipo, function (e) {
				if (tipo !== 'keydown' || !/^(Enter|Shift|Control|Alt|Meta|CapsLock)$/.test(e.key)) state.edInteragiu = true;
			}, true);
		});
		// o Tab que entra no editor sai de fora dele
		document.addEventListener('keydown', function (e) {
			if (e.key === 'Tab' && state.screen === 'editor') state.edInteragiu = true;
		});
		// a atração: digitar busca (a escolhida sai)
		$('ed-atracao').addEventListener('input', function () {
			state.edTyped = false;
			state.edLevelsDone = false;
			state.edPicked = '';
			if (aepName(edParts().first) !== state.edSaved.atracao) state.edKeep = ''; // as pastas não trocam o nome
			tiraMarca('ed-atr-list');
			edLookup(this.value, false, true);
			edFile();
		});
		// Esc ou clique fora do campo e da lista: a lista fecha e fica o digitado (como o Enter); digitar abre de novo
		var edCloseList = function () {
			if ($('ed-atr-list').hidden) return;
			state.edTyped = true;
			edRenderList();
		};

		$('ed-atracao').addEventListener('keydown', function (e) {
			if (e.key === 'Escape') leituraDoEditor.desiste(); // o Enter ou o Tab à espera não completa mais
			if (e.key !== 'Escape' || $('ed-atr-list').hidden) return;
			e.preventDefault();
			e.stopPropagation();
			edCloseList();
		});
		$('ed-atracao').addEventListener('blur', function () {
			setTimeout(function () {
				if (!$('ed-combo').contains(document.activeElement)) edCloseList();
			}, 150);
		});
		// Enter com a lista aberta: fica o nome digitado (escolher uma atração é com o clique); de novo, salva
		var edEnterKey = async function (e) {
			var mod = e.ctrlKey || e.metaKey;

			if (!mod && depoisDoTab('ed-atracao', function () {
				edEnterKey(e);
			})) return;

			var typed = $('ed-atracao').value;
			// digitou e deu Enter antes de a lista abrir: é o Enter da lista, não o que salva
			var antesDaLista = !mod && leituraDoEditor.noAr() && !state.edAuto && !state.edTyped && !state.edLevelsDone && !state.edPicked;

			if ($('ed-atr-list').hidden && !antesDaLista) return enterSalva(e);

			// a lista do texto de agora (a busca e, com a barra, a leitura das pastas): nunca a de antes
			if ((edParts().deep || antesDaLista) && aepName(edParts().first) && !edDoTexto(typed)) {
				if (!leituraDoEditor.noAr()) edLookup(typed);
				if (await leituraDoEditor.espera(PASTAS_ESPERA_MS, true) === 'largada' || $('ed-atracao').value !== typed) return;
				if (!edDoTexto(typed)) {
					// não respondeu: fica o digitado, e o Salvar espera pelas pastas dele
					state.edTyped = true;

					return edRenderList();
				}
			}

			var p = edParts();
			var first = p.deep && state.edAttr ? firstLevelName(state.edWalk, p.last) : '';

			// o nome pela metade: a primeira pasta da lista
			if (first) {
				$('ed-atracao').value = p.parts.slice(0, -1).join('/') + '/' + first;
				leituraDoEditor.le($('ed-atracao').value, { p: edParts(), first: p.first, soPastas: true });

				return;
			}
			// com a barra: fica o caminho digitado (o que existe é usado, o resto é novo)
			if (p.deep && edAcceptLevels()) return;

			state.edTyped = true;
			edRenderList();
		};

		onEnter('ed-atracao', edEnterKey);
		$('ed-what').addEventListener('input', function () {
			state.edKeep = '';
			edFile();
		});
		$('ed-designer').addEventListener('input', function () {
			this.value = this.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9._-]/g, '');
		});
	}

	// o menu "⋯" do editor
	function bindMenu() {
		// menu "⋯" do editor
		var menu = $('app-menu');

		menu.addEventListener('click', async function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');

			var action = btn.dataset.action;

			if (action === 'docs') PAD_BRIDGE.openUrl(DOCS_URL);
			if (action === 'reload') location.reload();
			// o projeto novo pelo menu: como o começado à mão (o refresh não volta para o editor; '‹ voltar' volta)
			if (action === 'new') startManualNew('');

			if (action === 'open') {
				try {
					await call('projectOpenFolder');
				} catch (err) {
					status(err.message, 'error');
				}
			}
		});
		document.addEventListener('click', function (e) {
			if (!menu.contains(e.target)) menu.removeAttribute('open');
		});
		document.addEventListener('keydown', function (e) {
			if (e.key === 'Escape') {
				menu.removeAttribute('open');
			}
		});
	}

	// os vigias: o modo pedido pela barra, os projetos recentes e o pedido da janela PROMeiro
	function startWatchers() {
		// o modo pedido pela barra antes do primeiro desenho; sem ele, pelos dados do projeto aberto
		var modo = PAD_UTIL.vigiar(watchModo, 1000);

		modo(true).then(function (acted) {
			if (!acted) refresh();
		});

		var projeto = PAD_UTIL.vigiar(function () {
			if (!document.hidden) return refresh();
		}, 1500);

		window.addEventListener('focus', function () {
			modo();
		});
		window.addEventListener('focus', function () {
			projeto();
			focusBusca();
		});

		// os projetos recentes, em segundo plano: ao abrir, a cada minuto e ao voltar à frente (o clique mostra na hora);
		// ao abrir e ao voltar à frente, a lista abre sozinha quando a leitura termina (abrirRecentesSozinha)
		state.recentesAoAbrir = true;

		var recentes = PAD_UTIL.vigiar(loadRecentes, 60000);

		recentes();
		window.addEventListener('focus', function () {
			state.recentesAoAbrir = true;
			recentes();
		});

		// o pedido da janela PROMeiro · produções (Abrir projeto): ao abrir, de tempos em tempos e ao voltar à frente
		var pedido = PAD_UTIL.vigiar(watchPedido, 1000);

		setTimeout(function () {
			pedido(true);
		}, 300);
		window.addEventListener('focus', function () {
			pedido();
		});
	}

	function init() {
		// a janela fechada no meio de um pedido da janela PROMeiro: ela sabe na hora (não espera o tempo dela acabar)
		window.addEventListener('pagehide', cancelPedido);
		window.addEventListener('pagehide', soltaEspera); // e o Criar ou o Salvar à espera não acontece com ela fechada
		// a fila dos avisos do Padeiro que não foram (sem rede): vai de novo ao abrir a janela, sem esperar por ela
		if (window.PAD_PROMEIRO) setTimeout(function () {
			PAD_PROMEIRO.flush();
		}, 2000);

		bindListas();
		bindClaquete();
		bindDados();
		bindArquivo();
		bindOutput();
		bindEditor();
		bindMenu();
		startWatchers();
	}

	init();
})();
