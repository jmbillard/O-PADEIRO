/*

---------------------------------------------------------------
> REGRA — o destino de um arquivo na migração da pasta
---------------------------------------------------------------

A escada da migração (Migrar a pasta, host/migrate.jsx): para cada arquivo lido na pasta do projeto, o tipo e o
caminho novo (relativo à raiz), na ordem em que o host decide:

  1. o .aep aberto                  → a pasta dos projetos, na mesma subpasta de antes
  2. dentro de uma pasta lixo       → os externos, com o caminho de antes (autosave, OLD, NÃO VALE…)
  3. outro projeto do After          → a pasta dos projetos (other: true)
  4. usado pelo projeto, com pasta  → a pasta do tipo do item (e a sequência, se é uma)
  5. dentro de uma pasta de render  → a pasta das saídas (SAIDAS, OUTPUT, RENDER…)
  6. fonte numa pasta de fontes     → a pasta das fontes
  7. o resto                        → os externos, com o caminho de antes (o que já está nos externos fica)

  destino({ rel: '01 PROJETOS/versoes/x.aep', top: '01 PROJETOS' }, { eOProjeto: true, destinos: { projeto: '01_PROJETOS' }, … })
    → { from: '01 PROJETOS/versoes/x.aep', to: '01_PROJETOS/versoes/x.aep', type: 'projeto', project: true, … }

O que depende do disco ou da configuração vem pronto de quem chama: se é o .aep aberto, o item do After que usa o
arquivo, se ele já está na pasta dos externos, se a pasta de cima é de render, se a pasta dele é de fontes, a pasta de
cada tipo e os destinos.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. Usa a regra da pasta lixo (regras/pasta-lixo.js), pedida ao
carregar. O host carrega por #include (a variável global PAD_DESTINO_NA_MIGRACAO) e o teste em Node por require:
node extension/scripts/test-regras.js.

*/

(function (root) {
	var LIXO = root.PAD_PASTA_LIXO || (typeof module === 'object' && module && module.require ? module.require('./pasta-lixo.js') : null);

	if (!LIXO) throw new Error('#PAD_099 - erro inesperado: falta a regra da pasta lixo (regras/pasta-lixo.js).');

	var FONTE = /\.(otf|ttf|ttc|otc|woff2?|pfb|pfm|dfont)$/i;
	var PROJETO = /\.(aep|aet|aepx)$/i;

	// alguma pasta do caminho (não o arquivo) é lixo
	function naPastaLixo(rel) {
		var parts = rel.split('/');

		for (var i = 0; i < parts.length - 1; i++) {
			if (LIXO.ehLixo(parts[i])) return true;
		}

		return false;
	}

	// f: { rel, top }
	// c: { eOProjeto, usado ({ kind, id, first, seq } ou null), naPastaDosExternos, pastaDeRender, pastaDeFontes,
	//      pastaDoTipo(kind) → caminho ou null, destinos: { projeto, saidas, fontes, externos } }
	function destino(f, c) {
		var name = f.rel.replace(/^.*\//, '');
		var u = c.usado || null;
		var op = { from: f.rel, to: '', type: 'externos', top: f.top, id: 0, first: false, project: false };
		var noTipo = u ? c.pastaDoTipo(u.kind) : null;

		// os projetos mantêm a subpasta em que estavam (01 PROJETOS/versoes/x.aep → 01_PROJETOS/versoes/x.aep): só a
		// pasta de cima muda
		var below = f.top == '' ? name : f.rel.split('/').slice(1).join('/');

		// o que já está na pasta dos externos fica onde está; o resto entra nela com o caminho de antes
		var nosExternos = c.naPastaDosExternos ? f.rel : c.destinos.externos + '/' + f.rel;

		if (c.eOProjeto) {
			op.type = 'projeto';
			op.project = true;
			op.to = c.destinos.projeto + '/' + below;
		} else if (naPastaLixo(f.rel)) {
			op.to = nosExternos;
		} else if (PROJETO.test(name)) {
			op.type = 'projeto';
			op.other = true;
			op.to = c.destinos.projeto + '/' + below;
		} else if (noTipo != null) {
			op.type = u.kind;
			op.id = u.id;
			op.first = u.first;
			op.to = noTipo + (u.seq ? '/' + u.seq : '') + '/' + name;
		} else if (f.top != '' && c.pastaDeRender) {
			op.type = 'saidas';
			op.to = c.destinos.saidas + '/' + f.rel.split('/').slice(1).join('/');
		} else if (FONTE.test(name) && f.rel.indexOf('/') >= 0 && c.pastaDeFontes) {
			op.type = 'fontes';
			op.to = c.destinos.fontes + '/' + name;
		} else {
			if (u) {
				op.id = u.id;
				op.first = u.first;
			}
			op.to = nosExternos;
		}

		return op;
	}

	var api = { destino: destino, naPastaLixo: naPastaLixo, FONTE: FONTE, PROJETO: PROJETO };

	root.PAD_DESTINO_NA_MIGRACAO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
