/*

---------------------------------------------------------------
> O PADEIRO — o formato dos webhooks d'O PROJETISTA (o contrato)
---------------------------------------------------------------

O formato das respostas dos três webhooks do n8n que O PROJETISTA lê (projetos-recentes, filmes-recentes e buscar):
para cada lista, os campos que o padeiro usa, o tipo de cada um e, quando importa, o formato do valor (o tamanho do
id, o link curto do Trello). As respostas gravadas ao lado (buscar.json, filmes-recentes.json e
projetos-recentes.json) têm esse formato, com todos os valores trocados por fictícios: nomes, caminhos, ids, links e
designers. Nada daqui é dado de verdade.

Quem usa:
  - test-contrato-dos-webhooks.js: passa as respostas gravadas pelo código do painel e do host;
  - conferir-webhooks-reais.js: lê os webhooks de verdade e confere que a resposta ainda tem este formato.

Tipos: 'string', 'number', 'boolean', 'null', 'object', 'array'; 'a|b' aceita os dois. opcional: o campo pode faltar
em algum item (no buscar real, o card sem designer, a atração sem pasta).

*/

const LINK_CURTO_DO_TRELLO = /^https:\/\/trello\.com\/c\/[A-Za-z0-9]{8}$/;
const ID_DO_CARD = /^[0-9a-f]{24}$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const ID_DO_TEABLE = /^rec[A-Za-z0-9]{16}$/;

module.exports = {
	'projetos-recentes': {
		arquivo: 'projetos-recentes.json',
		topo: { atualizado_em: 'string', projetos: 'array' },
		listas: {
			projetos: {
				nome: { tipo: 'string' },
				aep: { tipo: 'string', formato: /\.aep$/i },
				designer: { tipo: 'string' },
				sigla: { tipo: 'string' },
				login: { tipo: 'string' },
				quando: { tipo: 'string', formato: /^\d{4}-\d{2}-\d{2}T/ },
				momento: { tipo: 'string', formato: /^(criado|aberto|alterado)$/ }
			}
		}
	},
	'filmes-recentes': {
		arquivo: 'filmes-recentes.json',
		topo: { atualizado_em: 'string', filmes: 'array' },
		listas: {
			filmes: {
				exibicao_id: { tipo: 'string', formato: ID_DO_TEABLE },
				filme_id: { tipo: 'string', formato: ID_DO_TEABLE },
				titulo: { tipo: 'string' },
				ano: { tipo: 'number|null' },
				pasta: { tipo: 'string' },
				projeto: { tipo: 'object' },
				output: { tipo: 'object' },
				exibicao: { tipo: 'string', formato: DIA },
				sessao: { tipo: 'string' },
				inedito: { tipo: 'boolean' },
				// o card do filme: hoje o link curto (o card de filme do buscar traz o id longo; O PROJETISTA liga os
				// dois pelo título ou pela sessão e o dia na claquete: attractions.js, cardFilm)
				trello: { tipo: 'string', formato: LINK_CURTO_DO_TRELLO },
				poster: { tipo: 'string|null' }
			}
		}
	},
	buscar: {
		arquivo: 'buscar.json',
		topo: { v: 'number', stamp: 'string', teams: 'array', filmes: 'array', trello: 'array', atracoes: 'array', generated: 'string' },
		listas: {
			atracoes: {
				name: { tipo: 'string' },
				cat: { tipo: 'string', opcional: true },
				out: { tipo: 'string', opcional: true },
				proj: { tipo: 'string', opcional: true },
				pattern: { tipo: 'array', opcional: true }
			},
			filmes: {
				name: { tipo: 'string' },
				out: { tipo: 'string' },
				year: { tipo: 'string', opcional: true, formato: /^\d{4}$/ }
			},
			trello: {
				at: { tipo: 'string', formato: DIA },
				claq: { tipo: 'string' },
				card: { tipo: 'string', formato: ID_DO_CARD },
				atr: { tipo: 'string', opcional: true },
				des: { tipo: 'string', opcional: true },
				st: { tipo: 'string', opcional: true },
				red: { tipo: 'string', opcional: true },
				ed: { tipo: 'string', opcional: true },
				fil: { tipo: 'boolean', opcional: true },
				filmeTitulo: { tipo: 'string', opcional: true },
				fim: { tipo: 'boolean', opcional: true }
			},
			teams: {
				at: { tipo: 'string' },
				msg: { tipo: 'string' },
				chat: { tipo: 'string' },
				from: { tipo: 'string' },
				path: { tipo: 'string' },
				role: { tipo: 'string' }
			}
		}
	}
};

// o tipo de um valor no vocabulário acima
function tipoDe(v) {
	if (v === null) return 'null';
	if (Array.isArray(v)) return 'array';

	return typeof v;
}

// confere uma resposta contra o formato de um webhook → { erros: [texto], novos: [texto] }. erros: o que o padeiro usa e
// mudou (o campo que falta, o tipo, o formato, a lista vazia); novos: os campos que a resposta tem e o formato não diz
// (não quebram nada, mas valem uma olhada)
function conferir(nome, data) {
	const f = module.exports[nome];
	const erros = [];
	const novos = [];

	if (!data || tipoDe(data) !== 'object') return { erros: [nome + ': a resposta não é um objeto JSON'], novos: novos };

	Object.keys(f.topo).forEach(function (k) {
		if (!(k in data)) erros.push(nome + ': falta a chave "' + k + '"');
		else if (f.topo[k].split('|').indexOf(tipoDe(data[k])) < 0) erros.push(nome + ': "' + k + '" é ' + tipoDe(data[k]) + ', o contrato diz ' + f.topo[k]);
	});
	Object.keys(data).forEach(function (k) {
		if (!(k in f.topo)) novos.push(nome + ': chave nova "' + k + '"');
	});

	Object.keys(f.listas).forEach(function (lista) {
		const itens = data[lista];
		const campos = f.listas[lista];
		const vistos = {};

		if (!Array.isArray(itens)) return;
		if (!itens.length) erros.push(nome + '.' + lista + ': a lista veio vazia');

		itens.forEach(function (item, i) {
			if (tipoDe(item) !== 'object') {
				erros.push(nome + '.' + lista + '[' + i + ']: não é um objeto');
				return;
			}
			Object.keys(item).forEach(function (k) {
				if (!campos[k] && !vistos[k]) novos.push(nome + '.' + lista + ': campo novo "' + k + '"');
				vistos[k] = true;
			});
			Object.keys(campos).forEach(function (k) {
				const c = campos[k];

				if (!(k in item)) {
					if (!c.opcional) erros.push(nome + '.' + lista + '[' + i + ']: falta o campo "' + k + '"');
					return;
				}
				if (c.tipo.split('|').indexOf(tipoDe(item[k])) < 0) erros.push(nome + '.' + lista + '[' + i + '].' + k + ': é ' + tipoDe(item[k]) + ', o contrato diz ' + c.tipo);
				else if (c.formato && typeof item[k] === 'string' && !c.formato.test(item[k])) erros.push(nome + '.' + lista + '[' + i + '].' + k + ': fora do formato (' + c.formato + ')');
			});
		});
	});

	return { erros: erros, novos: novos };
}

module.exports.conferir = conferir;
