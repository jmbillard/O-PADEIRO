/*

---------------------------------------------------------------
> FONTES DO PROJETO — o estado de cada fonte e a troca
---------------------------------------------------------------

Uma linha por fonte usada no projeto: ✓ ok · ↑ enviando · ↓ falta instalar (está no banco) · ✕ sem arquivo.
Clicar numa linha abre a troca: a lista com busca (a mesma da atração) com as sugestões (a mesma família, a troca
que a equipe já usou), as do banco e as instaladas, só os nomes, e embaixo a prévia da fonte marcada. A que não
tem arquivo já abre assim, com a sugestão. Resolver instala as que faltam (e as escolhidas que estão só no
banco) e troca as escolhidas no projeto inteiro (um Ctrl+Z desfaz).

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var poll = PAD_BRIDGE.poll; // as consultas repetidas dos relógios (só leitura)
	var callComAvisos = PAD_BRIDGE.callComAvisos;
	var FB = window.PAD_FONTBANK;
	var ATR = window.PAD_ATTRACTIONS;
	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/docs/fontes.md';
	var SAMPLE = 'Pão Quentinho ÁÉÇÕ 0123';
	var LIST_MAX = 40; // instaladas mostradas de uma vez (continue digitando para achar outras)
	var STATES = {
		ok: ['✓', 'ok'],
		up: ['↑', 'enviando'],
		install: ['↓', 'instala do banco'],
		installProjeto: ['↓', 'instala da pasta do projeto'], // o mesmo estado (install), com o arquivo da pasta de arquivos do projeto
		nofile: ['✕', 'sem arquivo']
	};
	var FONT_SVG = '<svg class="field-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h12M12 5v14M9.5 19h5" /></svg>';
	var ROW_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h12M12 5v14M9.5 19h5" /></svg>';
	var FILE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>';
	var BANK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M5 19.5h14" /></svg>';

	var state = { info: null, infoAt: 0, fonts: [], open: {}, choices: {}, installed: null, bank: [], swaps: {}, busy: false, key: '', uploading: false, leituraFalhou: false, lido: false, erroDaLeitura: '', turn: 0, shown: 0 }; // turn: a última leitura pedida; shown: a que está na tela

	function $(id) {
		return document.getElementById(id);
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);

		if (className) node.className = className;
		if (text != null) node.textContent = text;

		return node;
	}

	var status = PAD_UTIL.statusLine('fw-status', { title: true }); // a linha corta com reticências na janela mínima: o texto inteiro vai na dica

	function norm(text) {
		return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
	}

	/* ---------------------------------------------------------------
	   as fontes: do projeto, as instaladas (guardadas neste computador) e as do banco
	   --------------------------------------------------------------- */

	var FULL_MS = 60000; // a leitura inteira das fontes do projeto, mesmo sem edição nele
	var INSTALLED_KEY = 'pad.fonts.installed';

	async function loadInstalled() {
		var cached = null;

		try {
			cached = JSON.parse(localStorage.getItem(INSTALLED_KEY) || 'null');
		} catch (err) { }

		state.installed = cached ? cached.fonts : [];

		// o After Effects só manda a lista quando o total muda (com muitas fontes, ela demora)
		try {
			var res = await call('fontsInstalled', { count: cached ? cached.count : -1 });

			if (!res.same) {
				state.installed = res.fonts;
				try {
					localStorage.setItem(INSTALLED_KEY, JSON.stringify(res));
				} catch (err) { }
			}
		} catch (err) { }
	}

	// inteira: lê as fontes do projeto de novo mesmo sem edição nele (ao abrir, no foco, depois de resolver e a cada minuto: a
	// fonte instalada por fora não conta como edição). o relógio pergunta com a chave da última leitura, e o host só responde
	// que nada mudou; o banco e a pasta do projeto são conferidos sempre, pelo Node
	async function load(inteira, afterUpload) {
		var turn = ++state.turn;

		try {
			var full = inteira !== false || !state.info || !state.info.chave || Date.now() - state.infoAt > FULL_MS;
			var info = await poll('fontsProject', full ? {} : { chave: state.info.chave }, inteira !== false); // da pessoa: abrir, foco, resolver

			if (turn < state.shown) return; // a resposta atrasada de uma leitura anterior à que está na tela
			if (info.igual) info = state.info;
			else {
				state.shown = turn;
				if (full) state.infoAt = Date.now();
			}
			state.info = info;

			if (!info.supported) {
				state.fonts = [];
				state.lido = true; // a leitura veio: o topo não fica em "lendo o projeto…" (o aviso abaixo fica)
				render();
				return;
			}

			var checked = FB.available() ? await FB.check(info) : { fonts: info.fonts }; // no navegador de teste, o estado vem pronto

			if (turn < state.shown) return;

			state.fonts = checked.fonts;
			state.lido = true; // só agora o vazio vale: a conferência do banco (lenta ou com erro) não mostra "0 fontes"
			state.leituraFalhou = false;
			if (state.erroDaLeitura && $('fw-status').textContent === state.erroDaLeitura) status(''); // a leitura voltou: o erro dela sai do rodapé
			state.erroDaLeitura = '';
			preselect();

			if (FB.available() && info.bank) {
				// as do banco e as trocas da equipe chegam depois: as sugestões são refeitas
				Promise.all([FB.bankFonts(info.bank), FB.readSwaps(info.bank)]).then(function (res) {
					var changed = JSON.stringify(res) !== JSON.stringify([state.bank, state.swaps]);

					state.bank = res[0];
					state.swaps = res[1];
					if (changed && !document.querySelector('.combo.is-open')) {
						state.key = '';
						render();
					}
				}).catch(function () { }); // não deu para ler: ficam as de antes
			}

			render();

			// o registro de uma fonte que não abriu (o erro diz o arquivo): as outras seguem. da que vai ser enviada, o envio diz
			var unread = state.fonts.filter(function (f) {
				return f.bankError && !(isUp(f) && info.uploadDesteComputador);
			})[0];

			if (checked.bankError) bankNotice(checked.bankError);
			else if (unread) bankNotice(unread.bankError);
			else if (state.notice && $('fw-status').textContent === state.notice && !state.fonts.some(isUp)) status('');
			if (!afterUpload) uploadPending(checked); // o que faltou vai na próxima conferência
		} catch (err) {
			if (turn < state.shown) return;
			status(err.message, 'error');
			state.erroDaLeitura = $('fw-status').textContent;
			if (!state.lido) {
				state.leituraFalhou = true; // sem nenhuma leitura, o vazio não afirma "0 fontes"
				render();
			}
		}
	}

	/* o andamento: a seta do estado anima enquanto o arquivo vai (para cima: copiando para o banco e a pasta do
	   projeto) ou vem (para baixo: instalando do banco) */
	function setMoving(names, dir) {
		[].concat(names).forEach(function (name) {
			Array.prototype.forEach.call(document.querySelectorAll('.fw-state'), function (dot) {
				if (dot.dataset.font !== name) return;

				dot.classList.toggle('is-moving', !!dir);
				dot.classList.toggle('is-down', dir === 'down');
				if (dir) dot.firstChild.textContent = dir === 'down' ? '↓' : '↑';
			});
		});
	}

	function isUp(f) {
		return f.state === 'up';
	}

	// o erro do banco: sai do rodapé quando a conferência passa (outro aviso no lugar dele fica)
	function bankNotice(text) {
		status(text, 'error');
		state.notice = $('fw-status').textContent;
	}

	// com a janela aberta, ela mesma envia (e mostra o andamento); a barra faz o mesmo com ela fechada
	async function uploadPending(checked) {
		var info = state.info;

		if (state.uploading || !FB.available() || !info.uploadDesteComputador) return;

		var pending = checked.fonts.filter(isUp);

		if (!pending.length) return;

		state.uploading = true;

		for (var i = 0; i < pending.length; i++) {
			setMoving(pending[i].name, 'up');
			try {
				await FB.upload(info, pending[i], checked);
			} catch (err) {
				bankNotice('#PAD_074 - não foi possível enviar ' + pending[i].name + ': ' + err.message);
			}
			setMoving(pending[i].name, null);
		}

		state.uploading = false;
		state.key = '';
		load(undefined, true);
	}

	// sem arquivo: a troca já abre, com a sugestão escolhida (dá para trocar ou apagar)
	function preselect() {
		state.fonts.forEach(function (f) {
			if (f.state !== 'nofile') return;
			if (state.open[f.name] == null) state.open[f.name] = true;
			if (state.choices[f.name] === undefined && state.installed && state.installed.length) {
				var sg = suggestions(f)[0];

				state.choices[f.name] = sg ? { name: sg.font.name, file: isInstalled(sg.font.name) ? '' : sg.font.file || '' } : null;
			}
		});
	}

	/* ---------------------------------------------------------------
	   as linhas
	   --------------------------------------------------------------- */

	function render() {
		var list = $('fw-list');
		var info = state.info || {};
		var key = state.fonts.map(function (f) {
			return f.name + ':' + f.state;
		}).join('|') + '|' + Object.keys(state.open).filter(function (k) {
			return state.open[k];
		}).join(',') + '|' + JSON.stringify(state.choices);

		var layers = state.fonts.reduce(function (n, f) {
			return n + (f.layers || 0);
		}, 0);

		$('fw-file').innerHTML = FILE_SVG;
		$('fw-file').appendChild(el('span', null, state.lido ? (info.project || 'projeto sem nome') + ' · ' + state.fonts.length + (state.fonts.length === 1 ? ' fonte' : ' fontes') + (layers ? ' em ' + layers + (layers === 1 ? ' layer' : ' layers') : '') : state.leituraFalhou ? 'projeto sem leitura' : 'lendo o projeto…'));
		$('fw-empty').hidden = !!state.fonts.length;
		if (!state.fonts.length) $('fw-empty').textContent = state.info && !state.info.supported ? 'o banco de fontes precisa do After Effects 2024 ou mais novo.' : (state.lido ? 'o projeto não usa nenhuma fonte.' : state.leituraFalhou ? 'não deu para ler as fontes · tenta de novo em 5\u00a0s' : 'lendo as fontes do projeto…'); // o texto só muda com a lista mesmo vazia
		updateGo();

		// a lista só é refeita quando algo muda (a busca aberta não perde o que está sendo digitado)
		if (key === state.key) return;

		state.key = key;
		list.textContent = '';
		state.fonts.forEach(function (font) {
			list.appendChild(row(font));
		});
	}

	// a linha da fonte: o selo, o nome e os layers, a amostra escrita na própria fonte e o estado (só o ícone,
	// o texto no balão); clicar abre a troca embaixo
	function layersText(n) {
		return n ? n + (n === 1 ? ' layer' : ' layers') : '';
	}

	function row(font) {
		var box = el('div', 'fw-row');
		var head = el('button', 'fw-head');
		var st = (font.state === 'install' && font.installFrom === 'projeto' ? STATES.installProjeto : STATES[font.state]) || STATES.ok;
		var text = el('span', 'fw-text');
		var title = el('span', 'fw-name');
		var sample = el('span', 'fw-sample', SAMPLE);
		var dot = el('span', 'fw-state is-' + font.state);

		dot.appendChild(el('i', null, st[0]));
		dot.dataset.font = font.name;

		function line() {
			var choice = state.choices[font.name];

			title.textContent = '';
			title.appendChild(el('b', null, font.name));
			if (font.layers) title.appendChild(document.createTextNode(' · ' + layersText(font.layers)));
			if (choice && !state.open[font.name]) title.appendChild(el('em', 'fw-to', ' → ' + choice.name));
		}

		head.type = 'button';
		head.title = (font.family ? font.family + ' ' + font.style + '\n' : '') + st[1] + (font.location ? '\n' + font.location : '');
		head.appendChild(el('span', 'fw-badge' + (font.missing ? ' is-missing' : ''), font.missing ? '?' : 'Tt'));
		text.appendChild(title);
		text.appendChild(sample);
		head.appendChild(text);
		dot.title = st[1];
		head.appendChild(dot);
		line();
		// a que falta e tem arquivo (na pasta do projeto ou no banco): a prévia pelo arquivo, antes de instalar
		showPreview(sample, font.missing ? (font.installFile ? { name: font.name, file: font.installFile } : null) : { name: font.name, file: font.location }, true);
		head.addEventListener('click', function () {
			state.open[font.name] = !state.open[font.name];
			swap.hidden = !state.open[font.name];
			line();
			if (!swap.hidden) swap.querySelector('input').focus();
		});
		box.appendChild(head);

		var swap = swapBox(font);

		swap.hidden = !state.open[font.name];
		box.appendChild(swap);

		return box;
	}

	/* ---------------------------------------------------------------
	   a troca: a lista com busca (só os nomes) e a prévia da marcada
	   --------------------------------------------------------------- */

	// o peso pelo nome do estilo (Black, Bold…), para pôr a mais parecida primeiro
	var WEIGHTS = [['thin', 100], ['hairline', 100], ['extralight', 200], ['ultralight', 200], ['light', 300], ['book', 400], ['regular', 400], ['roman', 400], ['normal', 400], ['medium', 500], ['semibold', 600], ['demibold', 600], ['extrabold', 800], ['ultrabold', 800], ['bold', 700], ['heavy', 900], ['black', 900], ['ultra', 950]];

	function weightOf(style) {
		var s = norm(style);

		for (var i = 0; i < WEIGHTS.length; i++) if (s.indexOf(WEIGHTS[i][0]) >= 0) return WEIGHTS[i][1];

		return 400;
	}

	// as sugestões: a troca que a equipe já usou e a mesma família em outro estilo (o peso mais perto primeiro)
	function suggestions(font) {
		var out = [];
		var seen = {};
		var all = state.installed.concat(state.bank);
		var fam = norm(font.family || font.name.split('-')[0]);

		function add(name, why) {
			if (!name || seen[name] || name === font.name) return;

			var hit = all.filter(function (f) {
				return f.name === name;
			})[0];

			if (!hit) return;

			seen[name] = true;
			out.push({ font: hit, why: why });
		}

		add(state.swaps[font.name], 'a equipe usou');

		var w = weightOf(font.style || font.name.split('-').slice(1).join(' '));
		var italic = /italic|oblique/i.test(font.style || font.name);

		all.filter(function (f) {
			return fam && (norm(f.family) === fam || norm(f.name.split('-')[0]) === fam);
		}).sort(function (a, b) {
			var ia = /italic|oblique/i.test(a.style) !== italic ? 1000 : 0;
			var ib = /italic|oblique/i.test(b.style) !== italic ? 1000 : 0;

			return ia + Math.abs(weightOf(a.style) - w) - (ib + Math.abs(weightOf(b.style) - w));
		}).forEach(function (f) {
			add(f.name, 'mesma família');
		});

		return out.slice(0, 4);
	}

	function isInstalled(name) {
		return state.installed.some(function (f) {
			return f.name === name;
		});
	}

	function swapBox(font) {
		var wrap = el('div', 'fw-swap');
		var combo = el('div', 'combo');
		var field = el('div', 'has-field-icon combo-field');
		var input = el('input', 'cfg-input');
		var panel = el('div', 'combo-panel fw-panel');
		var items = el('div', 'fw-items');

		// a roda com o mouse parado sobre a lista: depois da rolagem, a linha que ficou embaixo do mouse é a marcada (nunca duas realçadas)
		items.addEventListener('wheel', function (e) {
			var x = e.clientX;
			var y = e.clientY;

			setTimeout(function () {
				var under = document.elementFromPoint(x, y);

				rows.forEach(function (r) {
					if (under && r.node.contains(under) && marked !== r.f) {
						mark(r.f);
						realcar(r.f);
					}
				});
			}, 60);
		}, { passive: true });
		var preview = el('p', 'fw-preview');
		var marked = null;
		var rows = []; // as linhas da lista aberta, na ordem da tela: [{ f, node }] (as setas andam por elas)
		var sugg = suggestions(font);
		var choice = state.choices[font.name];

		input.type = 'text';
		input.spellcheck = false;
		input.autocomplete = 'off';
		input.placeholder = 'trocar por…';
		input.setAttribute('aria-label', 'trocar ' + font.name + ' por');
		input.value = choice ? choice.name : '';
		field.insertAdjacentHTML('afterbegin', FONT_SVG);
		field.appendChild(input);
		panel.hidden = true;
		combo.appendChild(field);
		combo.appendChild(panel);
		wrap.appendChild(el('span', 'fw-label', 'substituir por'));
		wrap.appendChild(combo);

		function mark(f) {
			marked = f;
			showPreview(preview, f);
		}

		// a marcada do teclado (as setas) ou do mouse (a prévia): só uma linha com o realce
		function realcar(f) {
			rows.forEach(function (r) {
				r.node.classList.toggle('is-hover', r.f === f);
			});
		}

		function pick(f) {
			var voltarFoco = PAD_UTIL.guardarFoco(); // a lista é refeita: o campo da fonte é outro, e o foco volta para ele

			state.choices[font.name] = { name: f.name, file: isInstalled(f.name) ? '' : f.file || '' };
			input.value = f.name;
			close();
			state.key = '';
			render();
			// escolheu: o foco volta ao campo com a lista fechada (o Enter seguinte não escolhe outra)
			state.semLista = true;
			voltarFoco();
			state.semLista = false;
		}

		function close() {
			panel.hidden = true;
			combo.classList.remove('is-open');
		}

		function fill() {
			var current = state.choices[font.name];
			var q = current && input.value === current.name ? '' : norm(input.value); // a escolhida no campo: a lista inteira
			var words = q ? [q] : [];
			var match = function (f) {
				return !words.length || norm(f.name).indexOf(q) >= 0 || norm(f.family + f.style).indexOf(q) >= 0;
			};
			var suggested = {};

			sugg.forEach(function (sg) {
				suggested[sg.font.name] = true;
			});

			var inBank = state.bank.filter(function (f) {
				return !isInstalled(f.name) && !suggested[f.name] && match(f);
			});
			var inst = state.installed.filter(function (f) {
				return !suggested[f.name] && match(f);
			});
			var first = null;

			rows = [];
			items.classList.remove('is-teclado');
			ATR.resize(panel, function () {
				panel.textContent = '';
				items.textContent = '';
				panel.appendChild(items);

				function item(f, meta, icon) {
					var on = choice && choice.name === f.name;
					var it = ATR.row(icon || ROW_SVG, f.name, meta, on, function () {
						pick(f);
					});

					// só o mouse que se mexe de verdade marca: a lista que rola por baixo dele (as setas) não rouba a marca do teclado
					it.addEventListener('mousemove', function (e) {
						if (!e.movementX && !e.movementY) return;

						items.classList.remove('is-teclado');
						if (marked !== f) mark(f);
						realcar(f);
					});
					rows.push({ f: f, node: it });
					if (!first) first = f;
					items.appendChild(it);
				}

				var sg = sugg.filter(function (s) {
					return match(s.font);
				});

				if (sg.length) {
					items.appendChild(ATR.group('sugestões'));
					sg.forEach(function (s) {
						item(s.font, s.why);
					});
				}

				if (inBank.length) {
					items.appendChild(ATR.group('no banco'));
					inBank.slice(0, 12).forEach(function (f) {
						item(f, 'instala ao trocar', BANK_SVG);
					});
				}

				items.appendChild(ATR.group(inst.length ? 'instaladas' : 'nenhuma fonte com esse nome'));
				inst.slice(0, LIST_MAX).forEach(function (f) {
					item(f, '');
				});
				if (inst.length > LIST_MAX) items.appendChild(ATR.group('+ ' + (inst.length - LIST_MAX) + ' · continue digitando'));
				panel.appendChild(preview);
			});

			mark(first);
			realcar(first);
			panel.hidden = false;
			combo.classList.add('is-open');
			setTimeout(function () {
				combo.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); // a lista aberta fica à vista (acima do rodapé)
			}, 240);
		}

		input.addEventListener('focus', function () {
			input.select(); // digitar troca o nome que está lá
			if (!state.semLista) fill();
		});
		// com o foco no campo e a lista fechada (acabou de escolher), o clique e a seta para baixo abrem
		input.addEventListener('mousedown', function () {
			if (document.activeElement === input && panel.hidden) fill();
		});
		input.addEventListener('input', function () {
			if (!input.value.trim() && state.choices[font.name]) {
				state.choices[font.name] = null; // apagou: sem troca
				updateGo();
			}
			fill();
		});
		// as setas andam pela lista aberta (a prévia acompanha); a fonte também pode ser marcada pelo mouse
		PAD_COMBO.keys(input, {
			isOpen: function () {
				return !panel.hidden;
			},
			count: function () {
				return rows.length;
			},
			current: function () {
				return rows.map(function (r) {
					return r.f;
				}).indexOf(marked);
			},
			mark: function (at) {
				mark(rows[at].f);
				realcar(rows[at].f);
				items.classList.add('is-teclado'); // o :hover do mouse parado não realça uma segunda linha
				rows[at].node.scrollIntoView({ block: 'nearest' });
			},
			enter: function (at, e) {
				if (!marked || panel.hidden || (e && e.repeat)) return; // só com a lista à vista
				e.preventDefault();
				pick(marked);
			},
			escape: close
		});
		// com o foco no campo e a lista fechada (acabou de escolher), a seta para baixo abre (depois do PAD_COMBO: com a lista aberta, ele anda)
		input.addEventListener('keydown', function (e) {
			if (e.key !== 'ArrowDown' || !panel.hidden) return;
			e.preventDefault();
			fill();
		});
		combo.addEventListener('focusout', function () {
			setTimeout(function () {
				if (!combo.contains(document.activeElement)) close();
			}, 120);
		});

		return wrap;
	}

	// a prévia: a fonte marcada escrita nela mesma (instalada: pelo nome; do banco: pelo arquivo)
	var faces = {};

	function showPreview(node, f, inRow) {
		var base = inRow ? 'fw-sample' : 'fw-preview';

		node.className = base;
		node.style.fontFamily = '';
		node.textContent = SAMPLE;

		if (!f) {
			if (inRow) {
				node.className = base + ' is-missing';
				node.textContent = 'prévia indisponível'; // a fonte não está neste computador
			} else {
				node.textContent = '';
			}
			return;
		}

		if (!window.FontFace) return;

		var id = 'pad-fw-' + norm(f.name);

		if (!faces[id]) {
			var sources = [];

			if (f.file && (inRow || !isInstalled(f.name))) sources.push('url("' + PAD_UTIL.fileUrl(f.file) + '")');
			sources.push('local("' + f.name.replace(/"/g, '') + '")');
			faces[id] = new FontFace(id, sources.join(', ')).load().then(function (face) {
				document.fonts.add(face);

				return true;
			}, function () {
				return false;
			});
		}

		faces[id].then(function (ok) {
			if (ok) {
				node.style.fontFamily = '"' + id + '", sans-serif';
			} else {
				node.className = base + ' is-missing';
				node.textContent = 'prévia indisponível';
			}
		});
	}

	/* ---------------------------------------------------------------
	   resolver: instala (do banco) e troca
	   --------------------------------------------------------------- */

	function plan() {
		var install = [];
		var swaps = [];

		state.fonts.forEach(function (f) {
			var c = state.choices[f.name];

			if (c) {
				swaps.push({ from: f.name, to: c.name });
				if (c.file) install.push(c.file);
			} else if (f.state === 'install' && f.installFile) {
				install.push(f.installFile); // da pasta de arquivos do projeto ou do banco
			}
		});

		return { install: install, swaps: swaps };
	}

	function updateGo() {
		var p = plan();
		var n = p.install.length + p.swaps.length;
		var missing = state.fonts.some(function (f) {
			return f.missing;
		});

		// faltando alguma, Resolver tenta também a pasta de fontes do projeto (mesmo sem nada do banco)
		$('fw-go').disabled = (!n && !missing) || state.busy;
		$('fw-go').textContent = n ? 'Resolver: ' + n : 'Resolver';
	}

	async function resolve() {
		var p = plan();

		if (state.busy) return;

		state.busy = true;
		updateGo();
		status('resolvendo…');

		try {
			var parts = [];
			// os avisos do host (a que não foi instalada, a que o Windows trocou) vão no resultado
			var install = async function (args) {
				var res = await callComAvisos('fontsInstall', args);

				parts = parts.concat(res.messages.map(function (note) {
					return /^#PAD/.test(note) ? PAD_UTIL.errorText(note) : note;
				}));

				return res.data;
			};

			// primeiro a pasta de fontes do projeto (poucas e perto); o banco só para o que ainda faltar
			var fromProject = state.fonts.some(function (f) {
				return f.missing;
			}) ? await install({ from: 'projectFolder' }).catch(function () {
				return { none: true, installed: 0, already: 0, unconfirmed: [] };
			}) : { none: true, installed: 0, already: 0, unconfirmed: [] };

			if (fromProject.installed || fromProject.already || fromProject.unconfirmed.length) {
				if (fromProject.installed) parts.push(fromProject.installed + (fromProject.installed === 1 ? ' fonte instalada da pasta do projeto' : ' fontes instaladas da pasta do projeto'));
				if (fromProject.already) parts.push('já instaladas: ' + fromProject.already);
				if (fromProject.unconfirmed.length) parts.push(PAD_UTIL.semConfirmacao(fromProject.unconfirmed));
				status('esperando o After Effects enxergar as fontes…');
				await PAD_UTIL.syncFonts(call, fromProject.installed || fromProject.unconfirmed.length ? 8 : 4); // só as já instaladas: não há o que esperar gravar

				var after = await call('fontsProject');
				var nowOk = {};

				after.fonts.forEach(function (f) {
					if (!f.missing) nowOk[f.name] = true;
				});
				// as que a pasta do projeto resolveu saem do que vem do banco
				p.install = p.install.filter(function (file) {
					return !state.fonts.some(function (f) {
						return f.installFile === file && nowOk[f.name];
					});
				});
			}

			if (p.install.length) {
				var going = state.fonts.filter(function (f) {
					var c = state.choices[f.name];

					return (c && c.file) || (!c && f.state === 'install');
				}).map(function (f) {
					return f.name;
				});

				setMoving(going, 'down');

				var inst = await install({ from: 'files', files: p.install });

				setMoving(going, null);

				var done = inst.installed + inst.already;

				if (done) parts.push(done + (done === 1 ? ' fonte instalada' : ' fontes instaladas'));
				if (inst.unconfirmed.length) parts.push(PAD_UTIL.semConfirmacao(inst.unconfirmed));
				if (inst.errors.length) parts.push('não foi possível instalar: ' + inst.errors.join(', '));
			}

			if (p.swaps.length) {
				// a fonte recém-instalada pode demorar um instante para o After Effects enxergar
				if (p.install.length) await PAD_UTIL.syncFonts(call, 8);

				var rep = await call('fontsReplace', { swaps: p.swaps });

				if (rep.done.length) parts.push(rep.done.length + (rep.done.length === 1 ? ' fonte trocada' : ' fontes trocadas') + ' · ' + PAD_UTIL.undoKey + ' desfaz');
				rep.failed.forEach(function (f) {
					parts.push(f.from + ': ' + f.reason);
				});
				if (FB.available() && state.info && state.info.bank && rep.done.length) await FB.rememberSwaps(state.info.bank, rep.done);
				rep.done.forEach(function (d) {
					delete state.choices[d.from];
					delete state.open[d.from];
				});
			}

			// o After Effects enxerga as instaladas e as camadas com a fonte substituída passam para elas (o texto redesenha)
			if (p.install.length && !p.swaps.length) {
				status('esperando o After Effects enxergar as fontes…');
				await PAD_UTIL.syncFonts(call, 15);
			}

			status(parts.join(' · '), '');
			state.key = '';
			await loadInstalled();
			await load();
		} catch (err) {
			status(err.message, 'error');
		}

		state.busy = false;
		updateGo();
	}

	/* ---------------------------------------------------------------
	   início
	   --------------------------------------------------------------- */

	function init() {
		PAD_KEYS.primary($('fw-go')); // Cmd/Ctrl+Enter faz o botão principal
		$('fw-go').addEventListener('click', resolve);

		// copiar todas as fontes do projeto para uma pasta qualquer (coletar as fontes)
		$('fw-copy').addEventListener('click', async function () {
			var path = PAD_BRIDGE.pickFolder('Pasta para copiar as fontes do projeto');

			if (!path) return;

			try {
				var res = await callComAvisos('copyFonts', { path: path });

				status(res.data && res.data.path ? 'fontes copiadas para ' + res.data.path : 'nenhuma fonte pôde ser copiada.', '');
			} catch (err) {
				status(err.message, 'error');
			}
		});

		var menu = $('app-menu');

		menu.addEventListener('click', async function (e) {
			var btn = e.target.closest('button[data-action]');

			if (!btn) return;

			menu.removeAttribute('open');

			var action = btn.dataset.action;

			try {
				if (action === 'docs') PAD_BRIDGE.openUrl(DOCS_URL);
				if (action === 'reload') location.reload();
				if (action === 'bank') {
					if (!state.info || !state.info.bank) throw new Error('#PAD_074 - nenhuma pasta de banco de fontes na configuração (aba FONTES).');
					await call('openFolder', { path: state.info.bank });
				}

			} catch (err) {
				status(err.message, 'error');
			}
		});

		var watch = PAD_UTIL.vigiar(function (force) {
			if (force === true || (!document.hidden && !document.querySelector('.combo.is-open'))) return load(force === true);
		}, 5000);

		window.addEventListener('focus', function () {
			watch(true);
		});

		render(); // antes da primeira leitura: "lendo…", não a janela em branco
		loadInstalled().then(function () {
			preselect();
			state.key = '';
			render();
		});
		watch(true);
	}

	init();
})();
