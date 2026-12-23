/*

---------------------------------------------------------------
> a configuração: o banco de fontes (aba FONTES)
---------------------------------------------------------------

A pasta do banco de fontes na rede e o envio das fontes do projeto.
O arquivo registra a aba no janela-de-configuracao.js (C.registrarAba): as seções da equipe que ela edita e o bind.

*/

(function () {
	'use strict';

	var C = window.PAD_JANELA_DE_CONFIGURACAO;
	var state = C.state;
	var $ = C.$;
	var updateDirty = C.updateDirty;

	function fontsForSave() {
		return { bank: state.fonts.bank.trim(), copyToBank: !!state.fonts.copyToBank, copyToProject: !!state.fonts.copyToProject };
	}

	function setFonts(f) {
		f = f || {};
		state.fonts = { bank: f.bank || '', copyToBank: f.copyToBank !== false, copyToProject: f.copyToProject !== false };
		if (f.defaultBank != null) state.defaultBank = f.defaultBank; // o rascunho e a versão guardada não o têm
		renderFonts();
	}

	function renderFonts() {
		if (document.activeElement !== $('fonts-bank')) $('fonts-bank').value = state.fonts.bank;
		// vazio: o banco padrão, a pasta BANCO DE FONTES ao lado da extensão na rede
		$('fonts-bank').placeholder = state.defaultBank ? state.defaultBank + ' (padrão)' : 'pasta do banco na rede';
		$('fonts-bank').title = state.fonts.bank || (state.defaultBank ? 'vazio: o padrão, ' + state.defaultBank : '');
		$('fonts-copy-to-bank').checked = state.fonts.copyToBank;
		$('fonts-copy-to-project').checked = state.fonts.copyToProject;
		countBank();
	}

	// quantas fontes já estão no banco (os .json, um por fonte): lido pelo Node, sem o After Effects
	function countBank() {
		var box = $('fonts-count');
		var fs = PAD_NODE.fs;

		var bank = state.fonts.bank.trim() || state.defaultBank;

		box.textContent = '';
		if (!fs || !bank) return;

		// no volume realmente montado (o caminho é guardado sem o sufixo -1 … -5)
		fs.readdir(PAD_BRIDGE.mountedPath(bank.replace(/^~(?=\/)/, PAD_NODE.os.homedir())), function (err, names) {
			if (err) {
				box.textContent = 'a pasta do banco não está acessível agora.';
				return;
			}

			var legacy = names.filter(function (n) {
				return /\.json$/i.test(n) && n.charAt(0) !== '_';
			});

			// os registros ficam na subpasta _registro (os de antes, ao lado das fontes, ainda contam)
			fs.readdir(PAD_NODE.path.join(PAD_BRIDGE.mountedPath(bank.replace(/^~(?=\/)/, PAD_NODE.os.homedir())), '_registro'), function (err2, reg) {
				// só a subpasta que não existe conta como vazia
				if (err2 && err2.code !== 'ENOENT') {
					box.textContent = 'a pasta do banco não está acessível agora.';
					return;
				}

				var inReg = (err2 ? [] : reg).filter(function (n) {
					return /\.json$/i.test(n) && n.charAt(0) !== '_';
				});
				var total = inReg.length + legacy.filter(function (n) {
					return inReg.indexOf(n) < 0;
				}).length;

				box.textContent = total ? total + (total === 1 ? ' fonte no banco.' : ' fontes no banco.') : 'o banco ainda está vazio.';
			});
		});
	}

	function bindFonts() {
		$('fonts-bank').addEventListener('input', function () {
			state.fonts.bank = this.value;
			updateDirty();
		});
		$('fonts-bank').addEventListener('change', countBank);
		$('fonts-bank-pick').addEventListener('click', function () {
			var picked = PAD_BRIDGE.pickFolder('Pasta do banco de fontes', state.fonts.bank);

			if (!picked) return;

			state.fonts.bank = picked;
			renderFonts();
			updateDirty();
		});
		$('fonts-copy-to-bank').addEventListener('change', function () {
			state.fonts.copyToBank = this.checked;
			updateDirty();
		});
		$('fonts-copy-to-project').addEventListener('change', function () {
			state.fonts.copyToProject = this.checked;
			updateDirty();
		});
	}

	C.registrarAba({
		secoes: { fonts: { set: setFonts, forSave: fontsForSave } },
		bind: bindFonts
	});
})();
