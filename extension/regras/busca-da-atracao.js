/*

---------------------------------------------------------------
> REGRA — a busca da atração pela claquete
---------------------------------------------------------------

A claquete digitada n'O PROJETISTA (e no criador de templates) acha a atração pelo nome, pelos padrões dela ou pela
pasta do projeto. Os textos são comparados pelo nome do .aep (sem acento, sem símbolos, em maiúsculas:
regras/tokens-do-caminho.js, nomeDoAep).

  chave(texto) → { f, s }: o texto em palavras, tudo junto em f, e em s um '1' onde começa cada palavra
    ('Mais Você' → { f: 'MAISVOCE', s: '10001000' })

  pontos(chave, palavras) → quanto a claquete (as palavras dela, em nomeDoAep) bate com o começo do nome (0: não bate)
    - completa (o nome inteiro abre a claquete): 1000 + o tamanho ('MAIS VOCE 30 10' → MAIS VOCE);
    - parcial (o começo do nome), palavra a palavra: cada palavra digitada é uma palavra do nome, na ordem; só a
      última pode estar pela metade (ainda digitando) ou a que vem antes de um número ('GREP 6 11' → G REPORTER), a
      partir de 3 letras. 'a nobre dama' não acha 'A NOBREZA DO AMOR'. uma letra sozinha no nome (o G de G REPORTER)
      pode emendar com a palavra seguinte.

  pontosNoMeio(chave, palavras) → os pontos do começo ou, sem eles, a partir de uma palavra do meio ('brasileiro'
    acha CAMPEONATO BRASILEIRO MASCULINO): entre 1 e 2, depois dos que começam com o digitado, e nunca a claquete inteira

  chavesDaPasta(caminho) → [chave] a pasta da atração no caminho do projeto, como mais um nome de busca:
    …/PROGRAMAS/BBB/BBB 2026/01 PROJETOS → BBB 2026 (sem a pasta de projetos e as de só ano; nenhuma quando o que sobra
    é uma pasta de cima, FILESERVER, PROGRAMAS, NOVELAS…)

  pelaClaquete(claquete, nomes) → a busca sem o índice na memória (o plano B do host): o maior nome (ou padrão) que,
    tudo junto, é o começo da claquete tudo junto, palavra a palavra ('MAIS VOCE 30 10' e ['MAIS VOCE'] → 8); 0 sem
    nenhum

  enter({ digitado, achadas, atracoes, tipoNoComeco }) → { passo, i } o que o Enter faz com o digitado, pela lista que a
    busca já mostra (a tabela em docs/projetista-fluxo.md). achadas: os nomes de tudo o que a busca achou; atracoes: os
    das linhas de ATRAÇÕES, na ordem da lista; tipoNoComeco: o digitado começa com um tipo ('vt reunião')
    - 'entra': uma só de nome igual (achadas[i]);
    - 'tipo': cria direto no tipo do começo;
    - 'marca': há parecida na lista: marca a primeira (atracoes[i]), e só o Enter de novo entra nela;
    - 'tipos': nada parecido: abre os tipos da atração nova (i: -1).

  parecida(nome, atracoes) → o índice da atração que já existe e fica no aviso da atração nova de nome `nome`: a
    primeira da lista ([{ name, noBase }]); -1 sem nenhuma. a do índice sem tipo (noBase) de nome igual não conta:
    escolher o tipo é entrar nela

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. Usa a PAD_TOKENS_DO_CAMINHO (pedida ao carregar). O painel
carrega por <script> (js/attractions.js; o modo de teste, js/mock-host.js, no lugar do PADX.projectLookup) e o teste em
Node por require: node extension/scripts/test-regras.js. O host inclui por #include (PADX.projectLookup, pelo
pelaClaquete).

*/

(function (root) {
	var TOKENS = root.PAD_TOKENS_DO_CAMINHO || (typeof module === 'object' && module && module.require ? module.require('./tokens-do-caminho.js') : null);

	if (!TOKENS) throw new Error('#PAD_099 - erro inesperado: falta a regra dos tokens do caminho (regras/tokens-do-caminho.js).');

	var PASTAS_DE_CIMA = /^(FILESERVER|PROGRAMAS|NOVELAS|SHOWS|ESPORTES|JORNALISMO|INSTITUCIONAL|FILMES|TITULOS)/i;

	function nome(texto) {
		return TOKENS.nomeDoAep(texto);
	}

	function chave(texto) {
		var palavras = nome(texto).split(' ');
		var f = '';
		var s = '';

		for (var i = 0; i < palavras.length; i++) {
			if (!palavras[i]) continue;
			f += palavras[i];
			s += '1' + new Array(palavras[i].length).join('0');
		}

		return { f: f, s: s };
	}

	function ehNumero(w) {
		return /^[0-9]/.test(w || '');
	}

	function pontos(key, words) {
		for (var kk = words.length; kk >= 1; kk--) {
			var seg = words.slice(0, kk);
			var q = seg.join('');

			if (key.f.indexOf(q) !== 0) continue;

			var bounds = {};
			var off = 0;
			var ok = true;

			for (var j = 0; j < kk - 1; j++) {
				off += seg[j].length;
				bounds[off] = true;
				if (key.s.charAt(off) !== '1') ok = false;
			}

			for (var p = 1; ok && p < q.length; p++) {
				if (key.s.charAt(p) === '1' && !bounds[p] && key.s.charAt(p - 1) !== '1') ok = false;
			}

			if (!ok) continue;
			if (q.length === key.f.length) return 1000 + q.length;
			if (q.length >= 3 && (kk === words.length || ehNumero(words[kk]))) return q.length;
		}

		return 0;
	}

	function pontosNoMeio(key, words) {
		var score = pontos(key, words);

		if (score || !words.length || words.join('').length < 3) return score;

		for (var i = 1; i < key.s.length; i++) {
			if (key.s.charAt(i) !== '1') continue;

			var mid = pontos({ f: key.f.slice(i), s: key.s.slice(i) }, words);

			if (mid) return 1 + (mid % 1000) / 100;
		}

		return 0;
	}

	function chavesDaPasta(caminho) {
		var all = String(caminho || '').replace(/\\/g, '/').split('/');
		var parts = [];

		for (var i = 0; i < all.length; i++) {
			if (all[i]) parts.push(all[i]);
		}

		while (parts.length && /^\d*[\s_-]*PROJETOS?$/i.test(nome(parts[parts.length - 1]).replace(/^(\d+)\s*/, '$1'))) parts.pop();
		while (parts.length && /^[\d\s_-]+$/.test(parts[parts.length - 1])) parts.pop();

		var last = parts[parts.length - 1] || '';

		return last && !PASTAS_DE_CIMA.test(nome(last)) ? [chave(last)] : [];
	}

	function pelaClaquete(claquete, nomes) {
		var words = nome(claquete).split(' ');
		var prefixes = {};
		var acc = '';
		var score = 0;
		var i;

		for (i = 0; i < words.length; i++) {
			acc += words[i];
			if (acc) prefixes[acc] = true;
		}

		for (i = 0; i < (nomes || []).length; i++) {
			var k = nome(nomes[i]).replace(/\s+/g, '');

			if (k && prefixes[k] === true && k.length > score) score = k.length;
		}

		return score;
	}

	function enter(o) {
		var alvo = nome(o.digitado);
		var achadas = o.achadas || [];
		var iguais = [];

		for (var i = 0; i < achadas.length; i++) {
			if (alvo && nome(achadas[i]) === alvo) iguais.push(i);
		}

		if (iguais.length === 1) return { passo: 'entra', i: iguais[0] };
		if (o.tipoNoComeco) return { passo: 'tipo', i: -1 };
		if (o.atracoes && o.atracoes.length) return { passo: 'marca', i: 0 };

		return { passo: 'tipos', i: -1 };
	}

	function parecida(nova, atracoes) {
		for (var i = 0; i < (atracoes || []).length; i++) {
			if (!(atracoes[i].noBase && nome(atracoes[i].name) === nome(nova))) return i;
		}

		return -1;
	}

	var api = {
		chave: chave,
		pontos: pontos,
		pontosNoMeio: pontosNoMeio,
		chavesDaPasta: chavesDaPasta,
		pelaClaquete: pelaClaquete,
		enter: enter,
		parecida: parecida
	};

	root.PAD_BUSCA_DA_ATRACAO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
