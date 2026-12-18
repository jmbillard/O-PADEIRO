/*

---------------------------------------------------------------
> a configuração: a barra (aba LAYOUT)
---------------------------------------------------------------

A ordem das ferramentas da barra (arrastar), mostrar / esconder e os separadores entre os grupos.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var miniButton = C.miniButton;
	var updateDirty = C.updateDirty;

	function barForSave(bar) {
		bar = bar || state.team.bar;

		return bar ? { items: bar.items.slice(), hidden: bar.hidden.slice().sort() } : null;
	}

	var DEFAULT_BAR = PAD_UTIL.barDefault;

	// o nome, o que os cliques fazem e o ícone, como na barra (o catálogo, PAD_UTIL.barTools; o desenho em js/icons.js):
	// os cliques separados por ' · ', com o apelido no que abre a janela; configExtra: a explicação a mais daqui
	var TOOL_INFO = {};

	PAD_UTIL.barTools.forEach(function (t) {
		var clicks = PAD_UTIL.barToolClicks(t);
		var text = [clicks.l, clicks.r].filter(Boolean).map(function (c) {
			return (c[0] ? c[0] + ': ' : '') + c[1];
		}).concat(t.configExtra ? [t.configExtra] : []).join(' · ');

		TOOL_INFO[t.key] = [t.label, text, t.icon];
	});

	// as gavetas: o nome e o ícone (as de dentro: PAD_UTIL.barGroups)
	var GROUP_INFO = {};

	Object.keys(PAD_UTIL.barGroupInfo).forEach(function (key) {
		GROUP_INFO[key] = [PAD_UTIL.barGroupInfo[key].label, PAD_UTIL.barGroupInfo[key].icon];
	});

	// o da equipe (rede)
	function setBar(b) {
		state.team.bar = PAD_UTIL.barLayout(b || {}); // o formato de antes vira o de agora
		C.activatePrefs();
	}

	function isHidden(key) {
		return state.bar.hidden.indexOf(key) >= 0;
	}

	function setHidden(key, hide) {
		state.bar.hidden = state.bar.hidden.filter(function (k) {
			return k !== key;
		});
		if (hide) state.bar.hidden.push(key);
	}

	function svgTool(key) {
		return PAD_ICONS.svg(key === 'links' ? 'link' : (TOOL_INFO[key] || [key, '', ''])[2]);
	}

	// a barra em blocos, na ordem: { divider } | { tool } | { group, members (na ordem de dentro) }
	function barEntries() {
		var out = [];
		var seen = {};

		state.bar.items.forEach(function (k) {
			if (k === 'divider') return out.push({ divider: true });

			var g = PAD_UTIL.barGroupOf(k);

			if (!g) return out.push({ tool: k });
			if (seen[g]) return;
			seen[g] = true;
			out.push({
				group: g,
				members: state.bar.items.filter(function (m) {
					return PAD_UTIL.barGroupOf(m) === g;
				})
			});
		});

		return out;
	}

	// um bloco aparece na barra (à esquerda)? o separador sempre; a ferramenta e a gaveta, se não estão escondidas
	function entryShown(e) {
		if (e.divider) return true;
		if (e.tool) return !isHidden(e.tool);

		return !isHidden('gaveta:' + e.group);
	}

	// os blocos de volta na lista plana (as de uma gaveta juntas)
	function setEntries(entries) {
		var items = [];

		entries.forEach(function (e) {
			if (e.divider) items.push('divider');
			else if (e.tool) items.push(e.tool);
			else items = items.concat(e.members);
		});
		state.bar.items = PAD_UTIL.barLayout({ items: items, hidden: [] }).items;
	}

	function changed() {
		renderTools();
		updateDirty();
	}

	// as abas das ferramentas seguem a ordem da barra (a do layout em uso: muda junto ao arrastar)
	var BAR_TABS = { preencher: 'prods', fontes: 'fonts', projeto: 'tipos-de-projeto', coletar: 'coletar', renomear: 'rename', organizar: 'organize', buscar: 'search' };

	function orderToolTabs() {
		var nav = $('tabs');
		var seps = nav.querySelectorAll('.tab-sep');
		var end = seps[1];

		if (!end || !state.bar) return;

		var keys = state.bar.items.concat(DEFAULT_BAR).filter(function (k, i, all) {
			return BAR_TABS[k] && all.indexOf(k) === i;
		});

		keys.forEach(function (k) {
			var tab = nav.querySelector('.tab[data-tab="' + BAR_TABS[k] + '"]');

			if (tab) nav.insertBefore(tab, end);
		});
	}

	function renderTools() {
		orderToolTabs();
		var list = $('tool-list');

		if (!list || !state.bar) return;

		var disabled = !state.available;
		var cards = $('tool-cards');
		var entries = barEntries();

		list.textContent = '';
		cards.textContent = '';
		$('btn-new-divider').disabled = disabled;

		function removeButton(title, onClick) {
			var btn = miniButton('remove', title, onClick);

			btn.disabled = disabled;

			return btn;
		}

		function toolRow(key, cls, title, onHide) {
			var row = el('div', 'bar-row' + (cls ? ' ' + cls : ''));

			row.appendChild(PAD_SORT.handle());
			row.appendChild(svgTool(key));
			row.appendChild(el('span', 'bar-row-label', TOOL_INFO[key][0]));
			row.appendChild(removeButton(title, onHide));

			return row;
		}

		// os links, no começo (não se arrastam; o × tira)
		if (!isHidden('links')) {
			var links = el('div', 'bar-row is-links');

			links.appendChild(svgTool('links'));
			links.appendChild(el('span', 'bar-row-label', 'links'));
			links.appendChild(removeButton('tirar os links da barra', function () {
				setHidden('links', true);
				changed();
			}));
			list.appendChild(links);
			list.appendChild(el('div', 'bar-row-rule'));
		}

		entries.forEach(function (e, at) {
			if (!entryShown(e)) return;

			var row;

			if (e.divider) {
				row = el('div', 'bar-row bar-top is-divider');
				row.appendChild(PAD_SORT.handle());
				row.appendChild(el('span', 'bar-row-line'));
				row.appendChild(removeButton('tirar o separador', function () {
					entries.splice(at, 1);
					setEntries(entries);
					changed();
				}));
			} else if (e.tool) {
				row = toolRow(e.tool, 'bar-top', 'tirar ' + TOOL_INFO[e.tool][0] + ' da barra', function () {
					setHidden(e.tool, true);
					changed();
				});
			} else {
				// a gaveta: um bloco que anda inteiro; dentro, as ferramentas mudam de ordem (só dentro dela)
				var info = GROUP_INFO[e.group];
				var shown = e.members.filter(function (m) {
					return !isHidden(m);
				});
				var head = el('div', 'bar-row bar-drawer-head');
				var label = el('span', 'bar-row-label', info[0]);
				var inner = el('div', 'bar-drawer-list');

				row = el('div', 'bar-top bar-drawer-cfg');
				head.appendChild(PAD_SORT.handle());
				head.appendChild(PAD_ICONS.svg(info[1]));
				label.appendChild(el('span', 'bar-drawer-count', shown.length === e.members.length ? String(shown.length) : shown.length + ' de ' + e.members.length));
				head.appendChild(label);
				head.appendChild(removeButton('esconder ' + info[0] + ' (a gaveta inteira)', function () {
					setHidden('gaveta:' + e.group, true);
					changed();
				}));
				row.appendChild(head);

				shown.forEach(function (m) {
					inner.appendChild(toolRow(m, 'is-member', 'esconder ' + TOOL_INFO[m][0] + ' (sai da gaveta ' + info[0] + ')', function () {
						setHidden(m, true);
						changed();
					}));
				});
				row.appendChild(inner);

				// a ordem de dentro: as à mostra na ordem nova, as escondidas no fim da gaveta
				PAD_SORT.enable(inner, '.bar-row', function (from, to) {
					var moved = shown.splice(from, 1)[0];

					shown.splice(to, 0, moved);
					e.members = shown.concat(e.members.filter(isHidden));
					setEntries(entries);
					changed();
				});
			}

			row.setAttribute('data-entry', at);
			list.appendChild(row);
		});

		// fora da barra (direita): o que foi escondido; o + põe de volta no mesmo lugar (a ferramenta de uma gaveta, no
		// fim dela; a gaveta e a ferramenta solta, no fim da barra)
		var out = [];

		if (isHidden('links')) out.push({ key: 'links', name: 'Links', text: 'os links da equipe e os seus, no começo da barra', icon: 'link' });
		entries.forEach(function (e) {
			if (e.tool && isHidden(e.tool)) out.push({ key: e.tool, name: TOOL_INFO[e.tool][0], text: TOOL_INFO[e.tool][1], icon: TOOL_INFO[e.tool][2] });
			if (!e.group) return;

			var info = GROUP_INFO[e.group];

			if (isHidden('gaveta:' + e.group)) {
				out.push({ key: 'gaveta:' + e.group, name: info[0], text: e.members.map(function (m) {
					return TOOL_INFO[m][0];
				}).join(' · '), icon: info[1] });
				return;
			}
			e.members.filter(isHidden).forEach(function (m) {
				out.push({ key: m, from: info[0], group: e, name: TOOL_INFO[m][0], text: TOOL_INFO[m][1], icon: TOOL_INFO[m][2] });
			});
		});

		out.forEach(function (o) {
			var card = el('div', 'org-type tool-card');
			var text = el('span', 'org-type-text');
			var add = miniButton('add', '', function () { });

			card.appendChild(PAD_ICONS.svg(o.icon));
			if (o.from) text.appendChild(el('span', 'tool-card-from', o.from));
			text.appendChild(el('strong', null, o.name));
			text.appendChild(el('span', null, o.text));
			card.appendChild(text);
			add.classList.add('tool-add');
			add.title = o.from ? 'pôr ' + o.name + ' de volta em ' + o.from + ' (no fim)' : 'pôr ' + o.name + ' de volta na barra' + (o.key === 'links' ? '' : ' (no fim)');
			add.setAttribute('aria-label', add.title);
			add.disabled = disabled;
			add.addEventListener('click', function () {
				setHidden(o.key, false);

				if (o.group) {
					// no fim da gaveta
					o.group.members = o.group.members.filter(function (m) {
						return m !== o.key;
					}).concat([o.key]);
					setEntries(entries);
				} else if (o.key !== 'links') {
					// no fim da barra
					var back = entries.filter(function (e) {
						return (e.tool || (e.group && 'gaveta:' + e.group)) === o.key;
					})[0];

					setEntries(entries.filter(function (e) {
						return e !== back;
					}).concat([back]));
				}
				changed();
			});
			card.appendChild(add);
			cards.appendChild(card);
		});

		if (!out.length) cards.appendChild(el('p', 'tool-cards-empty', 'todas as ferramentas estão na barra.'));
	}

	function bindTools() {
		// um separador novo entra no fim; arraste para o lugar
		$('btn-new-divider').addEventListener('click', function () {
			state.bar.items.push('divider');
			changed();
			$('tool-list').lastChild.scrollIntoView({ block: 'nearest' });
		});

		// a ordem da barra: os blocos à mostra (gavetas, ferramentas soltas, separadores); os escondidos vão para o fim
		PAD_SORT.enable($('tool-list'), '.bar-top', function (from, to) {
			var entries = barEntries();
			var shown = entries.filter(entryShown);
			var moved = shown.splice(from, 1)[0];

			shown.splice(to, 0, moved);
			setEntries(shown.concat(entries.filter(function (e) {
				return !entryShown(e);
			})));
			changed();
		});
	}

	Object.assign(C, {
		barForSave: barForSave,
		DEFAULT_BAR: DEFAULT_BAR,
		renderTools: renderTools
	});
	C.registrarAba({
		secoes: { bar: { set: setBar, forSave: function () { return barForSave(); } } },
		bind: bindTools
	});
})();
