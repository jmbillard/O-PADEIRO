/*

---------------------------------------------------------------
> REGRA — o nome digitado entra no tipo
---------------------------------------------------------------

No projeto novo, a pessoa digita um nome e escolhe o tipo (o chip). O texto digitado nunca some: ele vira a pasta do
projeto dentro do caminho do tipo. O que muda é o lugar dele, pela forma do caminho do tipo:

  sem-tipo         nenhum tipo na configuração: a pasta é livre (projeto sem tipo…); o nome é o digitado
  atracao          …/{atracao}: o nome vira a atração nova (a pasta dela é a última do caminho)
  atracao-niveis   …/{atracao}/{ano}/…: o nome vira a atração nova; os níveis do caminho vêm depois dela
  fixo             sem {atracao} (CARNAVAL/CARNAVAL {ano}): o caminho do tipo é a pasta da atração e o nome vira a
                   pasta dentro dela (CARNAVAL {ano}/TITA), o mesmo que digitar CARNAVAL/TITA no campo

Exceção: o tipo com padrão do .aep (a aba TIPOS DE PROJETO > ARQUIVO) e sem {atracao} no caminho. O nome que o arquivo teria
(arquivo, já preenchido pelo chamador, sem o .aep) entra no lugar do texto digitado, e a regra segue com ele (a pasta
dentro da pasta do tipo). Num tipo com {atracao} e padrão do .aep, o texto continua sendo a atração: o arquivo já sai do
padrão com a atração (decisão em aberto em docs/projetista-fluxo.md).

Sem nome digitado: o tipo fixo abre as pastas dele (campo "TIPO/"); os outros pedem o nome. Num tipo fixo, o nome que já
é uma pasta ali dentro entra nela (sem pasta nova); o que não é vira pasta nova. O passo seguinte é o o que é; quando o
campo ainda tem pastas para escolher (o tipo fixo sem nome), é a lista de pastas.

Não vai ao disco: quem chama passa as pastas que existem dentro do caminho do tipo (existentes, só o tipo fixo usa), o nome
do arquivo do tipo (arquivo, '' sem padrão do .aep) e a chave de comparação (sem acento e caixa; sem ela, só a caixa e os espaços). A tabela inteira, com todas as entradas,
está em docs/projetista-fluxo.md.

  decidir({ pattern: '…/CARNAVAL {ano}', label: 'CARNAVAL', nome: 'TITA', existentes: ['GLOBELEZA'] })
    → { forma: 'fixo', entidade: 'pasta-no-tipo', campo: 'CARNAVAL/TITA/', nova: true, passo: 'o-que-e' }

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global
PAD_ENTRADA_NO_TIPO), o painel por <script> e o teste em Node por require: node extension/scripts/test-regras.js.

*/

(function (root) {
	function chaveSimples(text) {
		return String(text == null ? '' : text).replace(/^\s+|\s+$/g, '').replace(/\s+/g, ' ').toUpperCase();
	}

	// a forma do caminho do tipo (veja o topo)
	function forma(pattern) {
		var p = String(pattern == null ? '' : pattern);
		var at = p.indexOf('{atracao}');

		if (!p) return 'sem-tipo';
		if (at < 0) return 'fixo';

		return /[^\\\/\s]/.test(p.slice(at + '{atracao}'.length)) ? 'atracao-niveis' : 'atracao';
	}

	// → { forma, entidade, campo, nova, passo }
	//   entidade: 'atracao-nova' | 'pasta-no-tipo' | 'pasta-existente' | 'tipo' | 'pasta-livre' | 'nenhuma'
	//   campo: o texto do campo (a claquete) depois de escolher o tipo
	//   nova: o que o campo nomeia é pasta nova (criada com o projeto)
	//   (com arquivo, no tipo fixo, o nome do campo é o do arquivo e não o digitado)
	//   passo: 'o-que-e' | 'lista-de-pastas' | 'pedir-nome' | 'escolher-pasta'
	function decidir(a) {
		var f = forma(a.pattern);
		var chave = a.chave || chaveSimples;
		var nome = chaveSimples(a.nome);
		var arquivo = chaveSimples(a.arquivo);
		var label = chaveSimples(a.label);
		var lista = a.existentes || [];

		if (f == 'sem-tipo') return { forma: f, entidade: 'pasta-livre', campo: nome, nova: false, passo: 'escolher-pasta' };

		if (f == 'fixo') {
			if (!nome) return { forma: f, entidade: 'tipo', campo: label + '/', nova: false, passo: 'lista-de-pastas' };
			if (arquivo) nome = arquivo; // o tipo tem padrão do .aep: o nome do arquivo no lugar do digitado

			for (var i = 0; i < lista.length; i++) {
				if (chave(lista[i]) == chave(nome)) return { forma: f, entidade: 'pasta-existente', campo: label + '/' + nome + '/', nova: false, passo: 'o-que-e' };
			}

			return { forma: f, entidade: 'pasta-no-tipo', campo: label + '/' + nome + '/', nova: true, passo: 'o-que-e' };
		}

		if (!nome) return { forma: f, entidade: 'nenhuma', campo: '', nova: false, passo: 'pedir-nome' };

		return { forma: f, entidade: 'atracao-nova', campo: nome + '/', nova: true, passo: 'o-que-e' };
	}

	var api = { forma: forma, decidir: decidir };

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_ENTRADA_NO_TIPO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
