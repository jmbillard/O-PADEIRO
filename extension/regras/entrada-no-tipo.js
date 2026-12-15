/*

---------------------------------------------------------------
> REGRA — o nome digitado entra no tipo
---------------------------------------------------------------

No projeto novo (e no editor), a pessoa digita um nome e escolhe o tipo (o chip). O texto digitado nunca some, menos
no tipo fixo com padrão do .aep (veja abaixo). O lugar dele depende da forma do caminho do tipo:

  atracao          …/{atracao}: o nome vira a atração (a nova, ou a que já existe nesse tipo com o mesmo nome)
  atracao-niveis   …/{atracao}/{ano}/…: o mesmo; os níveis do caminho vêm depois dela
  fixo             sem {atracao} (CARNAVAL/CARNAVAL {ano}): o tipo é ele mesmo a atração e o nome vira um quadro dentro
                   da pasta do tipo (CARNAVAL {ano}/TITA), o mesmo que digitar CARNAVAL/TITA no campo

No tipo fixo:
  - a palavra do tipo no começo sai ("carnaval tita" → TITA); o nome igual ao tipo ("carnaval") é o mesmo que sem nome;
  - sem nome, o campo fica TIPO/ e mostra as pastas do tipo;
  - com padrão do .aep (a aba TIPOS DE PROJETO > ARQUIVO), o nome do arquivo vem só do padrão: o campo fica com o tipo
    (a pasta do tipo, sem quadro) e o texto digitado sai (JANEIRO NA GLOBO.aep). Com {o_que_e} no padrão, o o que é
    fica vazio, para a pessoa preencher.
No tipo com {atracao}, o nome igual ao tipo ("fim de ano" no FIM DE ANO) não cria a atração FIM DE ANO: fica como sem nome
(pedir-nome), com o texto no campo, esperando o nome da atração. Só vale se não existe uma atração com esse nome no tipo.
A barra no texto é nível, como no campo ("tita/2026" → TITA/2026). Os níveis saem pela função pasta do chamador (no
painel, sem acento e em maiúsculas); sem ela, só em maiúsculas e sem espaços sobrando.

→ { forma, campo, atracao, existente, passo }
  campo      o texto do campo (a claquete), com a barra no fim; '' em pedir-nome
  atracao    a atração do campo (no fixo, o nome do tipo)
  existente  a atração que já existe nesse tipo (um dos nomes de atracoes), ou ''
  passo      'pedir-nome': o tipo com {atracao} sem nome (o foco volta ao campo)
             'pastas': o campo entra; o walkPath do painel mostra as pastas do último nível e, sem pastas dentro, recolhe
               para o o que é. Se cada nível existe ou é pasta nova também é com o walkPath
             'o-que-e': o campo recolhe e segue para o o que é, mesmo com pastas dentro

Não vai ao disco: quem chama passa as atrações achadas desse tipo (atracoes, os nomes), se o tipo tem padrão do .aep
(arquivo: true ou false) e as funções de chave (comparação), pasta e nomeDaAtracao. A tabela inteira
está em docs/projetista-fluxo.md.

  decidir({ pattern: '…/CARNAVAL {ano}', label: 'CARNAVAL', nome: 'carnaval tita' })
    → { forma: 'fixo', campo: 'CARNAVAL/TITA/', atracao: 'CARNAVAL', existente: '', passo: 'pastas' }

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. Só o painel usa (por <script>); o host inclui por #include,
como toda regra do ADR, e não chama. O teste em Node é por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	function chaveSimples(text) {
		return String(text == null ? '' : text).replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ').toUpperCase();
	}

	// a forma do caminho do tipo (veja o topo)
	function forma(pattern) {
		var p = String(pattern == null ? '' : pattern);
		var at = p.indexOf('{atracao}');

		if (at < 0) return 'fixo';

		return /[^\\\/\s]/.test(p.slice(at + '{atracao}'.length)) ? 'atracao-niveis' : 'atracao';
	}

	// os níveis do texto: as barras separam, menos a de uma data (QUEM AMA 17/11: o 17/11 fica junto), como no campo
	function niveis(text) {
		var t = String(text == null ? '' : text);
		var parts = [''];

		for (var i = 0; i < t.length; i++) {
			var ch = t.charAt(i);

			if (ch == '/' && !(/\d/.test(t.charAt(i - 1)) && /\d/.test(t.charAt(i + 1)))) parts.push('');
			else parts[parts.length - 1] += ch;
		}

		return parts;
	}

	// o primeiro nível sem as palavras do tipo no começo ("CARNAVAL TITA" no CARNAVAL → "TITA")
	function semOTipo(nivel, label, chave) {
		var tipo = chave(label).split(' ');
		var words = chaveSimples(nivel).split(' ');

		if (words.length < tipo.length) return nivel;
		for (var i = 0; i < tipo.length; i++) {
			if (chave(words[i]) != tipo[i]) return nivel;
		}

		return words.slice(tipo.length).join(' ');
	}

	function decidir(a) {
		var f = forma(a.pattern);
		var chave = a.chave || chaveSimples;
		var pasta = a.pasta || chaveSimples;
		var label = chaveSimples(a.label);
		var lista = niveis(a.nome);
		var fixo = f == 'fixo';
		var brutos = []; // os níveis com texto, como foram digitados
		var nomes = []; // os mesmos, pela função pasta

		if (fixo) lista[0] = semOTipo(lista[0], label, chave);
		for (var i = 0; i < lista.length; i++) {
			if (!chaveSimples(lista[i])) continue;
			brutos.push(lista[i]);
			nomes.push(pasta(lista[i]));
		}

		var r = { forma: f, campo: '', atracao: '', existente: '', passo: 'pastas' };

		if (fixo) {
			r.atracao = label;
			if (nomes.length && a.arquivo) {
				r.campo = label + '/';
				r.passo = 'o-que-e';

				return r;
			}
			r.campo = label + '/' + (nomes.length ? nomes.join('/') + '/' : '');

			return r;
		}

		if (!nomes.length) {
			r.passo = 'pedir-nome';

			return r;
		}

		var atracoes = a.atracoes || [];

		r.atracao = (a.nomeDaAtracao || pasta)(brutos[0]);
		for (var k = 0; k < atracoes.length; k++) {
			if (chave(atracoes[k]) == chave(r.atracao)) r.existente = atracoes[k];
		}

		// o nome igual ao tipo (FIM DE ANO no FIM DE ANO) não é uma atração: fica como sem nome, esperando o nome dela
		if (!r.existente && chave(brutos[0]) == chave(label)) {
			r.atracao = '';
			r.passo = 'pedir-nome';

			return r;
		}
		if (r.existente) r.atracao = chaveSimples(r.existente);
		r.campo = [r.atracao].concat(nomes.slice(1)).join('/') + '/';

		return r;
	}

	var api = { forma: forma, niveis: niveis, decidir: decidir };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_ENTRADA_NO_TIPO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
