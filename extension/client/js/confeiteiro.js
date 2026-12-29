/*

---------------------------------------------------------------
> O CONFEITEIRO — criar template
---------------------------------------------------------------

A comp ativa vira a comp principal, os layers
selecionados viram os layers editáveis e, ao salvar, o projeto vai para a pasta escolhida junto de
'<nome>_config.json', '<nome>_preview.png' e da pasta FONTS.

*/

(function () {
	'use strict';

	var call = PAD_BRIDGE.call;
	var callComAvisos = PAD_BRIDGE.callComAvisos;

	var DOCS_URL = 'https://github.com/jmbillard/O-PADEIRO/blob/main/docs/criador.md';
	var DEFAULT_CONFIG_NAME = 'NOME DA CONFIGURAÇÃO';
	// dicas padrão (as do padeiro antigo, defaultTemplateConfigObj.tip no host)
	var DEFAULT_TIP = 'digite o texto em 1 ou 2 linhas.\nuse 1 linha vazia para criar mais de 1 versão.';
	var RENAME_SEPARATOR = ' - '; // mesmo separador do nome final das comps (host)

	var METHODS = [
		['textContent', 'conteúdo do texto'],
		['layerName', 'nome do layer']
	];

	var state = {
		comp: null, // { id, name, time }
		layers: [], // { id, index, name, isText, method, missing }
		outputs: [''],
		fx: null, // as variações de layout: { layerId, layerIndex, layerName, fxName, optionIndex, count, kind ('menu' | 'checkbox'), options: [sufixo] }
		atr: null, // a atração do template: { name, path, out, display, isNew }
		autoOut: '', // a pasta de output que veio da atração (troca junto com ela)
		emptyConfirm: null,
		saving: false,
		busy: false
	};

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

	function svg(paths) {
		var node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');

		node.setAttribute('viewBox', '0 0 24 24');

		paths.forEach(function (d) {
			var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

			path.setAttribute('d', d);
			node.appendChild(path);
		});

		return node;
	}

	var ICONS = {
		remove: ['M6 6l12 12M18 6 6 18'],
		folder: ['M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2.5h8a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17z']
	};

	function miniButton(icon, title, onClick) {
		var btn = el('button', 'mini-button');

		btn.type = 'button';
		btn.title = title;
		btn.setAttribute('aria-label', title);
		btn.appendChild(svg(ICONS[icon]));
		btn.addEventListener('click', onClick);

		return btn;
	}

	function toast(kind, text) {
		PAD_UTIL.toast($('toast'), 'toast', kind, text);
	}

	function normalizeBreaks(str) {
		return String(str).replace(/\r\n|\r/g, '\n');
	}

	// a limpeza do nome da comp: a mesma que o host grava (regras/config-do-template.js)
	var cleanName = PAD_CONFIG_DO_TEMPLATE.limparNome;

	// Tempo de referência em frames inteiros (o After Effects guarda em segundos).
	function formatFrame(seconds, fps) {
		return 'frame ' + Math.round(Math.max(0, seconds || 0) * (fps || 30));
	}

	/* =========================================================
	   Formulário (regras do script: separador, caixa, nome final)
	   ========================================================= */

	// '\n' digitado vira quebra de linha; sem separador ou com menos de 2 layers, o texto inteiro
	// vai para um único layer ('---', como o script grava).
	function getSeparator() {
		var sep = $('f-separator').value;

		if (sep === '' || state.layers.length < 2) return '---';

		return sep.replace(/\\n|\\r/g, '\n');
	}

	function applyTextCase(str) {
		return PAD_CONFIG_DO_TEMPLATE.aplicarCaixa(str, $('f-case').value);
	}

	function firstExampleBlock() {
		return PAD_CONFIG_DO_TEMPLATE.blocos(normalizeBreaks($('f-example').value))[0] || '';
	}

	// Informações do exemplo, uma por layer (a mesma divisão do teste e do preenchimento).
	function exampleInputs() {
		return PAD_CONFIG_DO_TEMPLATE.campos(applyTextCase(firstExampleBlock()), getSeparator());
	}

	// o nome final da comp com o exemplo (sem o sufixo das variações)
	function finalName() {
		var info = exampleInputs().join(' ').replace(/[\s-]+/g, ' ').trim();
		var prefix = $('f-prefix').value.trim();

		return cleanName(((prefix ? prefix + RENAME_SEPARATOR : '') + info).toUpperCase());
	}

	function updateNamePreview() {
		var box = $('name-preview');

		box.textContent = '';
		box.appendChild(el('span', 'cfg-preview-label', 'nome final'));
		box.appendChild(el('strong', null, finalName()));
		updateFxNames();
	}

	function updateSeparatorState() {
		var many = state.layers.length > 1;

		$('f-separator').disabled = !many;
		// a explicação do separador fica no balão do campo
		$('sep-field').title = many
			? 'use \\n para um campo por linha (cada um vai para um layer).'
			: 'com 1 layer só, o texto inteiro vai para ele (o separador fica desligado).';
	}

	/* =========================================================
	   Layers editáveis
	   ========================================================= */

	function renderLayers() {
		var list = $('layers');

		list.textContent = '';
		PAD_SORT.enable(list, '.cfg-row', function (from, to) {
			state.layers.splice(to, 0, state.layers.splice(from, 1)[0]);
			renderLayers();
		});

		if (!state.layers.length) {
			list.appendChild(el('p', 'cfg-empty', 'selecione os layers na comp principal e clique em “+ layers”.'));
		}

		updateChecklist();

		state.layers.forEach(function (layer, i) {
			var row = el('div', 'cfg-row' + (layer.missing ? ' is-missing' : ''));
			var name = el('button', 'confeiteiro-layer-name', '#' + layer.index + '  ' + layer.name);
			var selWrap = el('span', 'select select-large');
			var select = el('select');
			var options = layer.isText ? METHODS : [METHODS[1]]; // 'conteúdo' só para layers de texto

			name.type = 'button';
			name.title = layer.missing ? 'o layer não existe mais na comp' : 'clique para selecionar / desselecionar o layer na comp';
			name.addEventListener('click', function () {
				call('confeiteiroToggleLayer', { compId: state.comp.id, layerId: layer.id }).catch(function (err) {
					toast('error', err.message);
				});
			});

			options.forEach(function (o) {
				var option = el('option', null, o[1]);

				option.value = o[0];
				select.appendChild(option);
			});

			select.value = layer.method;
			selWrap.appendChild(select);
			select.addEventListener('change', function () {
				layer.method = select.value;
			});

			// puxador à esquerda (arrastar muda a ordem) e a lixeira no fim da linha, fora do campo
			var remove = PAD_UTIL.trashButton('remover layer', function () {
				PAD_UTIL.removeRow(row, function () {
					state.layers.splice(i, 1);
					renderLayers();
				});
			});

			row.appendChild(PAD_SORT.handle());
			row.appendChild(el('span', 'cfg-row-label', 'campo ' + (i + 1)));
			row.appendChild(name);
			row.appendChild(selWrap);
			row.appendChild(remove);
			list.appendChild(row);

			PAD_DROPDOWN.enhance(select, 'layerMethod');
		});

		updateSeparatorState();
		updateNamePreview();
	}

	function addLayerInfos(infos) {
		var added = 0;

		infos.forEach(function (info) {
			if (state.layers.some(function (l) { return l.id === info.id; })) return;

			state.layers.push({ id: info.id, index: info.index, name: info.name, isText: info.isText, text: info.text || '', method: info.isText ? 'textContent' : 'layerName', missing: false });
			added++;
		});

		renderLayers();

		return added;
	}

	async function addSelectedLayers() {
		if (!state.comp) return toast('error', '#PAD_025 - capture o preview com a comp principal aberta primeiro.');

		try {
			var res = await call('confeiteiroSelection', { compId: state.comp.id });

			if (!addLayerInfos(res.selected)) toast(null, 'esses layers já estão na lista.');
		} catch (err) {
			toast('error', err.message);
		}
	}

	// Nomes e posições mudam na comp: atualiza a lista (e avisa dos layers apagados).
	async function refreshLayers() {
		if (!state.comp || !state.layers.length) return;

		try {
			var res = await call('confeiteiroLayers', { compId: state.comp.id, layerIds: state.layers.map(function (l) { return l.id; }) });

			res.layers.forEach(function (info, i) {
				var layer = state.layers[i];

				layer.missing = !info;

				if (info) {
					layer.index = info.index;
					layer.name = info.name;
					layer.text = info.text || '';
				}
			});

			renderLayers();
		} catch (err) { }
	}

	// Exemplo montado com o que está nos layers agora: o texto (ou o nome, conforme o método) de cada um,
	// na ordem da lista, unidos pelo separador.
	async function exampleFromLayers() {
		if (!state.layers.length) return toast('error', '#PAD_026 - adicione os layers editáveis primeiro (“+ layers”).');

		await refreshLayers();

		var sep = getSeparator();
		var typed = $('f-separator').value.replace(/\\n|\\r/g, '\n'); // o que está no campo (o '---' de getSeparator também vale para vazio)
		var oneLine = sep.indexOf('\n') >= 0; // separador de linha: quebras dentro de um texto viram espaço
		var parts = state.layers
			.filter(function (layer) {
				return !layer.missing;
			})
			.map(function (layer) {
				var value = layer.method === 'textContent' ? normalizeBreaks(layer.text) : layer.name;

				return oneLine ? value.replace(/\s*\n+\s*/g, ' ').trim() : value;
			});
		// o separador preenchido (ex: ---, |): cada um na sua linha, entre os textos (o preenchimento tira as quebras em
		// volta). sem separador (ou um layer só): o texto vai inteiro, uma informação por linha
		var join = oneLine ? sep : typed.trim() && state.layers.length > 1 ? '\n' + typed.trim() + '\n' : '\n';
		var example = parts.join(join).replace(/\n(?:[^\S\n]*\n)+/g, '\n'); // a linha vazia, ou só com espaço, separaria versões

		$('f-example').value = example;
		$('f-example').dispatchEvent(new Event('input'));
		toast('success', 'exemplo montado com ' + parts.length + (parts.length === 1 ? ' layer.' : ' layers.'));
	}

	/* =========================================================
	   O que falta para salvar (checklist da barra)
	   ========================================================= */

	function checks() {
		var config = $('f-config').value.trim();
		var infos = firstExampleBlock().trim() === '' ? 0 : exampleInputs().length;
		var missing = state.layers.filter(function (l) {
			return l.missing;
		}).length;
		var outputs = state.outputs.filter(function (p) {
			return p.trim() !== '';
		}).length;
		var hasPreview = !!state.comp && $('preview-card').classList.contains('has-image');

		return [
			{ key: 'atracao', label: 'atração', ok: !!state.atr, target: 'atr-picker', tip: state.atr ? state.atr.name : 'escolha a atração (ou crie uma nova)' },
			{ key: 'name', label: 'o que é', ok: config !== '' && config !== DEFAULT_CONFIG_NAME, target: 'f-config', tip: 'o que é (ex: SERVIÇO, CONVIDADO, AESP)' },
			{ key: 'preview', label: 'preview', ok: hasPreview, target: 'preview-card', tip: hasPreview ? 'preview capturado' : 'capture o preview com a comp principal aberta' },
			{
				key: 'layers',
				label: 'layers',
				ok: state.layers.length > 0 && !missing,
				target: 'layers',
				tip: !state.layers.length ? 'nenhum layer editável' : missing ? plural(missing, 'layer não existe', 'layers não existem') + ' mais na comp' : plural(state.layers.length, 'layer editável', 'layers editáveis')
			},
			{
				key: 'example',
				label: 'exemplo',
				ok: infos > 0 && (state.layers.length < 2 || infos === state.layers.length),
				target: 'f-example',
				tip: infos === 0 ? 'exemplo vazio' : state.layers.length > 1 && infos !== state.layers.length ? 'o exemplo tem ' + plural(infos, 'campo', 'campos') + ' e a lista tem ' + plural(state.layers.length, 'layer', 'layers') : 'o exemplo bate com os layers'
			},
			state.fx ? { key: 'layout', label: 'layout', ok: !fxProblem(), target: 'fx-card', tip: fxProblem() || plural(state.fx.options.length, 'variação', 'variações') } : null,
			{ key: 'output', label: 'output', ok: outputs > 0, target: 'outputs', tip: outputs ? plural(outputs, 'pasta de output', 'pastas de output') : 'nenhuma pasta de output' }
		];
	}

	function plural(n, one, many) {
		return n + ' ' + (n === 1 ? one : many);
	}

	function updateChecklist() {
		var box = $('checklist');

		conferirTroca();
		if (!box) return;

		box.textContent = '';

		// o que faltava mudou (um item ficou pronto, ou deixou de estar): o aviso de erro de antes não vale mais
		var sig = checks().filter(Boolean).map(function (item) {
			return item.key + (item.ok ? 1 : 0);
		}).join();

		if (state.checkSig && sig !== state.checkSig && $('toast') && $('toast').classList.contains('is-error')) $('toast').hidden = true;
		state.checkSig = sig;

		checks().filter(Boolean).forEach(function (item) {
			var chip = el('button', 'check-chip' + (item.ok ? ' is-ok' : ''));

			chip.type = 'button';
			chip.title = (item.ok ? '✓ ' : 'falta: ') + item.tip;
			chip.appendChild(el('span', 'check-dot'));
			chip.appendChild(el('span', 'check-label', item.label));
			chip.addEventListener('click', function () {
				goTo(item.target);
			});
			box.appendChild(chip);
		});
	}

	// Leva até o campo (ou cartão) do item e dá um destaque rápido no cartão.
	function goTo(id) {
		var target = $(id);
		var card = target.closest('.cfg-card') || target;
		// o primeiro campo à vista dentro do próprio item (não o primeiro do cartão, que pode ser de outra seção ou
		// estar escondido); sem campo livre, o primeiro botão dele
		var firstVisible = function (root, selector) {
			return Array.prototype.filter.call(root.querySelectorAll(selector), function (node) {
				return node.getClientRects().length;
			})[0] || null;
		};
		var field = target.matches('input, textarea') ? target : firstVisible(target, 'input:not([disabled]):not([readonly]), textarea') || firstVisible(target, 'button:not([disabled])') || firstVisible(card, 'input:not([disabled]):not([readonly]), textarea');

		card.scrollIntoView({ block: 'center', behavior: 'smooth' });
		card.classList.remove('is-pulse');
		void card.offsetWidth;
		card.classList.add('is-pulse');

		if (field && id !== 'preview-card') field.focus({ preventScroll: true });
	}

	/* =========================================================
	   Preview / comp principal
	   ========================================================= */

	function showPreview(path) {
		var img = $('preview');
		var card = $('preview-card');

		card.classList.remove('has-image');
		img.hidden = true;
		updateChecklist();

		if (!path) return;

		img.onload = function () {
			img.hidden = false;
			card.classList.add('has-image');
			updateChecklist();
		};
		img.onerror = function () {
			img.hidden = true;
			updateChecklist();
		};
		var url = PAD_UTIL.fileUrl(path);

		// o arquivo é reescrito a cada captura: o parâmetro evita a imagem antiga em cache
		img.src = /^data:/.test(url) ? url : url + '?t=' + Date.now();
	}

	function showComp() {
		var time = $('comp-time');

		$('comp-name').textContent = state.comp ? state.comp.name : '—';
		time.lastChild.textContent = state.comp ? (state.comp.time || 0).toFixed(2) + ' s (' + formatFrame(state.comp.time, state.comp.fps) + ')' : '';
		time.hidden = !state.comp;
		time.title = state.comp ? 'tempo de referência, a ' + (Math.round((state.comp.fps || 30) * 100) / 100) + ' fps' : '';
	}

	// Prévia de cada fonte: o nome e um texto fixo desenhado com ela. A fonte vem do próprio arquivo
	// (location) ou, sem ele, das fontes instaladas pelo nome PostScript; se nada carregar, avisa.
	var FONT_SAMPLE = 'Pão Quentinho ÁÉÇÕ 0123 %&@#';

	// selo à esquerda de cada fonte: [texto, dica]
	var FONT_BADGES = {
		local: ['Tt', 'instalada neste computador'],
		adobe: ['CC', 'do Adobe Fonts (Creative Cloud): fácil de ativar em qualquer computador'],
		missing: ['?', 'não existe neste computador']
	};

	function fontLabel(font) {
		return [font.family, font.style].filter(Boolean).join(' ') || font.name || '';
	}

	function fontPreview(font, i) {
		var li = el('li', 'font-item');
		var label = el('span', 'font-name', fontLabel(font));
		var badge = el('span', 'font-badge is-' + (FONT_BADGES[font.source] ? font.source : 'local'));
		var kind = FONT_BADGES[font.source] || FONT_BADGES.local;

		badge.textContent = kind[0];
		badge.title = kind[1];
		li.appendChild(badge);
		var sample = el('span', 'font-sample', FONT_SAMPLE);
		var id = 'pad-font-' + i + '-' + Date.now();
		var sources = [];

		li.title = font.name + (font.location ? '\n' + font.location : '');
		li.appendChild(label);
		li.appendChild(sample);

		if (font.location) sources.push('url("' + PAD_UTIL.fileUrl(font.location) + '")');
		if (font.name) sources.push('local("' + font.name.replace(/"/g, '') + '")');

		if (!sources.length || !window.FontFace) {
			li.classList.add('is-missing');
			return li;
		}

		var face = new FontFace(id, sources.join(', '));

		face.load().then(
			function (loaded) {
				document.fonts.add(loaded);
				sample.style.fontFamily = '"' + id + '", sans-serif';
				li.classList.add('is-ready');
			},
			function () {
				li.classList.add('is-missing');
				sample.title = 'prévia indisponível: a fonte não está instalada neste computador';
			}
		);

		return li;
	}

	async function loadFonts() {
		try {
			var res = await call('confeiteiroFonts');
			var list = $('fonts-list');

			list.textContent = '';
			// em ordem alfabética, pelo nome mostrado (família e estilo)
			res.fonts.sort(function (a, b) {
				return fontLabel(a).localeCompare(fontLabel(b), 'pt-BR', { sensitivity: 'base' });
			});
			res.fonts.forEach(function (font, i) {
				list.appendChild(fontPreview(font, i));
			});
			$('fonts').hidden = res.fonts.length === 0;
		} catch (err) { }
	}

	async function capture(silent) {
		try {
			var res = await call('confeiteiroCapture');

			if (state.comp && state.comp.id !== res.compId && state.layers.length) {
				state.layers = [];
				renderLayers();
				toast(null, 'a comp principal mudou: a lista de layers foi limpa.');
			}

			state.comp = { id: res.compId, name: res.compName, time: res.time, fps: res.frameRate };
			showComp();
			showPreview(res.preview);
			esquecerTroca(); // outro preview: o que seria trocado mudou
			loadFonts();

			return res;
		} catch (err) {
			if (!silent) toast('error', err.message);

			throw err;
		}
	}

	/* =========================================================
	   Pastas
	   ========================================================= */

	async function pickPathInto(input, title) {
		var picked = PAD_BRIDGE.pickFolder(title, input.value);

		if (!picked) return false;

		try {
			input.value = (await call('canonicalPath', { path: picked })).path;
		} catch (err) {
			input.value = picked;
		}

		return true;
	}

	function renderOutputs() {
		var list = $('outputs');

		list.textContent = '';

		state.outputs.forEach(function (path, i) {
			var row = el('div', 'path-row'); // o campo com a pastinha e a lixeira fora dele
			var line = el('div', 'cfg-path one-btn');
			var input = el('input', 'cfg-input');
			var pick = miniButton('folder', 'escolher pasta', async function () {
				if (await pickPathInto(input, 'Selecione a pasta de output')) {
					state.outputs[i] = input.value;
					updateChecklist();
				}
			});
			var remove = PAD_UTIL.trashButton('remover output', function () {
				PAD_UTIL.removeRow(row, function () {
					state.outputs.splice(i, 1);
					renderOutputs();
					updateChecklist();
				});
			});

			input.type = 'text';
			input.value = path;
			input.placeholder = 'pasta de output';
			input.spellcheck = false;
			input.setAttribute('aria-label', 'pasta de output ' + (i + 1));
			input.addEventListener('input', function () {
				state.outputs[i] = input.value;
				updateChecklist();
			});

			remove.disabled = state.outputs.length === 1; // mantém ao menos uma pasta
			line.appendChild(input);
			line.appendChild(pick);
			row.appendChild(line);
			row.appendChild(remove);
			list.appendChild(row);
		});
	}

	/* =========================================================
	   Testar e salvar
	   ========================================================= */

	async function testNow() {
		if (!state.comp) return toast('error', '#PAD_025 - capture o preview com a comp principal aberta primeiro.');
		if (!state.layers.length) return toast('error', '#PAD_026 - adicione pelo menos um layer editável para testar.');

		var btn = $('btn-test');

		btn.disabled = true;
		btn.textContent = 'Testando…';
		$('toast').hidden = true; // o aviso de antes sai: o resultado deste teste vem no lugar

		try {
			var res = await call('confeiteiroTest', {
				compId: state.comp.id,
				layers: state.layers.map(function (l) {
					return { id: l.id, method: l.method };
				}),
				inputs: exampleInputs()
			});

			state.comp = { id: res.compId, name: res.compName, time: res.time, fps: res.frameRate };
			showComp();
			showPreview(res.preview);
			toast('success', 'teste feito: o preview mostra a comp preenchida com o exemplo. confira antes de salvar.');
		} catch (err) {
			toast('error', '#PAD_027 - ' + err.message.replace(/^#PAD_027 - /, ''));
		} finally {
			btn.disabled = false;
			btn.textContent = 'Testar agora';
		}
	}

	// "como criar um template": a lista abre e fecha deslizando (o <details> nativo só aparece e some)
	function animateDetails(details) {
		var summary = details.querySelector('summary');
		var body = details.querySelector('ol');
		var anim = null;

		summary.addEventListener('click', function (e) {
			e.preventDefault();

			if (!body.animate) return (details.open = !details.open);

			var opening = !details.open;
			var start = anim ? body.offsetHeight : opening ? 0 : body.offsetHeight;

			if (anim) anim.cancel();

			details.open = true;

			var end = opening ? body.scrollHeight : 0;

			anim = body.animate(
				[
					{ height: start + 'px', opacity: opening ? 0 : 1 },
					{ height: end + 'px', opacity: opening ? 1 : 0 }
				],
				{ duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }
			);
			anim.onfinish = function () {
				anim = null;
				details.open = opening;
			};
		});
	}

	/* =========================================================
	   Variações de layout (inputFx)
	   o efeito de menu da comp principal: uma comp por opção, com o sufixo no fim do nome. a posição na lista é
	   o número da opção no menu (o formato do config), então só a última opção sai. um checkbox (Checkbox
	   Control) tem sempre as duas: desligado e ligado.
	   ========================================================= */

	var FX_SVG = '<svg class="fx-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h3M13 17h7" /><circle cx="16" cy="7" r="2.5" /><circle cx="10" cy="17" r="2.5" /></svg>';
	var SWAP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 0 1-11.9 5" /><path d="M5 12a7 7 0 0 1 11.9-5" /><path d="M17.5 3.5v3.8h-3.8" /><path d="M6.5 20.5v-3.8h3.8" /></svg>';

	function cleanSuffix(text) {
		return cleanName(String(text || '').trim().toUpperCase());
	}

	// os sufixos: todos preenchidos e sem repetir → '' (ok) ou o que falta ("falta: …")
	function fxProblem() {
		if (!state.fx) return '';

		var seen = {};
		var problem = '';

		state.fx.options.forEach(function (suffix, i) {
			var key = cleanSuffix(suffix);

			if (problem) return;
			if (!key) problem = 'o sufixo da opção ' + (i + 1);
			else if (seen[key]) problem = 'um sufixo diferente para cada opção (' + key + ' se repete)';
			seen[key] = true;
		});

		return problem;
	}

	async function pickEffect() {
		if (!state.comp) return toast('error', '#PAD_028 - comp principal não encontrada: abra a comp e capture o preview.');

		try {
			var fx = await call('confeiteiroPickEffect', { compId: state.comp.id });
			var before = state.fx ? state.fx.options : [];
			var total = fx.kind === 'checkbox' ? 2 : fx.count || Math.max(before.length, 2); // sem o total do menu: as linhas de antes (ou 2)

			fx.options = [];
			for (var i = 0; i < total; i++) fx.options.push(before[i] || '');
			state.fx = fx;
			efeito.armar();
			renderFx();

			var first = $('fx-box').querySelector('.fx-opt .cfg-input');

			if (first && !first.value) first.focus();
		} catch (err) {
			toast('error', err.message);
		}
	}

	function renderFx() {
		var box = $('fx-box');
		var fx = state.fx;

		box.textContent = '';
		var checkbox = fx && fx.kind === 'checkbox';

		$('btn-fx').textContent = fx ? '+ opção' : '+ efeito';
		$('btn-fx').title = fx ? 'mais uma opção do menu (a próxima)' : 'usar o efeito de layout selecionado no Effect Controls da comp principal (menu ou checkbox)';
		$('btn-fx').hidden = checkbox; // o checkbox tem só desligado e ligado

		if (!fx) {
			box.appendChild(el('p', 'cfg-empty', 'selecione o efeito de menu (ou de checkbox) no Effect Controls e clique em “+ efeito”.'));
			updateChecklist();
			return;
		}

		// o efeito: a caixa, com o trocar dentro e a lixeira fora
		var line = el('div', 'fx-line');
		var row = el('div', 'cfg-row fx-effect');
		var swap = el('button', 'fx-swap');

		row.insertAdjacentHTML('afterbegin', FX_SVG);
		var fxName = el('span', 'confeiteiro-layer-name', '#' + fx.layerIndex + ' ' + fx.layerName + ' › ' + fx.fxName);

		fxName.title = fxName.textContent; // o nome encolhe com reticências: inteiro na dica
		row.appendChild(fxName);
		row.appendChild(el('span', 'fx-kind', checkbox ? 'checkbox' : 'menu · ' + fx.options.length + (fx.options.length === 1 ? ' opção' : ' opções')));
		swap.type = 'button';
		swap.title = 'trocar pelo efeito selecionado no Effect Controls';
		swap.setAttribute('aria-label', 'trocar o efeito');
		swap.innerHTML = SWAP_SVG;
		swap.addEventListener('click', pickEffect);
		row.appendChild(swap);
		line.appendChild(row);
		line.appendChild(PAD_UTIL.trashButton('remover as variações de layout', function () {
			PAD_UTIL.removeRow(box, function () {
				state.fx = null;
				renderFx();
			});
		}));
		box.appendChild(line);

		// as opções: o número e o sufixo; a lixeira só na última
		var opts = el('div', 'fx-opts');

		fx.options.forEach(function (suffix, i) {
			var optLine = el('div', 'fx-line');
			var opt = el('div', 'cfg-row fx-opt');
			var input = el('input', 'cfg-input');
			var last = !checkbox && i === fx.options.length - 1 && fx.options.length > 1;
			var optName = checkbox ? (i === 0 ? 'desligado' : 'ligado') : 'opção ' + (i + 1);

			input.type = 'text';
			input.value = suffix;
			input.placeholder = 'sufixo';
			input.spellcheck = false;
			input.autocomplete = 'off';
			input.setAttribute('aria-label', 'sufixo: ' + optName);
			input.addEventListener('input', function () {
				fx.options[i] = input.value;
				updateFxNames();
				updateChecklist();
			});
			input.addEventListener('change', function () {
				input.value = fx.options[i] = cleanSuffix(input.value);
				updateFxNames();
			});
			opt.appendChild(el('span', 'cfg-row-label', optName));
			opt.appendChild(input);
			optLine.appendChild(opt);
			optLine.appendChild(last ? PAD_UTIL.trashButton('remover a opção ' + (i + 1), function () {
				PAD_UTIL.removeRow(optLine, function () {
					fx.options.pop();
					renderFx();
				});
			}) : el('span', 'fx-gap'));
			opts.appendChild(optLine);
		});
		box.appendChild(opts);
		box.appendChild(el('p', 'cfg-preview fx-names'));
		updateFxNames();
		updateChecklist();
	}

	// os nomes finais com o exemplo, um por opção
	function updateFxNames() {
		var names = $('fx-box') && $('fx-box').querySelector('.fx-names');

		if (!names || !state.fx) return;

		var base = finalName();

		names.textContent = '';
		names.appendChild(el('span', 'cfg-preview-label', 'nomes finais'));
		state.fx.options.forEach(function (suffix) {
			names.appendChild(el('strong', null, (base + ' ' + (cleanSuffix(suffix) || '…')).trim()));
		});
	}

	/* =========================================================
	   Atração e o que é
	   ========================================================= */

	// a atração escolhida: a pasta de output dela (a que já existe no índice) entra na lista de outputs, no lugar
	// da que veio da atração anterior (ou de um campo vazio)
	function onAttraction(atr) {
		var out = atr && !atr.isNew && atr.out ? atr.out : '';
		var prev = state.autoOut ? state.outputs.indexOf(state.autoOut) : -1;

		state.atr = atr;

		if (out !== state.autoOut) {
			if (prev >= 0) {
				if (out && state.outputs.indexOf(out) < 0) state.outputs[prev] = out;
				else state.outputs.splice(prev, 1);
			} else if (out && state.outputs.indexOf(out) < 0) {
				var empty = state.outputs.indexOf('');

				if (empty >= 0) state.outputs[empty] = out;
				else state.outputs.push(out);
			}
			if (!state.outputs.length) state.outputs.push('');
			state.autoOut = out;
			renderOutputs();
		}

		updateNameFull();
		updateChecklist();
	}

	// o template por inteiro: a atração · o que é
	function updateNameFull() {
		var box = $('name-full');
		var what = $('f-config').value.trim();

		box.hidden = !(state.atr && what);
		box.textContent = '';
		if (box.hidden) return;

		box.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h6.5L18 8v11.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z" /><path d="M13.5 3.5V8H18" /></svg>');

		var text = el('span', null, 'template: ');

		text.appendChild(el('b', null, state.atr.name + ' · ' + what.toUpperCase()));
		if (state.atr.isNew) text.appendChild(document.createTextNode(' (atração nova)'));
		box.appendChild(text);
	}

	function buildConfig() {
		return {
			atracao: state.atr ? { name: state.atr.name, path: state.atr.path, out: state.atr.out || '' } : null,
			configName: $('f-config').value.trim(),
			exemple: normalizeBreaks($('f-example').value),
			tip: normalizeBreaks($('f-tip').value),
			prefix: $('f-prefix').value.trim(),
			refTime: state.comp ? state.comp.time : 2,
			separator: getSeparator(),
			textCase: $('f-case').value,
			importPath: $('f-import').value.trim(),
			outputPath: state.outputs
				.map(function (p) {
					return p.trim();
				})
				.filter(Boolean)
		};
	}

	// A dica do rodapé. inteira: a versão completa, na dica do mouse e no leitor de tela (a da tela pode vir encurtada)
	function setHint(text, inteira) {
		var box = $('save-hint');

		box.removeAttribute('title');
		box.removeAttribute('data-tip'); // o title de antes, já visto pelo tooltip.js
		box.textContent = '';
		if (!text) return;

		var shown = box.appendChild(el('span', 'confeiteiro-dica', text));

		if (!inteira) return;

		shown.setAttribute('aria-hidden', 'true');
		box.appendChild(el('span', 'confeiteiro-dica-inteira', inteira));
		box.title = inteira;
	}

	// Depois de salvar: o aviso fica até a escolha (gerar o preview em vídeo ou não) e só então a pasta do
	// template abre, para não interromper o processo com a janela do Finder / Explorer; depois, o formulário
	// volta ao começo e a janela fecha.
	function savedToast(data) {
		var box = $('toast');
		var compId = state.comp.id;
		var opened = false;

		PAD_UTIL.toast(box, 'toast', 'success', 'template salvo: ' + data.path, 600000);

		// o fim: abre a pasta do template, limpa o formulário e fecha O CONFEITEIRO (o próximo template começa do zero)
		function openTemplateFolder() {
			if (opened) return;

			opened = true;
			call('openFolder', { path: data.folder }).catch(function (err) {
				toast('error', err.message);
			});
			setTimeout(function () {
				resetForm();
				PAD_BRIDGE.closePanel();
			}, 1200);
		}

		var render = el('button', 'toast-action', 'gerar preview .mp4');
		var skip = el('button', 'toast-action is-quiet', 'agora não');

		render.type = skip.type = 'button';
		render.title = 'renderiza a comp principal em vídeo (H.264, meia resolução) ao lado do template: a janela de templates passa a mostrar o vídeo';
		skip.title = 'não gerar o vídeo e abrir a pasta do template';

		render.addEventListener('click', async function () {
			render.disabled = skip.disabled = true;
			render.textContent = 'renderizando…';

			try {
				var res = await call('confeiteiroRenderPreview', { compId: compId, base: data.base });

				toast('success', 'preview .mp4 gerado: ' + res.path);
			} catch (err) {
				toast('error', err.message);
			}

			openTemplateFolder();
		});
		skip.addEventListener('click', function () {
			box.hidden = true;
			openTemplateFolder();
		});
		box.lastChild.addEventListener('click', openTemplateFolder); // o × do aviso
		box.insertBefore(render, box.lastChild);
		box.insertBefore(skip, box.lastChild);
	}

	var salvarVazio = PAD_UTIL.segundoClique(); // o segundo clique do Salvar sem layer editável
	var trocar = PAD_UTIL.segundoClique(); // o segundo clique do Salvar com o nome de outro template
	var efeito = PAD_UTIL.segundoClique(); // o "+ efeito" vira "+ opção" no mesmo lugar

	// a frase com os itens: 'a', 'a e b', 'a, b e c'
	function juntar(items) {
		return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' e ' + items[items.length - 1];
	}

	var DA_TROCA = { configuracao: 'a configuração', preview: 'o preview', video: 'o vídeo', script: 'o script' };

	function daTroca(keys) {
		return juntar(keys.map(function (key) {
			return DA_TROCA[key];
		}));
	}

	// O que salvar faz com o outro template de mesmo nome (o padTrocaDeOutroTemplate do host), numa frase curta. nome: o
	// nome do outro, inteiro ou cortado; comSobra: diz também que só sobraram os arquivos de ao lado, sem o template
	function textoDaTroca(p, nome, comSobra) {
		var fica = p.herda.filter(function (key) {
			return key !== 'script';
		});
		var acts = [];

		if (p.troca.length) acts.push('troca ' + daTroca(p.troca));
		if (fica.length) acts.push('herda ' + daTroca(fica));
		if (p.herda.indexOf('script') >= 0) acts.push('também roda o script');

		if (!acts.length) return 'clique de novo: ' + nome + ' passa a usar ' + daTroca(p.passaAUsar) + ' deste';

		return 'clique de novo: ' + (p.troca.length === 2 && acts.length === 2 ? acts.join(', e ') : juntar(acts)) + ' de ' + nome + (p.passaAUsar.indexOf('configuracao') >= 0 ? ', que lê a configuração deste' : comSobra ? ', que ficou sem o template' : '');
	}

	// a mesma coisa por extenso, para a dica do mouse e o leitor de tela
	function textoInteiroDaTroca(p) {
		var out = [p.template ? p.template + ' já usa esse nome nesta pasta.' : 'esta pasta já tem arquivos de ' + p.nome + ', sem o template.'];

		if (p.troca.length) out.push('salvar troca ' + daTroca(p.troca) + ' dele.');
		if (p.herda.indexOf('video') >= 0) out.push('o vídeo dele não é trocado: é o que aparece neste template até você gerar outro.');
		if (p.herda.indexOf('preview') >= 0) out.push('o preview dele não é trocado: é o que aparece neste template, que ainda não tem um capturado.');
		if (p.herda.indexOf('script') >= 0) out.push('o script dele (' + p.nome + '_script.js) não é trocado e também vai rodar neste template.');
		if (p.passaAUsar.length) out.push('ele não tem ' + daTroca(p.passaAUsar).replace(' e ', ' nem ') + ': passa a usar ' + daTroca(p.passaAUsar) + ' deste.');
		out.push('clique de novo em Salvar template para salvar assim.');

		return out.join(' ');
	}

	// o nome cortado no meio: o começo e o fim (com a extensão) continuam à vista
	function cortarNome(nome, max) {
		if (nome.length <= max) return nome;

		var fim = Math.max(6, Math.floor((max - 1) / 2));

		return nome.slice(0, max - 1 - fim) + '…' + nome.slice(-fim);
	}

	// a pergunta em até duas linhas, em qualquer largura: primeiro sai o "sem o template", depois o nome encurta
	function caberTroca() {
		var shown = state.troca && $('save-hint').querySelector('.confeiteiro-dica');

		if (!shown) return;

		var p = state.troca.pergunta;
		var nome = p.template || p.nome;
		var cabe = function (max, comSobra) {
			shown.textContent = textoDaTroca(p, cortarNome(nome, max), comSobra);

			return shown.scrollHeight <= shown.clientHeight + 1;
		};

		if (cabe(nome.length, !p.template)) return;
		for (var max = Math.min(nome.length, 80); max >= Math.min(nome.length, 12); max--) {
			if (cabe(max, false)) return;
		}
		// a frase mais longa de todas (o preview, o vídeo, o script e a configuração): sem o "também", que a dica inteira diz
		shown.textContent = shown.textContent.replace('também roda', 'roda');
	}

	// O nome já é de outro template: o rodapé diz qual e o que acontece com o dele, e o próximo clique salva. a pergunta
	// vale para o formulário como estava (pedido) e some sozinha; depois dela, o Salvar volta a abrir a janela do sistema
	function perguntarTroca(pergunta, pedido) {
		esquecerTroca();
		state.troca = {
			pergunta: pergunta,
			confirmado: { path: pergunta.path, chave: pergunta.chave },
			pedido: pedido,
			timer: setTimeout(esquecerTroca, 15000)
		};
		setHint(textoDaTroca(pergunta, pergunta.template || pergunta.nome), textoInteiroDaTroca(pergunta));
		caberTroca();
		trocar.armar();
	}

	// qualquer parte do pedido que mude (um campo, um layer, uma pasta de output) tira a pergunta da tela
	function conferirTroca() {
		if (state.troca && JSON.stringify(montarPedido()) !== state.troca.pedido) esquecerTroca();
	}

	function esquecerTroca() {
		if (!state.troca) return;

		clearTimeout(state.troca.timer);
		state.troca = null;
		setHint('');
	}

	// o que vai ao host para salvar
	function montarPedido() {
		return {
			compId: state.comp && state.comp.id,
			layers: state.layers.map(function (l) {
				return { id: l.id, method: l.method };
			}),
			fx: state.fx ? { layerId: state.fx.layerId, fxName: state.fx.fxName, optionIndex: state.fx.optionIndex, kind: state.fx.kind || 'menu', options: state.fx.options.map(cleanSuffix) } : null,
			config: buildConfig()
		};
	}

	async function save(e) {
		if (state.saving) return;

		if (!state.comp) return toast('error', '#PAD_028 - comp principal não encontrada: abra a comp e capture o preview.');

		var cfg = buildConfig();

		if (!cfg.atracao) {
			state.picker.focus();
			return toast('error', '#PAD_029 - escolha a atração do template (ou crie uma nova).');
		}

		if (cfg.configName === '' || cfg.configName === DEFAULT_CONFIG_NAME) {
			$('f-config').focus();
			return toast('error', '#PAD_029 - preencha o que é (ex: SERVIÇO, CONVIDADO, AESP).');
		}

		if (fxProblem()) {
			goTo('fx-card');
			return toast('error', '#PAD_097 - variações de layout: falta ' + fxProblem() + '.');
		}

		var args = montarPedido();
		var pedido = JSON.stringify(args);

		conferirTroca(); // o formulário mudou: pergunta de novo
		if (state.troca && !trocar.vale(e)) return; // o clique duplo só pergunta

		// sem layers editáveis o template não terá inputs: pede um segundo clique (já dado, se a pergunta é a do nome)
		if (!state.troca && !state.layers.length && state.emptyConfirm && !salvarVazio.vale(e)) return; // o clique duplo só pergunta
		if (!state.troca && !state.layers.length && !state.emptyConfirm) {
			salvarVazio.armar();
			setHint('nenhum layer editável: clique de novo para salvar mesmo assim');
			state.emptyConfirm = setTimeout(function () {
				state.emptyConfirm = null;
				setHint('');
			}, 4500);

			return;
		}

		clearTimeout(state.emptyConfirm);
		state.emptyConfirm = null;
		if (state.troca) args.confirmado = state.troca.confirmado;
		esquecerTroca();
		setHint('');

		state.saving = true;
		$('btn-save').disabled = true;
		$('btn-save').textContent = 'Salvando…';

		try {
			var res = await callComAvisos('confeiteiroSave', args);

			if (res.data.pergunta) {
				perguntarTroca(res.data.pergunta, pedido);
			} else if (!res.data.saved) {
				toast(null, 'salvamento cancelado.');
			} else if (res.messages.length) {
				toast('error', res.messages.join('\n'));
			} else {
				savedToast(res.data);
			}
		} catch (err) {
			toast('error', err.message);
		} finally {
			state.saving = false;
			$('btn-save').disabled = false;
			$('btn-save').textContent = 'Salvar template';
			if (state.troca && e && e.detail === 0 && document.activeElement === document.body) $('btn-save').focus(); // pelo teclado: o botão desligado perde o foco
		}
	}

	/* =========================================================
	   Início
	   ========================================================= */

	function showForm(hasComp) {
		$('form').hidden = !hasComp;
		$('bar').hidden = !hasComp;
		$('state-nocomp').hidden = hasComp;
	}

	// Como o script ao abrir: captura o preview, traz os layers já selecionados e deixa um output vazio.
	async function start() {
		try {
			var st = await call('confeiteiroState');

			showForm(st.hasComp);

			if (!st.hasComp) return;

			var res = await capture(true);

			addLayerInfos(res.selected);

			// a janela abre pronta para o primeiro campo que falta: a atração
			var first = $('atr-picker').querySelector('input');

			if (first && !state.atr && document.activeElement === document.body) first.focus();
		} catch (err) {
			showForm(false);
		}
	}

	// Pasta de mídias (opcional, uma só): o botão "+ pasta de mídias" mostra o campo; a lixeira esvazia e esconde.
	function showImportRow(on) {
		$('import-row').hidden = !on;
		$('btn-import-add').hidden = on;
	}

	function resetForm() {
		esquecerTroca();
		$('f-config').value = '';
		state.picker.set(null);
		state.fx = null;
		renderFx();
		state.atr = null;
		state.autoOut = '';
		updateNameFull();
		$('f-example').value = 'INFORMAÇÃO 1\nINFORMAÇÃO 2';
		$('f-tip').value = DEFAULT_TIP;
		$('f-prefix').value = '';
		$('f-case').value = 'upperCase';
		PAD_DROPDOWN.refresh($('f-case'));
		$('f-separator').value = '\\n';
		$('f-import').value = '';
		showImportRow(false);
		state.layers = [];
		state.outputs = [''];
		state.comp = null;
		renderLayers();
		renderOutputs();
		showComp();
		showPreview(null);
		start();
	}

	// O CONFEITEIRO abre grande: as duas colunas inteiras, sem rolar de cara (o tamanho do manifest só vale para quem
	// reinstalar; aqui vale para todos). nunca maior que a tela, e nunca encolhe quem já abriu maior
	var OPEN_WIDTH = 1260;
	var OPEN_HEIGHT = 960;

	function openBig() {
		if (!PAD_BRIDGE.inCep()) return;

		var w = Math.min(OPEN_WIDTH, (screen.availWidth || OPEN_WIDTH) - 40);
		var h = Math.min(OPEN_HEIGHT, (screen.availHeight || OPEN_HEIGHT) - 60);

		if (window.innerWidth < w - 4 || window.innerHeight < h - 4) PAD_BRIDGE.resizeWindow(Math.max(window.innerWidth, w), Math.max(window.innerHeight, h));
	}

	function init() {
		openBig();
		$('output-tokens').appendChild(PAD_UTIL.outputTokens($('outputs')));
		PAD_DROPDOWN.enhance($('f-case'), 'textCase');

		['f-example', 'f-prefix', 'f-separator'].forEach(function (id) {
			$(id).addEventListener('input', updateNamePreview);
		});
		['f-config', 'f-example', 'f-separator'].forEach(function (id) {
			$(id).addEventListener('input', updateChecklist);
		});
		state.picker = PAD_ATTRACTIONS.picker($('atr-picker'), { onChange: onAttraction });
		$('f-config').addEventListener('input', updateNameFull);
		$('btn-fx').addEventListener('click', function (e) {
			if (!state.fx) return pickEffect();
			if (e.detail > 1 && !efeito.vale()) return; // o segundo do clique duplo no "+ efeito"

			state.fx.options.push('');
			renderFx();

			var inputs = $('fx-box').querySelectorAll('.fx-opt .cfg-input');

			inputs[inputs.length - 1].focus();
		});
		renderFx();
		$('f-case').addEventListener('change', updateNamePreview);
		$('btn-example').addEventListener('click', exampleFromLayers);

		PAD_KEYS.shortcuts({
			save: function () {
				if (!$('bar').hidden) save();
			}
		});
		$('f-prefix').addEventListener('change', function () {
			this.value = cleanName(this.value.trim().toUpperCase());
			updateNamePreview();
		});
		$('f-example').addEventListener('change', function () {
			this.value = this.value.replace(/[\n\r]{3,}/g, '\n\n');
		});

		$('btn-capture').addEventListener('click', async function () {
			this.disabled = true;

			try {
				await capture(false);
			} catch (err) { }

			this.disabled = false;
		});
		$('btn-layers').addEventListener('click', addSelectedLayers);
		$('btn-test').addEventListener('click', testNow);
		$('btn-output').addEventListener('click', function () {
			state.outputs.push('');
			renderOutputs();

			var inputs = $('outputs').querySelectorAll('input');

			inputs[inputs.length - 1].focus();
		});
		$('btn-import-add').addEventListener('click', function () {
			showImportRow(true);
			$('f-import').focus();
		});
		$('remove-import').addEventListener('click', function () {
			PAD_UTIL.removeRow($('import-row'), function () {
				$('f-import').value = '';
				showImportRow(false);
			});
		});
		$('pick-import').addEventListener('click', function () {
			pickPathInto($('f-import'), 'Selecione a pasta de import');
		});
		animateDetails(document.querySelector('.confeiteiro-help'));
		$('btn-save').addEventListener('click', save);
		// a pergunta do nome não vale mais se o formulário mudou (o que muda sem digitar passa pelo updateChecklist)
		['input', 'change', 'click', 'keyup'].forEach(function (type) {
			$('confeiteiro').addEventListener(type, function () {
				setTimeout(conferirTroca, 0);
			});
		});
		window.addEventListener('resize', caberTroca);
		$('btn-save').title = PAD_KEYS.modLabel + '+S';
		// começar de novo apaga o formulário inteiro: pede um segundo clique (em até 4 s), como o descartar da
		// configuração. o primeiro só avisa
		var segundo = PAD_UTIL.segundoClique(); // o clique duplo no ↻ só pergunta

		$('btn-reset').addEventListener('click', function (e) {
			var btn = $('btn-reset');

			if (btn.classList.contains('is-confirm')) {
				if (!segundo.vale(e)) return;
				clearTimeout(state.resetTimer);
				btn.classList.remove('is-confirm');
				$('toast').hidden = true;
				return resetForm();
			}

			btn.classList.add('is-confirm');
			segundo.armar();
			toast(null, 'limpar o formulário inteiro? clique de novo no ↻ para confirmar.');
			state.resetTimer = setTimeout(function () {
				btn.classList.remove('is-confirm');
			}, 4000);
		});
		$('btn-retry').addEventListener('click', start);
		PAD_UTIL.bindMenu($('app-menu'), DOCS_URL);

		// ao voltar para o painel: atualiza nomes dos layers e tenta de novo se não havia comp
		window.addEventListener('focus', function () {
			if (!state.comp) start();
			else refreshLayers();
		});

		renderLayers();
		renderOutputs();
		start();
	}

	init();
})();
