/*

---------------------------------------------------------------
> O PADEIRO — barra principal
---------------------------------------------------------------

Clique esquerdo e direito fazem ações diferentes, e a dica de cada botão lista as duas.
Ações sem tela própria rodam no host; as outras abrem o painel correspondente.

A barra de hoje (o padrão; a ordem e o que aparece vêm da aba LAYOUT da configuração):
  - os links da equipe e os deste computador, no começo;
  - a gaveta Templates: Preencher (A FORMA), Duplicar (A FORMINHA) e Criar (O CONFEITEIRO);
  - a gaveta Projeto: Projetos (O PROJETISTA), Fontes (O TIPÓGRAFO), Coletar (O CATADOR) e Render (O FORNO);
  - a gaveta Organização: Renomear (O ETIQUETADOR), Organizar (O CONTRARREGRA) e Arquivos (O ARQUIVISTA);
  - soltas: Pastas (O ADAPTADOR), Copiar output (O CONTINUÍSTA), Buscar (O ACESSORISTA), Importar AEP (O VERSIONADOR)
    e Logo Globo;
  - na ponta, o botão da rede (rede / modo local) e o pãozinho (ajuda e tour).
O clique numa gaveta abre as ferramentas dela; o clique direito faz a primeira. A configuração (O PRODUTOR) abre
pelo ⋯ do painel de templates e pelo botão da rede.

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var poll = PAD_BRIDGE.poll; // as consultas repetidas dos relógios (só leitura)
	var callComAvisos = PAD_BRIDGE.callComAvisos;

	var TEMPLATES_PANEL_ID = 'com.jmbillard.opadeiro.panel';
	var FINDER_PANEL_ID = 'com.jmbillard.opadeiro.finder';
	var CONVERTER_PANEL_ID = 'com.jmbillard.opadeiro.converter';
	var CONFEITEIRO_PANEL_ID = 'com.jmbillard.opadeiro.confeiteiro';
	var CONFIG_PANEL_ID = 'com.jmbillard.opadeiro.productions';
	var PROJETISTA_PANEL_ID = 'com.jmbillard.opadeiro.projetista';
	var FONTS_PANEL_ID = 'com.jmbillard.opadeiro.fonts';
	var CATADOR_PANEL_ID = 'com.jmbillard.opadeiro.catador';
	var VERSIONER_PANEL_ID = 'com.jmbillard.opadeiro.versioner';
	var LABELS_PANEL_ID = 'com.jmbillard.opadeiro.labels';
	var FILES_PANEL_ID = 'com.jmbillard.opadeiro.files';
	var DUPLICAR_PANEL_ID = 'com.jmbillard.opadeiro.light';
	var COLETAR_BATCH = 1; // O CATADOR copia um arquivo por chamada: a barra conta cada um
	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/README.md';

	var L_CLICK = '◖  →  ';
	var R_CLICK = '◗  →  ';

	/* =========================================================
	   Utilidades
	   ========================================================= */

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	// Ícones com partes animadas no hover (CSS em bar.css); os demais vêm do sprite.
	// os desenhos ficam em js/icons.js (os mesmos da configuração)

	function svgIcon(name) {
		return PAD_ICONS.svg(name, ''); // a barra tem uma cópia de cada: os ids das máscaras ficam sem sufixo
	}

	var UNDO_KEY = PAD_UTIL.undoKey; // Cmd+Z no Mac, Ctrl+Z no Windows

	// O aviso flutuante da barra: o resultado da última ação, com a bolinha (deu certo, atenção, erro).
	// kind: 'success' | 'error' | 'warn' | null; action: { label, run } (um botão no fim, ex: "organizar assim mesmo")
	function toast(kind, text, ms, action) {
		var box = $('toast');
		var dot = el('i', 'bar-status-dot');
		var body = el('span', 'toast-text', kind === 'error' ? PAD_UTIL.errorText(text) : text);
		var close = el('button', 'toast-close', '×');

		clearTimeout(box._timer);

		function hide() {
			clearTimeout(box._timer);
			box.hidden = true;
		}

		close.type = 'button';
		close.setAttribute('aria-label', 'fechar aviso');
		close.addEventListener('click', hide);

		box.onclick = null; // o do andamento (lerComAndamento)
		box.className = 'bar-toast' + (kind ? ' is-' + kind : '');
		box.textContent = '';
		box.appendChild(dot);
		box.appendChild(body);

		if (action) {
			var btn = el('button', 'bar-status-action', action.label);

			btn.type = 'button';
			btn.addEventListener('click', function () {
				hide();
				action.run();
			});
			box.appendChild(btn);
		}

		box.appendChild(close);
		box.hidden = false;
		box._timer = setTimeout(hide, ms || (kind === 'error' || action ? 20000 : 8000));
	}

	// "3 comps renomeadas", "1 comp renomeada": o número e o plural (um / vários)
	function counted(n, one, many) {
		return n + ' ' + (n === 1 ? one : many);
	}

	/* =========================================================
	   Ações
	   ========================================================= */

	// Resultado das ações do host: { messages, data }. Mensagens das libs viram o aviso.
	function report(res, doneText) {
		var messages = res && res.messages ? res.messages : [];

		if (messages.length) {
			var failed = /^#PAD/.test(messages[0]);

			toast(failed ? 'error' : 'success', (failed ? messages.map(PAD_UTIL.errorText) : messages).join('\n'));
		}
		if (!messages.length && doneText) toast('success', doneText);
	}

	// os avisos do host embaixo do resultado
	function notesText(notes) {
		return notes.map(function (note) {
			return '\n' + (/^#PAD/.test(note) ? PAD_UTIL.errorText(note) : note);
		}).join('');
	}

	// O CATADOR e O TIPÓGRAFO trabalhando: o nome do botão vira a contagem e a linha embaixo enche.
	// p: 0 a 1 (null: esperando, sem contagem). progressEnd: volta o nome; ok: o brilho verde
	function progress(key, text, p) {
		var btn = $('btn-' + key);

		if (!btn) return;
		if (btn.dataset.group && $('drawer-' + btn.dataset.group)) progressOn($('drawer-' + btn.dataset.group), text, p);
		progressOn(btn, text, p);
	}

	function progressOn(btn, text, p) {

		var label = btn.querySelector('.bar-label');
		var line = btn.querySelector('.bar-progress');

		if (!btn.classList.contains('is-running')) {
			btn.classList.remove('is-done');
			btn.classList.add('is-running');
			btn.dataset.label = label ? label.textContent : '';
		}

		if (!line) {
			line = el('span', 'bar-progress');
			line.appendChild(el('i'));
			btn.appendChild(line);
		}

		if (label) label.textContent = text;
		line.classList.toggle('is-wait', p == null);
		line.firstChild.style.width = p == null ? '' : Math.round(Math.max(0.04, Math.min(1, p)) * 100) + '%';
	}

	function progressEnd(key, ok) {
		var btn = $('btn-' + key);

		if (!btn) return;
		if (btn.dataset.group && $('drawer-' + btn.dataset.group)) progressOff($('drawer-' + btn.dataset.group), ok);
		progressOff(btn, ok);
	}

	function progressOff(btn, ok) {
		if (!btn.classList.contains('is-running')) return;

		var label = btn.querySelector('.bar-label');
		var line = btn.querySelector('.bar-progress');

		btn.classList.remove('is-running');
		if (line) line.remove();
		if (label && btn.dataset.label) label.textContent = btn.dataset.label;

		if (ok) {
			btn.classList.add('is-done');
			setTimeout(function () {
				btn.classList.remove('is-done');
			}, 1000);
		}
	}

	async function requireNetwork(code) {
		var info = await call('ping');

		if (!info.network) {
			throw new Error(PAD_UTIL.semRede(code));
		}
	}

	// os nomes no aviso, cortados no meio (max: as letras de cada um): até dois (ou ate); com mais, só o primeiro e quantos
	// são os outros
	function nomesDoAviso(nomes, max, ate) {
		if (!max) return '(' + nomes.length + ')';

		var corta = function (nome, letras) {
			return PAD_ULTIMO_RENDER.caber(nome, letras, function (t) { return t.length; }, 'meio');
		};

		if (nomes.length <= (ate || 2)) {
			return nomes.map(function (n) {
				return corta(n, max);
			}).join(' · ');
		}

		return corta(nomes[0], Math.min(max, 32)) + ' e mais ' + (nomes.length - 1);
	}

	// o aviso não rola e tem de caber na barra (86 px de altura): mostra com os nomes inteiros e, passando do alto, com eles
	// cada vez mais curtos; no fim, com o texto resumido e (a barra estreita, max 0) só quantos são. monta(max, curto) → o
	// texto (curto: o resumido, com até esse número de nomes; -1: o mínimo, numa linha de contagens). → o que coube
	function avisoQueCabe(kind, monta) {
		var tentativas = [[120], [80], [60], [45], [32], [24], [16], [32, 2], [24, 2], [16, 2], [24, 1], [16, 1], [10, 1], [0, 1], [0, -1]];
		var texto = '';

		for (var i = 0; i < tentativas.length; i++) {
			texto = monta(tentativas[i][0], tentativas[i][1]);
			toast(kind, texto);
			if ($('toast').offsetTop >= 0) break; // sem a animação de entrada, que só desloca o desenho
		}

		return texto;
	}

	// a leitura do Copiar output: passados 3 s, o aviso mostra quantos renders do lote já foram lidos (de um só, os quadros da
	// sequência) e o clique no botão cancela. → Promise do que foi lido, ou null: cancelado
	var ANDAMENTO = 3000;

	function lerComAndamento(arquivos) {
		var btn = $('btn-copiar-output');
		var andamento = {};
		var cancelado = false;
		var numero = null;
		var relogio = setTimeout(mostra, ANDAMENTO);

		function contagem() {
			var itens = {}; // o indice do item → todos os arquivos dele já foram lidos?

			arquivos.forEach(function (a, i) {
				itens[a.item] = itens[a.item] !== false && !!andamento.prontos[i];
			});

			var total = Object.keys(itens);
			var n = function (x) { return x.toLocaleString('pt-BR'); };

			if (total.length === 1 && andamento.deQuadros) return 'quadro ' + n(andamento.quadros) + ' de ' + n(andamento.deQuadros);

			return total.filter(function (k) { return itens[k]; }).length + ' de ' + total.length;
		}

		// o aviso é montado uma vez: depois só o número muda. o leitor de tela lê o texto uma vez, sem os números
		function mostra() {
			var segundo = PAD_UTIL.segundoClique();
			var texto;

			toast(null, 'lendo os arquivos: ', 24 * 3600 * 1000);
			texto = $('toast').querySelector('.toast-text');
			numero = texto.appendChild(el('span', '', contagem()));
			numero.setAttribute('aria-hidden', 'true');
			texto.appendChild(document.createTextNode('\nclique de novo para cancelar'));

			segundo.armar(); // o clique que já vinha, sem ver o aviso, não cancela
			btn._cancelar = function (e) {
				if (!segundo.vale(e)) return;
				cancelado = true;
				btn._cancelar = null;
				andamento.cancelar();
			};
			// na barra apertada o aviso fica em cima do botão: o clique nele também cancela (o × só fecha)
			$('toast').onclick = function (e) {
				if (btn._cancelar && !e.target.closest('.toast-close')) btn._cancelar(e);
			};
			relogio = setInterval(function () {
				var agora = contagem();

				if (numero.textContent !== agora) numero.textContent = agora;
			}, 500);
		}

		return PAD_COPIAR_OUTPUT.disco(arquivos.map(function (a) {
			return a.caminho;
		}), andamento).then(function (lidos) {
			clearTimeout(relogio);
			clearInterval(relogio);
			btn._cancelar = null;
			if (!cancelado) {
				if (numero && numero.isConnected) numero.parentNode.textContent = 'copiando…';

				return lidos;
			}

			// o segundo clique de um duplo no cancelar não começa outra cópia
			btn._pausa = PAD_UTIL.segundoClique();
			btn._pausa.armar();

			return null;
		});
	}

	// O CONTINUÍSTA (Copiar output): modo 'texto' (o clique esquerdo) ou 'imagem' (o direito)
	async function copiarOutput(modo) {
		var res = await call('ultimoRender');
		var lidos = await lerComAndamento(res.arquivos);

		if (!lidos) return toast(null, 'cancelado: nada foi copiado.');

		var existem = [];
		var faltam = [];
		var ilegiveis = []; // a pasta sem permissão, o disco com erro, a rede que caiu: não se sabe se o arquivo existe
		var erros = [];

		res.arquivos.forEach(function (a, i) {
			var d = lidos[i] || {};

			if (d.existe) existem.push(Object.assign({}, a, { bytes: d.bytes, criado: d.criado, quadros: d.quadros || 0 }));
			else if (d.erro) {
				ilegiveis.push(a.nome);
				if (erros.indexOf(d.erro) < 0) erros.push(d.erro);
			} else faltam.push(a.nome);
		});

		if (!existem.length) {
			throw new Error(avisoQueCabe('error', function (max) {
				var vazio = res.item.feito ? '' : ' (o item ainda não foi renderizado)';

				if (!ilegiveis.length) return '#PAD_126 - ' + (faltam.length === 1 ? 'o arquivo do render não existe' : 'os arquivos dos renders não existem') + vazio + ': ' + nomesDoAviso(faltam, max);

				return '#PAD_126 - nada foi copiado: não deu para ler (' + erros.join(', ') + ') ' + nomesDoAviso(ilegiveis, max) +
					(faltam.length ? '; ' + (faltam.length === 1 ? 'não existe ' : 'não existem ') + nomesDoAviso(faltam, max) : '');
			}));
		}

		var como;
		var what;

		if (modo === 'imagem') {
			como = await PAD_COPIAR_OUTPUT.copiarImagem(PAD_COPIAR_OUTPUT.desenhar(res.sistema, existem));
			what = como === 'baixado' ? 'imagem baixada' : 'imagem copiada';
		} else {
			como = await PAD_COPIAR_OUTPUT.copiarTexto(PAD_ULTIMO_RENDER.texto(existem, res.sistema));
			what = como === 'baixado' ? 'texto baixado' : 'texto copiado';
		}

		// um render: o nome da comp; o lote: quantos renders
		var itens = res.itens && res.itens.length ? res.itens : [res.item];
		var avisar = faltam.length || ilegiveis.length || res.fora || res.semHora;

		avisoQueCabe(avisar ? 'warn' : 'success', function (max, curto) {
			var quem = itens.length > 1 ? counted(itens.length, 'render', 'renders') + ' do último lote' : nomesDoAviso([res.item.comp || existem[0].nome], max || 10);
			var lines = [what + ': ' + quem + (existem.length > 1 ? ' · ' + counted(existem.length, 'arquivo', 'arquivos') : '')];

			if (curto === -1) {
				return what + ' · fora: ' + [
					faltam.length ? faltam.length + ' não ' + (faltam.length === 1 ? 'existe' : 'existem') : '',
					ilegiveis.length ? ilegiveis.length + ' sem ler (' + erros.join(', ') + ')' : '',
					res.fora ? counted(res.fora, 'render antigo', 'renders antigos') : '',
					res.semHora ? res.semHora + ' sem hora' : ''
				].filter(Boolean).join(', ') + (faltam.length || ilegiveis.length ? ' · PAD_126' : '');
			}
			if (curto) {
				var fora = [];

				if (faltam.length) fora.push((faltam.length === 1 ? 'não existe ' : 'não existem ') + nomesDoAviso(faltam, max, curto));
				if (ilegiveis.length) fora.push('não deu para ler (' + erros.join(', ') + ') ' + nomesDoAviso(ilegiveis, max, curto));
				if (res.fora) fora.push(counted(res.fora, 'render antigo', 'renders antigos') + ' (teto de ' + PAD_ULTIMO_RENDER.TETO + ')');
				if (res.semHora) fora.push(counted(res.semHora, 'render', 'renders') + ' sem hora');
				if (fora.length) lines.push('fora: ' + fora.join(' · ') + (faltam.length || ilegiveis.length ? ' · PAD_126' : ''));

				return lines.join(curto === 1 ? ' · ' : '\n');
			}

			if (faltam.length) lines.push(PAD_UTIL.errorText('#PAD_126 - ' + (faltam.length === 1 ? 'não existe e ficou de fora' : 'não existem e ficaram de fora') + ': ' + nomesDoAviso(faltam, max)));
			if (ilegiveis.length) lines.push(PAD_UTIL.errorText('#PAD_126 - não deu para ler (' + erros.join(', ') + ') e ' + (ilegiveis.length === 1 ? 'ficou' : 'ficaram') + ' de fora: ' + nomesDoAviso(ilegiveis, max)));
			// o teto de arquivos (as linhas da imagem): os renders mais antigos do lote ficaram de fora
			if (res.fora) lines.push('mais de ' + PAD_ULTIMO_RENDER.TETO + ' arquivos: ' + (res.fora === 1 ? 'o render mais antigo ficou de fora' : 'os ' + res.fora + ' renders mais antigos ficaram de fora'));
			// o projeto reaberto: sem a hora da fila nem a do arquivo, não se sabe se o render é deste lote
			if (res.semHora) lines.push(res.semHora === 1 ? '1 render pronto ficou de fora: não deu para saber a hora dele' : res.semHora + ' renders prontos ficaram de fora: não deu para saber a hora deles');

			return lines.join('\n');
		});
	}

	// o projeto de versão mais nova vira antes uma cópia na versão que está rodando (na pasta temporária)
	async function importAep(path) {
		var nodePath = PAD_NODE.path;
		var ae = await call('aeVersion');
		var res = await PAD_AEPVERSION.convert(path, ae.major, '');
		var from = res.converted ? ' (do AE ' + res.from + ' para o ' + res.to + ')' : '';
		var imported = await call('importAep', { path: res.path, name: nodePath.basename(path) });

		toast('success', 'importado' + from + ': ' + imported.name + (res.converted ? '. confira efeitos e expressões antes de usar.' : ''));
	}

	// o painel lê o AAF (aaf.js) e o host recria as sequências dele em comps
	async function importAaf(path) {
		var aaf = PAD_AAF.read(path);
		var res = await call('importAaf', { path: path, name: PAD_NODE.path.basename(path), aaf: aaf });
		var placeholders = res.faltam + res.recusadas + res.embutidas;
		var clipes = counted(res.clipes, 'clipe', 'clipes') + (res.comps > 1 ? ' em ' + res.comps + ' comps' : '') + '.';
		var motivos = [];
		var faltas = '';
		var fora = [];

		if (res.recusadas) motivos.push(res.recusadas + (res.recusadas === 1 ? ' não abre' : ' não abrem'));
		if (res.embutidas) motivos.push(counted(res.embutidas, 'embutida', 'embutidas'));
		if (placeholders) faltas += ' ' + counted(placeholders, 'mídia em placeholder', 'mídias em placeholder') + (motivos.length ? ' (' + motivos.join(', ') + ')' : '') + '.';
		if (res.semMidia) faltas += ' ' + counted(res.semMidia, 'trecho fora da mídia', 'trechos fora da mídia') + '.';
		if (res.cortados) faltas += ' ' + counted(res.cortados, 'cortado', 'cortados') + ' no fim da mídia.';
		if (aaf.fora.ilegiveis) faltas += ' ' + counted(aaf.fora.ilegiveis, 'ilegível', 'ilegíveis') + '.';
		if (res.meiaTaxa) faltas += ' comp com metade da taxa.';
		if (aaf.fora.efeitos) fora.push('efeitos');
		if (aaf.fora.titulos) fora.push('títulos');
		if (aaf.fora.velocidades) fora.push('velocidade');
		if (aaf.fora.som) fora.push('volume');
		if (res.cortadas) fora.push('o que passa de 3 h');

		var transicoes = aaf.fora.transicoes ? ' transições viraram corte.' : '';
		var parcial = faltas || fora.length || transicoes;
		var nome = parcial && res.name.length > 24 ? res.name.slice(0, 22) + '…' : res.name;
		var text = 'importado: ' + nome + ', ' + clipes + faltas + (fora.length ? ' de fora: ' + fora.join(', ') + '.' : '') + transicoes;

		// o aviso tem de caber na altura da barra (três linhas): com tudo junto, o que faltou é o que importa
		if (text.length > 160) text = 'importado: ' + clipes + faltas.replace(/ \([^)]*\)| no fim da mídia| comp com(?= metade)/g, '') + (fora.length || transicoes ? ' de fora: ' + (fora[0] || 'transições') + (fora.length + (transicoes ? 1 : 0) > 1 ? ' e outros' : '') + '.' : '');

		toast(parcial ? 'warn' : 'success', text, parcial ? 20000 : 0);
	}

	var actions = {
		templates: async function () {
			await requireNetwork('PAD_003');
			PAD_BRIDGE.openPanel(TEMPLATES_PANEL_ID);
		},

		// resolver: instala do banco as que faltam neste computador; sobrou alguma sem arquivo em lugar nenhum,
		// abre a janela de fontes nela (para trocar). sem banco (ou sem Node), o jeito de antes: as da pasta de
		// fontes do projeto ou dos templates
		resolveFonts: async function () {
			var info = await call('fontsProject');

			// After Effects anterior ao 2024: sem a lista das fontes, o jeito de antes
			if (!info.supported) {
				await requireNetwork('PAD_004');
				report(await callComAvisos('fontsInstall', { from: 'project' }), 'fontes enviadas para instalação.');
				return;
			}

			var missing = info.fonts.filter(function (f) {
				return f.missing;
			});

			// nada faltando: só avisa (sem erro, mesmo sem banco ou sem pasta de fontes)
			if (!missing.length) {
				toast('success', info.fonts.length ? 'fontes ok: ' + (info.fonts.length === 1 ? 'a fonte do projeto está instalada.' : 'as ' + info.fonts.length + ' fontes do projeto estão instaladas.') : 'o projeto não usa nenhuma fonte.');
				setTimeout(syncFonts, 300);
				return;
			}

			var installed = 0;
			var already = 0; // da pasta do projeto, já na pasta de fontes do sistema: o After pode ainda não enxergar
			var notes = []; // os avisos do host, no resultado
			var unconfirmed = []; // enviadas ao Windows, que não apareceram na pasta de fontes dele: a conferência do After decide

			// 1. a pasta de fontes do projeto: poucas e perto, a mais rápida
			progress('fontes', 'projeto', 0.15);

			try {
				var local = await callComAvisos('fontsInstall', { from: 'projectFolder' });

				installed += local.data.installed;
				already = local.data.already;
				unconfirmed = unconfirmed.concat(local.data.unconfirmed);
				notes = notes.concat(local.messages);
			} catch (err) { }

			// 2. o que ainda falta: do banco (pelo nome PostScript). antes, o After Effects enxerga as recém-instaladas
			// (e as camadas passam para elas)
			if (installed || already || unconfirmed.length) {
				await PAD_UTIL.syncFonts(call, installed || unconfirmed.length ? 8 : 4); // só as já instaladas: não há o que esperar gravar
				info = await call('fontsProject');
			}

			// (e da pasta de arquivos do projeto, com outro nome e noutra subpasta: 02ARQUIVOS/FONT/FONTS)
			if ((info.bank || info.projectFonts) && PAD_FONTBANK.available() && info.fonts.some(function (f) {
				return f.missing;
			})) {
				progress('fontes', 'banco', 0.45);

				var checked = await PAD_FONTBANK.check(info);
				var files = checked.fonts.filter(function (f) {
					return f.state === 'install' && f.installFile;
				}).map(function (f) {
					return f.installFile;
				});

				if (files.length) {
					try {
						var res = await callComAvisos('fontsInstall', { from: 'files', files: files });

						installed += res.data.installed + res.data.already;
						unconfirmed = unconfirmed.concat(res.data.unconfirmed);
						notes = notes.concat(res.messages);
					} catch (err) { }
				}
			}

			// 3. confere de novo, esperando o After Effects enxergar as novas (até ~15 s): as camadas com a fonte
			// substituída passam para a de verdade e o texto redesenha. o que ainda falta, só trocando por outra
			progress('fontes', 'conferindo', 0.8);
			if (installed || unconfirmed.length) await PAD_UTIL.syncFonts(call, 15);

			var still = (await call('fontsProject')).fonts.filter(function (f) {
				return f.missing;
			});

			progressEnd('fontes', !still.length);

			if (still.length) {
				toast(installed ? 'success' : null, (installed ? 'fontes instaladas. ' : '') + (already ? 'já instaladas: ' + already + '. ' : '') + (still.length === 1 ? '1 fonte não foi achada' : still.length + ' fontes não foram achadas') + ' (nem na pasta de fontes do projeto nem no banco): escolha outra na janela de fontes.' + (unconfirmed.length ? ' ' + PAD_UTIL.semConfirmacao(unconfirmed) + '.' : '') + notesText(notes));
				PAD_BRIDGE.openPanel(FONTS_PANEL_ID);
			} else {
				toast('success', (missing.length === 1 ? 'a fonte que faltava foi instalada.' : 'as ' + missing.length + ' fontes que faltavam foram instaladas.') + notesText(notes));
			}

			setTimeout(syncFonts, 300);
		},

		// a janela de fontes do projeto: o estado de cada uma e a troca
		openFonts: function () {
			PAD_BRIDGE.openPanel(FONTS_PANEL_ID);
		},

		// O FORNO: as comps selecionadas (ou a aberta) na fila de render. o final, na pasta de output do projeto; o
		// preview, na pasta de previews das saídas, com a versão no nome. só põe na fila
		render: async function (preview) {
			var res = await call('renderQueue', { preview: !!preview });
			var what = preview ? counted(res.count, 'preview', 'previews') : counted(res.count, 'render final', 'renders finais');
			// só o nome da última pasta (o caminho inteiro enchia o aviso, mais ainda na barra em pé)
			var last = String(res.folder || '').replace(/[\\\/]+$/, '').split(/[\\\/]/).pop();
			var lines = [what + ' na fila de render' + (res.local ? ' · na pasta deste computador' : '') + ' · ' + UNDO_KEY + ' desfaz'];

			if (last) lines.push('na pasta ' + last);

			lines.push(res.names.join(' · '));
			// os avisos (pasta deste computador, o preset padrão) não são erro: o render está na fila
			toast(res.warnings.length ? 'warn' : 'success', lines.concat(res.warnings.map(PAD_UTIL.errorText)).join('\n'));
		},

		// o logo da Globo como shape layer na comp aberta (o mesmo do PROMO): animado ou parado
		logoGlobo: async function (animated) {
			var res = await call('logoGlobo', { animated: animated });

			if (res && res.data) toast('success', 'logo Globo ' + (animated ? 'animado' : 'parado') + ' em ' + res.data.comp + ' · ' + UNDO_KEY + ' desfaz');
		},

		openLastOutput: async function () {
			await requireNetwork('PAD_007');

			var res = await call('openLastOutput');

			if (res && res.note) toast('warn', res.note);
		},

		// Pastas (clique direito): a pasta do projeto aberto, a do .aep
		openProjectFolder: async function () {
			await call('openProjectFolder');
		},

		// O CONTINUÍSTA: o último lote de renders na área de transferência, um de cada vez (com os dois juntos, o
		// app de chat escolhia o texto e a imagem não aparecia). o clique esquerdo copia só o texto (os dados e os
		// caminhos do Mac e do Windows); o direito, só a imagem (a janela do Finder ou do Explorer, a de quem clica). o
		// lote: os itens DONE da fila até a primeira pausa de mais de 5 minutos entre um e o próximo, até 60 arquivos
		// (regras/ultimo-render.js, lote); um arquivo por output module (o final e o preview). a seleção da fila não
		// entra: o After não diz aos scripts quais itens estão selecionados
		copyOutputText: function () {
			return copiarOutput('texto');
		},

		copyOutputImage: function () {
			return copiarOutput('imagem');
		},

		renameComps: async function () {
			var res = await callComAvisos('renameComps');
			var n = res && res.data ? res.data.count : null;

			if (n === 0) report(res, 'nenhum nome mudou: as comps selecionadas já estavam no padrão.');
			else report(res, (n ? counted(n, 'item renomeado', 'itens renomeados') : 'comps renomeadas') + ' · ' + UNDO_KEY + ' desfaz');
		},

		renameOutputs: async function () {
			var res = await callComAvisos('renameOutputs');
			var n = res && res.data ? res.data.count : null;

			if (n === 0) report(res, 'nenhum output mudou: a fila de render já estava no padrão.');
			else report(res, (n ? counted(n, 'output renomeado', 'outputs renomeados') : 'outputs renomeados') + ' · ' + UNDO_KEY + ' desfaz');
		},

		// organizar: sem nenhuma comp selecionada nem com etiqueta, nada iria para as comps de render (tudo
		// cairia nas precomps). a barra avisa e deixa organizar assim mesmo; force pula a conferência
		organizeProject: async function (force) {
			if (force !== true) {
				var check = null;

				try {
					check = await call('organizeCheck');
				} catch (err) { } // host antigo (sem a conferência): organiza como antes

				if (check && check.comps && !check.selected && !check.tagged) {
					toast('warn', 'nenhuma comp marcada para o render: selecione no painel Project as comps que serão renderizadas e clique de novo.', 0, {
						label: 'organizar assim mesmo',
						run: function () {
							run($('btn-organizar'), function () {
								return actions.organizeProject(true);
							});
						}
					});

					return;
				}
			}

			var res = await callComAvisos('organizeProject');
			var n = res && res.data ? res.data.count : null;

			if (n === 0) report(res, 'projeto já organizado: nada mudou de lugar.');
			else report(res, 'projeto organizado' + (n ? ': ' + counted(n, 'item mudou', 'itens mudaram') + ' de pasta' : '') + ' · ' + UNDO_KEY + ' desfaz');
		},

		openLabels: function () {
			PAD_BRIDGE.openPanel(LABELS_PANEL_ID);
		},

		// O ARQUIVISTA: renomear os arquivos e as pastas de um diretório. a janela abre vazia: a pasta é escolhida lá
		openFiles: function () {
			PAD_BRIDGE.openPanel(FILES_PANEL_ID);
		},

		// A FORMINHA: duplica a comp aberta e preenche os layers de texto selecionados
		openDuplicar: function () {
			PAD_BRIDGE.openPanel(DUPLICAR_PANEL_ID);
		},

		// O CONFEITEIRO, o criador de templates: precisa da comp principal aberta (a comp ativa)
		createTemplate: async function () {
			await call('confeiteiroReady');
			PAD_BRIDGE.openPanel(CONFEITEIRO_PANEL_ID);
		},

		// O ACESSORISTA, a busca de caminhos (esquerdo, aba principal), e a busca em layers de texto (direito):
		// um painel só, que abre na aba pedida
		searchTexts: async function () {
			await call('promeiroPedir', { para: 'buscar', dados: { aba: 'texts' } });
			PAD_BRIDGE.openPanel(FINDER_PANEL_ID);
		},

		searchPaths: async function () {
			await requireNetwork('PAD_PATH_003');
			await call('promeiroPedir', { para: 'buscar', dados: { aba: 'paths' } });
			PAD_BRIDGE.openPanel(FINDER_PANEL_ID);
		},

		// coletar os arquivos do projeto na pasta dele (árvore da configuração > coletar): em lotes pequenos,
		// para a barra contar (e o After Effects respirar entre um e outro)
		coletar: async function (path) {
			var res;
			var d;

			progress('coletar', '…', null);

			try {
				res = await PAD_BRIDGE.coletarEmPassos({ path: path, lote: COLETAR_BATCH }, function (item, total) {
					if (item) progress('coletar', item + '/' + total, (item - 1) / total);
					else progress('coletar', total ? total + '/' + total : 'salvando', total ? 1 : null);
				});
				d = res.data || {};
			} catch (err) {
				progressEnd('coletar', false);
				throw err;
			}

			// os avisos do fim do coletar (arquivos ausentes, itens não copiados, fontes sem arquivo): o aviso amarelo
			var warnings = d.warnings || [];
			var failed = !!(res.messages && res.messages.length);

			progressEnd('coletar', !failed && !warnings.length);

			var parts = [];

			if (d.files) parts.push(d.files + (d.files === 1 ? ' arquivo' : ' arquivos'));
			if (d.sequences) parts.push(d.sequences + (d.sequences === 1 ? ' sequência' : ' sequências') + ' (' + d.frames + ' quadros)');
			if (d.fonts) parts.push('fontes');

			var doneText = parts.length ? 'coletado: ' + parts.join(', ') + (d.saved ? '. projeto salvo.' : '. o projeto ainda não foi salvo (clique direito em Projetos).') : 'nada novo para coletar' + (d.saved ? ' (projeto salvo).' : '.');

			if (!failed && warnings.length) toast('warn', [doneText].concat(warnings.map(PAD_UTIL.errorText)).join('\n'));
			else report(res, doneText);
			setTimeout(function () {
				watchColetar(true);
			}, 300);
		},

		// O CATADOR, a janela do coletar: as mídias do projeto (miniatura, tipo, estado), os que faltam e a migração
		openColetar: function () {
			PAD_BRIDGE.openPanel(CATADOR_PANEL_ID);
		},

		// O VERSIONADOR, clique esquerdo: importa no projeto aberto um projeto do After (.aep / .aet) de qualquer versão ou um
		// AAF do Premiere ou do Avid
		importar: async function () {
			if (!PAD_AEPVERSION.available()) throw new Error('#PAD_100 - importar: este painel não tem acesso aos arquivos (Node).');

			var path = PAD_BRIDGE.pickFile('Importar um projeto do After Effects (qualquer versão) ou um AAF', ['aep', 'aet', 'aaf']);

			if (!path) return;
			if (/\.aaf$/i.test(path)) await importAaf(path);
			else await importAep(path);
		},

		// O VERSIONADOR, clique direito: a janela para salvar o projeto em versões mais velhas do After
		openVersioner: function () {
			PAD_BRIDGE.openPanel(VERSIONER_PANEL_ID);
		},


		// O PROJETISTA no fluxo: sempre um projeto novo pela atração (com os projetos recentes), mesmo com um projeto
		// aberto que já tem os dados do padeiro. o modo vai pelo pedido entre as janelas (promeiro-pedido-projetista.json)
		project: function () {
			openProjetista('fluxo');
		},

		// O PROJETISTA no clique direito de Projetos: sempre o editor dos dados do projeto aberto (salvar ali já leva o
		// .aep para a pasta dele). sem os dados do padeiro, ou nunca salvo, o editor vem com o que der (o que falta,
		// vazio); antes, sem os dados, ia para o fluxo, e a bolinha ainda não conferida também
		alterProject: function () {
			openProjetista('alterar');
		},

		// conversor de caminhos Windows / macOS: painel próprio, já com a pasta do último output da fila de render
		convertPaths: async function () {
			var ultimo = await call('lastOutputFolder');

			await call('promeiroPedir', { para: 'conversor', dados: { path: ultimo.path } });
			PAD_BRIDGE.openPanel(CONVERTER_PANEL_ID);
		},

		// a configuração, já na aba pedida (o botão da rede: a aba rede, ou a deste computador no modo local)
		config: async function (tab) {
			await call('promeiroPedir', { para: 'configuracao', dados: { aba: tab } });
			PAD_BRIDGE.openPanel(CONFIG_PANEL_ID);
		}
	};

	// as que só abrem uma janela (sem falar com o After Effects) rodam mesmo com o botão ocupado: o clique direito
	// do coletar abre O CATADOR enquanto uma coleta (do clique esquerdo) ainda está andando ou travou no meio
	['openColetar', 'openFonts', 'openVersioner', 'openLabels', 'project', 'openDuplicar'].forEach(function (key) {
		actions[key].opensWindow = true;
	});

	/* =========================================================
	   Estrutura da barra
	   ========================================================= */

	// o que cada clique faz (o nome, o ícone, o apelido e as dicas: o catálogo, PAD_UTIL.barTools)
	var CLICKS = {
		preencher: { left: actions.templates },
		duplicar: { left: actions.openDuplicar },
		'criar-template': { left: actions.createTemplate },
		fontes: { left: actions.resolveFonts, right: actions.openFonts },
		projeto: { left: actions.project, right: actions.alterProject }, // o nome não muda com o estado do projeto (a bolinha e a dica, sim: paintProjectDot)
		coletar: {
			left: function () {
				return actions.coletar('');
			},
			right: actions.openColetar
		},
		render: {
			left: function () {
				return actions.render(false);
			},
			right: function () {
				return actions.render(true);
			}
		},
		importar: {
			left: function () {
				return actions.importar();
			},
			right: actions.openVersioner
		},
		pastas: { left: actions.openLastOutput, right: actions.openProjectFolder },
		'copiar-output': { left: actions.copyOutputText, right: actions.copyOutputImage },
		renomear: { left: actions.renameComps, right: actions.renameOutputs },
		organizar: {
			left: function () {
				return actions.organizeProject();
			},
			right: actions.openLabels
		},
		arquivos: { left: actions.openFiles },
		buscar: { left: actions.searchPaths, right: actions.searchTexts },
		'logo-globo': {
			left: function () {
				return actions.logoGlobo(true);
			},
			right: function () {
				return actions.logoGlobo(false);
			}
		}
	};

	// as ferramentas da barra: o catálogo com as ações; a ordem e os grupos vêm da configuração (aba LAYOUT)
	var TOOLS = PAD_UTIL.barTools.map(function (t) {
		return {
			key: t.key,
			win: t.win,
			label: t.label,
			icon: t.icon,
			name: t.name,
			tips: [L_CLICK + t.leftTip].concat(t.rightTip ? [R_CLICK + t.rightTip] : []),
			left: CLICKS[t.key].left,
			right: CLICKS[t.key].right
		};
	});

	// as gavetas: as ferramentas de cada uma ficam juntas, na ordem da configuração (aba LAYOUT: arrastar dentro da
	// gaveta), com 2 ou mais à mostra; com uma só, ela fica solta; com nenhuma (ou 'gaveta:<chave>' escondida), a
	// gaveta some. o clique abre a gaveta; o clique direito faz a primeira ferramenta dela
	var GROUPS = ['templates', 'projeto', 'organizar'].map(function (key) {
		var g = PAD_UTIL.barGroupInfo[key];

		return { key: key, label: g.label, icon: g.icon, name: g.name, members: PAD_UTIL.barGroups[key] };
	});

	var DEFAULT_ITEMS = PAD_UTIL.barDefault;

	function toolDef(key) {
		return TOOLS.filter(function (t) {
			return t.key === key;
		})[0] || null;
	}

	// Executa a ação do botão com feedback de "ocupado" e erro no aviso. e: o evento do clique (opcional).
	// btn._cancelar: a ação em andamento aceita o clique que cancela; btn._pausa: acabou de ser cancelada
	async function run(btn, handler, e) {
		if (!handler) return;
		if (handler.opensWindow) return handler(); // abrir a janela não espera a outra ação do botão (e vale apagado)
		if (btn.classList.contains('is-off')) return; // apagado (ex: o coletar sem projeto salvo): só o que abre janela
		if (btn.classList.contains('is-busy')) {
			if (btn._cancelar) btn._cancelar(e);
			return;
		}
		if (btn._pausa && !btn._pausa.vale(e)) return;

		btn._pausa = null;
		btn.classList.add('is-busy');

		try {
			await handler();
		} catch (err) {
			toast('error', err.message);
		} finally {
			btn.classList.remove('is-busy');
			if (btn.classList.contains('is-running')) progressEnd(btn.id.replace(/^btn-/, ''), false); // parou no meio (erro)
		}
	}

	// clique = primeira ação, na hora (o duplo clique não abre mais a configuração: muita gente dá 2 cliques por reflexo)
	function bind(btn, left, right) {
		btn.addEventListener('click', function (e) {
			run(btn, left, e);
		});

		// clique direito = segunda ação (sem o menu de contexto do navegador)
		btn.addEventListener('contextmenu', function (e) {
			e.preventDefault();
			run(btn, right, e);
		});

		// no teclado: Shift+Enter faz a segunda ação
		btn.addEventListener('keydown', function (e) {
			if (e.key !== 'Enter' || !e.shiftKey) return;

			e.preventDefault();
			run(btn, right);
		});
	}

	var toolsLayout = ''; // a ordem e as escondidas desenhadas agora (só redesenha quando mudam)

	// a dica começa pelo rótulo do botão; o apelido vai na linha do clique que abre a janela dele (sem janela, sem
	// apelido: o render e o renomear só agem no After)
	function toolTip(def, label, tips) {
		var k = def.win === 'right' ? 1 : def.win === 'left' ? 0 : -1;

		return label + '\n\n' + tips.map(function (tip, i) {
			if (i !== k) return tip;

			var head = i ? R_CLICK : L_CLICK;

			return head + def.name + ': ' + tip.slice(head.length);
		}).join('\n');
	}

	// o botão de uma ferramenta: o ícone numa caixa (a bolinha fica presa nela, no canto de baixo à direita, e anda
	// junto com o ícone em toda animação) e o nome
	function toolButton(def, id) {
		var btn = el('button', 'bar-btn');
		var ico = el('span', 'bar-ico');

		btn.type = 'button';
		btn.id = id || 'btn-' + def.key;
		btn.dataset.icon = def.icon;
		btn.dataset.baseTip = toolTip(def, def.label, def.tips); // o rótulo, uma linha em branco e os cliques
		btn.title = btn.dataset.baseTip;
		btn.setAttribute('aria-label', def.label);
		ico.appendChild(svgIcon(def.icon));
		btn.appendChild(ico);
		btn.appendChild(el('span', 'bar-label', def.label));

		return btn;
	}

	// a caixa do ícone (onde fica a bolinha)
	function iconBox(btn) {
		return btn.querySelector('.bar-ico') || btn;
	}

	/* ---------------------------------------------------------------
	   gavetas: o botão abre, ao lado (embaixo, na vertical), um contorno fino com o puxador (o ícone do grupo
	   parado no estado final do hover; no hover, a seta de recolher) e as ferramentas. uma aberta por vez;
	   fecham no puxador, no clique fora e no Esc
	   --------------------------------------------------------------- */

	// o ícone parado no estado final do hover, desenhado assim (sem as classes que o css anima)
	var STILL = {
		templates: function (svg) {
			var back = svg.querySelector('.tpl-back');
			var front = svg.querySelector('.tpl-front');

			if (back) back.setAttribute('transform', 'translate(1.3 -1.3)');
			if (front) front.setAttribute('transform', 'translate(-1 1)');
		},
		organization: function (svg) {
			var loose = svg.querySelector('.org-loose');

			if (loose) loose.removeAttribute('transform');
		},
		project: function (svg) {
			var top = svg.querySelector('.clap-top');

			if (top) top.setAttribute('transform', 'rotate(-15 3.5 10)');
		}
	};

	function stillIcon(name) {
		var svg = svgIcon(name);

		if (STILL[name]) STILL[name](svg);
		svg.removeAttribute('data-pad-icon'); // o desenho parado é daqui: não volta ao do arquivo (util.js: repaintIcon)
		Array.prototype.forEach.call(svg.querySelectorAll('[class]'), function (n) {
			n.removeAttribute('class');
		});

		return svg;
	}

	function vertical() {
		return window.matchMedia('(max-aspect-ratio: 1/1)').matches;
	}

	// o lado do puxador é meio círculo: metade da altura da gaveta. na vertical ele fica em cima, com metade da
	// largura, até 22 px (num painel largo a gaveta tem a largura toda: meio círculo ficaria enorme)
	function roundDrawers() {
		var v = vertical();

		Array.prototype.forEach.call(document.querySelectorAll('.bar-drawer'), function (d) {
			var size = v ? Math.min(d.offsetWidth, 44) : d.offsetHeight;

			if (size) d.style.setProperty('--drawer-round', Math.round(size / 2) + 'px');
		});
		evenDrawers();
	}

	// todos os botões com um tamanho só: a largura do maior nome de gaveta (Organização), para as gavetas e as
	// ferramentas não ficarem cada uma de um tamanho (o nome que não couber ganha reticências). a conta é pelo nome, que tem a largura dele mesmo com o botão recolhido; sem
	// os nomes à vista (a barra em pé, estreita), nada muda
	function evenDrawers() {
		var bar = document.querySelector('.bar');
		var btns = document.querySelectorAll('.bar-drawer-btn');
		var plain = document.querySelector('.bar-btn:not(.bar-drawer-btn)');
		var widest = 0;

		if (!bar) return;

		Array.prototype.forEach.call(btns, function (btn) {
			var label = btn.querySelector('.bar-label');

			if (label && label.scrollWidth > widest) widest = label.scrollWidth;
		});

		// a largura mínima de um botão é lida sem o tamanho padrão aplicado (senão a conta se alimenta dela mesma)
		bar.classList.remove('has-drawer-w');

		if (!widest || btns.length < 2 || !plain) return;

		var cs = getComputedStyle(plain);
		// + 12: um respiro a mais de cada lado, para o nome mais comprido não encostar no contorno
		var w = Math.max(Math.ceil(widest + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)) + 12, parseFloat(cs.minWidth) || 0);

		bar.style.setProperty('--drawer-w', w + 'px');
		bar.classList.add('has-drawer-w');
	}

	/* o resto da barra não sai do lugar quando uma gaveta abre ou fecha: o conteúdo da barra é centralizado, então
	   a gaveta crescendo empurraria tudo para os dois lados (na vertical, para cima e para baixo). o botão clicado
	   fica preso onde está na tela e só o que vem depois dele anda: a cada quadro da animação, o conteúdo é
	   deslocado (transform) o quanto o botão saiu do lugar, até onde há espaço na barra */
	var pin = { btn: null, x: 0, y: 0, tx: 0, ty: 0, raf: 0, until: 0, release: false };

	function pinStep() {
		var main = document.querySelector('.bar-main');
		var tools = $('tools');
		var links = $('links');

		if (!pin.btn || !document.contains(pin.btn)) {
			main.style.transform = '';
			pin.btn = null;
			pin.tx = pin.ty = 0;
			return;
		}

		var v = vertical();
		var r = pin.btn.getBoundingClientRect();
		// o espaço livre: entre o ícone da rede (a ponta de cima / da esquerda) e o pãozinho (a outra ponta)
		var before = document.querySelector('.bar-status').getBoundingClientRect();
		var after = document.querySelector('.bar-info').getBoundingClientRect();
		var first = (links && !links.hidden && links.offsetParent ? links : tools).getBoundingClientRect();
		var last = tools.getBoundingClientRect();
		var want;
		var lo;
		var hi;

		if (v) {
			want = pin.y - (r.top - pin.ty);
			lo = Math.min(0, before.bottom - (first.top - pin.ty));
			hi = Math.max(0, after.top - (last.bottom - pin.ty));
			pin.ty = Math.round(Math.max(lo, Math.min(hi, want)));
			pin.tx = 0;
		} else {
			want = pin.x - (r.left - pin.tx);
			lo = Math.min(0, before.right - (first.left - pin.tx));
			hi = Math.max(0, after.left - (last.right - pin.tx));
			pin.tx = Math.round(Math.max(lo, Math.min(hi, want)));
			pin.ty = 0;
		}

		main.style.transform = pin.tx || pin.ty ? 'translate(' + pin.tx + 'px, ' + pin.ty + 'px)' : '';

		if (Date.now() < pin.until) pin.raf = requestAnimationFrame(pinStep);
		else if (pin.release) {
			// fechada: a barra voltou ao lugar de antes; o que sobrar de deslocamento (faltou espaço na barra ao
			// abrir, ou trocou de gaveta) sai devagar, sem pulo
			if (pin.tx || pin.ty) {
				main.style.transition = 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)';
				main.style.transform = '';
				setTimeout(function () {
					main.style.transition = '';
				}, 340);
			}
			pin.btn = null;
			pin.tx = pin.ty = 0;
		}
	}

	// prende o botão onde ele está agora, pela duração da animação (release: no fim, solta)
	function pinTo(btn, release) {
		// a referência é o começo do grupo do botão (o botão some com margem negativa: ele mesmo anda uns pixels)
		btn = btn.closest('.bar-section') || btn;

		var r = btn.getBoundingClientRect();

		cancelAnimationFrame(pin.raf);
		document.querySelector('.bar-main').style.transition = '';
		pin.btn = btn;
		pin.x = r.left;
		pin.y = r.top;
		pin.until = Date.now() + 520;
		pin.release = !!release;
		pin.raf = requestAnimationFrame(pinStep);
	}

	// o painel mudou de tamanho ou de sentido: o conteúdo volta ao centro
	window.addEventListener('resize', function () {
		cancelAnimationFrame(pin.raf);
		pin.btn = null;
		pin.tx = pin.ty = 0;
		document.querySelector('.bar-main').style.transform = '';
		// o tamanho medido para a animação (--btn-size) é o do sentido em que a gaveta abriu: virando a barra, a largura
		// de antes virava o limite da altura e o nome do botão saía para fora do contorno
		Array.prototype.forEach.call(document.querySelectorAll('.bar-drawer-btn'), function (btn) {
			btn.style.removeProperty('--btn-size');
		});
	});

	// a gaveta e o botão dela animam com o tamanho exato de cada um (--drawer-size e --btn-size, medidos na hora),
	// no mesmo tempo: um encolhe enquanto o outro cresce, sem um instante com os dois ocupando espaço
	function sizeDrawer(d, open) {
		var v = vertical();
		var btn = d.previousSibling;

		if (open) {
			// o tamanho de aberta, medido de verdade: abre um instante sem animação (nada é pintado), mede e volta.
			// pelo conteúdo fechado a conta saía menor quando as ferramentas quebram em mais linhas com a folga da
			// gaveta aberta: ela abria até ali, parava e só depois mostrava o resto
			btn.style.setProperty('--btn-size', (v ? btn.offsetHeight : btn.offsetWidth) + 'px');
			d.style.transition = 'none';
			d.classList.add('is-open', 'is-settled');
			d.style.setProperty('--drawer-size', (v ? d.offsetHeight : d.offsetWidth) + 'px');
			d.classList.remove('is-open', 'is-settled');
			void d.offsetWidth;
			d.style.transition = '';
		} else {
			d.style.setProperty('--drawer-size', (v ? d.offsetHeight : d.offsetWidth) + 'px');
		}

		void d.offsetWidth; // o tamanho de partida vale antes de a classe mudar (senão a animação sai do limite antigo)
	}

	function closeDrawers(except) {
		Array.prototype.forEach.call(document.querySelectorAll('.bar-drawer.is-open'), function (d) {
			if (d === except) return;

			if (!except && d.previousSibling) pinTo(d.previousSibling, true);
			clearTimeout(d.settle);
			d.classList.remove('is-settled');
			sizeDrawer(d, false);
			d.classList.remove('is-open');
			if (d.previousSibling) d.previousSibling.classList.remove('is-folded');
		});
	}

	function openDrawer(d) {
		if (!d || d.classList.contains('is-open')) return;

		// trocando de gaveta, fica preso o botão que vem primeiro na barra (o que está antes dele não anda)
		var open = document.querySelector('.bar-drawer.is-open');
		var first = open && (open.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING) ? open.previousSibling : d.previousSibling;

		pinTo(first);
		closeDrawers(d);
		sizeDrawer(d, true);
		d.classList.add('is-open');
		d.previousSibling.classList.add('is-folded');
		roundDrawers();
		// aberta: o contorno do foco dos botões pode sair da gaveta e ela acompanha o painel (sem o limite de
		// tamanho da animação); fechando, ela recolhe com o resto escondido
		d.settle = setTimeout(function () {
			d.classList.add('is-settled');
		}, 400);
	}

	// a gaveta que a pessoa deixou aberta fica lembrada (neste computador): ao reabrir o painel ela volta aberta.
	// só o que a pessoa faz conta (abrir no botão, recolher no puxador, clicar fora, Esc); o tour abre e fecha sem mexer
	var DRAWER_KEY = 'pad.bar.drawer';
	var drawerOpenedAt = 0; // quando a última gaveta foi aberta pelo botão (o clique de reflexo logo depois não fecha)

	function rememberDrawer(id) {
		try {
			if (id) localStorage.setItem(DRAWER_KEY, id);
			else localStorage.removeItem(DRAWER_KEY);
		} catch (err) { }
	}

	function restoreDrawer() {
		var id = '';

		try {
			id = localStorage.getItem(DRAWER_KEY) || '';
		} catch (err) { }

		var box = id && $(id);

		if (box && box.classList.contains('bar-drawer') && !document.body.classList.contains('is-touring')) openDrawer(box);
	}

	// key: o id (drawer-<key>); icon: o ícone do grupo; members: os botões que vão dentro
	function drawer(key, def, members) {
		var btn = toolButton(def, 'drawer-' + key);
		var box = el('span', 'bar-drawer');
		var handle = el('button', 'drawer-handle');
		var still = el('span', 'drawer-still');
		var arrow = el('span', 'drawer-arrow');

		btn.classList.add('bar-drawer-btn');
		btn.dataset.name = def.name;
		btn.setAttribute('aria-expanded', 'false');
		btn.addEventListener('click', function () {
			box.openedAt = drawerOpenedAt = Date.now();
			openDrawer(box);
			rememberDrawer(box.id);
			handle.focus({ preventScroll: true });
		});
		// o clique direito faz a primeira ferramenta da gaveta (sem abrir): o atalho de antes das gavetas
		btn.addEventListener('contextmenu', function (e) {
			e.preventDefault();
			if (members[0]) members[0].click();
		});

		handle.type = 'button';
		handle.setAttribute('aria-label', 'recolher a gaveta ' + def.label);
		still.appendChild(stillIcon(def.icon));
		arrow.innerHTML = PAD_SETAS.voltar; // recolher: a mesma seta reta (na vertical, o css a vira para cima)
		handle.appendChild(still);
		handle.appendChild(arrow);
		handle.addEventListener('click', function () {
			// o puxador aparece onde estava o botão: o segundo clique de um duplo clique (reflexo) cairia nele e a
			// gaveta abriria e fecharia. logo depois de abrir, ele não recolhe
			if (Date.now() - (box.openedAt || 0) < 500) return;

			closeDrawers();
			rememberDrawer('');
			btn.focus({ preventScroll: true });
		});

		box.id = 'drawer-' + key + '-box';
		box.appendChild(handle);
		box.appendChild(el('i', 'drawer-sep'));
		members.forEach(function (m) {
			m.dataset.group = key;
			box.appendChild(m);
		});

		new MutationObserver(function () {
			btn.setAttribute('aria-expanded', box.classList.contains('is-open') ? 'true' : 'false');
		}).observe(box, { attributes: true, attributeFilter: ['class'] });

		// o lado redondo acompanha o tamanho da gaveta a todo momento (abrindo, o painel mudando de tamanho ou de
		// sentido): medir só ao abrir deixava o raio de um sentido valendo no outro
		if (window.ResizeObserver) new ResizeObserver(roundDrawers).observe(box);

		return [btn, box];
	}

	document.addEventListener('click', function (e) {
		// o segundo clique de um duplo clique cai onde o botão estava (ele já recolheu e o puxador ainda está
		// chegando): logo depois de abrir, um clique "fora" não fecha
		if (Date.now() - drawerOpenedAt < 500) return;

		if (!e.target.closest || !e.target.closest('.bar-drawer, .bar-drawer-btn')) {
			if (document.querySelector('.bar-drawer.is-open') && !document.body.classList.contains('is-touring')) rememberDrawer('');
			closeDrawers();
		}
	});

	// o tour: mostra a ferramenta (abre a gaveta dela; fora de uma, fecha as gavetas)
	window.PAD_BAR = {
		showTool: function (id) {
			var btn = id && $(id);
			var box = btn && btn.closest('.bar-drawer');

			if (box) openDrawer(box);
			else closeDrawers();
		}
	};

	// o clique com o mouse não deixa o foco no botão da barra (nem no puxador da gaveta que abriu): com ele, o Enter do
	// teclado numérico (a prévia do After, no Mac) clicaria de novo. quem anda pelo teclado mantém o foco, e o clique de
	// um leitor de tela (sem mouse: detail 0) também
	var mouseDown = false;
	var clicked = null; // o botão clicado: as setas partem dele (barNav), sem devolver o foco

	function dropMouseFocus(e) {
		var focused = document.activeElement;
		var byMouse = e.type === 'click' ? e.detail > 0 : mouseDown;

		if (!byMouse || !focused || !focused.matches('button') || !$('bar').contains(focused)) return;

		clicked = focused;
		focused.blur();
	}

	document.addEventListener('mousedown', function () {
		mouseDown = true;
		clicked = null;
	}, true);
	document.addEventListener('keydown', function () {
		mouseDown = false;
	}, true);
	document.addEventListener('click', dropMouseFocus);
	document.addEventListener('contextmenu', dropMouseFocus);

	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && document.querySelector('.bar-drawer.is-open')) {
			if (!document.body.classList.contains('is-touring')) rememberDrawer('');
			closeDrawers();
		}
	});

	// Monta a barra na ordem da configuração: 'divider' separa os grupos; as escondidas ficam de fora e
	// um grupo sem nenhuma ferramenta não aparece (nem a divisória dele). as ferramentas de uma gaveta de grupo
	// (GROUPS) vão juntas para o lugar da primeira delas
	function buildTools(rawItems, rawHidden) {
		var layout = PAD_UTIL.barLayout({ items: rawItems, hidden: rawHidden }); // o formato de antes vira o de agora
		var items = layout.items;
		var hidden = layout.hidden;
		var key = items.join() + '|' + hidden.join();

		if (key === toolsLayout) return;

		toolsLayout = key;
		coletarSync.state = null; // os botões são refeitos: a bolinha do coletar volta na próxima leitura

		var tools = $('tools');
		var sections = [[]];
		var shown = items.filter(function (item) {
			return item !== 'divider' && hidden.indexOf(item) < 0 && toolDef(item);
		});
		var groupOf = {};

		GROUPS.forEach(function (g) {
			// na ordem da barra (a de dentro da gaveta); a gaveta escondida inteira: nenhuma
			var members = hidden.indexOf('gaveta:' + g.key) >= 0 ? [] : shown.filter(function (m) {
				return g.members.indexOf(m) >= 0;
			});

			if (!members.length) shown = shown.filter(function (m) {
				return g.members.indexOf(m) < 0;
			});

			if (members.length > 1) members.forEach(function (m) {
				groupOf[m] = { group: g, members: members };
			});
		});

		tools.textContent = '';

		items.forEach(function (item) {
			if (item === 'divider') sections.push([]);
			else if (shown.indexOf(item) >= 0) {
				var g = groupOf[item];

				if (!g) sections[sections.length - 1].push({ tool: toolDef(item) });
				else if (g.members[0] === item) sections[sections.length - 1].push({ group: g });
			}
		});

		sections.filter(function (s) {
			return s.length;
		}).forEach(function (section, i) {
			if (i > 0) tools.appendChild(el('span', 'bar-divider'));

			var box = el('div', 'bar-section');

			section.forEach(function (entry) {
				if (entry.group) {
					var g = entry.group.group;
					var parts = drawer(g.key, { key: g.key, label: g.label, icon: g.icon, name: g.name, tips: [] }, entry.group.members.map(function (m) {
						var def = toolDef(m);
						var b = toolButton(def);

						bind(b, def.left, def.right);

						return b;
					}));

					box.appendChild(parts[0]);
					box.appendChild(parts[1]);
					return;
				}

				var def = entry.tool;

				var btn = toolButton(def);

				bind(btn, def.left, def.right);
				box.appendChild(btn);
			});

			tools.appendChild(box);
		});

		paintProjectDot(); // a barra montada de novo: a bolinha volta
		paintGroupDots();
		roundDrawers();
		restoreDrawer(); // a gaveta que estava aberta da última vez
	}

	/* ---------------------------------------------------------------
	   as bolinhas: presas à caixa do ícone (css). a do grupo mostra a pior das de dentro (laranja na frente do
	   verde) e a dica do grupo junta os avisos das de dentro
	   --------------------------------------------------------------- */

	function setDot(btn, state) {
		var box = iconBox(btn);
		var dot = box.querySelector('.bar-dot');

		if (!state) {
			if (dot) dot.remove();
			return null;
		}

		if (!dot) dot = box.appendChild(el('span', 'bar-dot'));
		dot.className = 'bar-dot is-' + state;

		return dot;
	}

	// as linhas de aviso de uma dica (as que começam com '! ')
	function warnings(btn) {
		return (btn.dataset.tip || btn.title || btn.getAttribute('data-tip') || '').split('\n').filter(function (line) {
			return /^!#? /.test(line);
		});
	}

	// a dica de uma ferramenta: a base (nome e cliques) e, depois de uma linha em branco, o estado
	function setTip(btn, note) {
		var text = btn.dataset.baseTip + (note ? '\n\n' + note : '');

		btn.dataset.tip = text;
		btn.title = text;
	}

	function paintGroupDots() {
		Array.prototype.forEach.call(document.querySelectorAll('.bar-drawer-btn'), function (gbtn) {
			var box = gbtn.nextSibling;

			if (!box || !box.classList.contains('bar-drawer')) return;

			var states = Array.prototype.map.call(box.querySelectorAll('.bar-dot'), function (d) {
				return /is-(missing|out)/.test(d.className) ? 'missing' : /is-ok/.test(d.className) ? 'ok' : '';
			});
			// a dica: o nome do grupo e as ferramentas de dentro, uma por linha; a que tem pendência, com a bolinha
			// laranja (o que falta fica na dica dela, dentro da gaveta)
			// de um lado, o que o clique direito na gaveta faz (a primeira de dentro); do outro, as que precisam abrir
			// a gaveta. a que tem pendência fica só na cor de atenção, sem bolinha (a bolinha fica na dica dela)
			var tools = Array.prototype.slice.call(box.querySelectorAll('.bar-btn'));
			var list = tools.slice(1).map(function (m) {
				return (warnings(m).length ? '~! ' : '~ ') + m.getAttribute('aria-label');
			});
			var text = gbtn.dataset.name + (tools[0] ? '\n\n' + R_CLICK + (warnings(tools[0]).length ? '! ' : '') + tools[0].getAttribute('aria-label') : '') + (list.length ? '\n' + list.join('\n') : '');

			setDot(gbtn, states.indexOf('missing') >= 0 ? 'missing' : states.indexOf('ok') >= 0 ? 'ok' : '');
			gbtn.dataset.baseTip = text;
			gbtn.dataset.tip = text;
			gbtn.title = text;
		});
	}

	/* ---------------------------------------------------------------
	   a bolinha de Projetos (na gaveta Projeto; com ela fechada, o botão da gaveta mostra a pior bolinha de
	   dentro): verde = o projeto aberto está salvo com os dados do padeiro (atração…);
	   laranja = sem eles (salvo sem a atração, ou com itens e sem arquivo); sem bolinha = projeto vazio
	   --------------------------------------------------------------- */

	var projectState = '';
	var projectWhy = ''; // por que está laranja (o host diz: sem salvar, ou o arquivo sem a atração nos dados)
	var projectError = ''; // a conferência falhou: aparece na dica, em vez de a bolinha ficar parada no estado de antes

	// o modo d'O PROJETISTA ('fluxo' ou 'alterar') vai antes de abrir: a janela, aberta ou não, lê o pedido e muda
	async function openProjetista(modo) {
		try {
			await call('promeiroPedir', { para: 'projetista', dados: { modo: modo } });
		} catch (err) {
			// sem o pedido, a janela abre como antes (pelos dados do projeto aberto)
		}
		PAD_BRIDGE.openPanel(PROJETISTA_PANEL_ID);
	}

	// a dica (o clique direito sempre altera os dados do projeto aberto) e a bolinha; o nome é sempre Projetos
	function paintProjectDot() {
		var btn = $('btn-projeto');

		if (!btn) return;

		btn.dataset.baseTip = 'Projetos\n\n' + L_CLICK + 'O PROJETISTA: projeto novo pela atração ou um projeto recente' + '\n' + R_CLICK + 'O PROJETISTA: alterar os dados do projeto aberto';
		setTip(btn, projectError ? '!# Projeto:\n! não consegui conferir: ' + projectError : projectState === 'missing' ? '!# Projeto:\n! ainda sem atração: clique para iniciar' + (projectWhy ? '\n! ' + projectWhy : '') : projectState === 'out' ? '!# Projeto:\n! ' + (projectWhy ? projectWhy + ': clique direito para ver os dados e salvar' : 'salvo fora da pasta dele: clique direito e Salvar leva o .aep de volta') : '');
		setDot(btn, projectState);
		if (projectState) btn.setAttribute('data-project', projectState);
		else btn.removeAttribute('data-project');
		paintGroupDots();
	}

	/* =========================================================
	   Banco de fontes: as fontes do projeto aberto vão sozinhas para o banco e para a pasta de fontes do
	   projeto (js/fontbank.js, pelo Node, uma por vez). A bolinha no botão de fontes: laranja quando falta algo
	   (neste computador, no banco ou na pasta do projeto), verde quando está tudo certo.
	   ========================================================= */

	// a conferência das fontes: quando o projeto muda (watchProject: key) e no clique em Fontes, nunca de tempos em
	// tempos. auto: a chave deste computador (configuração > fontes)
	var fontsSync = { busy: false, timer: null, state: '', tip: '', key: null, auto: true };
	var FONT_LABELS = { up: 'enviando', install: 'para instalar', nofile: 'sem arquivo' };

	function paintFontsDot(state, tip) {
		var btn = $('btn-fontes');

		if (!btn) return;

		setTip(btn, state === 'missing' ? tip : '');
		setDot(btn, state);
		paintGroupDots();
	}

	function fontsSummary(checked, info) {
		var count = {};
		var parts = [];

		checked.fonts.forEach(function (f) {
			count[f.state] = (count[f.state] || 0) + 1;
		});
		Object.keys(FONT_LABELS).forEach(function (k) {
			if (count[k]) parts.push(count[k] + ' ' + FONT_LABELS[k]);
		});
		if (info.bank && info.copyToBank !== false && !checked.bankOk) parts.push('banco fora do ar');
		if (count.up && !info.uploadDesteComputador) parts.push('envio desligado');

		return parts.length ? '!# Fontes:\n' + parts.map(function (p) {
			return '! ' + p;
		}).join('\n') : '';
	}

	async function syncFonts() {
		if (fontsSync.busy || document.hidden || !window.PAD_FONTBANK || !PAD_FONTBANK.available()) return;

		// sem a rede (caiu ou modo local): o banco fica na rede, nem tenta (tocar num volume que sumiu faz o macOS
		// avisar a cada vez). volta sozinho quando a rede voltar
		if (netState === 'offline' || netState === 'forced') {
			fontsSync.key = ''; // confere de novo quando a rede voltar (o próximo olhar no projeto)
			return;
		}

		fontsSync.busy = true;
		clearTimeout(fontsSync.timer);

		try {
			var info = await poll('fontsProject', {}, true);

			if (!info.supported || !info.fonts.length) {
				paintFontsDot('', '');
			} else {
				var checked = await PAD_FONTBANK.check(info);
				var bad = checked.fonts.some(function (f) {
					return f.state !== 'ok';
				}) || (info.bank && info.copyToBank !== false && !checked.bankOk);

				paintFontsDot(bad ? 'missing' : 'ok', fontsSummary(checked, info));

				// o envio: uma fonte por vez, até não faltar nenhuma
				if (info.uploadDesteComputador) {
					var pending = checked.fonts.filter(function (f) {
						return f.state === 'up';
					});

					// a barra conta o envio (O TIPÓGRAFO copiando para o banco e a pasta do projeto)
					for (var i = 0; i < pending.length; i++) {
						progress('fontes', (i + 1) + '/' + pending.length, i / pending.length);

						try {
							await PAD_FONTBANK.upload(info, pending[i], checked);
						} catch (err) { }
					}

					if (pending.length) progressEnd('fontes', true);

					if (pending.length) {
						checked = await PAD_FONTBANK.check(info);
						bad = checked.fonts.some(function (f) {
							return f.state !== 'ok';
						}) || (info.bank && info.copyToBank !== false && !checked.bankOk);
						paintFontsDot(bad ? 'missing' : 'ok', fontsSummary(checked, info));
					}
				}
			}
		} catch (err) { }

		fontsSync.busy = false;
	}

	/* =========================================================
	   Projetos recentes: todo .aep aberto no After (por qualquer caminho) e todo projeto salvo pela primeira vez vão ao
	   registro do projeto, sozinhos e calados, como as fontes: quando o projeto aberto muda (watchProject). O host
	   monta o envio (PADX.projectRegistro, regras/projetos-recentes.js) e não repete o mesmo .aep por 10 min; daqui
	   ele vai ao PROMeiro, com a chave ligada, ou ao n8n, pelo Node do painel (docs/webhook-projeto.md). Nenhuma
	   falha aparece: é dele que sai a lista d'O PROJETISTA, e mais nada depende disso
	   ========================================================= */

	var REGISTRO_TIMEOUT = 8000;
	// aberto: o .aep do último envio pedido; busy: um envio por vez (o .aep que mudou no meio vai em seguida)
	var registro = { aberto: '', busy: false };

	async function syncRegistro() {
		if (registro.busy) return;

		var pedido = registro.aberto;

		registro.busy = true;

		try {
			var envio = (await call('projectRegistro')).envio;
			var doPromeiro = envio && window.PAD_PROMEIRO ? await PAD_PROMEIRO.project(envio.corpo).catch(function () {
				return null;
			}) : null;

			// sem o Node (o navegador de teste) não há o n8n: o plano B do curl travaria o After, e o registro não vale isso
			if (envio && envio.url && !(doPromeiro && doPromeiro.resposta) && PAD_NODE.available()) await PAD_NODE.postJson(envio.url, envio.corpo, { timeout: REGISTRO_TIMEOUT });
		} catch (err) { }

		registro.busy = false;
		if (registro.aberto && registro.aberto !== pedido) syncRegistro();
	}

	/* =========================================================
	   Coletar: a mesma bolinha das fontes. laranja quando o projeto tem arquivo fora das pastas de projetos
	   (fora da rede), verde quando está tudo na rede; o balão diz quantos e quais
	   ========================================================= */

	var COLETAR_EVERY = 5000;
	var coletarSync = { state: null, timer: null, turn: 0 };

	function paintColetarDot(res) {
		var btn = $('btn-coletar');

		if (!btn) return;
		var tip = '';

		// sem o .aep salvo e sem a pasta do projeto nos dados não há para onde coletar: o botão fica apagado
		var off = !!res && res.ready === false;

		btn.classList.toggle('is-off', off);
		btn.setAttribute('aria-disabled', off ? 'true' : 'false');
		if (off) tip = '!# Coletar:\n! inicie ou salve o projeto: os arquivos vão para a pasta dele';
		else if (res && res.state === 'out') tip = '!# Arquivos fora:\n' + kindLines(res);
		setTip(btn, tip);
		setDot(btn, off ? '' : res && res.state);
		paintGroupDots();
	}

	// os arquivos fora, por tipo: '! 1 imagem', '! 2 áudios'… (sem os tipos, só o total)
	var KIND_NAMES = { imagens: ['imagem', 'imagens'], videos: ['vídeo', 'vídeos'], audio: ['áudio', 'áudios'], sequencias: ['sequência', 'sequências'], dados: ['dado', 'dados'] };

	function kindLines(res) {
		var lines = Object.keys(KIND_NAMES).filter(function (k) {
			return res.kinds && res.kinds[k];
		}).map(function (k) {
			return '! ' + counted(res.kinds[k], KIND_NAMES[k][0], KIND_NAMES[k][1]);
		});

		return lines.length ? lines.join('\n') : '! ' + counted(res.local, 'arquivo', 'arquivos');
	}

	// force: refaz a conta (ao abrir a barra e depois do coletar); de tempos em tempos, o host só refaz quando o
	// projeto foi salvo (ou trocado): a conta passa por todas as mídias e não roda enquanto se trabalha
	async function watchColetar(force) {
		var turn = ++coletarSync.turn; // a volta mais nova marca a próxima: com o After ocupado, uma só fica esperando

		clearTimeout(coletarSync.timer);

		if (!document.hidden) {
			try {
				var res = await poll('coletarStatus', { force: !!force });
				var key = JSON.stringify(res);

				if (key !== coletarSync.state) {
					coletarSync.state = key;
					paintColetarDot(res);
				}
			} catch (err) { }
		}

		if (turn === coletarSync.turn) coletarSync.timer = setTimeout(watchColetar, COLETAR_EVERY);
	}

	// force: confere mesmo com a barra "escondida". com outra janela do padeiro na frente (O PROJETISTA, que acabou de
	// criar o projeto), o painel pode se dizer escondido e a bolinha ficava no estado de antes; por isso, escondida,
	// a barra ainda confere, só que mais devagar (1 a cada 3 vezes), e sempre que o mouse entra nela
	var projectSkips = 0;

	async function watchProject(force) {
		if (document.hidden && force !== true && ++projectSkips % 3) return;

		try {
			var res = await poll('projectStatus');

			if (res.state !== projectState || (res.why || '') !== projectWhy || projectError) {
				projectState = res.state;
				projectWhy = res.why || '';
				projectError = '';
				paintProjectDot();
			}

			// as fontes: conferidas só quando o projeto muda (abrir, salvar, trocar), e só com a chave ligada
			// (configuração > fontes, neste computador). quem anima uma comp sem texto não paga nada
			fontsSync.auto = res.fontsCheck !== false;
			if (!fontsSync.auto) paintFontsDot('', '');
			if (fontsSync.auto && res.key !== fontsSync.key) {
				fontsSync.key = res.key;
				syncFonts();
			}

			// o registro do projeto: só quando o .aep aberto muda (a chave é 'caminho|salvo em'; 'novo' sem arquivo)
			var aberto = res.key && res.key !== 'novo' ? res.key.slice(0, res.key.lastIndexOf('|')) : '';

			// projeto fechado: o mesmo .aep aberto de novo conta como outra abertura (a marca de 10 min é do host)
			if (!aberto) registro.aberto = '';
			if (aberto && aberto !== registro.aberto) {
				registro.aberto = aberto;
				syncRegistro();
			}
		} catch (err) {
			var msg = String((err && err.message) || err);

			if (msg !== projectError) {
				projectError = msg;
				paintProjectDot();
			}
		}
	}

	/* =========================================================
	   Links (configuração > links): ícone do site (favicon) ou um
	   ícone próprio; clique abre o endereço, 2 cliques editam
	   ========================================================= */

	var linksStamp = -1;

	function faviconUrl(url) {
		var m = /^(https?:\/\/[^\/?#]+)/i.exec(url);

		return m ? m[1] + '/favicon.ico' : '';
	}

	// selo dos links pessoais: um bonequinho (cabeça e busto) num círculo branco; a base do busto é cortada
	// pela curva do círculo, com um filete branco até a borda
	var PERSON_BADGE = '<svg viewBox="0 0 11 11" aria-hidden="true"><circle class="badge-bg" cx="5.5" cy="5.5" r="5.5" /><circle cx="5.5" cy="4" r="1.5" /><path d="M2.9 9.17C3.2 7.3 4.3 6.6 5.5 6.6S7.8 7.3 8.1 9.17A4.5 4.5 0 0 1 2.9 9.17z" /></svg>';

	// os da equipe e, logo depois, os pessoais (com o selo)
	function renderLinks(team, desteComputador) {
		var box = $('links');
		var links = team.concat(desteComputador.map(function (l) {
			return Object.assign({ desteComputador: true }, l);
		}));

		box.textContent = '';

		links.forEach(function (link) {
			var btn = el('button', 'bar-icon bar-link' + (link.desteComputador ? ' is-deste-computador' : ''));
			var img = el('img');
			var custom = PAD_UTIL.decodeIcon(link.icon);

			btn.type = 'button';
			btn.title = link.name + (link.desteComputador ? ' (meu link, só neste computador)' : ''); // só o nome: o endereço e os 2 cliques ficam de fora
			btn.setAttribute('aria-label', link.name);
			img.alt = '';
			img.src = custom || faviconUrl(link.url);

			// sem favicon (site sem o arquivo, rede fora): o ícone de link
			img.addEventListener('error', function () {
				img.replaceWith(svgIcon('link'));
			});

			btn.appendChild(img);

			if (link.desteComputador) {
				var badge = el('span', 'bar-link-badge');

				badge.innerHTML = PERSON_BADGE;
				btn.appendChild(badge);
			}
			bind(btn, async function () {
				await requireNetwork('PAD_007');
				PAD_BRIDGE.openUrl(link.url);
			}, null, link.desteComputador ? 'mylinks' : 'links');
			box.appendChild(btn);
		});

		placeLinksBreak();
		box.hidden = !links.length;
		$('links-divider').hidden = !links.length;
	}

	// na vertical os links vão em linhas centralizadas de 3 (só ícones: um embaixo do outro) e a incompleta fica em cima:
	// uma quebra antes do item que abre a primeira linha cheia (CSS: #links .links-break, só na vertical)
	function placeLinksBreak() {
		var box = $('links');
		var old = box.querySelector('.links-break');

		if (old) old.remove();

		var cols = ICON_MEDIA.matches ? 1 : 3;
		var rest = box.children.length % cols;

		if (rest && box.children[rest]) box.insertBefore(el('i', 'links-break'), box.children[rest]); // sem linha cheia: nada
	}

	// 100% vertical e bem estreita: só os ícones (css); a quebra dos links muda junto
	var ICON_MEDIA = window.matchMedia('(max-aspect-ratio: 1/1) and (max-width: 99px)');

	if (ICON_MEDIA.addListener) ICON_MEDIA.addListener(placeLinksBreak);

	// Rede ou modo local, no começo da barra: o servidor (rede); o servidor com o alerta amarelo (a rede não
	// está respondendo: o padeiro usa as cópias deste computador); o notebook (modo local, ligado na configuração).
	var NET_ICONS = {
		network: '<svg viewBox="0 0 24 24" aria-hidden="true" class="anim-server"><g class="rack r1"><rect x="4" y="4.5" width="16" height="6" rx="1.5" /><path class="led" d="M7.5 7.5h.01" /></g><g class="rack r2"><rect x="4" y="13.5" width="16" height="6" rx="1.5" /><path class="led" d="M7.5 16.5h.01" /></g></svg>', // o servidor (o mesmo da aba drives)
		local: '<svg viewBox="0 0 24 24" aria-hidden="true" class="anim-laptop"><rect class="lid" x="5" y="5.5" width="14" height="9.5" rx="1.8" /><path d="M3 18.5h18" /></svg>'
	};
	var WARN_BADGE = '<svg viewBox="0 0 11 11" aria-hidden="true"><circle class="badge-warn" cx="5.5" cy="5.5" r="5.5" /><path class="badge-mark" d="M5.5 2.7v3.3" /><circle class="badge-dot" cx="5.5" cy="8.1" r=".85" /></svg>';
	var netState = '';

	function applyNet(local, forced) {
		var key = local ? (forced ? 'forced' : 'offline') : 'network';
		var btn = $('net-status');

		if (key === netState) return;

		netState = key;
		btn.hidden = false;
		btn.className = 'bar-icon bar-net is-' + key;
		btn.innerHTML = NET_ICONS[key === 'forced' ? 'local' : 'network'];

		if (key === 'offline') {
			var badge = el('span', 'bar-link-badge bar-net-badge');

			badge.innerHTML = WARN_BADGE;
			btn.appendChild(badge);
		}

		var text = {
			network: 'rede: configuração, templates e busca vêm da rede',
			forced: 'modo local, ligado por você (configuração > deste computador): nada tenta a rede',
			offline: 'modo local: a rede não está respondendo. o padeiro usa as cópias deste computador e volta sozinho quando a rede voltar'
		}[key];

		btn.title = text + '\n' + L_CLICK + (key === 'forced' ? 'configuração > deste computador' : 'configuração > rede');
		btn.setAttribute('aria-label', text);
	}

	// os links também podem ser escondidos (configuração > layout)
	function applyLinksHidden(hidden) {
		if (hidden.indexOf('links') < 0) return;

		$('links').hidden = true;
		$('links-divider').hidden = true;
	}

	async function loadLinks() {
		if (document.hidden) return;

		try {
			var res = await poll('barLinks');

			applyNet(!!res.localMode, !!res.localForced);

			if (res.stamp === linksStamp) return;

			linksStamp = res.stamp;
			renderLinks(res.links, res.linksDesteComputador || []);
			buildTools(res.items && res.items.length ? res.items : DEFAULT_ITEMS, res.hidden || []);
			applyLinksHidden(res.hidden || []);
		} catch (err) { }
	}

	/* =========================================================
	   O código novo: a barra é um painel que fica aberto o dia todo, e o código trocado na rede só entrava ao
	   reiniciar o After (a barra seguia com o de antes, e a bolinha de Projetos errava). ela confere a data dos
	   próprios arquivos (os da página e os do host) e se recarrega quando mudam: ao entrar o mouse (no máximo uma
	   vez a cada 30 s) e a cada 5 minutos. sem a rede, ou trabalhando (coletar, fontes, tour), espera.
	   os scripts do Copiar output entram na lista: o painel lê o script da rede a cada clique, e o painel de antes
	   com o script novo (ou o contrário) não se entendem nos argumentos
	   ========================================================= */

	// os scripts e as folhas de estilo saem da própria página (os <script src> do bar.html): o que entrar nela já é
	// conferido. à mão, só o que a página não carrega: ela mesma e os scripts do Copiar output. o host e as regras
	// saem das pastas (hostFiles): arquivo novo lá já entra, sem lista escrita à mão
	var CODE_EXTRA = ['client/bar.html', 'client/scripts/copiar-mac.js', 'client/scripts/copiar-win.ps1'];
	var CODE_FILES = CODE_EXTRA.concat(PAD_UTIL.codeFilesOf(document, location.href).filter(function (f) {
		return CODE_EXTRA.indexOf(f) < 0;
	}));
	var hostFiles = null; // os .jsx e .js das pastas host e regras, lidos na primeira conferência
	var code = { stamp: null, at: 0, when: 0 };

	// a pasta extension (a de cima da client desta página), como o cep.fs a entende
	function codeRoot() {
		var path = decodeURIComponent(location.pathname).replace(/\/client\/[^/]*$/, '');

		if (location.host) return '//' + location.host + path; // Windows: \\servidor\share
		if (/^\/[A-Za-z]:\//.test(path)) return path.slice(1); // Windows: C:/...

		return path;
	}

	// os .jsx e .js de uma pasta da extension e das subpastas ([] se não deu para ler)
	function listCode(root, dir) {
		var res = window.cep.fs.readdir(root + '/' + dir);
		var out = [];

		if (!res || res.err !== 0 || !res.data) return out;
		res.data.forEach(function (name) {
			var rel = dir + '/' + name;
			var st = window.cep.fs.stat(root + '/' + rel);

			if (!st || st.err !== 0 || !st.data) return;
			if (st.data.isDirectory()) out = out.concat(listCode(root, rel));
			else if (/\.jsx?$/i.test(name)) out.push(rel);
		});

		return out;
	}

	// as datas dos arquivos do código, ou null se algum não pôde ser lido (a rede caiu: não é hora de recarregar). pelo
	// Node, em paralelo e sem travar a barra; sem ele, pelo cep.fs, um arquivo de cada vez
	async function codeStamp() {
		if (!PAD_NODE.available()) return codeStampByCep();

		var root = codeRoot();
		var lists = await Promise.all([
			Promise.all(CODE_FILES.map(function (f) {
				return PAD_NODE.stat(root + '/' + f);
			})),
			PAD_NODE.codeFiles(root, ['host', 'regras'])
		]);

		if (!lists[1] || !lists[1].length || lists[0].indexOf(null) >= 0) return null;

		var when = lists[0].concat(lists[1]).map(function (f) {
			return f.mtimeMs;
		});

		code.when = Math.max.apply(null, when);

		// o nome dos arquivos do host também conta: um arquivo novo, ou um que saiu
		return when.join('|') + '|' + lists[1].map(function (f) {
			return f.file;
		}).join('|');
	}

	function codeStampByCep() {
		if (!window.cep || !window.cep.fs) return null;

		var root = codeRoot();
		var out = [];
		var last = 0;

		if (!hostFiles) hostFiles = listCode(root, 'host').concat(listCode(root, 'regras'));
		if (!hostFiles.length) {
			hostFiles = null;

			return null;
		}

		var files = CODE_FILES.concat(hostFiles);

		for (var i = 0; i < files.length; i++) {
			var st = window.cep.fs.stat(root + '/' + files[i]);

			if (!st || st.err !== 0 || !st.data) return null;

			var t = +new Date(st.data.modificationTime);

			out.push(t);
			if (t > last) last = t;
		}
		code.when = last;

		return out.join('|');
	}

	async function watchCode() {
		var now = Date.now();

		if (now - code.at < 30000) return;
		code.at = now;

		var stamp;

		try {
			stamp = await codeStamp();
		} catch (err) {
			return;
		}

		if (!stamp) return;
		if (code.stamp === null) {
			code.stamp = stamp;

			return paintCodeDate();
		}
		if (stamp === code.stamp) return;
		// trabalhando (a contagem do coletar, as fontes) ou no tour: espera a próxima
		if (document.querySelector('.bar-btn.is-running') || document.body.classList.contains('is-touring')) return;

		location.reload();
	}

	// a data do código em uso, na dica do pãozinho: dá para ver se a barra já pegou a atualização
	function paintCodeDate() {
		var logo = $('logo');

		if (!logo || !code.when) return;

		var d = new Date(code.when);
		var pad = function (n) {
			return (n < 10 ? '0' : '') + n;
		};
		var line = 'código de ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
		var base = String(logo.dataset.tip || logo.title || '').replace(/\n\ncódigo de [^\n]*$/, '');

		logo.dataset.tip = base + '\n\n' + line;
		logo.title = base + '\n\n' + line;
	}

	/* =========================================================
	   Início
	   ========================================================= */

	/* o pãozinho no fim do ano: o gorro de 1º a 25 de dezembro (até 23:59), os fogos de 26 a 31 e, em 1º de janeiro,
	   o de sempre. pela data do computador, conferida a cada minuto (vira sozinho à meia-noite). com a logo trocada
	   na aparência, nada muda. no navegador, ?season=xmas ou ?season=fogos mostra cada um */
	var SEASON_COLORS = ['#ffd75e', '#7cd1ff', '#ff7ac8', '#9cff9a', '#ffffff', '#ffa94d'];
	var season = { name: null, timer: null };

	function seasonNow() {
		var test = /[?&]season=(xmas|fogos)/.exec(location.search);
		var now = new Date();

		if (test) return test[1];
		if (now.getMonth() !== 11) return '';

		return now.getDate() <= 25 ? 'xmas' : 'fogos';
	}

	// um estouro: faíscas em círculo a partir de um ponto, numa cor (às vezes duas)
	function seasonBurst(area) {
		var w = area.clientWidth;
		var h = area.clientHeight;

		if (!w || !h) return;

		var burst = el('div', 'bar-fx-burst');
		var c1 = SEASON_COLORS[Math.floor(Math.random() * SEASON_COLORS.length)];
		var c2 = Math.random() < 0.4 ? SEASON_COLORS[Math.floor(Math.random() * SEASON_COLORS.length)] : c1;
		var r = 14 + Math.random() * 10;

		burst.style.left = Math.round(w * (0.12 + Math.random() * 0.76)) + 'px';
		burst.style.top = Math.round(h * (0.12 + Math.random() * 0.35)) + 'px';
		for (var i = 0; i < 12; i++) {
			var a = (Math.PI * 2 * i) / 12 + Math.random() * 0.2;
			var spark = el('i', 'bar-fx-spark');

			spark.style.setProperty('--c', i % 2 ? c2 : c1);
			spark.style.setProperty('--x', (Math.cos(a) * r).toFixed(1) + 'px');
			spark.style.setProperty('--y', (Math.sin(a) * r).toFixed(1) + 'px');
			spark.style.setProperty('--d', Math.round(Math.random() * 60) + 'ms');
			burst.appendChild(spark);
		}
		area.appendChild(burst);
		setTimeout(function () {
			burst.remove();
		}, 1400);
	}

	function paintSeason() {
		var logo = $('logo');
		var loaf = logo && logo.querySelector('.bar-loaf');
		var name = loaf && loaf.style.display !== 'none' ? seasonNow() : '';

		if (!logo || name === season.name) return;

		season.name = name;
		logo.classList.toggle('is-xmas', name === 'xmas');
		clearInterval(season.timer);

		var fx = logo.querySelector('.bar-fx');

		if (name !== 'fogos') {
			if (fx) fx.remove();
			return;
		}

		if (!fx) {
			fx = el('div', 'bar-fx');
			fx.setAttribute('aria-hidden', 'true');
			fx.appendChild(el('div', 'bar-fx-area'));
			logo.appendChild(fx);
		}

		var area = fx.firstChild;

		var pair = function () {
			if (document.hidden) return; // escondida, não gasta nada
			seasonBurst(area);
			setTimeout(function () {
				seasonBurst(area);
			}, 380);
		};

		pair();
		season.timer = setInterval(pair, 2600);
	}

	// logo escolhida na configuração (aparência) no lugar do pãozinho
	function applyLogo(theme) {
		var logo = $('logo');
		var loaf = logo.querySelector('.bar-loaf');
		var img = logo.querySelector('.bar-logo-img');
		var src = theme && theme.logo ? PAD_UTIL.decodeIcon(theme.logo) : null;

		if (!src) {
			if (img) img.remove();
			loaf.style.display = '';
			paintSeason();
			return;
		}

		if (!img) {
			img = el('img', 'bar-logo-img');
			img.alt = '';
			logo.insertBefore(img, loaf);
		}

		img.src = src;
		loaf.style.display = 'none';
		paintSeason();
	}

	// a chave do Padeiro no PROMeiro (js/promeiro.js): na primeira vez, a barra pede a chave; enquanto ela espera um
	// administrador, um aviso só, ao abrir o After (o resto do Padeiro segue igual). sem o endereço do PROMeiro na
	// configuração, no modo local ou com o PROMeiro fora do ar, nada aparece.
	// a fila dos avisos do Padeiro (jmbillard/TEXTAO#141) vai ao abrir a barra e, com ela aberta, a cada
	// PROMEIRO_RESEND (só lê a fila do host; com ela vazia, nada sai para a rede)
	var PROMEIRO_RESEND = 180000;

	function watchPromeiro() {
		if (!window.PAD_PROMEIRO) return;

		PAD_PROMEIRO.state(true).then(function (s) {
			if (s.estado === 'pendente') toast('warn', PAD_PROMEIRO.describe(s).replace(/^pendente: /, ''));
			PAD_PROMEIRO.flush();
		});
		setInterval(function () {
			PAD_PROMEIRO.flush(true);
		}, PROMEIRO_RESEND);
	}

	async function init() {
		// os avisos do host (o que era alert() nas libs antigas) no aviso da barra
		window.addEventListener('pad-notes', function (e) {
			e.preventDefault();
			toast('error', e.detail.notes.join('\n'));
		});

		document.addEventListener('pad-theme', function (e) {
			applyLogo(e.detail);
		});
		if (window.PAD_THEME) applyLogo(PAD_THEME.current());
		paintSeason();
		setInterval(paintSeason, 60000); // a virada do dia (25 → 26, 31 → 1º)

		// ← → andam pela barra (logo, link e ferramentas)
		var barNav = PAD_KEYS.listNav({
			root: $('bar'),
			// sem as da gaveta fechada: o foco não entra nelas, e a seta parava ali
			items: function () {
				return Array.prototype.filter.call($('bar').querySelectorAll('.bar-logo, .bar-icon, .bar-btn'), function (node) {
					return getComputedStyle(node).visibility !== 'hidden';
				});
			},
			horizontal: true
		});

		document.addEventListener('keydown', function (e) {
			var delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];

			if (!delta || !clicked || document.activeElement !== document.body) return;
			if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
			if (barNav.move(clicked, delta)) e.preventDefault();
		});

		var links = PAD_UTIL.vigiar(loadLinks, 4000); // a lista é da equipe: acompanha quem editar
		// a barra é montada na ordem da configuração; sem ela (rede fora), na ordem padrão
		links().then(function () {
			if (!toolsLayout) buildTools(DEFAULT_ITEMS, []);
		});
		var project = PAD_UTIL.vigiar(watchProject, 2000); // o projeto aberto (a bolinha de Projetos): abrir, salvar, criar pela atração

		project();
		// as bolinhas ficam presas ao ícone (css); ao virar a barra, o lado redondo das gavetas é medido de novo
		window.addEventListener('resize', roundDrawers);
		window.addEventListener('focus', function () {
			project();
		});
		document.documentElement.addEventListener('mouseenter', function () {
			project(true);
		});
		window.addEventListener('focus', function () {
			links();
		});
		var codigo = PAD_UTIL.vigiar(watchCode, 5 * 60000);

		codigo();
		document.documentElement.addEventListener('mouseenter', function () {
			codigo();
		});
		window.addEventListener('focus', syncFonts);
		watchColetar(true); // os arquivos fora da rede (a bolinha do coletar)
		window.addEventListener('focus', function () {
			watchColetar(false);
		});

		// o servidor (rede, ou rede fora) abre a aba REDE; o notebook (modo local ligado por você), DESTE COMPUTADOR
		$('net-status').addEventListener('click', function () {
			actions.config(netState === 'forced' ? 'deste-computador' : 'network');
		});

		$('logo').addEventListener('click', function () {
			PAD_BRIDGE.openUrl(DOCS_URL);
		});
		// o tour da turma de novo (js/tour.js); com Shift, o instalador (INSTALAR O PADEIRO.jsx, na pasta do padeiro na rede)
		$('logo').addEventListener('contextmenu', async function (e) {
			e.preventDefault();

			if (!e.shiftKey) return PAD_TOUR.start({});

			try {
				await call('runInstaller');
			} catch (err) {
				toast('error', err.message);
			}
		});
		// o tour achou (ou criou) a configuração: a barra relê os links e as ferramentas
		document.addEventListener('pad-tour-setup', function () {
			linksStamp = null;
			links();
		});

		try {
			var info = await call('ping');

			$('version').textContent = 'v' + info.version;

			// sem a configuração da equipe (nem a cópia deste computador): a primeira vez, pelo tour
			var setup = await call('setupStatus');

			if (setup.needed) PAD_TOUR.start({ setup: true, sigla: setup.sigla });

			if (!info.network) {
				toast('error', PAD_UTIL.semRede('PAD_012'), 9000);
			} else if (!setup.needed) {
				watchPromeiro();
			}
		} catch (err) {
			toast('error', err.message);
			window.addEventListener('focus', function () {
				location.reload();
			});

			return;
		}
	}

	init();
})();
