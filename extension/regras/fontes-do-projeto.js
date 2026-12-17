/*

---------------------------------------------------------------
> REGRA — as fontes que faltam, achadas na pasta de arquivos do projeto
---------------------------------------------------------------

O TIPÓGRAFO procura a fonte que falta no banco de fontes e na pasta de fontes do projeto, a da estrutura da equipe
(02_ARQUIVOS/FONTS, a do coletar). Nas atrações antigas a pasta existe com outra grafia e as fontes ficam mais para
dentro: PABLO E LUISÃO/02ARQUIVOS/FONT/FONTS/Supra W03 BoldRoundedItalic.ttf. O After Effects diz só o nome PostScript
(SupraW03-BoldRoundedItalic), e o arquivo se chama de outro jeito.

Esta regra diz onde procurar e como casar o nome; quem lê as pastas e os arquivos é quem chama (o Node do painel ou,
num clique, o host).

ondeProcurar(raizes, sub, listar) → { fontes, arquivos }
  raizes: a pasta do projeto (a raiz da estrutura) e, depois, as de cima (o .aep fora da pasta de projetos);
  sub: o caminho da pasta de fontes na estrutura ('02_ARQUIVOS/FONTS'); listar(pasta) → os nomes das subpastas
  (null ou [] se não existe). Cada parte do caminho vale com a grafia que existir lá (02ARQUIVOS, 02 ARQUIVOS; FONT):
  o mesmo nome sem espaços, símbolos, acentos e caixa e, sem ele, o mesmo de longe (sem o número da frente e sem o
  plural), como o coletar (host/coletar.jsx: padFolderAlike). A primeira raiz que tem a primeira parte vale.
  fontes: a pasta de fontes (a parte que não existe fica com o nome da estrutura; sem nada, raizes[0] + sub);
  arquivos: a primeira parte do caminho, a que existe (02ARQUIVOS; a própria de fontes, se ela fica na raiz), onde se
  procura com subpastas; '' se não existe.
acharPasta(pai, nome, listar) → o nome da subpasta de 'pai' que é 'nome' com outra grafia, ou ''.
chaveDaFonte(nome) → o nome para casar ('SupraW03-BoldRoundedItalic' e 'Supra W03 BoldRoundedItalic' → 'supraw03boldroundeditalic').
chaveDoArquivo(nome) → a chave do nome do arquivo, sem a extensão.
ehArquivoDeFonte(nome) → .otf, .ttf, .ttc, .otc ou .dfont, e não oculto ('._x.ttf' do macOS na rede).

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O painel carrega por <script> (window.PAD_FONTES_DO_PROJETO,
usada por js/fontbank.js), o host por #include (padProjectFontsFolder, host/fontbank.jsx) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var ACENTOS = [
		[/[\u00C0-\u00C5]/g, 'A'], [/[\u00E0-\u00E5]/g, 'a'], [/[\u00C8-\u00CB]/g, 'E'], [/[\u00E8-\u00EB]/g, 'e'],
		[/[\u00CC-\u00CF]/g, 'I'], [/[\u00EC-\u00EF]/g, 'i'], [/[\u00D2-\u00D6]/g, 'O'], [/[\u00F2-\u00F6]/g, 'o'],
		[/[\u00D9-\u00DC]/g, 'U'], [/[\u00F9-\u00FC]/g, 'u'], [/\u00C7/g, 'C'], [/\u00E7/g, 'c'], [/\u00D1/g, 'N'], [/\u00F1/g, 'n'],
		[/[\u0300-\u036F]/g, ''] // o acento separado (NFD, como o macOS grava o nome)
	];
	var EXTENSOES = /\.(otf|ttf|ttc|otc|dfont)$/i;

	function semAcento(texto) {
		var s = String(texto == null ? '' : texto);

		for (var i = 0; i < ACENTOS.length; i++) s = s.replace(ACENTOS[i][0], ACENTOS[i][1]);

		return s;
	}

	function chaveDaFonte(nome) {
		return semAcento(nome).toLowerCase().replace(/[^a-z0-9]/g, '');
	}

	function chaveDoArquivo(nome) {
		return chaveDaFonte(String(nome == null ? '' : nome).replace(/^.*[\\\/]/, '').replace(/\.[^.]*$/, ''));
	}

	function ehArquivoDeFonte(nome) {
		var base = String(nome == null ? '' : nome).replace(/^.*[\\\/]/, '');

		return EXTENSOES.test(base) && base.charAt(0) != '.';
	}

	// como o padFolderKey do coletar: sem acentos, espaços e símbolos, em maiúsculas (02ARQUIVOS = 02_ARQUIVOS)
	function chaveDaPasta(nome) {
		return semAcento(nome).toUpperCase().replace(/[^A-Z0-9]/g, '');
	}

	// como o padFolderLoose: sem o número da frente e sem o plural (FONT = FONTS; 05 ARQUIVO = 02_ARQUIVOS)
	function pastaDeLonge(nome) {
		var key = chaveDaPasta(nome);
		var word = key.replace(/^\d+/, '');

		if (!word) return key;
		if (word.length > 3) {
			if (/NS$/.test(word)) word = word.replace(/NS$/, 'M');
			else if (/[RZL]ES$/.test(word)) word = word.replace(/ES$/, '');
			else word = word.replace(/S$/, '');
		}

		return word;
	}

	function acharPasta(pai, nome, listar) {
		var nomes = listar(pai) || [];
		var key = chaveDaPasta(nome);
		var longe = pastaDeLonge(nome);
		var achada = '';
		var i;

		for (i = 0; i < nomes.length; i++) {
			if (nomes[i] == nome) return nome;
		}
		for (i = 0; i < nomes.length; i++) {
			if (chaveDaPasta(nomes[i]) == key) return nomes[i];
		}
		// de longe: com duas ou mais (02 ARQUIVOS e 05 ARQUIVO), a primeira na ordem alfabética
		for (i = 0; i < nomes.length; i++) {
			if (pastaDeLonge(nomes[i]) != longe) continue;
			if (!achada || String(nomes[i]).toUpperCase() < String(achada).toUpperCase()) achada = nomes[i];
		}

		return achada;
	}

	function juntar(a, b) {
		var s = String(a);

		return s.charAt(s.length - 1) == '/' || s.charAt(s.length - 1) == '\\' ? s + b : s + '/' + b;
	}

	function ondeProcurar(raizes, sub, listar) {
		var partes = String(sub == null ? '' : sub).split('/');
		var limpas = [];
		var i;

		for (i = 0; i < partes.length; i++) {
			if (partes[i]) limpas.push(partes[i]);
		}

		if (!raizes || !raizes.length || !raizes[0] || !limpas.length) return { fontes: '', arquivos: '' };

		for (var r = 0; r < raizes.length; r++) {
			if (!raizes[r]) continue;

			var primeira = acharPasta(raizes[r], limpas[0], listar);

			if (!primeira) continue;

			var atual = juntar(raizes[r], primeira);
			var existe = true;
			var arquivos = atual; // a primeira parte (02ARQUIVOS): a de fontes e as outras, com subpastas

			for (i = 1; i < limpas.length; i++) {
				var nome = existe ? acharPasta(atual, limpas[i], listar) : '';

				if (!nome) {
					existe = false;
					nome = limpas[i];
				}
				atual = juntar(atual, nome);
			}

			return { fontes: atual, arquivos: arquivos };
		}

		return { fontes: juntar(raizes[0], limpas.join('/')), arquivos: '' };
	}

	var api = {
		ondeProcurar: ondeProcurar,
		acharPasta: acharPasta,
		chaveDaFonte: chaveDaFonte,
		chaveDoArquivo: chaveDoArquivo,
		ehArquivoDeFonte: ehArquivoDeFonte
	};

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_FONTES_DO_PROJETO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
