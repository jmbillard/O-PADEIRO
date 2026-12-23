/*

---------------------------------------------------------------
> REGRA — a config do template (o _config.json)
---------------------------------------------------------------

O que vale num _config.json de template: as caixas de texto, a divisão do input em blocos e em campos, a limpeza do nome
da comp e a validação antes de gravar.

  CAIXAS                                → [['upperCase', 'CAIXA ALTA'], ['lowerCase', 'caixa baixa'], …]
  aplicarCaixa('joão da silva', 'titleCase') → 'João Da Silva'  (caixa desconhecida ou 'freeCase': como veio)
  blocos('ANA\n\nBIA\n\n')              → ['ANA', 'BIA']  (um por versão)
  campos('ANA|ATRIZ', '|')              → ['ANA', 'ATRIZ']  (um por layer)
  versoes('ANA\nATRIZ\n\nBIA', '', 2)   → [['ANA', 'ATRIZ'], ['BIA']]  (A FORMINHA: os blocos já em layers)
  limparNome('TARJA - JOÃO D\'ÁVILA')   → 'TARJA - JOAO D AVILA'
  validar(cfg)                          → [{ campo: 'configName', texto: 'preencha o que é.' }, …]  ([] = pode gravar)

blocos divide o input nas linhas vazias, também a que só tem espaço ou tab (o que vem colado de uma planilha ou do Word).
Decisão do usuário: até aqui, n'A FORMA, a linha só com espaço não separava e deixava vazio um layer do meio da versão; para
isso ficou o separador do template ('ANA| |SP'). Um bloco nunca é vazio. O número do botão, a prévia e o que o host cria saem daqui, n'A FORMA e n'A FORMINHA. As quebras
voltam todas como \n. Uma quebra só no começo não separa: é o primeiro campo vazio ('\nCARGO' esconde o 1º layer).

campos divide um bloco pelo separador do template, que é texto literal ('|', '.' e '(' valem por eles mesmos), sem
diferenciar a caixa; cada espaço do separador vale qualquer espaço ou quebra de linha. '\n' é um campo por linha, e
sem separador o bloco é um campo só. A quebra de linha também pode vir por extenso (a barra e a letra n, ou \r\n), e a
do Windows (\r\n) é uma só.

versoes divide o input d'A FORMINHA: os mesmos blocos e, em cada um, o texto de cada layer, sem os espaços das pontas.
Com 1 layer, o bloco inteiro; com 2 ou mais, uma linha por layer ou, com um separador, as partes entre as linhas que
são só ele (no meio de uma linha ele não separa: JEAN-LUC com o '-'). O texto vazio no meio fica no lugar dele; os do fim
saem. O que sobra além dos layers fica na lista: a janela avisa.

limparNome é a limpeza do nome da comp: a prévia do painel (O CONFEITEIRO e o editor de config) e o que o host grava
(String.replaceSpecialCharacters, que chama esta regra) dão o mesmo nome. A letra com acento ou outro sinal fica sem
ele (ESPAÑA → ESPANA, ŠKODA → SKODA), o sinal solto sai, o resto que não é letra, número, espaço ou hífen vira
espaço, os espaços se juntam e as pontas ficam como estão (-ABC- continua -ABC-).

validar devolve todos os problemas, na ordem dos campos do editor; campo é a chave do _config.json que tem o problema
(null quando não é um campo só). Quem grava (PADX.saveTemplateConfig) recusa com #PAD_044 e o primeiro texto; o
editor de config marca os campos. A pasta de import, uma pasta de output
vazia e os índices do efeito de variações não são conferidos.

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

	// as letras com acento (ou outro sinal) que perdem o sinal: a letra sem ele → as que viram ela. É o que a
	// decomposição do Unicode (NFD) faz sem os sinais (U+0300 a U+036F), que o ExtendScript não tem; gerada a partir dela
	// (o test-regras.js confere letra a letra)
	var LETRAS = {
		A: '\u00C0\u00C1\u00C2\u00C3\u00C4\u00C5\u0100\u0102\u0104\u01CD\u01DE\u01E0\u01FA\u0200\u0202\u0226\u1E00\u1EA0\u1EA2\u1EA4\u1EA6\u1EA8\u1EAA\u1EAC\u1EAE\u1EB0\u1EB2\u1EB4\u1EB6\u212B',
		a: '\u00E0\u00E1\u00E2\u00E3\u00E4\u00E5\u0101\u0103\u0105\u01CE\u01DF\u01E1\u01FB\u0201\u0203\u0227\u1E01\u1EA1\u1EA3\u1EA5\u1EA7\u1EA9\u1EAB\u1EAD\u1EAF\u1EB1\u1EB3\u1EB5\u1EB7',
		B: '\u1E02\u1E04\u1E06',
		b: '\u1E03\u1E05\u1E07',
		C: '\u00C7\u0106\u0108\u010A\u010C\u1E08',
		c: '\u00E7\u0107\u0109\u010B\u010D\u1E09',
		D: '\u010E\u1E0A\u1E0C\u1E0E\u1E10\u1E12',
		d: '\u010F\u1E0B\u1E0D\u1E0F\u1E11\u1E13',
		E: '\u00C8\u00C9\u00CA\u00CB\u0112\u0114\u0116\u0118\u011A\u0204\u0206\u0228\u1E14\u1E16\u1E18\u1E1A\u1E1C\u1EB8\u1EBA\u1EBC\u1EBE\u1EC0\u1EC2\u1EC4\u1EC6',
		e: '\u00E8\u00E9\u00EA\u00EB\u0113\u0115\u0117\u0119\u011B\u0205\u0207\u0229\u1E15\u1E17\u1E19\u1E1B\u1E1D\u1EB9\u1EBB\u1EBD\u1EBF\u1EC1\u1EC3\u1EC5\u1EC7',
		F: '\u1E1E',
		f: '\u1E1F',
		G: '\u011C\u011E\u0120\u0122\u01E6\u01F4\u1E20',
		g: '\u011D\u011F\u0121\u0123\u01E7\u01F5\u1E21',
		H: '\u0124\u021E\u1E22\u1E24\u1E26\u1E28\u1E2A',
		h: '\u0125\u021F\u1E23\u1E25\u1E27\u1E29\u1E2B\u1E96',
		I: '\u00CC\u00CD\u00CE\u00CF\u0128\u012A\u012C\u012E\u0130\u01CF\u0208\u020A\u1E2C\u1E2E\u1EC8\u1ECA',
		i: '\u00EC\u00ED\u00EE\u00EF\u0129\u012B\u012D\u012F\u01D0\u0209\u020B\u1E2D\u1E2F\u1EC9\u1ECB',
		J: '\u0134',
		j: '\u0135\u01F0',
		K: '\u0136\u01E8\u1E30\u1E32\u1E34\u212A',
		k: '\u0137\u01E9\u1E31\u1E33\u1E35',
		L: '\u0139\u013B\u013D\u1E36\u1E38\u1E3A\u1E3C',
		l: '\u013A\u013C\u013E\u1E37\u1E39\u1E3B\u1E3D',
		M: '\u1E3E\u1E40\u1E42',
		m: '\u1E3F\u1E41\u1E43',
		N: '\u00D1\u0143\u0145\u0147\u01F8\u1E44\u1E46\u1E48\u1E4A',
		n: '\u00F1\u0144\u0146\u0148\u01F9\u1E45\u1E47\u1E49\u1E4B',
		O: '\u00D2\u00D3\u00D4\u00D5\u00D6\u014C\u014E\u0150\u01A0\u01D1\u01EA\u01EC\u020C\u020E\u022A\u022C\u022E\u0230\u1E4C\u1E4E\u1E50\u1E52\u1ECC\u1ECE\u1ED0\u1ED2\u1ED4\u1ED6\u1ED8\u1EDA\u1EDC\u1EDE\u1EE0\u1EE2',
		o: '\u00F2\u00F3\u00F4\u00F5\u00F6\u014D\u014F\u0151\u01A1\u01D2\u01EB\u01ED\u020D\u020F\u022B\u022D\u022F\u0231\u1E4D\u1E4F\u1E51\u1E53\u1ECD\u1ECF\u1ED1\u1ED3\u1ED5\u1ED7\u1ED9\u1EDB\u1EDD\u1EDF\u1EE1\u1EE3',
		P: '\u1E54\u1E56',
		p: '\u1E55\u1E57',
		R: '\u0154\u0156\u0158\u0210\u0212\u1E58\u1E5A\u1E5C\u1E5E',
		r: '\u0155\u0157\u0159\u0211\u0213\u1E59\u1E5B\u1E5D\u1E5F',
		S: '\u015A\u015C\u015E\u0160\u0218\u1E60\u1E62\u1E64\u1E66\u1E68',
		s: '\u015B\u015D\u015F\u0161\u0219\u1E61\u1E63\u1E65\u1E67\u1E69',
		T: '\u0162\u0164\u021A\u1E6A\u1E6C\u1E6E\u1E70',
		t: '\u0163\u0165\u021B\u1E6B\u1E6D\u1E6F\u1E71\u1E97',
		U: '\u00D9\u00DA\u00DB\u00DC\u0168\u016A\u016C\u016E\u0170\u0172\u01AF\u01D3\u01D5\u01D7\u01D9\u01DB\u0214\u0216\u1E72\u1E74\u1E76\u1E78\u1E7A\u1EE4\u1EE6\u1EE8\u1EEA\u1EEC\u1EEE\u1EF0',
		u: '\u00F9\u00FA\u00FB\u00FC\u0169\u016B\u016D\u016F\u0171\u0173\u01B0\u01D4\u01D6\u01D8\u01DA\u01DC\u0215\u0217\u1E73\u1E75\u1E77\u1E79\u1E7B\u1EE5\u1EE7\u1EE9\u1EEB\u1EED\u1EEF\u1EF1',
		V: '\u1E7C\u1E7E',
		v: '\u1E7D\u1E7F',
		W: '\u0174\u1E80\u1E82\u1E84\u1E86\u1E88',
		w: '\u0175\u1E81\u1E83\u1E85\u1E87\u1E89\u1E98',
		X: '\u1E8A\u1E8C',
		x: '\u1E8B\u1E8D',
		Y: '\u00DD\u0176\u0178\u0232\u1E8E\u1EF2\u1EF4\u1EF6\u1EF8',
		y: '\u00FD\u00FF\u0177\u0233\u1E8F\u1E99\u1EF3\u1EF5\u1EF7\u1EF9',
		Z: '\u0179\u017B\u017D\u1E90\u1E92\u1E94',
		z: '\u017A\u017C\u017E\u1E91\u1E93\u1E95'
	};

	var SEM_SINAL = {};

	for (var base in LETRAS) {
		if (LETRAS.hasOwnProperty(base)) {
			for (var k = 0; k < LETRAS[base].length; k++) SEM_SINAL[LETRAS[base].charAt(k)] = base;
		}
	}

	function trim(s) {
		return String(s).replace(/^\s+|\s+$/g, '');
	}

	function isArray(v) {
		return Object.prototype.toString.call(v) == '[object Array]';
	}

	function vazio(v) {
		return v == null || trim(v) == '';
	}

	function semSinal(c) {
		return SEM_SINAL[c] || c;
	}

	function limparNome(texto) {
		var s = String(texto == null ? '' : texto);

		s = s.replace(/[^\x00-\x7F]/g, semSinal).replace(/[\u0300-\u036F]/g, '');

		return trim(s.replace(/[^\w\s-]/g, ' ').replace(/[\s_]+/g, ' '));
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

	// só espaços, tabs e quebras (também o espaço fixo, que o \s do ExtendScript pode não conhecer)
	function emBranco(texto) {
		return /^[\s\u00A0\uFEFF]*$/.test(texto);
	}

	// sem os espaços das pontas, pela mesma conta do emBranco
	function aparar(texto) {
		return String(texto).replace(/^[\s\u00A0\uFEFF]+/, '').replace(/[\s\u00A0\uFEFF]+$/, '');
	}

	function blocos(texto) {
		var linhas = String(texto == null ? '' : texto).replace(/\r\n?/g, '\n').split('\n');
		var out = [];
		var bloco = [];

		function fechar() {
			var t = bloco.join('\n');

			if (!emBranco(t)) out.push(t);
			bloco = [];
		}

		for (var i = 0; i < linhas.length; i++) {
			// a vazia na ponta do texto é uma quebra só: fica no bloco (o campo vazio), não separa
			if (emBranco(linhas[i]) && i > 0 && i < linhas.length - 1) fechar();
			else bloco.push(linhas[i]);
		}

		fechar();

		return out;
	}

	function versoes(texto, separador, layers) {
		var partes = blocos(texto);
		var sep = aparar(separador == null ? '' : separador);
		var out = [];

		for (var b = 0; b < partes.length; b++) {
			var linhas = partes[b].split('\n');
			var textos = [''];

			for (var i = 0; i < linhas.length; i++) {
				var linha = aparar(linhas[i]);

				if (layers > 1 && (sep === '' ? i > 0 : linha === sep)) textos.push('');
				if (linha === '' || (layers > 1 && sep !== '' && linha === sep)) continue;

				var n = textos.length - 1;

				textos[n] += (textos[n] === '' ? '' : '\n') + linha;
			}

			while (textos.length && textos[textos.length - 1] === '') textos.pop();
			if (textos.length) out.push(textos);
		}

		return out;
	}

	function campos(bloco, separador) {
		var s = String(bloco == null ? '' : bloco);
		var sep = String(separador == null ? '' : separador).replace(/\\r\\n|\\[nr]|\r\n|\r/g, '\n'); // '\\n' e '\\r\\n' por extenso, como nas configs antigas

		if (sep === '') return [s];
		if (sep === '\n') return s.split(/\r\n|[\n\r]/);

		return s.split(new RegExp(sep.replace(/[\\^$.*+?()[\]{}|\/]/g, '\\$&').replace(/[\s\u00A0]/g, '[\\s\\u00A0]'), 'i'));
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

		if (!isArray(cfg.outputPath) || cfg.outputPath.length == 0) erro(null, 'informe ao menos uma pasta de output.');

		// o efeito de variações é opcional: com ele, o nome e ao menos um sufixo
		var fx = cfg.inputFx;

		if (fx != null) {
			var opcoes = isArray(fx.options) ? fx.options : [];

			if (vazio(fx.fxName)) erro('fxName', 'variações: informe o nome do efeito.');
			if (opcoes.length == 0) erro('fxOptions', 'variações: informe ao menos um sufixo.');
			if (fx.kind == 'checkbox' && opcoes.length > 2) erro('fxOptions', 'variações: o checkbox tem só 2 sufixos (desligado e ligado).');
		}

		return erros;
	}

	var api = {
		CAIXAS: CAIXAS,
		limparNome: limparNome,
		aplicarCaixa: aplicarCaixa,
		blocos: blocos,
		campos: campos,
		versoes: versoes,
		validar: validar
	};

	root.PAD_CONFIG_DO_TEMPLATE = api;
	if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
