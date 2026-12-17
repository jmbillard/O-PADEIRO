/*

---------------------------------------------------------------
> REGRA — a config do template (o _config.json)
---------------------------------------------------------------

O que vale num _config.json de template: as caixas de texto, a limpeza do nome da comp e a validação antes de gravar.

  CAIXAS                                → [['upperCase', 'CAIXA ALTA'], ['lowerCase', 'caixa baixa'], …]
  aplicarCaixa('joão da silva', 'titleCase') → 'João Da Silva'  (caixa desconhecida ou 'freeCase': como veio)
  limparNome('TARJA - JOÃO D\'ÁVILA')   → 'TARJA - JOAO D AVILA'
  validar(cfg)                          → [{ campo: 'configName', texto: 'preencha o que é.' }, …]  ([] = pode gravar)

limparNome é a limpeza que o host faz no nome da comp (String.replaceSpecialCharacters, que chama esta regra): troca
os acentos do português (À-Ä, È-Ë, Ì-Ï, Ò-Ö, Ù-Ü, Ç), o resto que não é letra, número, espaço ou hífen vira espaço,
os espaços se juntam e sai uma ponta que não seja letra nem número (a do começo ou, sem ela, a do fim). O Ñ e as
outras letras fora dessa lista viram espaço; î e ï minúsculos viram I maiúsculo (o host sempre fez assim).

validar devolve todos os problemas, na ordem dos campos do editor; campo é a chave do _config.json que tem o problema
(null quando não é um campo só). Quem grava (PADX.saveTemplateConfig) recusa com #PAD_044 e o primeiro texto; o
editor de config marca os campos.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host inclui por #include (index.jsx), o painel carrega
por <script> (window.PAD_CONFIG_DO_TEMPLATE) e o teste em Node por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	var CAIXAS = [
		['upperCase', 'CAIXA ALTA'],
		['lowerCase', 'caixa baixa'],
		['titleCase', 'Título'],
		['freeCase', 'livre']
	];

	var METODOS = ['textContent', 'layerName'];

	var ACENTOS = [
		[/[\u00C0-\u00C4]/g, 'A'],
		[/[\u00E0-\u00E4]/g, 'a'],
		[/[\u00C8-\u00CB]/g, 'E'],
		[/[\u00E8-\u00EB]/g, 'e'],
		[/[\u00CC-\u00CF\u00EE\u00EF]/g, 'I'], // î e ï minúsculos também viram I, como no host
		[/[\u00EC-\u00EF]/g, 'i'],
		[/[\u00D2-\u00D6]/g, 'O'],
		[/[\u00F2-\u00F6]/g, 'o'],
		[/[\u00D9-\u00DC]/g, 'U'],
		[/[\u00F9-\u00FC]/g, 'u'],
		[/\u00C7/g, 'C'],
		[/\u00E7/g, 'c']
	];

	function trim(s) {
		return String(s).replace(/^\s+|\s+$/g, '');
	}

	function isArray(v) {
		return Object.prototype.toString.call(v) == '[object Array]';
	}

	function vazio(v) {
		return v == null || trim(v) == '';
	}

	function limparNome(texto) {
		var s = String(texto == null ? '' : texto);

		for (var i = 0; i < ACENTOS.length; i++) s = s.replace(ACENTOS[i][0], ACENTOS[i][1]);

		s = s.replace(/[^\w\s-]/g, ' ').replace(/[\s_]+/g, ' ');

		return trim(s.replace(/^\W+|\W+$/, '')); // sem /g: sai só uma das pontas, como sempre foi
	}

	function maiuscula(m) {
		return m.toUpperCase();
	}

	function aplicarCaixa(texto, caixa) {
		var s = String(texto == null ? '' : texto);

		if (caixa == 'upperCase') return s.toUpperCase();
		if (caixa == 'lowerCase') return s.toLowerCase();
		if (caixa == 'titleCase') return s.toLowerCase().replace(/\s(.)/g, maiuscula).replace(/^(.)/, maiuscula);

		return s;
	}

	function ehCaixa(caixa) {
		for (var i = 0; i < CAIXAS.length; i++) if (CAIXAS[i][0] === caixa) return true;

		return false;
	}

	function ehIndice(v) {
		return typeof v == 'number' && v >= 1;
	}

	function validar(cfg) {
		var erros = [];

		function erro(campo, texto) {
			erros.push({ campo: campo, texto: texto });
		}

		if (!cfg || typeof cfg != 'object') {
			erro(null, 'configuração inválida.');
			return erros;
		}

		if (!cfg.atracao || vazio(cfg.atracao.name)) erro('atracao', 'escolha a atração do template (ou crie uma nova).');
		if (vazio(cfg.configName)) erro('configName', 'preencha o que é.');
		if (vazio(cfg.compName)) erro('compName', 'preencha o nome da comp principal.');
		if (!ehCaixa(cfg.textCase)) erro('textCase', 'tipo de caixa de texto inválido: ' + cfg.textCase);
		if (typeof cfg.refTime != 'number' || isNaN(cfg.refTime) || cfg.refTime < 0) erro('refTime', 'o tempo de referência precisa ser um número maior ou igual a 0.');

		if (!isArray(cfg.inputLayers)) {
			erro(null, 'lista de layers inválida.');
		} else {
			for (var l = 0; l < cfg.inputLayers.length; l++) {
				var layer = cfg.inputLayers[l] || {};

				if (!ehIndice(layer.layerIndex)) erro(null, 'campo ' + (l + 1) + ': o índice do layer precisa ser um número maior que 0.');
				else if (layer.method != METODOS[0] && layer.method != METODOS[1]) erro(null, 'campo ' + (l + 1) + ': método inválido.');
			}
		}

		if (!isArray(cfg.outputPath) || cfg.outputPath.length == 0) {
			erro(null, 'informe ao menos uma pasta de output.');
		} else {
			for (var p = 0; p < cfg.outputPath.length; p++) {
				if (vazio(cfg.outputPath[p])) {
					erro(null, 'há uma pasta de output vazia.');
					break;
				}
			}
		}

		if (vazio(cfg.importPath)) erro('importPath', 'informe a pasta de import.');

		// o efeito de variações é opcional
		var fx = cfg.inputFx;

		if (fx != null) {
			var opcoes = isArray(fx.options) ? fx.options : [];

			if (!ehIndice(fx.layerIndex)) erro('fxLayerIndex', 'variações: índice de layer inválido.');
			if (vazio(fx.fxName)) erro('fxName', 'variações: informe o nome do efeito.');
			if (!ehIndice(fx.optionIndex)) erro('fxOptionIndex', 'variações: índice da opção inválido.');
			if (opcoes.length == 0) erro('fxOptions', 'variações: informe ao menos um sufixo.');
			if (fx.kind == 'checkbox' && opcoes.length > 2) erro('fxOptions', 'variações: o checkbox tem só 2 sufixos (desligado e ligado).');
		}

		return erros;
	}

	var api = {
		CAIXAS: CAIXAS,
		limparNome: limparNome,
		aplicarCaixa: aplicarCaixa,
		validar: validar
	};

	root.PAD_CONFIG_DO_TEMPLATE = api;
	if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
