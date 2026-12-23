/*

---------------------------------------------------------------
> a configuração: a regra do renomear (aba RENOMEAR)
---------------------------------------------------------------

Os formatos, os termos fixos e a prévia do renomear.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var el = C.el;
	var updateDirty = C.updateDirty;

	function renameForSave() {
		return {
			formatos: state.rename.formatos.map(function (t) {
				return {
					prefix: t.prefix.trim(),
					etiqueta: t.etiqueta.trim(),
					terms: t.terms.split(',').map(function (x) {
						return x.trim();
					}).filter(Boolean)
				};
			}),
			fixed: state.rename.fixed.map(function (f) {
				return { match: f.match.trim(), name: f.name.trim() };
			}),
			removeSpecial: state.rename.removeSpecial,
			textCase: state.rename.textCase,
			separator: state.rename.separator
		};
	}

	var TAG_ICON = ['M3.5 12.6V5A1.5 1.5 0 0 1 5 3.5h7.6l8 8a1.5 1.5 0 0 1 0 2.1l-7 7a1.5 1.5 0 0 1-2.1 0z', 'M8 8h.01'];

	function setRename(r) {
		var data = r || { formatos: [], fixed: [] };

		state.rename = {
			formatos: (data.formatos || []).map(function (t) {
				return { prefix: t.prefix || '', etiqueta: t.etiqueta || '', terms: (t.terms || []).join(', ') };
			}),
			fixed: (data.fixed || []).map(function (f) {
				return { match: f.match || '', name: f.name || '' };
			}),
			removeSpecial: data.removeSpecial !== false,
			textCase: data.textCase || 'upperCase',
			separator: data.separator == null ? ' - ' : data.separator
		};
		renderRename();
	}

	function plainInput(value, className, placeholder, label, onInput) {
		var input = el('input', 'cfg-input' + (className ? ' ' + className : ''));

		input.type = 'text';
		input.value = value;
		input.placeholder = placeholder;
		input.spellcheck = false;
		input.setAttribute('aria-label', label);
		input.disabled = !state.available;
		input.addEventListener('input', function () {
			onInput(input.value);
			updateDirty();
			testRename();
		});

		return input;
	}

	function renderRename() {
		if (!state.rename) return;

		var formats = $('format-list');
		var fixed = $('fixed-list');

		formats.textContent = '';
		fixed.textContent = '';

		state.rename.formatos.forEach(function (t, i) {
			var row = el('div', 'rename-row');

			row.appendChild(PAD_SORT.handle());
			row.appendChild(plainInput(t.prefix, 'rename-prefix', 'RDP', 'prefixo do formato ' + (i + 1), function (v) {
				t.prefix = v;
			}));
			row.appendChild(plainInput(t.etiqueta, null, 'RODAPE', 'etiqueta do formato ' + (t.prefix || i + 1), function (v) {
				t.etiqueta = v;
			}));

			var terms = C.tagField(t.terms, 'rodapé, rdp', 'termos do formato ' + (t.prefix || i + 1), TAG_ICON, function (v) {
				t.terms = v;
				testRename();
			}, function () {
				state.rename.formatos.splice(i, 1);
				renderRename();
				updateDirty();
				testRename();
			});

			terms.title = 'digite um termo e a vírgula (ou Enter) para fechar; o plural com S também vale';
			row.appendChild(terms);
			formats.appendChild(row);
		});

		state.rename.fixed.forEach(function (f, i) {
			var row = el('div', 'drive-row is-fixed');

			row.appendChild(plainInput(f.match, null, 'quando o nome contém… (ex: LOGO GLOBO)', 'termo do nome fixo ' + (i + 1), function (v) {
				f.match = v;
			}));
			row.appendChild(C.driveField(f.name, 'a comp se chama…', 'nome fixo ' + (i + 1), TAG_ICON, function (v) {
				f.name = v;
				testRename();
			}, function () {
				state.rename.fixed.splice(i, 1);
				renderRename();
				updateDirty();
				testRename();
			}));
			fixed.appendChild(row);
		});

		['btn-new-format', 'btn-new-fixed'].forEach(function (id) {
			$(id).disabled = !state.available;
		});
		$('rename-special').checked = state.rename.removeSpecial;
		$('rename-special').disabled = !state.available;
		if ($('rename-sep').value !== state.rename.separator) $('rename-sep').value = state.rename.separator;
		$('rename-sep').disabled = !state.available;
		$('rename-case').value = state.rename.textCase;
		$('rename-case').disabled = !state.available;
		PAD_DROPDOWN.refresh($('rename-case'));
		testRename();
	}

	// Prévia do renomear com a tabela em edição: a mesma regra do host (regras/regra-do-renomear.js), só pelo nome da
	// comp. A tabela vai como o host a guarda depois de salvar (a limpeza da tabela de seções, regras/configuracao.js:
	// prefixos, etiquetas, termos e nomes fixos em maiúsculas, sem acentos nem símbolos, sem os termos vazios), para a
	// prévia mostrar o nome que o etiquetador grava. Uma tabela que não se salvaria: { error } (a mensagem do salvar).
	function previewRename(compName) {
		var data;

		try {
			data = window.PAD_CONFIGURACAO.limpar('regraDoRenomear', renameForSave());
		} catch (err) {
			return { error: err.message };
		}

		return window.PAD_REGRA_DO_RENOMEAR.rename(data, compName);
	}

	function testRename() {
		var value = $('rename-test').value.trim();
		var out = $('rename-result');

		out.textContent = '';

		if (!value) return;

		var res = previewRename(value);

		if (res.error) {
			out.textContent = res.error;
			return;
		}

		out.appendChild(document.createTextNode('→ '));
		out.appendChild(el('b', null, res.name || '(vazio)'));
		out.appendChild(document.createTextNode(res.etiqueta ? '  ·  etiqueta ' + res.etiqueta : '  ·  nenhum formato encontrado'));
	}

	function bindRename() {
		$('btn-new-format').addEventListener('click', function () {
			state.rename.formatos.push({ prefix: '', etiqueta: '', terms: '' });
			renderRename();
			updateDirty();
			$('format-list').lastChild.querySelector('.rename-prefix').focus();
		});

		$('btn-new-fixed').addEventListener('click', function () {
			state.rename.fixed.push({ match: '', name: '' });
			renderRename();
			updateDirty();
			$('fixed-list').lastChild.querySelector('input').focus();
		});

		$('rename-test').addEventListener('input', testRename);

		PAD_DROPDOWN.enhance($('rename-case'), 'textCase');
		$('rename-case').addEventListener('change', function () {
			state.rename.textCase = this.value;
			updateDirty();
			testRename();
		});
		$('rename-sep').addEventListener('input', function () {
			state.rename.separator = this.value;
			updateDirty();
			testRename();
		});
		$('rename-special').addEventListener('change', function () {
			state.rename.removeSpecial = this.checked;
			updateDirty();
			testRename();
		});

		// a ordem dos formatos importa: arrastar pelo puxador reordena
		PAD_SORT.enable($('format-list'), '.rename-row', function (from, to) {
			var moved = state.rename.formatos.splice(from, 1)[0];

			state.rename.formatos.splice(to, 0, moved);
			renderRename();
			updateDirty();
		});
	}

	Object.assign(C, {
		TAG_ICON: TAG_ICON,
		renderRename: renderRename
	});
	C.registrarAba({
		secoes: { rename: { set: setRename, forSave: renameForSave } },
		bind: bindRename
	});
})();
