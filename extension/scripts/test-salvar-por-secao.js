#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste do salvar por seção e do rascunho, sem navegador
---------------------------------------------------------------

Carrega os arquivos de verdade do painel (configuracao/juntar.js e rascunho.js) e as regras, sobre uma janela de mentira: a
tela é um objeto { campo: valor }, e a rede, um documento da equipe em que mais de uma pessoa grava com a regra de verdade
(regras/juntar-secoes.js). Confere que:

- a base de cada seção só avança quando a tela mostra o valor da rede: o que parece salvo é o que está na rede, e nada é
  gravado por cima do que a pessoa não viu (casos escolhidos e muitas cenas ao acaso, com a semente fixa);
- o campo em foco, que as abas não redesenham, também recebe o valor da rede;
- o rascunho: só para o arquivo da equipe dele, mesmo com o mapa de drives trocado; não se perde com o armazenamento cheio;
  a data da faixa; a leitura que falhou ou que veio da cópia não o apaga.

Roda em Node, sem navegador e sem After. O que depende da janela de verdade está em test-janela-de-configuracao.js.

uso: node extension/scripts/test-salvar-por-secao.js [cenas] [semente]   (sai com 1 se algum caso falhar)

*/

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const EXTENSAO = path.join(__dirname, '..');
const T = require('../regras/configuracao.js');
const J = require('../regras/juntar-secoes.js');
const CAMPOS = Object.keys(T.CAMPOS_DO_PAINEL);
const ABAS = ['prods', 'tipos-de-projeto', 'coletar', 'rename', 'organize', 'search', 'fonts', 'links', 'network', 'telemetry', 'appearance', 'tools'];
const ABA = { productions: 'prods', links: 'links', rename: 'rename', fonts: 'fonts', promeiro: 'search', search: 'search', webhookDoProjeto: 'telemetry', projetosRecentes: 'telemetry' };
const EQUIPE = '/Volumes/VFX/padeiro/O_PADEIRO_GLOBAL_config.json';
const BANCO = '/Volumes/VFX/BANCO DE FONTES';

const copia = (v) => JSON.parse(JSON.stringify(v));
const ordenado = (v) => (v && typeof v === 'object' ? (Array.isArray(v) ? v.map(ordenado) : Object.keys(v).sort().reduce((o, k) => Object.assign(o, { [k]: ordenado(v[k]) }), {})) : v);
const limpo = (campo, valor) => {
	try {
		return JSON.stringify(ordenado(T.limpar(T.CAMPOS_DO_PAINEL[campo], copia(valor))));
	} catch (err) {
		return 'não serve: ' + JSON.stringify(valor);
	}
};

let passed = 0;
let failed = 0;

function test(name, fn) {
	try {
		fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').slice(0, 12).join('\n    '));
	}
}

// ---------------------------------------------------------------
// a rede, o armazenamento e a janela
// ---------------------------------------------------------------

function novaRede(mais) {
	return { em: 1.7e12, doc: Object.assign({
		PRODUCTIONS: [{ name: 'UM', templatesPath: '//srv/VFX/UM', icon: '' }, { name: 'DOIS', templatesPath: '//srv/VFX/DOIS', icon: '' }],
		LINKS: [{ name: 'DOIS NOMES', url: 'https://a.exemplo.com', icon: '' }],
		FONTS: { bank: '//srv/VFX/BANCO', copyToBank: true, copyToProject: true }
	}, mais || {}) };
}

function armazenamento() {
	const m = new Map();

	return {
		m: m,
		cabe: Infinity, // as chaves que cabem; 0: nada entra
		get length() { return m.size; },
		key: (i) => Array.from(m.keys())[i] || null,
		getItem: (k) => (m.has(k) ? m.get(k) : null),
		setItem(k, v) {
			if (this.cabe === 0 || (!m.has(k) && m.size >= this.cabe)) throw new Error('cheio');
			m.set(k, String(v));
		},
		removeItem: (k) => { m.delete(k); }
	};
}

// o que o forSave de cada aba tira
function paraSalvar(campo, v) {
	if (campo === 'productions') return v.map((r) => ({ name: r.name.trim(), icon: r.icon || null, templatesPath: r.templatesPath.trim() }));
	if (campo === 'fonts') return { bank: v.bank.trim(), copyToBank: !!v.copyToBank, copyToProject: !!v.copyToProject };
	if (campo === 'links') return v.map((l) => ({ name: l.name.trim(), url: l.url.trim(), icon: l.icon || '' }));

	return copia(v);
}

// as regras, na ordem da página, e os dois arquivos da janela
const PAGINA = fs.readFileSync(path.join(EXTENSAO, 'client/productions.html'), 'utf8');
const arquivos = PAGINA.match(/src="\.\.\/regras\/[^"?]+/g).map((t) => 'regras/' + t.split('/').pop()).concat('client/js/configuracao/juntar.js', 'client/js/configuracao/rascunho.js')
	.map((f) => new vm.Script(fs.readFileSync(path.join(EXTENSAO, f), 'utf8'), { filename: f }));

function janela(rede, disco) {
	// tela: o que a aba guarda e salva; vista: o que está escrito nos campos (a aba não redesenha o que está em foco)
	const p = { tela: {}, vista: {}, foco: null, aoSair: null, toasts: [], vistos: {} };
	const el = (tag, className, texto) => ({ tag: tag, className: className || '', textContent: texto || '', dataset: {}, filhos: [], classList: { toggle() {} }, setAttribute() {}, removeAttribute() {}, addEventListener(t, f) { this[t] = f; }, appendChild(n) { this.filhos.push(n); }, focus() {}, querySelector: () => null });
	const foco = { tagName: 'INPUT', type: 'text', className: '', id: 'campo', getAttribute: () => '', closest: () => ({ querySelectorAll: () => [foco] }), focus() { p.foco = p.saiu; }, setSelectionRange() {}, blur() {
		p.saiu = p.foco;
		p.foco = null;
		if (p.aoSair) p.aoSair();
	} };
	const abas = ABAS.map((a) => Object.assign(el('button'), { getAttribute: () => a }));
	const nos = { tabs: { querySelectorAll: () => abas, querySelector: (s) => ({ textContent: /data-tab="([^"]+)/.exec(s)[1] }) }, 'sec-aviso': el('div'), campo: foco };
	const w = { console: console, setTimeout: () => 1, clearTimeout() {}, localStorage: disco, addEventListener() {} };

	ABAS.forEach((a) => { nos['pane-' + a] = { contains: (n) => n === foco && ABA[p.foco] === a }; });
	w.window = w;
	w.document = { get activeElement() { return p.foco ? foco : null; }, createTextNode: (t) => ({ textContent: t }) };

	const C = w.PAD_JANELA_DE_CONFIGURACAO = {
		state: { tab: 'prods', editTeam: false, stamp: 0 }, $: (id) => nos[id] || el(), el: el, CAMPOS: CAMPOS,
		valorDoCampo: (c) => paraSalvar(c, p.tela[c]),
		porNoCampo(c, v) {
			p.tela[c] = copia(v);
			if (p.foco !== c) p.vista[c] = copia(v);
			(p.vistos[c] = p.vistos[c] || new Set()).add(limpo(c, v));
		},
		setEditTeam(v) { C.state.editTeam = v; },
		updateDirty() {}, showTab() {}, registrarAba() {},
		toast: (kind, texto) => p.toasts.push((kind || '') + ': ' + texto),
		confirmar: (acao, texto, fn) => fn()
	};

	vm.createContext(w);
	arquivos.forEach((s) => s.runInContext(w));
	p.C = C;
	p.disco = disco;
	p.leitura = (mais) => {
		const res = Object.assign({ shared: true, stamp: rede.em, equipe: EQUIPE, configPath: EQUIPE }, mais);

		CAMPOS.forEach((c) => { res[c] = T.lerDe(rede.doc, T.CAMPOS_DO_PAINEL[c]); });
		res.fonts.defaultBank = BANCO;

		return res;
	};
	p.abre = (mais) => {
		const res = p.leitura(mais);

		C.soltarRascunho();
		CAMPOS.forEach((c) => C.porNoCampo(c, res[c]));
		C.state.stamp = res.stamp;
		C.guardarBases(res);
		C.abrirRascunho(res);

		return p;
	};
	p.digita = (c, v) => {
		p.tela[c] = v;
		p.vista[c] = copia(v);
	};
	// durante: o que acontece entre mandar e a resposta voltar
	// porCima: a pessoa confirmou gravar as seções em conflito
	p.salva = (durante, porCima) => {
		const partes = C.camposParaSalvar(porCima);

		if (!Object.keys(partes.secoes).length) return { gravadas: [], conflitos: [], faltam: partes.faltam };

		const r = J.noDocumento(T, rede.doc, copia(partes.secoes), copia(partes.base));
		const res = Object.assign(p.leitura(), { gravadas: r.gravadas, conflitos: r.conflitos, redeEm: rede.em });

		if (r.gravadas.length) {
			rede.doc = r.doc;
			rede.em += 60000;
		}
		CAMPOS.forEach((c) => { res[c] = T.lerDe(r.doc, T.CAMPOS_DO_PAINEL[c]); });
		if (durante) durante();
		C.aplicarSalvo(res, partes.enviados);
		C.guardarRascunho();
		r.gravadas.forEach((c) => p.vistos[c].add(limpo(c, res[c])));

		return res;
	};
	p.botao = (faixa, texto) => {
		const box = el();

		faixa.botoes(box);
		box.filhos.concat(...box.filhos.map((f) => f.filhos)).filter((b) => b.textContent === texto)[0].click();
	};
	p.faixa = (aba) => {
		C.state.tab = aba || 'prods';
		nos['sec-aviso'].dataset.key = '';
		nos['sec-aviso'].filhos = [];
		nos['sec-aviso'].hidden = false;
		C.renderAvisoDaSecao();

		return nos['sec-aviso'].hidden ? '' : nos['sec-aviso'].filhos[0].filhos.map((n) => n.textContent).join('');
	};
	p.dica = () => nos['sec-aviso'].title;
	p.recupera = () => p.botao(C.faixaDoRascunho(), 'recuperar');

	return p;
}

// outra pessoa grava uma seção, sem passar pela janela desta
function outra(rede, minhas) {
	const base = {};

	Object.keys(minhas).forEach((c) => { base[c] = T.lerDe(rede.doc, T.CAMPOS_DO_PAINEL[c]); });

	const r = J.noDocumento(T, rede.doc, minhas, base);

	assert.deepStrictEqual(r.gravadas, Object.keys(minhas), 'a outra não gravou');
	rede.doc = r.doc;
	rede.em += 60000;
}

const naRede = (rede, c) => T.lerDe(rede.doc, T.CAMPOS_DO_PAINEL[c]);
const guardados = (disco) => Array.from(disco.m.values()).map((t) => JSON.parse(t));
const comSeparador = (rede, s) => Object.assign(copia(naRede(rede, 'rename')), { separator: s });

// o que parece salvo é o que está na rede, também nos campos
function confere(p, res) {
	const mudados = p.C.camposMudados();

	CAMPOS.forEach((c) => {
		if (mudados.indexOf(c) >= 0) return;
		assert.strictEqual(limpo(c, p.C.valorDoCampo(c)), limpo(c, res[c]), 'parece salvo, e a tela não é a da rede: ' + c);
		assert.strictEqual(limpo(c, p.vista[c]), limpo(c, res[c]), 'o campo mostra outra coisa: ' + c);
	});
}

// ---------------------------------------------------------------

console.log('a base só avança com a tela');

[
	['links', (v) => { v[0].name = 'DOIS  NOMES'; return v; }, [{ name: 'DELA', url: 'https://dela.exemplo.com', icon: '' }], (v) => { v[0].name += 'X'; return v; }],
	['rename', (v) => { v.formatos[0].prefix += ' '; return v; }, null, (v) => { v.formatos[0].prefix = 'NOVO'; return v; }],
	['fonts', (v) => { v.bank += '/'; return v; }, { bank: '//srv/VFX/BANCO NOVO', copyToBank: true, copyToProject: true }, (v) => { v.copyToBank = false; return v; }]
].forEach(([campo, espaco, dela, muda]) => {
	[false, true].forEach((foco) => {
		test(campo + ': só um espaço a mais, e a outra pessoa mudou a mesma' + (foco ? ' (com o foco no campo)' : '') + ': a tela recebe a dela, e o próximo salvar parte dela', () => {
			const rede = novaRede();
			const p = janela(rede, armazenamento()).abre();
			const daOutra = dela || comSeparador(rede, ' _ ');

			p.digita(campo, espaco(copia(p.tela[campo])));
			outra(rede, { [campo]: daOutra });
			p.foco = foco ? campo : null;

			const res = p.salva();

			assert.deepStrictEqual([res.gravadas, res.conflitos], [[], []]);
			confere(p, res);
			assert.strictEqual(p.foco, foco ? campo : null, 'o foco se perdeu');
			p.digita(campo, muda(copia(p.vista[campo])));
			p.salva();
			assert.strictEqual(limpo(campo, naRede(rede, campo)), limpo(campo, muda(copia(daOutra))), 'a mudança da outra pessoa sumiu');
		});
	});
});

test('só um espaço a mais, a outra mudou, e a pessoa digita durante o salvar: vira conflito, nada some', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();

	p.digita('fonts', { bank: '//srv/VFX/BANCO/', copyToBank: true, copyToProject: true });
	outra(rede, { fonts: { bank: '//srv/VFX/DELA', copyToBank: true, copyToProject: true } });
	p.salva(() => p.digita('fonts', { bank: '//srv/VFX/MINHA', copyToBank: true, copyToProject: true }));
	assert.strictEqual(p.tela.fonts.bank, '//srv/VFX/MINHA');
	assert.deepStrictEqual(p.salva().conflitos, ['fonts']);
	assert.strictEqual(naRede(rede, 'fonts').bank, '//srv/VFX/DELA');
});

test('a seção em que a pessoa só tem o foco recebe a da rede no campo; o termo pela metade que entra ao sair dele fica', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();

	p.digita('links', []);
	outra(rede, { fonts: { bank: '//srv/VFX/DELA', copyToBank: true, copyToProject: true } });
	p.foco = 'fonts';
	confere(p, p.salva());
	assert.strictEqual(p.vista.fonts.bank, '//srv/VFX/DELA');

	p.digita('promeiro', { url: 'https://p.exemplo.com' });
	outra(rede, { fonts: { bank: '//srv/VFX/DELA 2', copyToBank: true, copyToProject: true } });
	p.foco = 'fonts';
	p.aoSair = () => p.digita('fonts', { bank: '//srv/VFX/PELA METADE', copyToBank: true, copyToProject: true });
	p.salva();
	p.aoSair = null;
	assert.strictEqual(p.tela.fonts.bank, '//srv/VFX/PELA METADE');
	assert.deepStrictEqual(p.salva().conflitos, ['fonts']);
});

test('digitando na aba, o que foi gravado não é trocado pelo texto limpo; fora dela, é', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();
	const nome = () => p.tela.links[0].name;

	p.digita('links', [{ name: 'A  B', url: 'https://a.exemplo.com', icon: '' }]);
	p.foco = 'links';
	assert.deepStrictEqual(p.salva().gravadas, ['links']);
	assert.deepStrictEqual([nome(), p.C.camposMudados()], ['A  B', []]);
	p.foco = null;
	p.digita('links', [{ name: 'A  C', url: 'https://a.exemplo.com', icon: '' }]);
	p.salva();
	assert.deepStrictEqual([nome(), p.C.camposMudados()], ['A C', []]);
});

test('editada durante o salvar: a base continua a de antes, e a mudança da outra pessoa não some', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();

	p.digita('links', []);
	outra(rede, { rename: comSeparador(rede, ' _ ') });
	p.salva(() => p.digita('rename', Object.assign(copia(p.tela.rename), { separator: ' + ' })));
	assert.strictEqual(p.tela.rename.separator, ' + ', 'o digitado sumiu');
	assert.deepStrictEqual(p.salva().conflitos, ['rename']);
	assert.strictEqual(naRede(rede, 'rename').separator, ' _ ');
});

const mudaSeparador = (p, v) => p.digita('rename', Object.assign(copia(p.tela.rename), { separator: v }));

test('o conflito não é gravado sem a confirmação, por mais que se salve; confirmado, grava', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();

	mudaSeparador(p, ' + ');
	outra(rede, { rename: comSeparador(rede, ' _ ') });
	assert.deepStrictEqual(p.salva().conflitos, ['rename']);
	assert.strictEqual(p.salva().faltam.join(), 'rename');
	assert.strictEqual(p.salva().faltam.join(), 'rename');
	assert.deepStrictEqual([naRede(rede, 'rename').separator, p.tela.rename.separator, p.C.camposMudados()], [' _ ', ' + ', ['rename']]);
	assert.deepStrictEqual(p.salva(null, true).gravadas, ['rename']);
	assert.deepStrictEqual([naRede(rede, 'rename').separator, p.C.camposMudados(), p.faixa('rename')], [' + ', [], '']);
});

test('confirmado, mas a rede mudou outra vez: não grava e avisa de novo; a confirmação de antes não vale para a nova', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();

	mudaSeparador(p, ' + ');
	outra(rede, { rename: comSeparador(rede, ' _ ') });
	p.salva();

	const antes = p.C.versaoDoConflito();

	outra(rede, { rename: comSeparador(rede, ' # ') });
	assert.deepStrictEqual(p.salva(null, true).conflitos, ['rename']);
	assert.strictEqual(naRede(rede, 'rename').separator, ' # ');
	assert.notStrictEqual(p.C.versaoDoConflito(), antes);

	// a rede muda no salvar de outra seção: a versão avisada é a de agora
	outra(rede, { rename: comSeparador(rede, ' = ') });
	p.digita('links', []);
	assert.deepStrictEqual(p.salva().gravadas, ['links']);
	assert.strictEqual(p.C.state.conflitos.rename.rede.separator, ' = ');
	assert.deepStrictEqual(p.salva(null, true).gravadas, ['rename']);
	assert.strictEqual(naRede(rede, 'rename').separator, ' + ');
});

test('em conflito, a pessoa volta ao que tinha lido ou põe o mesmo da rede: fica a da rede, sem confirmar', () => {
	[' - ', ' _ '].forEach((v) => {
		const rede = novaRede();

		rede.doc.RENAME = comSeparador(rede, ' - ');

		const p = janela(rede, armazenamento()).abre();

		mudaSeparador(p, ' + ');
		outra(rede, { rename: comSeparador(rede, ' _ ') });
		p.salva();
		mudaSeparador(p, v);

		const res = p.salva();

		confere(p, res);
		assert.deepStrictEqual([res.gravadas, p.tela.rename.separator, p.C.camposMudados(), naRede(rede, 'rename').separator], [[], ' _ ', [], ' _ '], v);
	});
});

test('a leitura que deixa um campo como a pessoa digitou guarda a base, a forma e o conflito de antes dele', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();
	const foto = p.C.fotoDaTela();

	p.digita('rename', Object.assign(copia(p.tela.rename), { separator: ' + ' }));
	outra(rede, { rename: comSeparador(rede, ' _ '), links: [] });
	assert.deepStrictEqual(p.C.mudadosDesde(foto), ['rename']);

	const res = p.leitura();

	CAMPOS.forEach((c) => { if (c !== 'rename') p.C.porNoCampo(c, res[c]); });
	p.C.guardarBases(res, ['rename']);
	assert.deepStrictEqual(p.C.camposMudados(), ['rename']);
	assert.deepStrictEqual(p.salva().conflitos, ['rename']);
	p.C.guardarBases(res, ['rename']);
	assert.ok(p.C.state.conflitos.rename, 'o conflito sumiu');
});

console.log('\na data da faixa');

test('o aviso do conflito: uma linha sem botões, e o tooltip com as seções, até quando e como resolver', () => {
	const rede = novaRede();
	const p = janela(rede, armazenamento()).abre();
	const agora = new Date();
	const em = (dias, ano) => new Date(ano || agora.getFullYear(), agora.getMonth(), agora.getDate() + dias, 9, 5).getTime();
	const quando = (ms) => {
		p.C.marcarConflito('rename', p.C.valorDoCampo('rename'), ms);
		assert.strictEqual(p.faixa('rename'), 'rename mudou na rede e não foi salva');

		return p.dica().split('\n')[1].replace(/, depois da sua leitura.*/, '');
	};

	assert.strictEqual(quando(em(0)), 'mudou na rede até as 09:05');
	assert.strictEqual(quando(em(-1)), 'mudou na rede até ontem, às 09:05');
	assert.ok(/até \d\d\/\d\d\/2020, às 09:05$/.test(quando(em(0, 2020))));
	assert.strictEqual(quando(1), 'mudou na rede');
	assert.strictEqual(p.faixa('links'), '', 'só na aba em conflito');
	p.C.marcarConflito('search', p.C.valorDoCampo('search'), 1);
	assert.ok(/^search mudou na rede/.test(p.faixa('search')));
	assert.strictEqual(p.dica().split('\n')[0], 'em conflito: rename e search');
});

test('a faixa do rascunho: hoje, ontem, outro dia, outro ano, e a data do futuro (o relógio mudou) não é "hoje"', () => {
	const rede = novaRede();
	const agora = new Date();
	const texto = (em) => {
		const disco = armazenamento();

		disco.setItem('pad.configuracao.rascunho.x', JSON.stringify({ v: 1, em: em, equipe: EQUIPE, minhas: { links: [] }, base: { links: naRede(rede, 'links') } }));

		return janela(rede, disco).abre().faixa();
	};
	const dia = (n) => new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + n, 14, 32).getTime();
	const fim = ' · links mudou e não foi salva';

	assert.strictEqual(texto(dia(0)), 'rascunho de hoje, 14:32' + fim);
	assert.strictEqual(texto(dia(-1)), 'rascunho de ontem, 14:32' + fim);
	assert.ok(/^rascunho de \d\d\/\d\d(\/\d{4})?, 14:32/.test(texto(dia(1))), texto(dia(1)));
	assert.ok(/^rascunho de \d\d\/\d\d\/2020, 14:32/.test(texto(new Date(2020, 5, 3, 14, 32).getTime())));
	assert.strictEqual(texto('x'), 'rascunho' + fim);
});

console.log('\no rascunho');

const MAPA = { DRIVES: { drives: [], shares: [{ share: 'VFX', server: 'srv' }], defaultServer: 'srv' } };

function comRascunho(rede, disco) {
	const p = janela(rede, disco).abre();

	p.digita('rename', Object.assign(copia(p.tela.rename), { separator: ' + ' }));
	assert.ok(p.C.guardarRascunho());

	return p;
}

test('o mapa de drives muda depois de guardado (o servidor, o volume que sai, o que entra): ainda é oferecido', () => {
	[
		[MAPA, { drives: [], shares: [{ share: 'VFX', server: 'novo' }], defaultServer: 'novo' }],
		[MAPA, { drives: [], shares: [], defaultServer: '' }],
		[{}, MAPA.DRIVES]
	].forEach(([antes, depois]) => {
		const rede = novaRede(antes);
		const disco = armazenamento();

		comRascunho(rede, disco);
		outra(rede, { drives: depois });
		assert.ok(janela(rede, disco).abre().C.state.rascunho, JSON.stringify(depois));
	});
});

test('o mesmo arquivo montado com outro nome é o mesmo; o de outra pasta ou de outro servidor, não, e fica guardado', () => {
	const rede = novaRede(MAPA);
	const disco = armazenamento();

	comRascunho(rede, disco);
	assert.ok(janela(rede, disco).abre({ equipe: EQUIPE.replace('VFX', 'VFX-1') }).C.state.rascunho);
	assert.ok(janela(rede, disco).abre({ equipe: '//srv/VFX/padeiro/O_PADEIRO_GLOBAL_config.json' }).C.state.rascunho);
	['//outro/VFX/padeiro/O_PADEIRO_GLOBAL_config.json', '/Volumes/VFX/outra/O_PADEIRO_GLOBAL_config.json', ''].forEach((e) => {
		assert.strictEqual(janela(rede, disco).abre({ equipe: e, configPath: e }).C.state.rascunho, null, e);
	});
	assert.strictEqual(disco.m.size, 1);
});

test('recuperar com o armazenamento cheio para um segundo: fica no lugar do antigo, com o que veio depois, e diz recuperado', () => {
	const rede = novaRede();
	const disco = armazenamento();

	comRascunho(rede, disco);
	disco.cabe = 1;

	const p = janela(rede, disco).abre();

	p.recupera();
	assert.ok(/^success: rascunho recuperado/.test(p.toasts.pop()));
	p.digita('rename', Object.assign(copia(p.tela.rename), { separator: ' ++ ' }));
	assert.ok(p.C.guardarRascunho());
	assert.deepStrictEqual(guardados(disco).map((r) => r.minhas.rename.separator), [' ++ ']);
	assert.deepStrictEqual(p.salva().gravadas, ['rename']);
	assert.strictEqual(disco.m.size, 0);
});

test('recuperar sem nenhum lugar para guardar: o antigo continua, o aviso diz a verdade, e ele sai ao salvar ou descartar', () => {
	['salva', 'descarta', 'fecha'].forEach((fim) => {
		const rede = novaRede();
		const disco = armazenamento();

		comRascunho(rede, disco);

		const p = janela(rede, disco).abre();

		disco.cabe = 0;
		p.recupera();
		assert.strictEqual(p.toasts.length, 1, p.toasts.join(' / '));
		assert.ok(/^error: #PAD_186 - rascunho recuperado: rename\. o que mudar daqui em diante não cabe/.test(p.toasts[0]), p.toasts[0]);
		assert.deepStrictEqual([p.tela.rename.separator, disco.m.size, p.faixa()], [' + ', 1, '']);
		p.C.guardarRascunho();
		assert.strictEqual(p.toasts.length, 1, 'avisou de novo');

		if (fim === 'salva') p.salva();
		if (fim === 'descarta') p.C.descartarDaJanela();
		assert.strictEqual(disco.m.size, fim === 'fecha' ? 1 : 0, fim);
	});
});

test('recuperar em parte, sem lugar: o rascunho inteiro continua guardado e oferecido', () => {
	const rede = novaRede();
	const disco = armazenamento();
	const a = comRascunho(rede, disco);

	a.digita('links', []);
	a.C.guardarRascunho();

	const p = janela(rede, disco).abre();

	p.digita('rename', Object.assign(copia(p.tela.rename), { separator: ' # ' }));
	disco.cabe = 0;
	p.recupera();
	assert.deepStrictEqual([p.tela.rename.separator, p.tela.links], [' # ', []]);
	assert.deepStrictEqual(Object.keys(guardados(disco)[0].minhas).sort(), ['links', 'rename']);
	assert.ok(p.C.state.rascunho);
});

test('igual à cópia deste computador não quer dizer salvo: o rascunho fica; igual ao da rede, sai', () => {
	const rede = novaRede();
	const disco = armazenamento();

	comRascunho(rede, disco);
	outra(rede, { rename: comSeparador(rede, ' + ') });
	assert.strictEqual(janela(rede, disco).abre({ fromCopy: true }).C.state.rascunho, null);
	assert.strictEqual(disco.m.size, 1, 'apagou pela cópia');
	janela(rede, disco).abre();
	assert.strictEqual(disco.m.size, 0);
});

test('a leitura com erro não oferece nem apaga: o que está na tela é a leitura de antes', () => {
	const rede = novaRede();
	const disco = armazenamento();

	comRascunho(rede, disco);
	assert.strictEqual(janela(rede, disco).abre({ error: '#PAD_143 - x' }).C.state.rascunho, null);
	outra(rede, { rename: comSeparador(rede, ' + ') });
	janela(rede, disco).abre({ error: '#PAD_143 - x' });
	assert.strictEqual(disco.m.size, 1);
});

// ---------------------------------------------------------------

console.log('\nao acaso');

const CENAS = Number(process.argv[2]) || 250;
const SEMENTE = Number(process.argv[3]) || 7;

test(CENAS + ' cenas com três janelas (semente ' + SEMENTE + '): nada gravado por cima do que a pessoa não viu, e o que parece salvo está salvo', () => {
	let s = SEMENTE;
	let n = 0;
	const rnd = () => {
		s = (s * 1103515245 + 12345) & 0x7fffffff;

		return s / 0x7fffffff;
	};
	const um = (l) => l[Math.floor(rnd() * l.length)];
	const novo = {
		productions: (v) => { v[0].name = 'P' + (++n); return v; },
		links: () => [{ name: 'l' + (++n), url: 'https://l' + n + '.exemplo.com', icon: '' }],
		rename: (v) => Object.assign(v, { separator: ' ' + (++n % 1000) + ' ' }),
		promeiro: () => ({ url: 'https://p' + (++n) + '.exemplo.com' }),
		fonts: (v) => Object.assign(v, { bank: '//srv/VFX/b' + (++n) }),
		search: (v) => Object.assign(v, { url: 'https://n8n.exemplo.com/webhook/buscar' + (++n) })
	};
	const espaco = {
		productions: (v) => { v[0].name = v[0].name + '  '; return v; },
		links: (v) => { if (v[0]) v[0].name = v[0].name.replace(/$| /, '  '); return v; },
		rename: (v) => { v.formatos[0].prefix += ' '; return v; },
		fonts: (v) => Object.assign(v, { bank: v.bank + '/' })
	};
	const usar = Object.keys(novo);

	for (let cena = 0; cena < CENAS; cena++) {
		const rede = novaRede();
		const ps = [0, 1, 2].map(() => janela(rede, armazenamento()).abre());
		const log = [];
		const edita = (p) => {
			const c = um(usar);
			const f = (rnd() < 0.35 && espaco[c]) || novo[c];

			p.digita(c, f(copia(p.vista[c])));
			log.push(ps.indexOf(p) + ' edita ' + c + (f === espaco[c] ? ' (espaço)' : ''));
		};

		for (let i = 0; i < 25; i++) {
			const p = um(ps);
			const r = rnd();

			if (r < 0.5) {
				edita(p);
			} else {
				const antes = {};

				CAMPOS.forEach((c) => { antes[c] = limpo(c, naRede(rede, c)); });
				p.foco = rnd() < 0.5 ? um(usar) : null;

				const durante = rnd() < 0.2 ? () => edita(p) : null;
				const presos = copia(p.C.state.conflitos);
				const porCima = rnd() < 0.3;
				const res = p.salva(durante, porCima);

				log.push(ps.indexOf(p) + (porCima ? ' confirma: ' : ' salva: ') + res.gravadas + ' / ' + res.conflitos);

				const onde = 'cena ' + cena + ': ' + log.slice(-9).join('; ');

				CAMPOS.forEach((c) => {
					const agora = limpo(c, naRede(rede, c));

					if (agora === antes[c]) return;
					assert.ok(res.gravadas.indexOf(c) >= 0, 'mudou sem dizer: ' + c + ' | ' + onde);
					if (presos[c]) assert.ok(porCima && limpo(c, presos[c].rede) === antes[c], 'gravou o conflito sem confirmar: ' + c + ' | ' + onde);
					else assert.ok(p.vistos[c].has(antes[c]), 'gravou por cima do que a pessoa não viu: ' + c + ' | ' + onde);
				});
				if (!res.faltam) {
					try {
						confere(p, res);
					} catch (err) {
						throw new Error(err.message + ' | ' + onde);
					}
				}
				p.foco = null;
			}
		}
	}
});

console.log('\nsalvar por seção: ' + passed + ' casos passaram' + (failed ? ', ' + failed + ' falharam' : '') + ' (Node; não é teste no After nem na rede de verdade).');
process.exit(failed ? 1 : 0);
