/*

---------------------------------------------------------------
> REGRA — os tokens do caminho e o nome do .aep
---------------------------------------------------------------

Os caminhos dos tipos de projeto (configuração > TIPOS DE PROJETO: a pasta, o output e o nome do .aep) e as pastas de
output dos templates levam tokens entre chaves ({atracao}, {ano}…), trocados na hora de criar. O PROJETISTA e o
criador de templates trocam no painel; o host troca nas pastas de output do template (o preencher).

  TOKENS → os tokens do caminho: atracao, ano, mes, mes_extenso, proximo_mes, proximo_mes_num, ano_proximo_mes, tipo,
    letra, o_que_e, ano_producao e designer
  ANTIGOS → { antigo: novo }: os tokens com o nome antigo, lidos por compatibilidade nos caminhos já salvos
    ({categoria} é o {tipo}, {usuario} é o {designer})
  DO_OUTPUT → os tokens que o host troca nas pastas de output do template: os de data e o {atracao}
  MESES → os meses por extenso como os nomes de pasta: em maiúsculas e sem acento (MARCO)

  valores(data, o) → { token: texto }: os de data sempre, pela data (Date) e pelas escolhas de o:
      o.ano → o ano do projeto escolhido n'O PROJETISTA ({ano} e {ano_proximo_mes}); sem ele, o da data (e, em
        dezembro, o {ano_proximo_mes} é o que vem)
      o.mes → { index: 0-11, year }: o mês do card do Trello, que vale mais que a data (JANEIRO NA GLOBO: os tokens de
        mês e de ano são os de janeiro)
    e os outros só quando o os traz, como vierem (quem chama já passa o nome limpo): atracao, tipo, letra, designer,
    ano_producao, o_que_e. Os nomes antigos valem o mesmo que os novos

  preencher(padrao, valores) → o padrão com os tokens trocados; o token sem valor fica como está. Com o
    ano_producao vazio (o filme sem o ano), o token sai junto dos parênteses ou colchetes em volta e do espaço antes

  nomeDoAep(texto) → o nome para arquivos e pastas: sem acento e sem símbolos, em maiúsculas, com um espaço entre as
    palavras (NÃO! NÃO OLHE! → NAO NAO OLHE; ESPAÑA → ESPANA; o acento separado do Mac também sai)

  nomeDoAepComAno(texto) → o mesmo, mas o ano de produção de um filme fica entre parênteses (NAO NAO OLHE (2022)
    CHAMADA): só um ano de 4 algarismos sozinho nos parênteses; o resto dos parênteses sai como qualquer símbolo

  nomeDoProjeto({ atracao, quadro, fileName, what }) → o nome do .aep d'O PROJETISTA (sem o .aep), pelo nomeDoAepComAno:
    o último nível do quadro (DANÇA DOS FAMOSOS/FINAL → FINAL) + o que é; sem quadro, o nome do tipo (TIPOS DE PROJETO
    > ARQUIVO) com o o que é no lugar do {o_que_e} (ou no fim, sem o token); sem os dois, a atração + o que é

  letra(titulo) → a primeira letra do título sem o artigo (O, A, OS, AS, UM, UMA, UNS, UMAS, THE, AN), ou # para
    números e símbolos ({letra}: a pasta da letra dos filmes)

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (PAD_TOKENS_DO_CAMINHO: as pastas
de output do template, o nome do .aep d'O PROJETISTA; regras/configuracao.js confere os tokens dos tipos), o painel
por <script> (js/attractions.js, a prévia da configuração, a barra de tokens do output) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var TEXTO = root.PAD_TEXTO || (typeof module === 'object' && module && module.require ? module.require('./texto.js') : null);

	if (!TEXTO) throw new Error('#PAD_099 - erro inesperado: falta a regra do texto (regras/texto.js).');

	var TOKENS = ['atracao', 'ano', 'mes', 'mes_extenso', 'proximo_mes', 'proximo_mes_num', 'ano_proximo_mes', 'tipo', 'letra', 'o_que_e', 'ano_producao', 'designer'];
	var ANTIGOS = { categoria: 'tipo', usuario: 'designer' };
	var DO_OUTPUT = ['ano', 'mes', 'mes_extenso', 'proximo_mes', 'proximo_mes_num', 'ano_proximo_mes', 'atracao'];
	var MESES = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
	var DADOS = ['atracao', 'tipo', 'letra', 'designer', 'ano_producao', 'o_que_e'];
	var ARTIGOS = { O: true, A: true, OS: true, AS: true, UM: true, UMA: true, UNS: true, UMAS: true, THE: true, AN: true };

	function dois(n) {
		return (n < 10 ? '0' : '') + n;
	}

	function valores(data, o) {
		o = o || {};

		var m = data.getMonth();
		var ano = o.ano ? String(o.ano) : '';
		var v = {
			ano: ano || String(data.getFullYear()),
			mes: dois(m + 1),
			mes_extenso: MESES[m],
			proximo_mes: MESES[(m + 1) % 12],
			proximo_mes_num: dois((m + 1) % 12 + 1),
			ano_proximo_mes: ano || String(data.getFullYear() + (m == 11 ? 1 : 0))
		};
		var i;

		for (i = 0; i < DADOS.length; i++) {
			if (o[DADOS[i]] != null) v[DADOS[i]] = String(o[DADOS[i]]);
		}

		if (o.mes && o.mes.index >= 0) {
			v.ano = v.ano_proximo_mes = String(o.mes.year);
			v.mes = v.proximo_mes_num = dois(o.mes.index + 1);
			v.mes_extenso = v.proximo_mes = MESES[o.mes.index];
		}

		for (var antigo in ANTIGOS) {
			if (ANTIGOS.hasOwnProperty(antigo) && v[ANTIGOS[antigo]] != null) v[antigo] = v[ANTIGOS[antigo]];
		}

		return v;
	}

	function preencher(padrao, v) {
		var p = String(padrao == null ? '' : padrao);

		if (v.ano_producao === '') p = p.replace(/\s*[\(\[]\s*\{ano_producao\}\s*[\)\]]/g, '').replace(/\s*\{ano_producao\}/g, '');

		return p.replace(/\{(\w+)\}/g, function (all, key) {
			return v.hasOwnProperty(key) && v[key] != null ? v[key] : all;
		});
	}

	function nomeDoAep(texto) {
		return String(texto == null ? '' : texto)
			.toUpperCase()
			.replace(/[\u00C0-\u00C5]/g, 'A')
			.replace(/\u00C7/g, 'C')
			.replace(/[\u00C8-\u00CB]/g, 'E')
			.replace(/[\u00CC-\u00CF]/g, 'I')
			.replace(/\u00D1/g, 'N')
			.replace(/[\u00D2-\u00D6]/g, 'O')
			.replace(/[\u00D9-\u00DC]/g, 'U')
			.replace(/[\u00DD\u0178]/g, 'Y')
			.replace(/[\u0300-\u036f]/g, '')
			.replace(/[^A-Z0-9]+/g, ' ')
			.replace(/^\s+|\s+$/g, '');
	}

	function nomeDoAepComAno(texto) {
		var rest = String(texto == null ? '' : texto);
		var re = /\((\d{4})\)/;
		var out = [];
		var m;

		// um ano por vez (o split com grupo não é confiável no ExtendScript)
		while ((m = re.exec(rest)) != null) {
			var antes = nomeDoAep(rest.substring(0, m.index));

			if (antes) out.push(antes);
			out.push('(' + m[1] + ')');
			rest = rest.substring(m.index + m[0].length);
		}

		rest = nomeDoAep(rest);
		if (rest) out.push(rest);

		return out.join(' ');
	}

	var semPontas = TEXTO.trim;

	function nomeDoProjeto(a) {
		var levels = semPontas(a.quadro).split('/');
		var last = semPontas(levels[levels.length - 1]);
		var custom = semPontas(a.fileName);
		var what = a.what || '';

		if (!last && custom.indexOf('{o_que_e}') >= 0) return nomeDoAepComAno(custom.split('{o_que_e}').join(' ' + what + ' '));

		return nomeDoAepComAno((last || custom.split('{o_que_e}').join(' ') || a.atracao || '') + ' ' + what);
	}

	function letra(titulo) {
		var words = nomeDoAep(titulo).split(' ');

		if (words.length > 1 && ARTIGOS.hasOwnProperty(words[0])) words.shift();

		var c = (words[0] || '').charAt(0);

		return /[A-Z]/.test(c) ? c : '#';
	}

	var api = {
		TOKENS: TOKENS,
		ANTIGOS: ANTIGOS,
		DO_OUTPUT: DO_OUTPUT,
		MESES: MESES,
		valores: valores,
		preencher: preencher,
		nomeDoAep: nomeDoAep,
		nomeDoAepComAno: nomeDoAepComAno,
		nomeDoProjeto: nomeDoProjeto,
		letra: letra
	};

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_TOKENS_DO_CAMINHO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
