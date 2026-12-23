/*

---------------------------------------------------------------
> REGRA — juntar as seções da configuração da equipe
---------------------------------------------------------------

Duas pessoas com O PRODUTOR aberto: cada uma salva só as seções que mudou, e a que salva depois junta as dela com o que
está na rede agora. Três versões de cada seção: a base (o que a pessoa leu ao abrir), a minha (o que ela quer salvar) e a
da rede (o que está no arquivo agora).

  - só a minha mudou: grava a minha;
  - só a da rede mudou, ou nenhuma: fica a da rede;
  - as duas mudaram para o mesmo valor: nada a fazer;
  - as duas mudaram, para valores diferentes: conflito. Não grava; quem decide é a pessoa. Confirmado gravar por cima, a
    base passa a ser a da rede de que ela foi avisada, e a mesma conta grava (ou acha outro conflito, se mudou de novo).

Sem a base (não se sabe de onde a pessoa partiu), a minha diferente da rede é conflito: nada é gravado por cima do que
ela não viu.

  iguais(a, b) → o mesmo valor? a ordem dos campos e o campo que falta (undefined) não contam; a ordem das listas conta
  juntar(base, minhas, rede) → { gravar, daRede, iguais, conflitos }: os nomes das seções de 'minhas', em cada caso
  noDocumento(tabela, doc, minhas, base) → { doc, gravadas, conflitos }: o mesmo com o documento da equipe (doc, que não
    muda) e os campos do painel ({ campo: valor }); tabela: a PAD_CONFIGURACAO. As versões são comparadas limpas (o espaço a
    mais não é uma mudança). Lança a mensagem da limpeza se uma das minhas não serve. Gravar uma seção não muda o valor
    das outras: a que saía da reserva (o webhook achado pelo endereço da busca) é gravada com o valor que tinha

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global
PAD_JUNTAR_SECOES), o painel por <script> (window.PAD_JUNTAR_SECOES) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	function has(obj, key) {
		return obj != null && Object.prototype.hasOwnProperty.call(obj, key);
	}

	function isArray(value) {
		return Object.prototype.toString.call(value) === '[object Array]';
	}

	function iguais(a, b) {
		var k, i;

		if (a === b) return true;
		if (a == null || b == null || typeof a != 'object' || typeof b != 'object' || isArray(a) !== isArray(b)) return false;

		if (isArray(a)) {
			if (a.length !== b.length) return false;

			for (i = 0; i < a.length; i++) {
				if (!iguais(a[i], b[i])) return false;
			}

			return true;
		}

		for (k in a) {
			if (has(a, k) && !iguais(a[k], has(b, k) ? b[k] : undefined)) return false;
		}
		for (k in b) {
			if (has(b, k) && b[k] !== undefined && !has(a, k)) return false;
		}

		return true;
	}

	function juntar(base, minhas, rede) {
		var out = { gravar: [], daRede: [], iguais: [], conflitos: [] };

		for (var nome in minhas) {
			if (!has(minhas, nome)) continue;

			if (iguais(minhas[nome], rede[nome])) out.iguais.push(nome);
			else if (!has(base, nome)) out.conflitos.push(nome);
			else if (iguais(minhas[nome], base[nome])) out.daRede.push(nome);
			else if (iguais(rede[nome], base[nome])) out.gravar.push(nome);
			else out.conflitos.push(nome);
		}

		return out;
	}

	// o valor como a limpeza o deixa, para comparar; o que não passa nela (a lista vazia de produções) fica como está
	function limpo(tabela, nome, valor) {
		try {
			return tabela.limpar(nome, valor);
		} catch (err) {
			return valor;
		}
	}

	function noDocumento(tabela, doc, minhas, base) {
		var campos = tabela.CAMPOS_DO_PAINEL;
		var a = {};
		var b = {};
		var rede = {};
		var valores = {};
		var campo, nome, out, r, antes, i;

		for (campo in minhas) {
			if (!has(minhas, campo) || !has(campos, campo) || minhas[campo] == null) continue;

			nome = campos[campo];
			a[campo] = tabela.limpar(nome, minhas[campo]);
			rede[campo] = limpo(tabela, nome, tabela.lerDe(doc, nome));
			if (has(base, campo)) b[campo] = limpo(tabela, nome, base[campo]);
		}

		r = juntar(b, a, rede);

		for (i = 0; i < r.gravar.length; i++) valores[campos[r.gravar[i]]] = a[r.gravar[i]];

		out = tabela.aplicar(doc, valores);

		for (campo in campos) {
			if (!r.gravar.length || !has(campos, campo) || has(valores, campos[campo])) continue;

			nome = campos[campo];
			antes = tabela.lerDe(doc, nome);

			if (!iguais(antes, tabela.lerDe(out, nome))) valores[nome] = antes;
		}

		return { doc: tabela.aplicar(doc, valores), gravadas: r.gravar, conflitos: r.conflitos };
	}

	var api = { iguais: iguais, juntar: juntar, noDocumento: noDocumento };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_JUNTAR_SECOES = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
