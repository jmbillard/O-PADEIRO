#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste das regras compartilhadas (extension/regras/)
---------------------------------------------------------------

As regras puras do domínio ficam em extension/regras/, em ES3, sem After e sem DOM (ADR 0005): o host carrega por
#include, o painel por <script> e este teste por require. Roda em Node, sem dependências, sem navegador e sem After.

Cada regra é carregada de dois jeitos (e o host tem de incluí-la em host/index.jsx):
  - em Node, por require (module.exports): os casos da regra;
  - como no ExtendScript: num contexto à parte, sem module e sem os métodos do ES5 que o ExtendScript não tem
    (forEach, map, filter, indexOf, Object.keys, trim, normalize…). A regra tem de carregar, virar uma variável global e
    responder a um caso simples.

Para acrescentar uma regra: uma entrada em REGRAS (o arquivo, a variável global, os casos e, se ela usa outra regra,
antes: os arquivos dela). A regra que o host ainda não inclui leva semHost, com o motivo (a conferência do
#include fica de fora até o host passar a usá-la). Para acrescentar casos: mais
uma chamada a test() dentro dos casos da regra.

uso: node extension/scripts/test-regras.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const DIR = path.resolve(__dirname, '..', 'regras');

// a tabela de seções usa os tokens do caminho (a variável global, como no host e nas páginas)
global.PAD_TOKENS_DO_CAMINHO = require(path.join(DIR, 'tokens-do-caminho.js'));

let failed = 0;
let passed = 0;

function test(name, fn) {
	try {
		fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
	}
}

function eq(got, want, msg) {
	assert.deepStrictEqual(got, want, msg);
}

// carrega a regra como o ExtendScript: sem module, a variável global no lugar de window, sem os métodos do ES5. antes:
// as regras que ela usa, carregadas antes no mesmo contexto (como no host/index.jsx)
function loadEs3(file, globalName, antes) {
	const ctx = vm.createContext({});

	vm.runInContext(
		[
			'delete Array.prototype.forEach; delete Array.prototype.map; delete Array.prototype.filter;',
			'delete Array.prototype.indexOf; delete Array.prototype.some; delete Array.prototype.every;',
			'delete Array.prototype.reduce; delete Array.isArray; delete Object.keys; delete Object.create;',
			'delete String.prototype.trim; delete String.prototype.normalize; delete Function.prototype.bind;'
		].join('\n'),
		ctx
	);
	(antes || []).forEach(function (dep) {
		const depFile = path.join(DIR, dep);

		vm.runInContext(fs.readFileSync(depFile, 'utf8'), ctx, { filename: depFile });
	});
	vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });

	return ctx[globalName];
}

// ---------------------------------------------------------------------------------------------------------------
// as regras
// ---------------------------------------------------------------------------------------------------------------

// os itens da lista do arquivista: [dir, nome, nome pedido (null = desligado), extras]
function itens(list) {
	return list.map(function (x, i) {
		return Object.assign({ id: i, dir: x[0], name: x[1], kind: 'file', ext: 'mov', want: x[2] }, x[3] || {});
	});
}

// id → 'situação nome final'
function finais(api, list, others) {
	const out = api.resolve(itens(list), others || {});

	return list.map(function (x, i) {
		return out[i].state + ' ' + out[i].name;
	});
}

// a regra do renomear da equipe, como vem de fábrica (padDefaultRename, host/configuracao.jsx ← host/lib/globals.js)
const RENOMEAR_PADRAO = {
	formatos: [
		{ prefix: 'RDP', etiqueta: 'RODAPE', terms: ['RODAPE', 'RDP'] },
		{ prefix: 'CRT', etiqueta: 'CARTAO', terms: ['CARTAO', 'CARTOES', 'CRT'] },
		{ prefix: 'LETT', etiqueta: 'LETTERING', terms: ['LETTERING', 'LETT', 'LET'] },
		{ prefix: 'CONFRONTO', etiqueta: 'CONFRONTO', terms: ['CONFRONTO'] },
		{ prefix: 'TARJA', etiqueta: 'TARJA', terms: ['TARJA', 'TRJ', 'TAR'] },
		{ prefix: 'PASSAGEM', etiqueta: 'PASSAGEM', terms: ['PASSAGEM', 'TRANSICAO', 'TRANSICOES', 'LAPADA'] },
		{ prefix: 'ASSINA', etiqueta: 'ASSINATURA', terms: ['ASSINATURA', 'ASSINA', 'ASS'] },
		{ prefix: 'FOTO', etiqueta: 'FOTO', terms: ['FOTO', 'IMG', 'IMAGEM', 'IMAGENS'] },
		{ prefix: 'REF', etiqueta: 'REFERENCIA', terms: ['REFERENCIA', 'PREVIEW', 'REF', 'PREV'] }
	],
	fixed: [{ match: 'LOGO GLOBO', name: 'LOGO GLOBO' }],
	removeSpecial: true,
	textCase: 'upperCase',
	separator: ' - '
};

// a regra padrão com outros ajustes (caixa, separador, especiais, nomes fixos)
function regra(changes) {
	return Object.assign(JSON.parse(JSON.stringify(RENOMEAR_PADRAO)), changes || {});
}

// 'nome novo · etiqueta do formato (ou -) · fixo'
function renomeia(api, name, opts, rule) {
	const r = api.rename(rule || RENOMEAR_PADRAO, name, opts);

	return r.name + ' · ' + (r.etiqueta || '-') + (r.fixed ? ' · fixo' : '');
}

const REGRAS = [
	{
		arquivo: 'regra-do-renomear.js',
		global: 'PAD_REGRA_DO_RENOMEAR',
		titulo: 'a regra do renomear (o etiquetador, os outputs da fila, a prévia da configuração)',
		antes: ['texto.js'],
		casos: function (api) {
			test('o termo de formato no nome vira o prefixo do formato, com o separador', function () {
				eq(renomeia(api, 'rodapé_joão silva'), 'RDP - JOAO SILVA · RODAPE');
				eq(renomeia(api, '_RDP_convidado João Gomes'), 'RDP - CONVIDADO JOAO GOMES · RODAPE');
				eq(renomeia(api, 'jogo rodapé final'), 'RDP - JOGO FINAL · RODAPE');
				eq(renomeia(api, 'tarja_patrocínio  v2'), 'TARJA - PATROCINIO V2 · TARJA');
				eq(renomeia(api, 'imagem_01'), 'FOTO - 01 · FOTO');
				eq(renomeia(api, 'preview final'), 'REF - FINAL · REFERENCIA');
			});

			test('o plural com S também vale, e o termo só vale como palavra inteira', function () {
				eq(renomeia(api, 'RODAPES jogo'), 'RDP - JOGO · RODAPE');
				eq(renomeia(api, 'assets mapa'), 'ASSETS MAPA · -');
			});

			test('só o termo: o nome fica só com o prefixo do formato', function () {
				eq(renomeia(api, 'rodape'), 'RDP · RODAPE');
				eq(renomeia(api, 'CRT'), 'CRT · CARTAO');
			});

			test('a pasta com termo dá o formato (a mais próxima primeiro, e ela vence o nome)', function () {
				eq(renomeia(api, 'joao silva', { folders: ['RODAPES'] }), 'RDP - JOAO SILVA · RODAPE');
				eq(renomeia(api, 'joao', { folders: ['X', 'CARTOES'] }), 'CRT - JOAO · CARTAO');
				eq(renomeia(api, 'rdp joao', { folders: ['CARTOES'] }), 'CRT - JOAO · CARTAO');
			});

			test('a pasta só vale quando começa com o termo (ASSETS não é ASS)', function () {
				eq(renomeia(api, 'joao silva', { folders: ['ASSETS'] }), 'JOAO SILVA · -');
			});

			test('formato só pelo nome do item (o arquivista): a pasta com termo não dá o prefixo', function () {
				eq(renomeia(api, 'joao silva', { folders: ['RODAPES'], itemOnly: true }), 'JOAO SILVA · -');
				eq(renomeia(api, 'jogo rodapé final', { folders: ['CARTOES'], itemOnly: true }), 'RDP - JOGO FINAL · RODAPE');
			});

			test('o nome fixo LOGO GLOBO vence o formato', function () {
				eq(renomeia(api, 'logo_globo_branco'), 'LOGO GLOBO · - · fixo');
				eq(renomeia(api, 'rdp logo globo'), 'LOGO GLOBO · RODAPE · fixo');
			});

			test('o nome fixo pela etiqueta da comp, só quando o nome não tem formato', function () {
				eq(renomeia(api, 'abertura', { etiqueta: 'LOGO GLOBO v2' }), 'LOGO GLOBO · - · fixo');
				eq(renomeia(api, 'rdp abertura', { etiqueta: 'LOGO GLOBO' }), 'RDP - ABERTURA · RODAPE');
			});

			test('o nome fixo sai como está na regra (como o After grava hoje), sem normalizar', function () {
				eq(renomeia(api, 'logo globo', null, regra({ fixed: [{ match: 'LOGO GLOBO', name: 'Logo  Globo' }] })), 'Logo  Globo · - · fixo');
			});

			test('o nome já no padrão fica igual', function () {
				eq(renomeia(api, 'CRT - AMANHA'), 'CRT - AMANHA · CARTAO');
				eq(renomeia(api, 'RDP - JOAO SILVA'), 'RDP - JOAO SILVA · RODAPE');
			});

			test('a caixa: minúsculas, título e como está (o prefixo do formato fica como foi escrito)', function () {
				eq(renomeia(api, 'rdp_joão', null, regra({ textCase: 'lowerCase' })), 'RDP - joao · RODAPE');
				eq(renomeia(api, 'cartão joão da silva', null, regra({ textCase: 'titleCase' })), 'CRT - Joao Da Silva · CARTAO');
				eq(renomeia(api, 'cartão joão Da silva', null, regra({ textCase: 'keep' })), 'CRT - joao Da silva · CARTAO');
			});

			test('o separador da regra', function () {
				eq(renomeia(api, 'rodape joao', null, regra({ separator: '_' })), 'RDP_JOAO · RODAPE');
			});

			test('os especiais: tirados (acentos e símbolos) ou mantidos', function () {
				eq(renomeia(api, 'rodapé joão (final)!'), 'RDP - JOAO FINAL · RODAPE');
				eq(renomeia(api, '  !!abc!! '), 'ABC · -');
				eq(renomeia(api, 'rdp ñandu'), 'RDP - ANDU · RODAPE');
				eq(renomeia(api, 'rodapé joão (final)', null, regra({ removeSpecial: false })), 'RDP - JOÃO (FINAL) · RODAPE');
			});

			test('o formato devolvido: o prefixo e a etiqueta; sem formato, null', function () {
				eq(api.rename(RENOMEAR_PADRAO, 'crt hoje').format, { prefix: 'CRT', etiqueta: 'CARTAO' });
				eq(api.rename(RENOMEAR_PADRAO, 'hoje').format, null);
			});

			test('o texto sozinho (styleText, a forminha): especiais e caixa, sem formato', function () {
				eq(api.styleText(RENOMEAR_PADRAO, 'joão_da silva!'), 'JOAO DA SILVA');
				eq(api.styleText(regra({ textCase: 'keep', removeSpecial: false }), 'joão_da  silva'), 'joão da silva');
			});

			test('a regra preparada uma vez (compile) dá o mesmo nome', function () {
				const c = api.compile(RENOMEAR_PADRAO);

				eq(api.rename(c, 'rodapé_joão silva').name, 'RDP - JOAO SILVA');
				eq(api.styleText(c, 'joão'), 'JOAO');
			});

			test('o normalizar da tabela (maiúsculas, sem acentos nem símbolos), o mesmo da limpeza do host', function () {
				eq(api.normalize('  rodapé  dos jogos! '), 'RODAPE DOS JOGOS');
				eq(api.normalize('logo_globo'), 'LOGO GLOBO');
			});

			// --- #41: a sugestão do arquivista (suggest), com a regra padrão da equipe -------------------------------
			// 'sem o prefixo | com o prefixo do formato', as duas opções que o arquivista mostra
			function sugere(name, rule) {
				const s = api.suggest(rule || RENOMEAR_PADRAO, name);

				return s.plain + ' | ' + s.prefixed;
			}

			test('arquivista: o termo de formato no nome do item ganha o prefixo', function () {
				eq(sugere('rodapé_anitta (final)'), 'RODAPE ANITTA FINAL | RDP - ANITTA FINAL');
				eq(sugere('_CRT_HOJE'), 'CRT HOJE | CRT - HOJE');
			});

			test('arquivista: a pasta com termo no próprio nome ganha o prefixo (só o termo: só o prefixo)', function () {
				eq(sugere('rodapés jogo'), 'RODAPES JOGO | RDP - JOGO');
				eq(sugere('Cartões'), 'CARTOES | CRT');
			});

			test('arquivista: o nome fixo (LOGO GLOBO) sai igual com e sem o prefixo', function () {
				eq(sugere('logo_globo_branco'), 'LOGO GLOBO | LOGO GLOBO');
			});

			test('arquivista: o nome já no padrão fica igual, com e sem o prefixo', function () {
				eq(sugere('CRT - HOJE'), 'CRT - HOJE | CRT - HOJE');
				eq(sugere('LETT - VEM AI'), 'LETT - VEM AI | LETT - VEM AI');
			});

			test('arquivista: a caixa e o separador seguem a regra', function () {
				eq(sugere('crt hoje amanhã'), 'CRT HOJE AMANHA | CRT - HOJE AMANHA');
				eq(sugere('fundo palco'), 'FUNDO PALCO | FUNDO PALCO');
				eq(sugere('crt hoje amanhã', regra({ textCase: 'lowerCase', separator: '_' })), 'crt hoje amanha | CRT_hoje amanha');
			});

			test('arquivista: a sequência de imagens sugere pelo nome sem os quadros', function () {
				eq(sugere('rodape_jogo'), 'RODAPE JOGO | RDP - JOGO');
				eq(sugere('textura_ouro'), 'TEXTURA OURO | TEXTURA OURO');
			});


			test('arquivista: o acento separado da letra (macOS, NFD) vale como o junto', function () {
				eq(sugere('rodapé joão'), 'RODAPE JOAO | RDP - JOAO');
			});

			test('arquivista: os caracteres que o disco não aceita viram _ (especiais mantidos)', function () {
				eq(sugere('rdp a:b', regra({ removeSpecial: false })), 'RDP A_B | RDP - A_B');
			});
			// --- fim #41 ---------------------------------------------------------------------------------------------
		},
		es3: function (api) {
			eq(api.rename(RENOMEAR_PADRAO, 'rodapé_joão silva', { folders: ['CARTOES'] }).name, 'CRT - JOAO SILVA');
			eq(api.rename(regra({ textCase: 'titleCase' }), 'logo globo  ').name, 'LOGO GLOBO');
			eq(api.styleText(regra({ textCase: 'titleCase' }), 'joão da  silva'), 'Joao Da Silva');
			eq(api.suggest(RENOMEAR_PADRAO, 'rodape\u0301s jogo').prefixed, 'RDP - JOGO'); // #41
		}
	},

	{
		arquivo: 'nomes-repetidos.js',
		global: 'PAD_NOMES_REPETIDOS',
		titulo: 'nomes repetidos do arquivista (o _2)',
		casos: function (api) {
			test('dois que dariam o mesmo nome: o que já está no padrão fica, o outro ganha _2', function () {
				eq(finais(api, [['', '_crt_amanha', 'CRT - AMANHA'], ['', 'CRT - AMANHA', 'CRT - AMANHA']]), ['dup CRT - AMANHA_2', 'same CRT - AMANHA']);
			});

			test('dois que mudam para o mesmo nome: o primeiro fica, o segundo ganha _2', function () {
				eq(finais(api, [['', 'crt hoje', 'CRT - HOJE'], ['', 'crt_hoje', 'CRT - HOJE']]), ['chg CRT - HOJE', 'dup CRT - HOJE_2']);
			});

			test('com X e X_2 já existindo, o novo vira X_3', function () {
				eq(finais(api, [['', '_crt_amanha', 'CRT - AMANHA'], ['', 'CRT - AMANHA', 'CRT - AMANHA'], ['', 'CRT - AMANHA_2', 'CRT - AMANHA_2']])[0], 'dup CRT - AMANHA_3');
			});

			test('a caixa não diferencia: o desligado conta com o nome de hoje', function () {
				eq(finais(api, [['', 'logo globo', null, { ext: 'png' }], ['', 'logo_globo_preto', 'LOGO GLOBO', { ext: 'png' }]]), ['off logo globo', 'dup LOGO GLOBO_2']);
			});

			test('os acentos: o separado do macOS (NFD) é o mesmo nome do junto (NFC)', function () {
				eq(finais(api, [['', 'CAFÉ', null], ['', 'cafe', 'CAFÉ']])[1], 'dup CAFÉ_2');
			});

			test('os nomes do disco fora da lista contam', function () {
				eq(finais(api, [['', 'a_crt hoje', 'CRT - HOJE']], { '': ['crt - hoje.mov'] }), ['dup CRT - HOJE_2']);
			});

			test('só dentro da mesma pasta: em pastas diferentes não ganha _2', function () {
				eq(finais(api, [['', 'crt hoje', 'CRT - HOJE'], ['sub', 'crt_hoje', 'CRT - HOJE']]), ['chg CRT - HOJE', 'chg CRT - HOJE']);
			});

			test('nome vazio ou com caractere inválido fica de fora, sem sufixo', function () {
				eq(finais(api, [['', 'a', 'A: B'], ['', 'b', '']]), ['bad a', 'bad b']);
			});

			test('a sequência compara pelos quadros: a de nome igual ao de outra ganha _2', function () {
				const seq = { kind: 'seq', ext: 'png', sep: '_', pad: 4 };

				eq(finais(api, [['', 'rodape_jogo', 'RDP - JOGO', seq], ['', 'RDP - JOGO', 'RDP - JOGO', seq]]), ['dup RDP - JOGO_2', 'same RDP - JOGO']);
				eq(api.tail(Object.assign({ name: 'X' }, seq)), '_####.png');
			});
		},
		es3: function (api) {
			eq(finais(api, [['', 'crt hoje', 'CRT - HOJE'], ['', 'crt_hoje', ' CRT - HOJE ']]), ['chg CRT - HOJE', 'dup CRT - HOJE_2']);
			eq(finais(api, [['', 'a', null]], { '': ['x.mov'] }), ['off a']);
		}
	},

	// ---- caminhos: o religar d'O CATADOR (do caminho guardado para os lugares de hoje) ----
	{
		arquivo: 'caminhos.js',
		global: 'PAD_CAMINHOS',
		titulo: "caminhos do religar d'O CATADOR (o caminho guardado → os lugares de hoje)",
		casos: function (api) {
			const SRV = 'srv-sp.exemplo.local';
			const HOJE = '//' + SRV + '/VFX/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov';
			const COM_K = {
				drives: [{ letter: 'L', path: '//' + SRV + '/VFX/imagem/drive_l' }, { letter: 'K', path: '//' + SRV + '/VFX/imagem/drive_k' }, { letter: 'T', path: '//srv-design/cdesign' }],
				shares: [{ share: 'VFX', server: SRV }, { share: 'share_exemplo', server: '192.0.2.13' }]
			};
			const SEM_K = { drives: [COM_K.drives[0], COM_K.drives[2]], shares: COM_K.shares };
			// os caminhos que saem, na ordem
			function lugares(path, mapa, volumes) {
				return api.candidatos(path, mapa, volumes).map(function (c) { return c.caminho; });
			}
			// o lugar de hoje está entre os que saem, e antes dos que só vêm dos compartilhamentos e dos volumes
			function acha(path, mapa, onde) {
				const list = api.candidatos(path, mapa, ['VFX', 'Macintosh HD']);
				const hit = list.filter(function (c) { return c.caminho.toLowerCase() === (onde || HOJE).toLowerCase(); })[0];

				assert.ok(hit, path + ' não chega em ' + (onde || HOJE) + ':\n' + list.map(function (c) { return c.como + ' ' + c.caminho; }).join('\n'));

				return hit.como;
			}

			[['com K no mapa', COM_K], ['sem K no mapa', SEM_K]].forEach(function (m) {
				test('/Volumes/imagem/drive_k/… (o compartilhamento do Windows virou o volume) → o drive_k de hoje, ' + m[0], function () {
					eq(acha('/Volumes/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov', m[1]), 'mapa');
				});
				test('/Volumes/drive_k/… → o drive_k de hoje, ' + m[0], function () {
					eq(acha('/Volumes/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov', m[1]), 'mapa');
				});
				test('/Volumes/VFX/imagem/drive_k/… (já o de hoje) → ele mesmo, primeiro, ' + m[0], function () {
					eq(lugares('/Volumes/VFX/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov', m[1])[0], '/Volumes/VFX/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov');
					eq(acha('/Volumes/VFX/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov', m[1]), 'mapa');
				});
				test('K:\\… (e o /K/… do After do Mac) → o drive_k de hoje, primeiro, ' + m[0], function () {
					eq(lugares('K:\\3_ABERTURAS\\4_VARIEDADES\\x.mov', m[1])[0], HOJE);
					eq(lugares('/K/3_ABERTURAS/4_VARIEDADES/x.mov', m[1])[0], HOJE);
				});
				test('\\\\servidor\\imagem\\drive_k\\… (e /servidor/imagem/… do After do Mac) → o drive_k de hoje, ' + m[0], function () {
					eq(acha('\\\\' + SRV + '\\imagem\\drive_k\\3_ABERTURAS\\4_VARIEDADES\\x.mov', m[1]), 'mapa');
					eq(acha('/' + SRV + '/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov', m[1]), 'mapa');
				});
			});

			test('o L do mapa: /Volumes/imagem/drive_l/… → //servidor/VFX/imagem/drive_l/…', function () {
				eq(acha('/Volumes/imagem/drive_l/Fileserver_5/TOOLKIT ORGANIZADO/F/02 Subtle Dust.mp4', COM_K, '//' + SRV + '/VFX/imagem/drive_l/Fileserver_5/TOOLKIT ORGANIZADO/F/02 Subtle Dust.mp4'), 'mapa');
			});

			test('o volume montado direto no drive (/Volumes/drive_l): o caminho a partir dele', function () {
				const list = lugares('/Volumes/imagem/drive_l/Fileserver_5/F/x.mp4', COM_K, ['drive_l']);

				assert.ok(list.indexOf('/Volumes/drive_l/Fileserver_5/F/x.mp4') > 0, list.join('\n'));
				assert.ok(lugares('L:\\Fileserver_5\\F\\x.mp4', COM_K, ['drive_l']).indexOf('/Volumes/drive_l/Fileserver_5/F/x.mp4') > 0);
			});

			test('o volume com outro nome: o caminho dentro dos compartilhamentos e dos volumes montados', function () {
				eq(acha('/Volumes/qualquer/imagem/drive_k/3_ABERTURAS/4_VARIEDADES/x.mov', SEM_K), 'compartilhamento');
				eq(acha('/Volumes/projetos/3_ABERTURAS/x.mov', SEM_K, '//' + SRV + '/VFX/3_ABERTURAS/x.mov'), 'compartilhamento');
				assert.ok(lugares('/Volumes/projetos/3_ABERTURAS/x.mov', SEM_K, ['VFX']).indexOf('/Volumes/VFX/projetos/3_ABERTURAS/x.mov') >= 0);
			});

			test('a letra fora do mapa e sem drive_ no mapa fica como está', function () {
				eq(lugares('K:\\a\\x.mov', { drives: [], shares: [] }), ['K:/a/x.mov']);
			});

			test('o caminho que não é da rede fica como está (só ele)', function () {
				eq(lugares('/Users/joao/Desktop/x.mov', COM_K, ['VFX']), ['/Users/joao/Desktop/x.mov']);
				eq(lugares('/Volumes/Macintosh HD/Users/x.mov', COM_K, ['VFX']), ['/Volumes/Macintosh HD/Users/x.mov']);
			});

			test('normalizar: o caminho do Windows como o After do Mac mostra', function () {
				eq(api.normalizar('/L/a/b.mov'), 'L:/a/b.mov');
				eq(api.normalizar('/srv.corp/VFX/a.mov'), '//srv.corp/VFX/a.mov');
				eq(api.normalizar('/Users/a/b.mov'), '/Users/a/b.mov');
			});
		},
		es3: function (api) {
			const mapa = { drives: [{ letter: 'L', path: '//srv/VFX/imagem/drive_l' }], shares: [{ share: 'VFX', server: 'srv' }] };
			const list = api.candidatos('/Volumes/imagem/drive_k/a/x.mov', mapa, ['VFX']);
			const caminhos = [];

			for (let i = 0; i < list.length; i++) caminhos.push(list[i].caminho);
			assert.ok(caminhos.indexOf('//srv/VFX/imagem/drive_k/a/x.mov') >= 0, caminhos.join('\n'));
		}
	}
];

// ---------------------------------------------------------------------------------------------------------------
// a tabela de seções da configuração (regras/configuracao.js), com um adaptador em memória
// ---------------------------------------------------------------------------------------------------------------

const EQUIPE = 'O_PADEIRO_GLOBAL_config.json';
// a configuração deste computador (a pasta de dados do usuário)
const COMPUTADOR = 'computador_config.json';
const PERSONALIZADO = 'computador_personalizado.json';
const LINKS_DESTE_COMPUTADOR = 'computador_links.json';
const ONDE_COMPUTADOR = {
	sigla: 'computador ' + COMPUTADOR + ' designer',
	modoLocal: 'computador ' + COMPUTADOR + ' localMode',
	registroDeUsoLigado: 'computador ' + COMPUTADOR + ' registroDeUso',
	pastaDosProjetos: 'computador ' + COMPUTADOR + ' projects',
	outputLocal: 'computador ' + COMPUTADOR + ' outputs',
	presetsDeRender: 'computador ' + COMPUTADOR + ' render',
	producoesDesteComputador: 'computador ' + COMPUTADOR + ' productions',
	indiceLocal: 'computador ' + COMPUTADOR + ' search',
	listaDosTemplates: 'computador ' + COMPUTADOR + ' lists',
	fontesNoBanco: 'computador ' + COMPUTADOR + ' fontsUpload',
	fontesConferir: 'computador ' + COMPUTADOR + ' fontsCheck',
	linksDesteComputador: 'computador ' + LINKS_DESTE_COMPUTADOR + ' LINKS',
	aparenciaDesteComputador: 'computador ' + PERSONALIZADO + ' APPEARANCE',
	barraDesteComputador: 'computador ' + PERSONALIZADO + ' BAR'
};

// o adaptador em memória: um documento por nome; guarda cópias (como um arquivo) e conta as gravações
function memoria(docs) {
	const disco = {};

	Object.keys(docs || {}).forEach(function (k) {
		disco[k] = JSON.stringify(docs[k]);
	});

	return {
		disco: disco,
		gravacoes: 0,
		ler: function (nome) {
			return disco.hasOwnProperty(nome) ? JSON.parse(disco[nome]) : null;
		},
		gravar: function (nome, doc) {
			this.gravacoes++;
			disco[nome] = JSON.stringify(doc);
		},
		doc: function (nome) {
			return disco.hasOwnProperty(nome) ? JSON.parse(disco[nome]) : null;
		}
	};
}

function copia(x) {
	return JSON.parse(JSON.stringify(x));
}

function lancaErro(fn, re) {
	assert.throws(fn, function (err) {
		return re.test(err.message);
	});
}

REGRAS.push({
	arquivo: 'configuracao.js',
	global: 'PAD_CONFIGURACAO',
	titulo: 'a tabela de seções da configuração',
	antes: ['texto.js', 'tokens-do-caminho.js'], // o texto, os tokens dos tipos de projeto e o nome do .aep
	casos: function (api) {
		test('as seções da equipe moram no arquivo da equipe, cada uma na sua chave', function () {
			const onde = {};

			['producoes', 'mapaDeDrives', 'regraDoRenomear', 'organizar', 'buscaDeCaminhos', 'links', 'barra'].forEach(function (nome) {
				const s = api.secao(nome);

				onde[nome] = s.onde + ' ' + s.arquivo + ' ' + s.chave;
			});
			eq(onde, {
				producoes: 'equipe ' + EQUIPE + ' PRODUCTIONS',
				mapaDeDrives: 'equipe ' + EQUIPE + ' DRIVES',
				regraDoRenomear: 'equipe ' + EQUIPE + ' RENAME',
				organizar: 'equipe ' + EQUIPE + ' ORGANIZE',
				buscaDeCaminhos: 'equipe ' + EQUIPE + ' SEARCH',
				links: 'equipe ' + EQUIPE + ' LINKS',
				barra: 'equipe ' + EQUIPE + ' BAR'
			});
		});

		// sem nada: o padrão
		test('produções, sem nada: a lista vazia', function () {
			eq(api.ler(memoria(), 'producoes'), []);
		});

		test('sem o arquivo da equipe (o adaptador lança, como sem a rede): o padrão', function () {
			const fora = { ler: function () { throw new Error('#PAD_064 - sem a rede'); }, gravar: function () {} };

			eq(api.ler(fora, 'links'), []);
			eq(api.ler(fora, 'producoes'), []);
			eq(api.ler(fora, 'mapaDeDrives'), { drives: [], shares: [], defaultServer: '' });
		});

		// o arquivo da equipe de antes da revisão (o da rede): sem as seções que só existem nele. os webhooks d'O
		// PROJETISTA saem do endereço da busca (a reserva); o mapa de drives e o servidor pela pasta ficam não configurados
		const ANTIGO = { PRODUCTIONS: [], LOG: { mode: 'webhook', webhook: 'https://n8n.exemplo.com/webhook/log' }, SEARCH: { url: 'https://n8n.exemplo.com/webhook/buscar' } };

		test('naoConfiguradas: o arquivo da equipe de antes (com SEARCH e LOG) lista as que faltam; sem arquivo, todas, na ordem da tabela', function () {
			eq(api.naoConfiguradas(memoria({ [EQUIPE]: ANTIGO })), ['mapaDeDrives', 'servidorPorPasta']);
			const todas = ['mapaDeDrives', 'buscaDeCaminhos', 'registroDeUso', 'webhookDoProjeto', 'projetosRecentes', 'webhooksDoProjetista', 'servidorPorPasta'];

			eq(api.naoConfiguradas(memoria()), todas);
			eq(api.naoConfiguradas({ ler: function () { throw new Error('#PAD_064 - sem a rede'); } }), todas);
		});

		test('reserva: o arquivo de antes (só com SEARCH) acha o webhook do projeto, a leitura dos recentes, os filmes e o "sumiu" no mesmo n8n', function () {
			const antigo = memoria({ [EQUIPE]: ANTIGO });

			eq(api.ler(antigo, 'webhookDoProjeto'), { url: 'https://n8n.exemplo.com/webhook/projeto' });
			eq(api.ler(antigo, 'projetosRecentes'), { ligado: true, leitura: 'https://n8n.exemplo.com/webhook/projetos-recentes' });
			eq(api.ler(antigo, 'webhooksDoProjetista'), { filmes: 'https://n8n.exemplo.com/webhook/filmes-recentes', sumiu: 'https://n8n.exemplo.com/webhook/projetos-recentes-sumiu' });
			eq(api.lerDe(ANTIGO, 'webhooksDoProjetista').filmes, 'https://n8n.exemplo.com/webhook/filmes-recentes');
		});

		test('reserva: sem a busca, o webhook do projeto ou a leitura dos recentes gravados dão os outros; a seção gravada (mesmo vazia) vale', function () {
			const soProjeto = memoria({ [EQUIPE]: { WEBHOOK_DO_PROJETO: { url: 'https://n8n.exemplo.com/hook/projeto' } } });

			eq(api.ler(soProjeto, 'projetosRecentes').leitura, 'https://n8n.exemplo.com/hook/projetos-recentes');
			eq(api.ler(soProjeto, 'webhooksDoProjetista').sumiu, 'https://n8n.exemplo.com/hook/projetos-recentes-sumiu');

			const soRecentes = memoria({ [EQUIPE]: { PROJETOS_RECENTES: { ligado: false, leitura: 'https://n8n.exemplo.com/hook/projetos-recentes' } } });

			eq(api.ler(soRecentes, 'webhookDoProjeto').url, 'https://n8n.exemplo.com/hook/projeto');
			eq(api.ler(soRecentes, 'projetosRecentes').ligado, false);

			const gravadasVazias = memoria({ [EQUIPE]: Object.assign({ WEBHOOK_DO_PROJETO: { url: '' }, PROJETOS_RECENTES: { ligado: true, leitura: '' }, WEBHOOKS_DO_PROJETISTA: { filmes: '', sumiu: '' } }, ANTIGO) });

			eq(api.ler(gravadasVazias, 'webhookDoProjeto'), { url: '' });
			eq(api.ler(gravadasVazias, 'projetosRecentes').leitura, '');
			eq(api.ler(gravadasVazias, 'webhooksDoProjetista'), { filmes: '', sumiu: '' });
		});

		test('reserva: a busca com outro caminho (ou fora do formato) não dá endereço nenhum, e as seções ficam não configuradas', function () {
			const outra = memoria({ [EQUIPE]: { SEARCH: { url: 'https://n8n.exemplo.com/webhook/indice' } } });

			eq(api.ler(outra, 'webhookDoProjeto'), { url: '' });
			eq(api.ler(outra, 'projetosRecentes').leitura, '');
			eq(api.naoConfiguradas(outra), ['mapaDeDrives', 'registroDeUso', 'webhookDoProjeto', 'projetosRecentes', 'webhooksDoProjetista', 'servidorPorPasta']);
			eq(api.ler(memoria({ [EQUIPE]: { SEARCH: { url: '/buscar' } } }), 'webhookDoProjeto'), { url: '' });
			eq(api.ler(memoria({ [EQUIPE]: { SEARCH: 'https://n8n.exemplo.com/webhook/buscar' } }), 'webhookDoProjeto'), { url: '' });
		});

		test('naoConfiguradas: a seção gravada, mesmo vazia ou desligada, está configurada (desligada não é "não configurada")', function () {
			const equipe = memoria({ [EQUIPE]: {
				DRIVES: { drives: [{ letter: 'L', path: '//srv.exemplo.local/VFX/imagem/drive_l' }] },
				WEBHOOK_DO_PROJETO: { url: '' },
				PROJETOS_RECENTES: { ligado: false, leitura: '' },
				SERVIDOR_POR_PASTA: []
			} });

			eq(api.naoConfiguradas(equipe), ['buscaDeCaminhos', 'registroDeUso', 'webhooksDoProjetista']);
		});

		// os servidores, os caminhos da rede, os links e os webhooks da equipe ficam só no arquivo da equipe: o padrão é vazio
		test('mapa de drives, sem nada: vazio (sem servidor nenhum no código)', function () {
			eq(api.ler(memoria(), 'mapaDeDrives'), { drives: [], shares: [], defaultServer: '' });
		});

		test('regra do renomear, sem nada: os 9 formatos, LOGO GLOBO, maiúsculas e " - "', function () {
			const r = api.ler(memoria(), 'regraDoRenomear');

			eq(r.formatos.map(function (t) { return t.prefix; }), ['RDP', 'CRT', 'LETT', 'CONFRONTO', 'TARJA', 'PASSAGEM', 'ASSINA', 'FOTO', 'REF']);
			eq(r.formatos[1], { prefix: 'CRT', etiqueta: 'CARTAO', terms: ['CARTAO', 'CARTOES', 'CRT'] });
			eq(r.fixed, [{ match: 'LOGO GLOBO', name: 'LOGO GLOBO' }]);
			eq([r.removeSpecial, r.textCase, r.separator], [true, 'upperCase', ' - ']);
		});

		test('organizar, sem nada: as pastas e as etiquetas de sempre', function () {
			const o = api.ler(memoria(), 'organizar');

			eq(o.folders.length, 9);
			eq(o.folders[4], { name: 'IMAGENS', parent: '03 ARQUIVOS', contents: ['imagens', 'sequencias'] });
			eq([o.renderComments, o.editComments, o.autoComment, o.commentSubfolders], [['EXPORT', 'LOGO GLOBO', 'TEMPLATE'], ['EDIT'], 'EXPORTAR', true]);
			eq(o.fileTags, ['FUNDO', 'LOGO', 'FOTO', 'TRILHA', 'LOC']);
		});

		test('busca de caminhos, sem nada: sem webhook e sem caminhos fixos', function () {
			eq(api.ler(memoria(), 'buscaDeCaminhos'), { url: '', caminhosFixos: [] });
		});

		test('links, sem nada: nenhum', function () {
			eq(api.ler(memoria(), 'links'), []);
		});

		test('barra, sem nada: a ordem de sempre, nada escondido', function () {
			eq(api.ler(memoria(), 'barra'), {
				items: ['preencher', 'duplicar', 'criar-template', 'divider', 'projeto', 'fontes', 'coletar', 'render', 'divider', 'renomear', 'organizar', 'arquivos', 'divider', 'pastas', 'copiar-output', 'buscar', 'importar', 'logo-globo'],
				hidden: []
			});
		});

		test('o padrão devolvido é uma cópia: mexer nele não muda a próxima leitura', function () {
			api.ler(memoria(), 'regraDoRenomear').formatos.length = 0;
			api.padrao('organizar').folders.pop();
			eq(api.ler(memoria(), 'regraDoRenomear').formatos.length, 9);
			eq(api.padrao('organizar').folders.length, 9);
		});

		// campos faltando ou inválidos: limpo
		test('produções: espaços saem, o ícone vazio vira "" e a linha sem nome, sem pasta ou repetida fica de fora', function () {
			const m = memoria({ [EQUIPE]: { PRODUCTIONS: [
				{ name: ' DIA-A-DIA ', templatesPath: ' //srv/TEMPLATES ', icon: null },
				{ name: '', templatesPath: '//srv/X' },
				{ name: 'SEM PASTA' },
				{ name: 'dia-a-dia', templatesPath: '//srv/Y' },
				{ name: 'EVENTO', templatesPath: '//srv/EVENTO', icon: 'tv' }
			] } });

			eq(api.ler(m, 'producoes'), [{ name: 'DIA-A-DIA', icon: '', templatesPath: '//srv/TEMPLATES' }, { name: 'EVENTO', icon: 'tv', templatesPath: '//srv/EVENTO' }]);
		});

		test('produções: gravar uma lista vazia, sem nome, sem pasta ou com nome repetido lança o erro', function () {
			lancaErro(function () { api.gravar(memoria(), { producoes: [] }); }, /^#PAD_051/);
			lancaErro(function () { api.gravar(memoria(), { producoes: [{ name: ' ', templatesPath: '//a/b' }] }); }, /^#PAD_052/);
			lancaErro(function () { api.gravar(memoria(), { producoes: [{ name: 'A' }] }); }, /^#PAD_053/);
			lancaErro(function () { api.gravar(memoria(), { producoes: [{ name: 'A', templatesPath: '//a' }, { name: 'a', templatesPath: '//b' }] }); }, /^#PAD_054/);
		});

		test('mapa de drives: a letra com ":" e a barra invertida são limpas; um drive que não é de rede volta ao padrão', function () {
			const m = memoria({ [EQUIPE]: { DRIVES: { drives: [{ letter: 'x: ', path: '\\\\srv\\share\\pasta\\' }], shares: [{ share: '/VOL/', server: 'srv' }], defaultServer: '//srv//' } } });

			eq(api.ler(m, 'mapaDeDrives'), { drives: [{ letter: 'X', path: '//srv/share/pasta' }], shares: [{ share: 'VOL', server: 'srv' }], defaultServer: 'srv' });
			eq(api.ler(memoria({ [EQUIPE]: { DRIVES: { drives: [{ letter: 'L', path: 'C:/local' }] } } }), 'mapaDeDrives').drives.length, 0);
			lancaErro(function () { api.gravar(memoria(), { mapaDeDrives: { drives: [{ letter: 'L', path: 'C:/local' }] } }); }, /^#PAD_080/);
		});

		test('regra do renomear: termos em texto, acentos e caixa são limpos; caixa desconhecida vira maiúsculas', function () {
			const m = memoria({ [EQUIPE]: { RENAME: { formatos: [{ prefix: ' rdp ', etiqueta: 'rodapé', terms: 'rodapé,  ,  rdp ' }], fixed: [{ match: 'logo  globo', name: 'Logo Globo' }], textCase: 'gritando' } } });

			eq(api.ler(m, 'regraDoRenomear'), { formatos: [{ prefix: 'RDP', etiqueta: 'RODAPE', terms: ['RODAPE', 'RDP'] }], fixed: [{ match: 'LOGO GLOBO', name: 'LOGO GLOBO' }], removeSpecial: true, textCase: 'upperCase', separator: ' - ' });
			lancaErro(function () { api.gravar(memoria(), { regraDoRenomear: { formatos: [{ prefix: '', etiqueta: 'X', terms: ['X'] }] } }); }, /^#PAD_082 - renomear: o formato 1 precisa de um prefixo/);
			lancaErro(function () { api.gravar(memoria(), { regraDoRenomear: { separator: '/' } }); }, /^#PAD_082/);
			lancaErro(function () { api.gravar(memoria(), { regraDoRenomear: { formatos: [{ prefix: 'X', etiqueta: ' ', terms: ['X'] }] } }); }, /^#PAD_082 - renomear: "X" precisa de uma etiqueta\.$/);
		});

		// --- #46: os nomes do glossário na regra do renomear: RENAME.types → formatos, comment → etiqueta ------------
		// a regra gravada antes da troca (os nomes antigos), com um formato a mais e outra caixa e outro separador
		const RENAME_ANTIGO = {
			types: [{ prefix: 'vht', comment: 'vinheta', terms: 'vinheta, vht' }, { prefix: 'RDP', comment: 'RODAPE', terms: ['RODAPE'] }],
			fixed: [{ match: 'logo globo', name: 'LOGO GLOBO' }],
			textCase: 'titleCase',
			separator: '_'
		};

		test('regra do renomear: a gravada antes (RENAME.types e o comment de cada formato) é lida como formatos e etiqueta', function () {
			const r = api.ler(memoria({ [EQUIPE]: { RENAME: RENAME_ANTIGO } }), 'regraDoRenomear');

			eq(r.formatos, [{ prefix: 'VHT', etiqueta: 'VINHETA', terms: ['VINHETA', 'VHT'] }, { prefix: 'RDP', etiqueta: 'RODAPE', terms: ['RODAPE'] }]);
			eq([r.types, r.textCase, r.separator], [undefined, 'titleCase', '_']);
		});

		test('regra do renomear: a gravação grava só os nomes novos (formatos e etiqueta), sem os antigos', function () {
			const m = memoria({ [EQUIPE]: { RENAME: RENAME_ANTIGO, OUTRA: 1 } });

			api.gravar(m, { regraDoRenomear: api.ler(m, 'regraDoRenomear') });
			eq(m.doc(EQUIPE).OUTRA, 1);
			eq(m.doc(EQUIPE).RENAME.types, undefined);
			eq(m.doc(EQUIPE).RENAME.formatos, [{ prefix: 'VHT', etiqueta: 'VINHETA', terms: ['VINHETA', 'VHT'] }, { prefix: 'RDP', etiqueta: 'RODAPE', terms: ['RODAPE'] }]);
		});

		test('regra do renomear: os campos novos vencem os antigos quando os dois existem', function () {
			const r = api.ler(memoria({ [EQUIPE]: { RENAME: { formatos: [{ prefix: 'A', etiqueta: 'NOVA', comment: 'VELHA', terms: ['A'] }], types: RENAME_ANTIGO.types } } }), 'regraDoRenomear');

			eq(r.formatos, [{ prefix: 'A', etiqueta: 'NOVA', terms: ['A'] }]);
		});

		// os mesmos nomes de antes da troca (literais tirados da regra antes de #46): 'nome · etiqueta (ou -)'
		test('a regra do renomear dá os mesmos nomes de antes: com a padrão e com a gravada nos nomes antigos', function () {
			const regraDoRenomear = require(path.join(DIR, 'regra-do-renomear.js'));
			const padrao = api.ler(memoria(), 'regraDoRenomear');
			const antiga = api.ler(memoria({ [EQUIPE]: { RENAME: RENAME_ANTIGO } }), 'regraDoRenomear');
			const nomes = [['rodapé_joão silva'], ['joao silva', { folders: ['RODAPES'] }], ['abertura', { etiqueta: 'LOGO GLOBO v2' }], ['CRT - AMANHA'], ['tarja_patrocínio  v2', { folders: ['ASSETS'] }], ['vinheta abertura'], ['logo_globo_branco']];

			function nomesCom(rule) {
				return nomes.map(function (n) {
					const r = regraDoRenomear.rename(rule, n[0], n[1]);

					return r.name + ' · ' + (r.etiqueta || '-');
				});
			}

			eq(nomesCom(padrao), ['RDP - JOAO SILVA · RODAPE', 'RDP - JOAO SILVA · RODAPE', 'LOGO GLOBO · -', 'CRT - AMANHA · CARTAO', 'TARJA - PATROCINIO V2 · TARJA', 'VINHETA ABERTURA · -', 'LOGO GLOBO · -']);
			eq(nomesCom(antiga), ['RDP_Joao Silva · RODAPE', 'RDP_Joao Silva · RODAPE', 'LOGO GLOBO · -', 'Crt - Amanha · -', 'Tarja Patrocinio V2 · -', 'VHT_Abertura · VINHETA', 'LOGO GLOBO · -']);
			eq(regraDoRenomear.suggest(padrao, 'rodapé_anitta (final)'), { plain: 'RODAPE ANITTA FINAL', prefixed: 'RDP - ANITTA FINAL' });
			eq(regraDoRenomear.suggest(antiga, 'vinheta hoje'), { plain: 'Vinheta Hoje', prefixed: 'VHT_Hoje' });
		});

		test('organizar: sem version, as sequências vão para a pasta das imagens; sem etiquetas, as do padrão', function () {
			const m = memoria({ [EQUIPE]: { ORGANIZE: { folders: [{ name: ' comps ', content: 'render' }, { name: 'imgs', parent: '', contents: ['imagens'] }], renderComments: 'export, template', autoComment: 'exportar', dataExtensions: '*.CSV, json' } } });

			eq(api.ler(m, 'organizar'), {
				folders: [{ name: 'comps', parent: '', contents: ['render'] }, { name: 'imgs', parent: '', contents: ['imagens', 'sequencias'] }],
				renderComments: ['EXPORT', 'TEMPLATE'],
				editComments: ['EDIT'],
				autoComment: 'EXPORTAR',
				dataExtensions: ['.csv', '.json'],
				commentSubfolders: true,
				fileTags: ['FUNDO', 'LOGO', 'FOTO', 'TRILHA', 'LOC'],
				version: 2
			});
			lancaErro(function () { api.gravar(memoria(), { organizar: { folders: [], renderComments: ['EXPORT'], autoComment: 'NADA' } }); }, /^#PAD_085/);
		});

		test('organizar: a pasta pai que não existe volta ao padrão na leitura', function () {
			eq(api.ler(memoria({ [EQUIPE]: { ORGANIZE: { folders: [{ name: 'A', parent: 'B' }], renderComments: ['EXPORT'], autoComment: 'EXPORT' } } }), 'organizar').folders.length, 9);
		});

		test('busca de caminhos: o url vazio fica vazio (sem a busca da equipe), a linha vazia sai e as barras são normalizadas', function () {
			const m = memoria({ [EQUIPE]: { SEARCH: { url: ' ', caminhosFixos: [{ name: ' INGEST ', path: '\\\\srv\\INGEST\\' }, { name: '', path: '' }] } } });

			eq(api.ler(m, 'buscaDeCaminhos'), { url: '', caminhosFixos: [{ name: 'INGEST', path: '//srv/INGEST' }] });
			eq(api.ler(memoria({ [EQUIPE]: { SEARCH: { url: 'https://n8n.exemplo.com/webhook/buscar', caminhosFixos: [] } } }), 'buscaDeCaminhos').url, 'https://n8n.exemplo.com/webhook/buscar');
			eq(api.ler(memoria({ [EQUIPE]: { SEARCH: { indice: 'formato antigo' } } }), 'buscaDeCaminhos'), { url: '', caminhosFixos: [] });
			lancaErro(function () { api.gravar(memoria(), { buscaDeCaminhos: { url: 'ftp://x', caminhosFixos: [] } }); }, /^#PAD_086/);
		});

		test('links: espaços saem; um link sem endereço volta ao padrão na leitura e lança o erro ao gravar', function () {
			eq(api.ler(memoria({ [EQUIPE]: { LINKS: [{ name: ' meu   link ', url: ' https://x.com ' }] } }), 'links'), [{ name: 'meu link', url: 'https://x.com', icon: '' }]);
			eq(api.ler(memoria({ [EQUIPE]: { LINKS: [] } }), 'links'), []);
			eq(api.ler(memoria({ [EQUIPE]: { LINKS: [{ name: 'x', url: 'sem' }] } }), 'links'), []);
			lancaErro(function () { api.gravar(memoria(), { links: [{ name: 'x', url: 'sem' }] }); }, /^#PAD_087/);
		});

		test('barra: a ferramenta desconhecida sai, a que falta entra no fim e o escondido desconhecido sai', function () {
			const m = memoria({ [EQUIPE]: { BAR: { items: ['divider', 'buscar', 'nova', 'organizar', 'divider', 'divider', 'pastas'], hidden: ['links', 'xyz', 'gaveta:projeto'] } } });

			eq(api.ler(m, 'barra'), {
				items: ['buscar', 'organizar', 'renomear', 'arquivos', 'divider', 'pastas', 'copiar-output', 'preencher', 'duplicar', 'criar-template', 'projeto', 'fontes', 'coletar', 'render', 'importar', 'logo-globo'],
				hidden: ['links', 'gaveta:projeto']
			});
		});

		test('barra: a ferramenta nova (Copiar output) que falta entra logo depois de Pastas; sem Pastas, no fim', function () {
			const antiga = ['preencher', 'duplicar', 'criar-template', 'divider', 'projeto', 'fontes', 'coletar', 'render', 'divider', 'renomear', 'organizar', 'arquivos', 'divider', 'buscar', 'pastas', 'importar', 'logo-globo'];

			eq(api.ler(memoria({ [EQUIPE]: { BAR: { items: antiga } } }), 'barra').items.slice(-5), ['buscar', 'pastas', 'copiar-output', 'importar', 'logo-globo']);
			eq(api.ler(memoria({ [EQUIPE]: { BAR: { items: ['buscar', 'logo-globo'] } } }), 'barra').items.slice(-3), ['importar', 'pastas', 'copiar-output']);
			eq(api.ler(memoria({ [EQUIPE]: { BAR: { items: ['copiar-output', 'divider', 'pastas'] } } }), 'barra').items.slice(0, 3), ['copiar-output', 'divider', 'pastas']);
		});

		// nome antigo: lido, e a gravação seguinte usa o novo
		test('busca de caminhos: "servidor" (o nome antigo dos caminhos fixos) é lido; gravar grava só "caminhosFixos"', function () {
			const m = memoria({ [EQUIPE]: { SEARCH: { url: 'https://x.com/busca', servidor: [{ name: 'INGEST', path: '//srv/INGEST' }] } } });
			const lida = api.ler(m, 'buscaDeCaminhos');

			eq(lida, { url: 'https://x.com/busca', caminhosFixos: [{ name: 'INGEST', path: '//srv/INGEST' }] });
			api.gravar(m, { buscaDeCaminhos: lida });
			eq(m.doc(EQUIPE).SEARCH, { url: 'https://x.com/busca', caminhosFixos: [{ name: 'INGEST', path: '//srv/INGEST' }] });
		});

		test('busca de caminhos: com os dois nomes, vale o novo', function () {
			const m = memoria({ [EQUIPE]: { SEARCH: { url: 'https://x.com', servidor: [{ name: 'VELHO', path: '//a/b' }], caminhosFixos: [{ name: 'NOVO', path: '//a/c' }] } } });

			eq(api.ler(m, 'buscaDeCaminhos').caminhosFixos[0].name, 'NOVO');
		});

		test('organizar: a pasta com "content" (o campo antigo, um conteúdo só) é lida; gravar grava só "contents"', function () {
			const m = memoria({ [EQUIPE]: { ORGANIZE: { folders: [{ name: 'COMPS', parent: '', content: 'render' }], renderComments: ['EXPORT'], autoComment: 'EXPORTAR', version: 2 } } });

			api.gravar(m, { organizar: api.ler(m, 'organizar') });
			eq(m.doc(EQUIPE).ORGANIZE.folders, [{ name: 'COMPS', parent: '', contents: ['render'] }]);
		});

		test('barra: o formato antigo ("templates") é lido; gravar grava o de agora', function () {
			const m = memoria({ [EQUIPE]: { BAR: { items: ['templates', 'divider', 'pastas'], hidden: ['templates'] } } });

			api.gravar(m, { barra: api.ler(m, 'barra') });
			eq(m.doc(EQUIPE).BAR.items.slice(0, 5), ['preencher', 'duplicar', 'criar-template', 'divider', 'pastas']);
			eq(m.doc(EQUIPE).BAR.hidden, ['gaveta:templates']);
		});

		test('uma chave antiga da seção (antigos) é lida quando a nova não existe; a gravação apaga a antiga', function () {
			const t = api.criar([{ nome: 'links', onde: 'equipe', arquivo: EQUIPE, chave: 'LINKS', antigos: ['LINKS_V1'], padrao: function () { return []; }, limpar: function (v) { return v; } }]);
			const m = memoria({ [EQUIPE]: { LINKS_V1: [{ name: 'a' }], OUTRA: 1 } });

			eq(t.ler(m, 'links'), [{ name: 'a' }]);
			t.gravar(m, { links: t.ler(m, 'links') });
			eq(m.doc(EQUIPE), { OUTRA: 1, LINKS: [{ name: 'a' }] });
		});

		// salvar uma seção não mexe nas outras
		test('salvar uma seção não mexe nas outras (nem nas chaves de fora da tabela)', function () {
			const antes = {
				PRODUCTIONS: [{ name: 'DIA-A-DIA', icon: '', templatesPath: '//srv/T' }],
				REGISTRO_DE_USO: { mode: 'off' },
				DRIVES: { drives: [], shares: [], defaultServer: 'srv' },
				RENAME: { formatos: [], fixed: [] },
				ORGANIZE: { quebrado: true },
				SEARCH: { url: 'https://x.com', servidor: [] },
				LINKS: [{ name: 'a', url: 'https://a.com', icon: '' }],
				BAR: { items: ['pastas'], hidden: [] },
				APPEARANCE: { mode: 'dark' }
			};

			['producoes', 'mapaDeDrives', 'regraDoRenomear', 'organizar', 'buscaDeCaminhos', 'links', 'barra'].forEach(function (nome) {
				const m = memoria({ [EQUIPE]: antes });
				const chave = api.secao(nome).chave;
				const esperado = copia(antes);

				api.gravar(m, { [nome]: api.padrao(nome).length === 0 ? [{ name: 'X', url: 'https://x.com', templatesPath: '//x/y' }] : api.padrao(nome) });

				const depois = m.doc(EQUIPE);

				delete esperado[chave];
				delete depois[chave];
				eq(depois, esperado, nome + ' mexeu nas outras');
				eq(m.gravacoes, 1);
			});
		});

		test('gravar várias seções grava o arquivo uma vez; um valor que não serve não grava nada', function () {
			const m = memoria({ [EQUIPE]: { REGISTRO_DE_USO: { mode: 'off' } } });
			const r = api.gravar(m, { links: [{ name: ' a ', url: 'https://a.com' }], barra: {} });

			eq(m.gravacoes, 1);
			eq(r.links, [{ name: 'a', url: 'https://a.com', icon: '' }]);
			eq(Object.keys(m.doc(EQUIPE)), ['REGISTRO_DE_USO', 'LINKS', 'BAR']);
			lancaErro(function () { api.gravar(m, { links: [], producoes: [] }); }, /^#PAD_051/);
			eq(m.gravacoes, 1);
		});

		test('um arquivo ilegível na gravação: começa de novo, só com a seção gravada', function () {
			const ruim = { ler: function () { throw new Error('json inválido'); }, gravar: function (n, d) { this.d = d; } };

			api.gravar(ruim, { links: [] });
			eq(ruim.d, { LINKS: [] });
		});

		// -------------------------------------------------------------------------------------------------------
		// a configuração deste computador e as seções da equipe que ainda tinham o próprio ler/limpar
		// -------------------------------------------------------------------------------------------------------

		test('as seções deste computador moram nos arquivos da pasta de dados, cada uma na sua chave', function () {
			const onde = {};

			Object.keys(ONDE_COMPUTADOR).forEach(function (nome) {
				const s = api.secao(nome);

				onde[nome] = s.onde + ' ' + s.arquivo + ' ' + s.chave;
			});
			eq(onde, ONDE_COMPUTADOR);
		});

		test('as seções da equipe que tinham o próprio ler/limpar (registro de uso, aparência, coletar, banco de fontes)', function () {
			const onde = {};

			['registroDeUso', 'aparencia', 'coletar', 'bancoDeFontes'].forEach(function (nome) {
				onde[nome] = api.secao(nome).onde + ' ' + api.secao(nome).arquivo + ' ' + api.secao(nome).chave;
			});
			eq(onde, { registroDeUso: 'equipe ' + EQUIPE + ' REGISTRO_DE_USO', aparencia: 'equipe ' + EQUIPE + ' APPEARANCE', coletar: 'equipe ' + EQUIPE + ' COLETAR', bancoDeFontes: 'equipe ' + EQUIPE + ' FONTS' });
		});

		// sem nada: o padrão
		test('deste computador, sem nada: o padrão de cada seção', function () {
			const m = memoria();
			const lido = {};

			Object.keys(ONDE_COMPUTADOR).forEach(function (nome) {
				lido[nome] = api.ler(m, nome);
			});
			eq(lido, {
				sigla: '',
				modoLocal: false,
				registroDeUsoLigado: true,
				pastaDosProjetos: '',
				outputLocal: '',
				presetsDeRender: { 'final': '', preview: '' },
				producoesDesteComputador: null, // sem a lista: o host monta a partir das pastas de antes ('templates')
				indiceLocal: { mode: 'webhook', folders: [], foldersOnly: true, daily: true },
				listaDosTemplates: { recents: 5, newDays: 15 },
				fontesNoBanco: true,
				fontesConferir: true,
				linksDesteComputador: [],
				aparenciaDesteComputador: null, // sem a personalizada: a da equipe
				barraDesteComputador: null
			});
		});

		test('da equipe, sem nada: o registro de uso pelo webhook sem endereço (nada é enviado), a aparência, a estrutura do coletar e o banco padrão', function () {
			eq(api.ler(memoria(), 'registroDeUso'), { mode: 'webhook', webhook: '' });
			eq(api.ler(memoria(), 'aparencia'), { mode: 'light', background: 'gradient', accent: '#5184f8', gradientStart: '#67b7ff', gradientEnd: '#5649e9', font: 'inter', logo: '' });
			eq(api.ler(memoria(), 'coletar').folders.length, 11);
			eq(api.ler(memoria(), 'coletar').folders[0], { name: '01_PROJETOS', parent: '', contents: ['projeto'] });
			eq(api.ler(memoria(), 'bancoDeFontes'), { bank: '', copyToBank: true, copyToProject: true });
		});

		// campos faltando ou inválidos: limpo
		test('deste computador: os valores guardados saem limpos', function () {
			const m = memoria({ [COMPUTADOR]: {
				user: 'joão.silva_ ç!', localMode: 'sim', registroDeUso: 0, projects: ' C:\\proj\\ ', outputs: '/Volumes/VFX-2/out/',
				render: { 'final': ' H264 ' }, productions: [{ name: ' minha   prod ', path: '/x/' }, { name: '', path: '/y' }, { name: 'MINHA PROD', path: '/z' }],
				search: { mode: 'outro', folders: ['/a/', ' '], foldersOnly: false }, lists: { recents: 99, newDays: -3 }, fontsUpload: 'nao', fontsCheck: false
			} });

			eq(api.ler(m, 'sigla'), 'JOAO.SILVA_C');
			eq(api.ler(m, 'modoLocal'), false);
			eq(api.ler(m, 'registroDeUsoLigado'), true);
			eq(api.ler(m, 'pastaDosProjetos'), 'C:/proj');
			eq(api.ler(m, 'outputLocal'), '/Volumes/VFX/out');
			eq(api.ler(m, 'presetsDeRender'), { 'final': 'H264', preview: '' });
			eq(api.ler(m, 'producoesDesteComputador'), [{ name: 'minha prod', path: '/x' }]);
			eq(api.ler(m, 'indiceLocal'), { mode: 'webhook', folders: ['/a'], foldersOnly: false, daily: true });
			eq(api.ler(m, 'listaDosTemplates'), { recents: 30, newDays: 0 });
			eq(api.ler(m, 'fontesNoBanco'), true);
			eq(api.ler(m, 'fontesConferir'), false);
		});

		test('a sigla: no máximo 24 caracteres, em maiúsculas (a mesma limpeza para o login)', function () {
			eq(api.limpar('sigla', 'abcdefghijklmnopqrstuvwxyz'), 'ABCDEFGHIJKLMNOPQRSTUVWX');
			eq(api.limpar('sigla', 'j.m billard'), 'J.MBILLARD');
			// o ponto, o sublinhado e o hífen ficam (o campo do tour aceita os três); o acento sai letra a letra
			eq(api.limpar('sigla', 'ANA.T'), 'ANA.T');
			eq(api.limpar('sigla', 'ana_t-2'), 'ANA_T-2');
			eq(api.limpar('sigla', 'José.Ü'), 'JOSE.U');
			eq(api.limpar('sigla', 'Ñ.Å'), 'N.A'); // o semAcento de regras/texto.js: o Ñ e o Å viram letra, não somem
			eq(api.limpar('sigla', null), '');
		});

		test('links deste computador: a mesma limpeza dos links da equipe; o link quebrado sai da lista lida', function () {
			eq(api.ler(memoria({ [LINKS_DESTE_COMPUTADOR]: { LINKS: [{ name: ' meu ', url: ' https://meu.com ' }] } }), 'linksDesteComputador'), [{ name: 'meu', url: 'https://meu.com', icon: '' }]);
			eq(api.ler(memoria({ [LINKS_DESTE_COMPUTADOR]: { LINKS: [{ name: 'x', url: 'sem' }] } }), 'linksDesteComputador'), []);
			lancaErro(function () { api.gravar(memoria(), { linksDesteComputador: [{ name: 'x', url: 'sem' }] }); }, /^#PAD_087/);
		});

		test('a barra e a aparência deste computador: a mesma limpeza das da equipe; uma quebrada vale como não personalizada', function () {
			const m = memoria({ [PERSONALIZADO]: { BAR: { items: ['templates', 'pastas'], hidden: ['templates'] }, APPEARANCE: { mode: 'escuro', accent: '#AABBCC', gradientStart: '#000000', gradientEnd: '#ffffff', font: 'nenhuma' } } });

			eq(api.ler(m, 'barraDesteComputador'), api.limpar('barra', { items: ['templates', 'pastas'], hidden: ['templates'] }));
			eq(api.ler(m, 'barraDesteComputador').hidden, ['gaveta:templates']);
			eq(api.ler(m, 'aparenciaDesteComputador'), { mode: 'light', background: 'gradient', accent: '#aabbcc', gradientStart: '#000000', gradientEnd: '#ffffff', font: 'inter', logo: '' });
			eq(api.ler(memoria({ [PERSONALIZADO]: { APPEARANCE: { accent: 'azul' } } }), 'aparenciaDesteComputador'), null);
			lancaErro(function () { api.gravar(memoria(), { aparenciaDesteComputador: { accent: 'azul' } }); }, /^#PAD_088 - aparência: cor de destaque inválida/);
		});

		test('registro de uso, coletar e banco de fontes da equipe: limpos; o que não serve lança o erro', function () {
			eq(api.ler(memoria({ [EQUIPE]: { REGISTRO_DE_USO: { mode: 'csv', webhook: ' x ' } } }), 'registroDeUso'), { mode: 'csv', webhook: 'x' });
			eq(api.ler(memoria({ [EQUIPE]: { REGISTRO_DE_USO: { mode: 'webhook', webhook: 'ftp://x' } } }), 'registroDeUso').webhook, '');
			eq(api.ler(memoria({ [EQUIPE]: { REGISTRO_DE_USO: { mode: 'webhook', webhook: ' https://n8n.exemplo.com/webhook/log ' } } }), 'registroDeUso').webhook, 'https://n8n.exemplo.com/webhook/log');
			// o modo webhook pede o endereço; nos outros modos, vazio passa
			lancaErro(function () { api.limpar('registroDeUso', { mode: 'webhook', webhook: ' ' }); }, /^#PAD_078/);
			eq(api.limpar('registroDeUso', { mode: 'off', webhook: '' }), { mode: 'off', webhook: '' });
			lancaErro(function () { api.gravar(memoria(), { registroDeUso: { mode: 'webhook', webhook: 'a b' } }); }, /^#PAD_078/);
			eq(api.ler(memoria({ [EQUIPE]: { COLETAR: { folders: [{ name: ' 01  PROJ ', contents: ['projeto'] }, { name: 'IMGS', parent: '01 proj', contents: ['imagens', ''] }], saveAfter: true } } }), 'coletar'),
				{ folders: [{ name: '01 PROJ', parent: '', contents: ['projeto'] }, { name: 'IMGS', parent: '01 PROJ', contents: ['imagens'] }] });
			lancaErro(function () { api.gravar(memoria(), { coletar: { folders: [{ name: 'A', contents: ['x'] }] } }); }, /^#PAD_094 - coletar: tipo desconhecido/);
			eq(api.ler(memoria({ [EQUIPE]: { FONTS: { bank: ' \\\\srv\\FONTES\\ ', upload: false } } }), 'bancoDeFontes'), { bank: '//srv/FONTES', copyToBank: false, copyToProject: false });
			// os dois switches novos valem; só um desligado não mexe no outro; o antigo é só lido
			eq(api.ler(memoria({ [EQUIPE]: { FONTS: { copyToBank: false, copyToProject: true, upload: false } } }), 'bancoDeFontes'), { bank: '', copyToBank: false, copyToProject: true });
			eq(api.ler(memoria({ [EQUIPE]: { FONTS: { copyToProject: false } } }), 'bancoDeFontes'), { bank: '', copyToBank: true, copyToProject: false });
			const mem = memoria({ [EQUIPE]: { FONTS: { bank: '/b', upload: false } } });
			api.gravar(mem, { bancoDeFontes: api.ler(mem, 'bancoDeFontes') });
			eq(api.ler(mem, 'bancoDeFontes'), { bank: '/b', copyToBank: false, copyToProject: false });
			eq(Object.keys(mem.ler(EQUIPE).FONTS).sort(), ['bank', 'copyToBank', 'copyToProject']);
		});

		// nomes antigos: lidos, e a gravação seguinte só com o novo
		test('modo local: "homeOffice" (o nome antigo) é lido; gravar o modo local grava só "localMode"', function () {
			const m = memoria({ [COMPUTADOR]: { homeOffice: true, user: 'ABC' } });

			eq(api.ler(m, 'modoLocal'), true);
			api.gravar(m, { modoLocal: api.ler(m, 'modoLocal') });
			eq([m.doc(COMPUTADOR).designer, m.doc(COMPUTADOR).localMode, 'homeOffice' in m.doc(COMPUTADOR)], ['ABC', true, false]);
		});

		test('sigla: sem o arquivo deste computador, a dos arquivos antigos (machine_config.json, project_user.json); gravar grava no novo e deixa os antigos no lugar', function () {
			const antigos = { 'machine_config.json': { log: false }, 'project_user.json': { user: 'velho' } };
			const m = memoria(antigos);

			eq(api.ler(m, 'sigla'), 'VELHO'); // o primeiro antigo sem a sigla: vale o seguinte
			eq(api.ler(memoria({ 'project_user.json': { user: 'velho' } }), 'sigla'), 'VELHO');
			eq(api.ler(memoria({ [COMPUTADOR]: { user: 'NOVO' }, 'project_user.json': { user: 'velho' } }), 'sigla'), 'NOVO');
			api.gravar(m, { sigla: api.ler(m, 'sigla') });
			eq([m.doc(COMPUTADOR).registroDeUso, m.doc(COMPUTADOR).designer], [false, 'VELHO']);
			eq([m.doc('machine_config.json'), m.doc('project_user.json')], [antigos['machine_config.json'], antigos['project_user.json']]);
		});

		test('com o arquivo deste computador gravado, os antigos não são mais lidos (o que saiu do novo não volta do antigo)', function () {
			const m = memoria({ [COMPUTADOR]: { log: false }, 'project_user.json': { user: 'velho' }, 'personal_config.json': { APPEARANCE: { accent: '#111111', gradientStart: '#222222', gradientEnd: '#333333' } } });

			eq(api.ler(m, 'sigla'), '');
			api.gravar(m, { aparenciaDesteComputador: { accent: '#444444', gradientStart: '#555555', gradientEnd: '#666666' } });
			api.gravar(m, { aparenciaDesteComputador: null }); // volta à da equipe
			eq(api.ler(m, 'aparenciaDesteComputador'), null);
			eq(m.doc('personal_config.json').APPEARANCE.accent, '#111111'); // o antigo fica no lugar
		});

		test('os códigos de erro na tabela: todo código que a limpeza de uma seção lança está nos codigos dela', function () {
			['producoes', 'mapaDeDrives', 'regraDoRenomear', 'organizar', 'buscaDeCaminhos', 'links', 'registroDeUso', 'aparencia', 'coletar', 'tiposDeProjeto', 'webhookDoProjeto', 'projetosRecentes', 'promeiro', 'webhooksDoProjetista', 'servidorPorPasta', 'linksDesteComputador', 'aparenciaDesteComputador'].forEach(function (nome) {
				const s = api.secao(nome);
				const lancados = (s.limpar.toString().match(/#PAD_\d+(?= - )/g) || []).filter(function (c) {
					return c !== '#PAD_099';
				});

				assert.ok(lancados.length > 0, nome + ': a limpeza não lança código');
				lancados.forEach(function (c) {
					assert.ok(s.codigos.indexOf(c) >= 0, nome + ': ' + c + ' fora dos codigos');
				});
			});
		});

		test('secaoDoErro: a seção do código, de preferência do lado pedido', function () {
			eq(api.secaoDoErro('#PAD_078 - registro de uso: endereço do webhook inválido'), 'registroDeUso');
			eq(api.secaoDoErro('#PAD_087 - links: o link 1 precisa de um nome.', 'equipe'), 'links');
			eq(api.secaoDoErro('#PAD_087 - links: o link 1 precisa de um nome.', 'computador'), 'linksDesteComputador');
			eq(api.secaoDoErro('#PAD_088 - aparência: cor inválida', 'computador'), 'aparenciaDesteComputador');
			eq(api.secaoDoErro('#PAD_098 - produção deste computador 1: precisa de um nome e de uma pasta.', 'equipe'), 'producoesDesteComputador');
			eq(api.secaoDoErro('#PAD_078 - registro de uso', 'computador'), 'registroDeUso');
			eq(api.secaoDoErro('#PAD_045 - outra coisa'), null);
			eq(api.secaoDoErro('sem código'), null);
			eq(api.secaoDoErro(null), null);
		});

		test('secaoDoErro: cada webhook d\'O PROJETISTA e o servidor pela pasta têm o código deles (a aba certa)', function () {
			eq(api.secaoDoErro('#PAD_129 - webhook do projeto: endereço inválido'), 'webhookDoProjeto');
			eq(api.secaoDoErro('#PAD_147 - projetos recentes: endereço da leitura inválido'), 'projetosRecentes');
			eq(api.secaoDoErro('#PAD_148 - webhooks d\'O PROJETISTA: endereço inválido'), 'webhooksDoProjetista');
			eq(api.secaoDoErro('#PAD_149 - servidor pela pasta: a pasta 1 precisa de um nome'), 'servidorPorPasta');
			eq(api.secaoDoErro('#PAD_081 - drives: o volume 1 precisa de um nome'), 'mapaDeDrives');
		});

		// a leitura que falha não fica calada: o aviso vai ao adaptador (avisar, opcional)
		test('ler: o arquivo que não se lê (a rede fora, o JSON quebrado) avisa (#PAD_150) e a seção fica com o padrão', function () {
			const avisos = [];
			const m = { ler: function () { throw new Error('sem rede'); }, gravar: function () {}, avisar: function (t) { avisos.push(t); } };

			eq(api.ler(m, 'registroDeUso'), api.padrao('registroDeUso'));
			eq(avisos.length, 1);
			eq(/^#PAD_150 - configuração: O_PADEIRO_GLOBAL_config\.json não pôde ser lido \(sem rede\)/.test(avisos[0]), true);
			// sem o avisar, como antes: o padrão, calado
			eq(api.ler({ ler: function () { throw new Error('x'); } }, 'sigla'), '');
			// o arquivo que não existe (null) não é falha: sem aviso
			avisos.length = 0;
			eq(api.ler(Object.assign(memoria(), { avisar: function (t) { avisos.push(t); } }), 'sigla'), '');
			eq(avisos, []);
		});

		test('ler: o campo que não serve volta ao padrão sozinho, com o aviso (#PAD_151); o resto da seção fica', function () {
			const avisos = [];
			const m = Object.assign(memoria({ [EQUIPE]: { APPEARANCE: { mode: 'dark', accent: 'azul', font: 'mono' }, LINKS: [{ name: 'a', url: 'https://a.exemplo.com' }, { name: 'b', url: 'sem' }] } }), { avisar: function (t) { avisos.push(t); } });
			const ap = api.ler(m, 'aparencia');

			eq([ap.mode, ap.accent, ap.font], ['dark', api.padrao('aparencia').accent, 'mono']);
			eq(api.ler(m, 'links'), [{ name: 'a', url: 'https://a.exemplo.com', icon: '' }]);
			eq(avisos.length, 2);
			eq(/^#PAD_151 - configuração: aparencia \(APPEARANCE\).*fica o padrão em accent\.$/.test(avisos[0]), true);
			eq(/^#PAD_151 - configuração: links \(LINKS\).*fica o padrão em o item 2\.$/.test(avisos[1]), true);
		});

		// #45: as chaves guardadas da configuração passam aos termos do glossário. Cada uma: a antiga é lida, a nova é
		// gravada (e a antiga sai)
		// e #46: "tipo" no lugar do nome antigo: o campo guardado 'categories' vira 'tipos'
		test('tipos de projeto: "PROJECT" e "categories" (os nomes antigos) são lidos; gravar grava só "TIPOS_DE_PROJETO.tipos"', function () {
			const tipos = { tipos: [{ name: 'NOVELA', path: '/n', output: '', file: '', icon: 'tv' }] };
			const m = memoria({ [EQUIPE]: { PROJECT: { categories: [{ name: 'novela', path: '/n/', icon: 'tv' }] }, OUTRA: 1 } });

			eq(api.secao('tiposDeProjeto').chave, 'TIPOS_DE_PROJETO');
			eq(api.ler(m, 'tiposDeProjeto'), tipos);
			api.gravar(m, { tiposDeProjeto: api.ler(m, 'tiposDeProjeto') });
			eq(m.doc(EQUIPE), { OUTRA: 1, TIPOS_DE_PROJETO: tipos });

			// só um dos nomes antigos: a chave nova com o campo antigo, e a chave antiga com o campo novo
			eq(api.ler(memoria({ [EQUIPE]: { TIPOS_DE_PROJETO: { categories: [{ name: 'novela', path: '/n/', icon: 'tv' }] } } }), 'tiposDeProjeto'), tipos);
			eq(api.ler(memoria({ [EQUIPE]: { PROJECT: { tipos: [{ name: 'novela', path: '/n/', icon: 'tv' }] } } }), 'tiposDeProjeto'), tipos);

			// os dois campos: vale o novo
			eq(api.ler(memoria({ [EQUIPE]: { TIPOS_DE_PROJETO: { tipos: [{ name: 'A', path: '/a' }], categories: [{ name: 'B', path: '/b' }] } } }), 'tiposDeProjeto').tipos.map(function (t) { return t.name; }), ['A']);
		});

		test('coletar: a chave antiga (em inglês) é lida; gravar grava só "COLETAR"', function () {
			const coletar = { folders: [{ name: '01 PROJ', parent: '', contents: ['projeto'] }] };
			const antigos = ['COLLECT']; // a chave com o nome antigo, lida por compatibilidade
			const m = memoria({ [EQUIPE]: { [antigos[0]]: coletar, OUTRA: 1 } });

			eq(api.secao('coletar').antigos, antigos);

			eq(api.ler(m, 'coletar'), coletar);
			api.gravar(m, { coletar: api.ler(m, 'coletar') });
			eq(m.doc(EQUIPE), { OUTRA: 1, COLETAR: coletar });
			eq(api.secoesDoPainel({ coletar: coletar }), { producoes: [], coletar: coletar });
		});

		test('registro de uso: a chave "LOG" e o modo "csvGlobal" (os nomes antigos) são lidos; gravar grava "REGISTRO_DE_USO" e "csvEquipe"', function () {
			const m = memoria({ [EQUIPE]: { LOG: { mode: 'csvGlobal', webhook: '' } } });

			eq(api.ler(m, 'registroDeUso').mode, 'csvEquipe');
			api.gravar(m, { registroDeUso: api.ler(m, 'registroDeUso') });
			eq(m.doc(EQUIPE).REGISTRO_DE_USO.mode, 'csvEquipe');
			eq('LOG' in m.doc(EQUIPE), false);
			eq(api.limpar('registroDeUso', { mode: 'csvEquipe' }).mode, 'csvEquipe');
		});

		test('o designer e o registro de uso: "user" e "log" (os nomes antigos) são lidos; gravar grava só "designer" e "registroDeUso"', function () {
			const m = memoria({ [COMPUTADOR]: { user: 'velho', log: false } });

			eq(api.secao('sigla').chave, 'designer');
			eq(api.ler(m, 'sigla'), 'VELHO');
			api.gravar(m, { sigla: api.ler(m, 'sigla') });
			eq([m.doc(COMPUTADOR).designer, m.doc(COMPUTADOR).registroDeUso], ['VELHO', false]);
			eq('user' in m.doc(COMPUTADOR), false);
			eq('log' in m.doc(COMPUTADOR), false);
		});

		test('o arquivo deste computador: "machine_config.json" (o nome antigo) é lido; gravar grava "computador_config.json" e deixa o antigo no lugar', function () {
			const m = memoria({ 'machine_config.json': { user: 'ABC', localMode: true, projects: '/p' } });

			eq(api.COMPUTADOR, COMPUTADOR);
			eq([api.ler(m, 'sigla'), api.ler(m, 'modoLocal'), api.ler(m, 'pastaDosProjetos')], ['ABC', true, '/p']);
			api.gravar(m, { outputLocal: '/o' });
			eq([m.doc(COMPUTADOR).designer, m.doc(COMPUTADOR).localMode, m.doc(COMPUTADOR).projects, m.doc(COMPUTADOR).outputs], ['ABC', true, '/p', '/o']);
			eq(m.doc('machine_config.json'), { user: 'ABC', localMode: true, projects: '/p' });
		});

		test('a aparência e a barra deste computador: "personal_config.json" (o nome antigo) é lido; gravar grava "computador_personalizado.json" e deixa o antigo no lugar', function () {
			const barra = api.limpar('barra', { items: ['pastas'] });
			const m = memoria({ 'personal_config.json': { BAR: barra } });

			eq(api.PERSONALIZADO, PERSONALIZADO);
			eq(api.ler(m, 'barraDesteComputador'), barra);
			api.gravar(m, { aparenciaDesteComputador: { accent: '#111111', gradientStart: '#222222', gradientEnd: '#333333' } });
			eq(m.doc(PERSONALIZADO).BAR, barra);
			eq(m.doc(PERSONALIZADO).APPEARANCE.accent, '#111111');
			eq(m.doc('personal_config.json'), { BAR: barra });
		});

		test('os links deste computador: "personal_links.json" (o nome antigo) é lido; gravar grava "computador_links.json" e deixa o antigo no lugar', function () {
			const links = [{ name: 'a', url: 'https://a.com', icon: '' }];
			const m = memoria({ 'personal_links.json': { LINKS: links } });

			eq(api.LINKS_DESTE_COMPUTADOR, LINKS_DESTE_COMPUTADOR);
			eq(api.ler(m, 'linksDesteComputador'), links);
			api.gravar(m, { linksDesteComputador: links.concat([{ name: 'b', url: 'https://b.com' }]) });
			eq(m.doc(LINKS_DESTE_COMPUTADOR).LINKS.length, 2);
			eq(m.doc('personal_links.json'), { LINKS: links });
		});

		// o formato guardado deste computador não muda: cada gravação regrava o arquivo inteiro, só com o que se conhece
		test('deste computador: gravar só a sigla regrava o arquivo inteiro, limpo, sem os nomes antigos nem as chaves de fora', function () {
			const m = memoria({ [COMPUTADOR]: { homeOffice: true, projects: ' /p/ ', templates: { X: '/t' }, outra: 1 } });

			api.gravar(m, { sigla: 'abc' });
			eq(m.doc(COMPUTADOR), {
				designer: 'ABC', localMode: true, registroDeUso: true, projects: '/p', outputs: '', render: { 'final': '', preview: '' },
				search: { mode: 'webhook', folders: [], foldersOnly: true, daily: true }, lists: { recents: 5, newDays: 15 }, fontsUpload: true, fontsCheck: true
			});
		});

		test('tipos de projeto: na tabela (TIPOS_DE_PROJETO da equipe), limpos; o formato antigo e o que não serve viram o padrão (sem tipos)', function () {
			const s = api.secao('tiposDeProjeto');

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'equipe ' + EQUIPE + ' TIPOS_DE_PROJETO');
			eq(api.ler(memoria(), 'tiposDeProjeto'), { tipos: [] });
			eq(api.ler(memoria({ [EQUIPE]: { PROJECT: { root: '/x', retrancas: [] } } }), 'tiposDeProjeto'), { tipos: [] });
			eq(api.ler(memoria({ [EQUIPE]: { TIPOS_DE_PROJETO: { tipos: [{ name: 'a' }] } } }), 'tiposDeProjeto'), { tipos: [] });
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: ' mood   mensal ', path: '\\\\srv\\MOOD\\{ano}\\', output: ' ARTE RJ /SHOWS  {o_que_e} /', file: 'a:b{proximo_mes}', icon: 'Tv 1!' }] }),
				{ tipos: [{ name: 'MOOD MENSAL', path: '//srv/MOOD/{ano}', output: 'ARTE RJ/SHOWS {o_que_e}', file: 'a b{proximo_mes}', icon: 'v1' }] });
			lancaErro(function () { api.limpar('tiposDeProjeto', { tipos: [{ name: ' !! ', path: '/a' }] }); }, /^#PAD_089 - tipos de projeto: preencha o nome do tipo de projeto 1\./);
			lancaErro(function () { api.limpar('tiposDeProjeto', { tipos: [{ name: 'Novela', path: '/a' }, { name: 'novela!', path: '/b' }] }); }, /^#PAD_089 - tipos de projeto: o tipo NOVELA! aparece mais de uma vez\./);
			lancaErro(function () { api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: ' ' }] }); }, /^#PAD_089 - tipos de projeto: o tipo A precisa de um caminho\./);
			lancaErro(function () { api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/{o_que_e}' }] }); }, /^#PAD_089 - tipos de projeto: o tipo A usa \{o_que_e\} na pasta do PROJETO/);
			lancaErro(function () { api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a', file: '{nada}' }] }); }, /^#PAD_089 - tipos de projeto: \{nada\} não é um token do caminho/);

			// o token com o nome antigo do {tipo} continua valendo nos caminhos já salvos
			const TOKENS_ANTIGOS = ['categoria']; // o nome antigo do {tipo}, lido por compatibilidade
			const antigo = '/x/{' + TOKENS_ANTIGOS[0] + '}/{atracao}';

			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: antigo }] }).tipos[0].path, antigo);
		});

		// a categoria da atração nova no banco das atrações vem do tipo de projeto (FIM DE ANO → INSTITUCIONAL)
		test('tipos de projeto: a categoria é opcional, limpa em maiúsculas; sem ela, a chave não é gravada', function () {
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'fim de ano', path: '/f/{atracao}', categoria: '  institucional ' }] }).tipos[0],
				{ name: 'FIM DE ANO', path: '/f/{atracao}', output: '', file: '', icon: '', categoria: 'INSTITUCIONAL' });
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a', categoria: '   ' }] }).tipos[0].hasOwnProperty('categoria'), false);
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a' }] }).tipos[0].hasOwnProperty('categoria'), false);
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a', categoria: 'on-air' }] }).tipos[0].categoria, 'ON-AIR');
		});

		test('categoriaDoTipo: acha o tipo pelo nome comparável; sem o tipo ou sem categoria, \'\'', function () {
			const secao = { tipos: [{ name: 'FIM DE ANO', path: '/f', categoria: 'INSTITUCIONAL' }, { name: 'NOVELAS', path: '/n' }] };

			eq(api.categoriaDoTipo(secao, 'FIM DE ANO'), 'INSTITUCIONAL');
			eq(api.categoriaDoTipo(secao, ' fim de  ano '), 'INSTITUCIONAL');
			eq(api.categoriaDoTipo(secao, 'NOVELAS'), '');
			eq(api.categoriaDoTipo(secao, 'SHOWS'), '');
			eq(api.categoriaDoTipo(secao, ''), '');
			eq(api.categoriaDoTipo(null, 'FIM DE ANO'), '');
		});

		// #49: a URL do webhook do projeto (o registro dos projetos recentes e o cadastro da atração nova), na aba TELEMETRIA
		test('webhook do projeto: na tabela (WEBHOOK_DO_PROJETO da equipe); o padrão é vazio (nada é enviado): o endereço fica só no arquivo da equipe', function () {
			const s = api.secao('webhookDoProjeto');

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'equipe ' + EQUIPE + ' WEBHOOK_DO_PROJETO');
			eq(api.ler(memoria(), 'webhookDoProjeto'), { url: '' });
			eq(api.secoesDoPainel({ webhookDoProjeto: { url: 'https://a/b' } }), { producoes: [], webhookDoProjeto: { url: 'https://a/b' } });
		});

		test('webhook do projeto: aceita a URL válida (sem espaços nas pontas) e a vazia; grava só a chave dele', function () {
			const m = memoria({ [EQUIPE]: { TIPOS_DE_PROJETO: { tipos: [] } } });

			eq(api.limpar('webhookDoProjeto', { url: '  https://n8n.exemplo.com/webhook/projeto ' }), { url: 'https://n8n.exemplo.com/webhook/projeto' });
			eq(api.limpar('webhookDoProjeto', { url: '' }), { url: '' });
			eq(api.limpar('webhookDoProjeto', null), { url: '' });
			api.gravar(m, { webhookDoProjeto: { url: 'http://n8n.local:5678/webhook/projeto' } });
			eq(m.doc(EQUIPE), { TIPOS_DE_PROJETO: { tipos: [] }, WEBHOOK_DO_PROJETO: { url: 'http://n8n.local:5678/webhook/projeto' } });
			eq(api.ler(m, 'webhookDoProjeto').url, 'http://n8n.local:5678/webhook/projeto');
		});

		test('webhook do projeto: recusa a URL inválida ao salvar (#PAD_129, a mesma regra da URL do registro de uso); lida, vira o padrão', function () {
			['ftp://x/y', 'n8n.exemplo.com/webhook/projeto', 'https://a b/c', 'https://a/"b"', 'https://a/b;rm -rf', "https://a/'b'", 'https://a/$(x)'].forEach(function (url) {
				lancaErro(function () { api.limpar('webhookDoProjeto', { url: url }); }, /^#PAD_129 - webhook do projeto: endereço inválido/);
			});
			lancaErro(function () { api.gravar(memoria(), { webhookDoProjeto: { url: 'a b' } }); }, /^#PAD_129/);
			eq(api.ler(memoria({ [EQUIPE]: { WEBHOOK_DO_PROJETO: { url: 'ftp://x' } } }), 'webhookDoProjeto'), { url: '' });
		});

		// os projetos recentes (aba TELEMETRIA): ligar/desligar o registro e a lista, e o endereço da leitura
		test('projetos recentes: na tabela (PROJETOS_RECENTES da equipe); o padrão é ligado, sem leitura (o endereço fica só no arquivo da equipe)', function () {
			const s = api.secao('projetosRecentes');

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'equipe ' + EQUIPE + ' PROJETOS_RECENTES');
			eq(api.ler(memoria(), 'projetosRecentes'), { ligado: true, leitura: '' });
			eq(api.secoesDoPainel({ projetosRecentes: { ligado: false, leitura: '' } }), { producoes: [], projetosRecentes: { ligado: false, leitura: '' } });
		});

		test('projetos recentes: só false desliga; a leitura sem espaços nas pontas, vazia aceita, ausente vira o padrão; grava só a chave dele', function () {
			const m = memoria({ [EQUIPE]: { WEBHOOK_DO_PROJETO: { url: 'https://a/b' } } });

			eq(api.limpar('projetosRecentes', null), { ligado: true, leitura: '' });
			eq(api.limpar('projetosRecentes', { ligado: 0, leitura: ' https://a/c ' }), { ligado: true, leitura: 'https://a/c' });
			eq(api.limpar('projetosRecentes', { ligado: false, leitura: '' }), { ligado: false, leitura: '' });
			api.gravar(m, { projetosRecentes: { ligado: false, leitura: 'http://n8n.local:5678/webhook/projetos-recentes' } });
			eq(m.doc(EQUIPE), { WEBHOOK_DO_PROJETO: { url: 'https://a/b' }, PROJETOS_RECENTES: { ligado: false, leitura: 'http://n8n.local:5678/webhook/projetos-recentes' } });
			eq(api.ler(m, 'projetosRecentes').ligado, false);
		});

		test('projetos recentes: recusa a leitura inválida ao salvar (#PAD_147); lida, só a leitura vira o padrão', function () {
			['ftp://x/y', 'https://a b/c', 'https://a/$(x)'].forEach(function (url) {
				lancaErro(function () { api.limpar('projetosRecentes', { leitura: url }); }, /^#PAD_147 - projetos recentes: endereço da leitura inválido/);
			});
			eq(api.ler(memoria({ [EQUIPE]: { PROJETOS_RECENTES: { ligado: false, leitura: 'ftp://x' } } }), 'projetosRecentes'), { ligado: false, leitura: '' });
		});

		// os webhooks d'O PROJETISTA: só no arquivo da equipe (sem aba no painel); o padrão é vazio (desligados)
		test('webhooks d\'O PROJETISTA: na tabela (WEBHOOKS_DO_PROJETISTA da equipe); vazios sem nada; a URL inválida lança ao gravar e vira o padrão na leitura', function () {
			const s = api.secao('webhooksDoProjetista');

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'equipe ' + EQUIPE + ' WEBHOOKS_DO_PROJETISTA');
			eq(api.ler(memoria(), 'webhooksDoProjetista'), { filmes: '', sumiu: '' });
			eq(api.ler(memoria({ [EQUIPE]: { WEBHOOKS_DO_PROJETISTA: { filmes: ' https://n8n.exemplo.com/webhook/filmes ', sumiu: 'https://n8n.exemplo.com/webhook/sumiu' } } }), 'webhooksDoProjetista'),
				{ filmes: 'https://n8n.exemplo.com/webhook/filmes', sumiu: 'https://n8n.exemplo.com/webhook/sumiu' });
			eq(api.ler(memoria({ [EQUIPE]: { WEBHOOKS_DO_PROJETISTA: { filmes: 'ftp://x' } } }), 'webhooksDoProjetista'), { filmes: '', sumiu: '' });
			lancaErro(function () { api.gravar(memoria(), { webhooksDoProjetista: { sumiu: 'https://a/$(x)' } }); }, /^#PAD_148 - webhooks d'O PROJETISTA/);
		});

		// o servidor pela pasta: só no arquivo da equipe; no Mac, decide o servidor da montagem antes do mapa de drives
		test('servidor pela pasta: vazio sem nada; limpa as barras; a linha sem pasta ou sem servidor lança; a primeira que bate vale', function () {
			const s = api.secao('servidorPorPasta');

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'equipe ' + EQUIPE + ' SERVIDOR_POR_PASTA');
			eq(api.ler(memoria(), 'servidorPorPasta'), []);

			const lista = api.ler(memoria({ [EQUIPE]: { SERVIDOR_POR_PASTA: [{ pasta: '/edit_output/', servidor: '//srv-b/' }, { pasta: '', servidor: '' }, { pasta: 'OUTRA', servidor: 'srv-c' }] } }), 'servidorPorPasta');

			eq(lista, [{ pasta: 'edit_output', servidor: 'srv-b' }, { pasta: 'OUTRA', servidor: 'srv-c' }]);
			eq(api.servidorPelaPasta(lista, '/Volumes/EDIT_IN_PLACE/PROMO/EDIT_OUTPUT/a.mov'), 'srv-b');
			eq(api.servidorPelaPasta(lista, '/Volumes/EDIT_IN_PLACE/PROMO/edit_outputs/a.mov'), '');
			eq(api.servidorPelaPasta(lista, '/Volumes/VFX/outra/a.mov'), 'srv-c');
			eq(api.servidorPelaPasta([], '/Volumes/VFX/a.mov'), '');
			lancaErro(function () { api.gravar(memoria(), { servidorPorPasta: [{ pasta: 'a/b', servidor: 'srv' }] }); }, /^#PAD_149 - servidor pela pasta/);
			lancaErro(function () { api.gravar(memoria(), { servidorPorPasta: [{ pasta: 'a', servidor: '' }] }); }, /^#PAD_149/);
		});

		// jmbillard/TEXTAO#140 e #164: o endereço do PROMeiro (aba BUSCAR, da equipe) e a chave do Padeiro (deste computador)
		test('promeiro: na tabela (PROMEIRO da equipe); o padrão é vazio (nada fala com o PROMeiro); tira a barra do fim', function () {
			const s = api.secao('promeiro');
			const m = memoria({ [EQUIPE]: { SEARCH: { url: 'https://a/b' } } });

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'equipe ' + EQUIPE + ' PROMEIRO');
			eq(api.ler(memoria(), 'promeiro'), { url: '' });
			eq(api.secoesDoPainel({ promeiro: { url: 'https://p.exemplo.com' } }), { producoes: [], promeiro: { url: 'https://p.exemplo.com' } });
			eq(api.limpar('promeiro', { url: ' https://p.exemplo.com/// ' }), { url: 'https://p.exemplo.com' });
			eq(api.limpar('promeiro', null), { url: '' });
			api.gravar(m, { promeiro: { url: 'http://localhost:8080' } });
			eq(m.doc(EQUIPE), { SEARCH: { url: 'https://a/b' }, PROMEIRO: { url: 'http://localhost:8080' } });
		});

		test('promeiro: recusa o endereço inválido ao salvar (#PAD_124: sem espaços, aspas, ? nem #); lido, vira o padrão', function () {
			['ftp://x', 'p.exemplo.com', 'https://a b', 'https://a/"b"', 'https://a/?x=1', 'https://a/#b', 'https://a/$(x)'].forEach(function (url) {
				lancaErro(function () { api.limpar('promeiro', { url: url }); }, /^#PAD_124 - promeiro: endereço do PROMeiro inválido/);
			});
			eq(api.ler(memoria({ [EQUIPE]: { PROMEIRO: { url: 'ftp://x' } } }), 'promeiro'), { url: '' });
		});

		test('chave do PROMeiro: deste computador (computador_promeiro.json, CHAVE); sem chave, null e sai do arquivo', function () {
			const s = api.secao('chaveDoPromeiro');
			const m = memoria();
			const arquivo = api.PROMEIRO_DESTE_COMPUTADOR;

			eq(s.onde + ' ' + s.arquivo + ' ' + s.chave, 'computador computador_promeiro.json CHAVE');
			eq(api.ler(m, 'chaveDoPromeiro'), null);
			api.gravar(m, { chaveDoPromeiro: { url: 'https://p/', chave: ' abc ', estado: 'pendente', designer: '', conferido: '2026-11-27T10:00:00Z', outro: 1 } });
			eq(m.doc(arquivo), { CHAVE: { url: 'https://p', chave: 'abc', estado: 'pendente', designer: '', conferido: '2026-11-27T10:00:00Z' } });
			eq(api.limpar('chaveDoPromeiro', { chave: 'x', estado: 'qualquer' }).estado, '');
			eq(api.limpar('chaveDoPromeiro', { chave: '' }), null);
			api.gravar(m, { chaveDoPromeiro: null });
			eq(m.doc(arquivo), {});
		});

		test('o token {designer} (a sigla do designer) vale nos caminhos; {usuario}, o nome antigo, continua aceito', function () {
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a/{atracao}', file: '{atracao} {designer}' }] }).tipos[0].file, '{atracao} {designer}');
			eq(api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a/{atracao}', file: '{atracao} {usuario}' }] }).tipos[0].file, '{atracao} {usuario}');
			lancaErro(function () { api.limpar('tiposDeProjeto', { tipos: [{ name: 'A', path: '/a', file: '{nada}' }] }); }, /\{designer\}/); // a mensagem cita o token novo
		});

		test('os campos da configuração da equipe vindos do painel viram as seções (as que não vierem ficam de fora; sem produções, a lista vazia)', function () {
			eq(api.secoesDoPainel({ productions: [1], drives: 2, rename: 3, organize: 4, search: 5, links: 6, bar: 7, registroDeUso: 8, appearance: 9, coletar: 10, fonts: 11, tiposDeProjeto: 12 }),
				{ producoes: [1], mapaDeDrives: 2, regraDoRenomear: 3, organizar: 4, buscaDeCaminhos: 5, links: 6, barra: 7, registroDeUso: 8, aparencia: 9, coletar: 10, bancoDeFontes: 11, tiposDeProjeto: 12 });
			eq(api.secoesDoPainel({ links: [] }), { producoes: [], links: [] });

			// gravar pelo painel: os tipos de projeto vão junto, limpos, e as chaves de fora ficam
			const m = memoria({ [EQUIPE]: { OUTRA: 1 } });

			m.gravar(EQUIPE, api.aplicar(m.ler(EQUIPE), api.secoesDoPainel({ productions: [{ name: 'A', templatesPath: '//a/b' }], tiposDeProjeto: { tipos: [{ name: 'novela', path: '/n/' }] } })));
			eq(m.doc(EQUIPE), { OUTRA: 1, PRODUCTIONS: [{ name: 'A', icon: '', templatesPath: '//a/b' }], TIPOS_DE_PROJETO: { tipos: [{ name: 'NOVELA', path: '/n', output: '', file: '', icon: '' }] } });
		});

		test('exportar: só as seções da equipe, com os nomes de agora; o que a tabela não conhece (uma chave de acesso, por exemplo) fica de fora e é dito', function () {
			const doc = {
				PRODUCTIONS: [{ name: 'A', templatesPath: '//a/b' }],
				PROMEIRO: { url: 'https://promeiro.exemplo.com', chave: 'segredo' },
				PROJECT: { categories: [{ name: 'novela', path: '/n/' }] },
				SEARCH: { url: 'https://n8n.exemplo.com/webhook/busca' },
				CHAVE: 'segredo',
				localMode: true
			};
			const antes = JSON.stringify(doc);
			const r = api.paraExportar(doc);

			eq(Object.keys(r.doc).sort(), ['PRODUCTIONS', 'PROMEIRO', 'SEARCH', 'TIPOS_DE_PROJETO']); // sem os webhooks da reserva: o arquivo não os tem
			eq(r.doc.PROMEIRO, { url: 'https://promeiro.exemplo.com' });
			eq(r.doc.TIPOS_DE_PROJETO.tipos[0].name, 'NOVELA');
			eq(r.fora, ['CHAVE', 'localMode']);
			assert.ok(JSON.stringify(r).indexOf('segredo') < 0);
			eq(JSON.stringify(doc), antes);
			lancaErro(function () { api.paraExportar(null); }, /#PAD_188/);
			lancaErro(function () { api.paraExportar([]); }, /#PAD_188/);
			eq(r.tirados, []);
		});

		test('exportar: o que a limpeza tira é dito pelo nome, e o resto sai', function () {
			const r = api.paraExportar({
				PRODUCTIONS: [{ name: 'UM', templatesPath: '//srv/VFX/UM' }, { name: '', templatesPath: '//srv/x' }, { name: 'um', templatesPath: '//srv/VFX/OUTRA' }, { name: 'SEM PASTA' }],
				LINKS: [{ name: 'a', url: 'sem http' }, null, { name: 'b', url: 'https://b.com' }],
				DRIVES: { drives: [{ letter: '1', path: 'x' }], shares: [{ share: 'VFX', server: 'srv' }], defaultServer: 'srv' }
			});

			eq(r.doc.PRODUCTIONS.map(function (p) { return p.name; }), ['UM']);
			eq(r.doc.LINKS.map(function (l) { return l.name; }), ['b']);
			eq(r.doc.DRIVES.shares.length, 1);
			eq(r.tirados.slice().sort(), [
				'DRIVES (tem um valor que não serve (drives: a letra do drive 1 precisa ser uma letra de A a Z.): fica o padrão em drives)',
				'LINKS, item 1 (a)', 'LINKS, item 2', 'PRODUCTIONS, item 2', 'PRODUCTIONS, item 3 (um)', 'PRODUCTIONS, item 4 (SEM PASTA)'
			]);
		});

		test('a aparência e a barra deste computador: gravar uma não apaga a outra; null volta à da equipe (sai do arquivo)', function () {
			const aparencia = api.limpar('aparencia', { mode: 'dark', accent: '#111111', gradientStart: '#222222', gradientEnd: '#333333' });
			const m = memoria({ [PERSONALIZADO]: { APPEARANCE: aparencia } });

			api.gravar(m, { barraDesteComputador: { items: ['pastas'] } });
			eq(m.doc(PERSONALIZADO), { APPEARANCE: aparencia, BAR: api.limpar('barra', { items: ['pastas'] }) });
			api.gravar(m, { aparenciaDesteComputador: null });
			eq(m.doc(PERSONALIZADO), { BAR: api.limpar('barra', { items: ['pastas'] }) });
			eq(api.ler(m, 'aparenciaDesteComputador'), null);
		});

		test('a cópia do índice da busca: lida pelo nome de agora e, sem ela, pelo de antes (busca_v2.json)', function () {
			eq(api.COPIA_DA_BUSCA, { arquivo: 'busca_copia.json', arquivosAntigos: ['busca_v2.json'] });
			eq(api.paraLer(api.COPIA_DA_BUSCA, function (n) { return n === 'busca_v2.json'; }), 'busca_v2.json');
			eq(api.paraLer(api.COPIA_DA_BUSCA, function () { return true; }), 'busca_copia.json');
			eq(api.paraLer(api.COPIA_DA_BUSCA, function () { return false; }), 'busca_copia.json');
		});

		// salvar uma seção não mexe nas outras
		test('deste computador: salvar uma seção não mexe nas outras seções', function () {
			const antes = {
				[COMPUTADOR]: { designer: 'ABC', projects: '/p', outputs: '/o', render: { 'final': 'F', preview: 'P' }, productions: [{ name: 'X', path: '/x' }], registroDeUso: false, localMode: true, search: { mode: 'local', folders: ['/s'], foldersOnly: true, daily: false }, fontsUpload: false, fontsCheck: false, lists: { recents: 1, newDays: 2 } },
				[PERSONALIZADO]: { APPEARANCE: { mode: 'dark', background: 'gradient', accent: '#111111', gradientStart: '#222222', gradientEnd: '#333333', font: 'inter', logo: '' }, BAR: api.limpar('barra', { items: ['pastas'], hidden: [] }) }, // já limpos: o arquivo é regravado limpo
				[LINKS_DESTE_COMPUTADOR]: { LINKS: [{ name: 'a', url: 'https://a.com', icon: '' }] },
				[EQUIPE]: { REGISTRO_DE_USO: { mode: 'off' } }
			};
			const novos = { sigla: 'XYZ', modoLocal: false, registroDeUsoLigado: true, pastaDosProjetos: '/np', outputLocal: '/no', presetsDeRender: { 'final': 'G' }, producoesDesteComputador: [{ name: 'Y', path: '/y' }], indiceLocal: { mode: 'webhook' }, listaDosTemplates: { recents: 9 }, fontesNoBanco: true, fontesConferir: true, linksDesteComputador: [], aparenciaDesteComputador: { mode: 'light', accent: '#444444', gradientStart: '#555555', gradientEnd: '#666666' }, barraDesteComputador: {} };

			Object.keys(ONDE_COMPUTADOR).forEach(function (nome) {
				const m = memoria(antes);
				const s = api.secao(nome);
				const esperado = copia(antes);

				api.gravar(m, { [nome]: novos[nome] });

				const depois = {};

				Object.keys(antes).forEach(function (a) {
					depois[a] = m.doc(a);
				});
				delete esperado[s.arquivo][s.chave];
				delete depois[s.arquivo][s.chave];
				eq(depois, esperado, nome + ' mexeu nas outras');
				eq(m.gravacoes, 1, nome);
				eq(m.doc(s.arquivo)[s.chave], api.limpar(nome, novos[nome]), nome);
			});
		});
	},
	// no contexto à parte, os objetos são de outro "realm": compara pela cópia em JSON
	es3: function (api) {
		eq(copia(api.ler(memoria(), 'producoes')), []);

		const m = memoria({ [EQUIPE]: { SEARCH: { url: 'https://x.com', servidor: [{ name: 'A', path: '\\\\srv\\A' }] }, ORGANIZE: { folders: [{ name: 'C', content: 'render' }], renderComments: 'export', autoComment: 'exportar' } } });

		api.gravar(m, { buscaDeCaminhos: api.ler(m, 'buscaDeCaminhos'), organizar: api.ler(m, 'organizar'), regraDoRenomear: { formatos: [{ prefix: 'rdp', etiqueta: 'rodapé', terms: 'rodapé' }] }, barra: {} });
		eq(m.doc(EQUIPE).SEARCH, { url: 'https://x.com', caminhosFixos: [{ name: 'A', path: '//srv/A' }] });
		eq(m.doc(EQUIPE).ORGANIZE.folders, [{ name: 'C', parent: '', contents: ['render'] }]);
		eq(m.doc(EQUIPE).RENAME.formatos, [{ prefix: 'RDP', etiqueta: 'RODAPE', terms: ['RODAPE'] }]);
		eq(copia(api.ler(memoria({ [EQUIPE]: { RENAME: { types: [{ prefix: 'x', comment: 'y', terms: 'x' }] } } }), 'regraDoRenomear').formatos), [{ prefix: 'X', etiqueta: 'Y', terms: ['X'] }]);
		eq(m.doc(EQUIPE).BAR.items.length, 18);

		// deste computador: os nomes antigos, a limpeza da sigla (sem os métodos do ES5) e a cópia da busca
		const c = memoria({ 'machine_config.json': { homeOffice: true }, 'project_user.json': { user: 'joão' } });

		eq(api.ler(c, 'modoLocal'), true);
		api.gravar(c, { sigla: api.ler(c, 'sigla'), modoLocal: true, aparenciaDesteComputador: { accent: '#111111', gradientStart: '#222222', gradientEnd: '#333333' } });
		eq([c.doc(COMPUTADOR).localMode, c.doc(COMPUTADOR).designer, c.doc(COMPUTADOR).homeOffice, c.doc(COMPUTADOR).user], [true, 'JOAO', undefined, undefined]);
		eq(copia(c.doc('project_user.json')), { user: 'joão' }); // o antigo fica no lugar
		eq(c.doc(PERSONALIZADO).APPEARANCE.mode, 'light');
		eq(api.paraLer(api.COPIA_DA_BUSCA, function (n) { return n === 'busca_v2.json'; }), 'busca_v2.json');
		eq(api.categoriaDoTipo(api.limpar('tiposDeProjeto', { tipos: [{ name: 'Fim de Ano', path: '/f', categoria: 'institucional' }] }), 'FIM DE ANO'), 'INSTITUCIONAL');
	}
});

// o preset de render: o nome curto (o rodapé do painel de templates), o H.264 preferido e a lista sem os _HIDDEN
const PRESETS_DO_AFTER = ['H.264 - Match Render Settings - 15 Mbps', 'H.264 - Match Render Settings - 40 Mbps', 'High Quality', 'Lossless with Alpha', '_HIDDEN X Factor 8 Bit', '_HIDDEN H.264 - 15 Mbps'];

REGRAS.push({
	arquivo: 'preset-de-render.js',
	global: 'PAD_PRESET_DE_RENDER',
	titulo: 'o preset de render (o nome curto, o H.264 preferido e a lista sem os ocultos)',
	casos: function (api) {
		test('o nome curto: com 3 partes ou mais, a primeira e a última', function () {
			eq(api.shortName('H.264 - Match Render Settings - 15 Mbps'), 'H.264 · 15 Mbps');
			eq(api.shortName('GLOBO PROMO - ProRes 422 HQ 1080i59 - entrega VT sem áudio'), 'GLOBO PROMO · entrega VT sem áudio');
			eq(api.shortName('A - B - C - D'), 'A · D');
		});

		test('o nome curto: com menos de 3 partes, o nome inteiro (o hífen sem espaço não separa)', function () {
			eq(api.shortName('High Quality with Alpha'), 'High Quality with Alpha');
			eq(api.shortName('ProRes - 4444'), 'ProRes - 4444');
			eq(api.shortName('H.264-Match-15'), 'H.264-Match-15');
			eq(api.shortName(''), '');
		});

		test('o nome curto não tem espaço sobrando nas pontas das partes', function () {
			eq(api.shortName('  H.264 -  Match   -   15 Mbps  '), 'H.264 · 15 Mbps');
		});

		test('a lista sem os _HIDDEN (os presets internos do After), em qualquer posição, na mesma ordem', function () {
			eq(api.withoutHidden(PRESETS_DO_AFTER), ['H.264 - Match Render Settings - 15 Mbps', 'H.264 - Match Render Settings - 40 Mbps', 'High Quality', 'Lossless with Alpha']);
			eq(api.withoutHidden(['_HIDDEN A', 'B', '_HIDDEN C', 'D']), ['B', 'D']);
			eq(api.withoutHidden([]), []);
		});

		test('o H.264 preferido: o de 15 Mbps (o padrão do After, em qualquer idioma), nunca um _HIDDEN', function () {
			eq(api.preferredH264(PRESETS_DO_AFTER), 'H.264 - Match Render Settings - 15 Mbps');
			eq(api.preferredH264(['_HIDDEN H.264 - 15 Mbps', 'H.264 - Paramètres de rendu - 15 Mbps']), 'H.264 - Paramètres de rendu - 15 Mbps');
		});

		test('o H.264 preferido: sem o de 15 Mbps no fim, qualquer H.264 de 15 Mbps; depois qualquer H.264; senão vazio', function () {
			eq(api.preferredH264(['H264 - 40 Mbps', 'Meu H.264 15 Mbps v2']), 'Meu H.264 15 Mbps v2');
			eq(api.preferredH264(['Lossless', 'H264 - 40 Mbps']), 'H264 - 40 Mbps');
			eq(api.preferredH264(['Lossless', 'High Quality']), '');
			eq(api.preferredH264([]), '');
		});
	},
	es3: function (api) {
		eq(api.shortName('H.264 - Match Render Settings - 15 Mbps'), 'H.264 · 15 Mbps');
		eq(api.withoutHidden(['_HIDDEN A', 'B']).length, 1);
		eq(api.preferredH264(PRESETS_DO_AFTER), 'H.264 - Match Render Settings - 15 Mbps');
	}
});

// as referências de comp nas expressões: comp("NOME") reescrito para o nome novo (o preenchimento, host/preencher.jsx)
REGRAS.push({
	arquivo: 'referencias-de-comp.js',
	global: 'PAD_REFERENCIAS_DE_COMP',
	titulo: 'as referências de comp nas expressões (comp("NOME") → o nome novo)',
	casos: function (api) {
		const MAPA = { BG: 'BG_2', 'PRINCIPAL': 'RDP - ANA' };

		test('reescreve comp("…") com aspas duplas, simples e crases', function () {
			eq(api.rewrite('comp("BG").layer(1).transform.opacity', MAPA), 'comp("BG_2").layer(1).transform.opacity');
			eq(api.rewrite("comp('BG').layer('X').position", MAPA), "comp('BG_2').layer('X').position");
			eq(api.rewrite('comp(`BG`).width', MAPA), 'comp(`BG_2`).width');
		});

		test('reescreve com espaços dentro e antes dos parênteses, sem mexer neles', function () {
			eq(api.rewrite('comp ( "BG" ) .layer(1)', MAPA), 'comp ( "BG_2" ) .layer(1)');
			eq(api.rewrite('comp(\n\t"BG"\n)', MAPA), 'comp(\n\t"BG_2"\n)');
		});

		test('reescreve todas as citações, de nomes diferentes, na mesma expressão', function () {
			eq(api.rewrite('a = comp("BG").width; b = comp(\'PRINCIPAL\').layer("BG"); c = comp("BG").height;', MAPA),
				'a = comp("BG_2").width; b = comp(\'RDP - ANA\').layer("BG"); c = comp("BG_2").height;');
		});

		test('NÃO muda: um nome que é só pedaço de outro (ou que tem outro dentro)', function () {
			eq(api.rewrite('comp("BG FUNDO").layer(1)', MAPA), 'comp("BG FUNDO").layer(1)');
			eq(api.rewrite('comp("BG_2").layer(1)', MAPA), 'comp("BG_2").layer(1)');
			eq(api.rewrite('comp("XBG")', MAPA), 'comp("XBG")');
		});

		test('NÃO muda: o nome fora de comp(…) (layer, texto, comentário, outra função)', function () {
			const casos = [
				'thisComp.layer("BG").transform.opacity',
				'"BG"',
				'// comp BG\nvalue',
				'footage("BG").sourceText',
				'mycomp("BG")',
				'thisComp("BG")',
				'comp(nome).layer(1)',
				'comp("bg").layer(1)', // o After diferencia a caixa no comp("…")
				'comp(`${n}BG`)'
			];

			casos.forEach(function (c) {
				eq(api.rewrite(c, MAPA), c);
			});
		});

		test('o nome novo com aspas ou barra é escapado para a aspa usada', function () {
			eq(api.rewrite('comp("BG")', { BG: 'D"AVILA' }), 'comp("D\\"AVILA")');
			eq(api.rewrite("comp('BG')", { BG: "D'AVILA" }), "comp('D\\'AVILA')");
			eq(api.rewrite('comp("D\\"AVILA")', { 'D"AVILA': 'X' }), 'comp("X")');
		});

		test('o mapa vazio, a expressão vazia ou nula: devolve a mesma', function () {
			eq(api.rewrite('comp("BG")', {}), 'comp("BG")');
			eq(api.rewrite('', MAPA), '');
			eq(api.rewrite(null, MAPA), '');
		});

		test('um nome como "constructor" ou "toString" não vem do protótipo do mapa', function () {
			eq(api.rewrite('comp("constructor").layer(1)', MAPA), 'comp("constructor").layer(1)');
			eq(api.rewrite('comp("toString")', { toString: 'T_2' }), 'comp("T_2")');
		});

		test('cita: a expressão lê a comp pelo nome (só dentro de comp(…), o nome inteiro)', function () {
			eq(api.cites('comp("PRINCIPAL").layer("TITULO").text.sourceText', 'PRINCIPAL'), true);
			eq(api.cites("comp( 'PRINCIPAL' )", 'PRINCIPAL'), true);
			eq(api.cites('thisComp.layer("PRINCIPAL")', 'PRINCIPAL'), false);
			eq(api.cites('comp("PRINCIPAL 2")', 'PRINCIPAL'), false);
			eq(api.cites('', 'PRINCIPAL'), false);
		});
	},
	es3: function (api) {
		eq(api.rewrite('comp("BG").layer(1); comp(\'BG FUNDO\')', { BG: 'BG_2' }), 'comp("BG_2").layer(1); comp(\'BG FUNDO\')');
		eq(api.cites('comp("A")', 'A'), true);
	}
});

// o webhook do projeto (#49): o envio ao n8n ao criar o projeto de uma atração nova, e a resposta virando os avisos
// (O PROJETISTA, client/js/projetista.js; o host monta o envio no projectCreate; docs/webhook-projeto.md)
const URL_DO_PROJETO = 'https://n8n.exemplo.com/webhook/projeto';

// a situação de um projeto criado: a atração nova sem card (o caso desta fatia); 'mudar' troca o que o caso pede
function situacao(mudar) {
	return Object.assign({
		momento: 'criado',
		url: URL_DO_PROJETO,
		modoLocal: false,
		versao: '2.0 beta9',
		atracao: { nome: 'Lá na Minha Terra', tipo: 'PROGRAMAS', nova: true, quadro: '', pasta: '//srv/VFX/PROGRAMAS/LA NA MINHA TERRA', output: '//srv/OUT/PROGRAMAS/LA NA MINHA TERRA', aep: '//srv/VFX/PROGRAMAS/LA NA MINHA TERRA/01_PROJETOS/LA NA MINHA TERRA CHAMADA.aep' },
		card: null,
		designer: { login: 'jmbillard', sigla: 'JMBILLARD' }
	}, mudar || {});
}

REGRAS.push({
	arquivo: 'webhook-do-projeto.js',
	global: 'PAD_WEBHOOK_DO_PROJETO',
	titulo: 'o webhook do projeto (o envio ao n8n e os avisos da resposta)',
	antes: ['texto.js'],
	casos: function (api) {
		test('atração nova sem card: envia o momento, a atração, o designer e a versão para a URL do webhook do projeto', function () {
			eq(api.envio(situacao()), {
				url: URL_DO_PROJETO,
				corpo: {
					momento: 'criado',
					atracao: { nome: 'Lá na Minha Terra', tipo: 'PROGRAMAS', nova: true, quadro: '', pasta: '//srv/VFX/PROGRAMAS/LA NA MINHA TERRA', output: '//srv/OUT/PROGRAMAS/LA NA MINHA TERRA', aep: '//srv/VFX/PROGRAMAS/LA NA MINHA TERRA/01_PROJETOS/LA NA MINHA TERRA CHAMADA.aep' },
					card: null,
					designer: { login: 'jmbillard', sigla: 'JMBILLARD' },
					versao: '2.0 beta9'
				}
			});
		});

		// o registro do projeto: todo projeto criado (e todo .aep aberto pelo JÁ NA PASTA) vai ao n8n, com ou sem card
		test('atração conhecida sem card (já no índice da busca): envia o registro do projeto, com a atração nova: false', function () {
			const e = api.envio(situacao({ atracao: Object.assign(situacao().atracao, { nova: false }) }));

			eq(e.url, URL_DO_PROJETO);
			eq(e.corpo.momento, 'criado');
			eq(e.corpo.atracao.nova, false);
			eq(e.corpo.card, null);
			eq(e.corpo.designer, { login: 'jmbillard', sigla: 'JMBILLARD' });
		});

		test('filme da lista sem card: envia o registro, com atracao.filme { ano } (o ano do .aep)', function () {
			const e = api.envio(situacao({ atracao: { nome: 'Os Pequenos Vestígios', tipo: 'FILME', nova: false, quadro: '', pasta: '//srv/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)', output: '', aep: '//srv/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)/OS PEQUENOS VESTIGIOS (2021) CHAMADA.aep', filme: { ano: 2021 } } }));

			eq(e.corpo.atracao, { nome: 'Os Pequenos Vestígios', tipo: 'FILME', nova: false, quadro: '', pasta: '//srv/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)', output: '', aep: '//srv/FILMES/TITULOS/_P_/OS PEQUENOS VESTIGIOS (2021)/OS PEQUENOS VESTIGIOS (2021) CHAMADA.aep', filme: { ano: '2021' } });
			eq(e.corpo.card, null);
		});

		test('atracao.filme: só no filme (fora dele, a chave não vai); sem ano, { ano: \'\' }', function () {
			eq(api.envio(situacao()).corpo.atracao.hasOwnProperty('filme'), false);
			eq(api.envio(situacao({ atracao: Object.assign(situacao().atracao, { filme: {} }) })).corpo.atracao.filme, { ano: '' });
			eq(api.envio(situacao({ atracao: Object.assign(situacao().atracao, { filme: null }) })).corpo.atracao.hasOwnProperty('filme'), false);
		});

		test('atracao.categoria: vai quando o tipo de projeto tem uma (limpa); sem ela, a chave não vai', function () {
			eq(api.envio(situacao({ atracao: Object.assign(situacao().atracao, { tipo: 'FIM DE ANO', categoria: ' INSTITUCIONAL ' }) })).corpo.atracao.categoria, 'INSTITUCIONAL');
			eq(api.envio(situacao()).corpo.atracao.hasOwnProperty('categoria'), false);
			eq(api.envio(situacao({ atracao: Object.assign(situacao().atracao, { categoria: '' }) })).corpo.atracao.hasOwnProperty('categoria'), false);
		});

		test('modo local: não envia', function () {
			eq(api.envio(situacao({ modoLocal: true })), null);
		});

		test('sem a URL do webhook do projeto (vazia, o padrão): não envia', function () {
			eq(api.envio(situacao({ url: '' })), null);
			eq(api.envio(situacao({ url: '   ' })), null);
		});

		// os projetos recentes desligados (aba TELEMETRIA): o registro não vai; o cadastro da atração nova e o card, sim
		test('registro: false (os projetos recentes desligados): o só registro não vai; a atração nova e o card continuam', function () {
			const conhecida = Object.assign(situacao().atracao, { nova: false });
			const card = { id: '6650a1b2c3d4e5f6a7b8c9d0', claquete: 'LA NA MINHA TERRA 25/11' };

			eq(api.envio(situacao({ registro: false, atracao: conhecida })), null);
			eq(api.envio(situacao({ registro: false, momento: 'aberto' })), null);
			eq(api.envio(situacao({ registro: false })).corpo.atracao.nova, true);
			eq(api.envio(situacao({ registro: false, atracao: conhecida, card: card })).corpo.card.id, card.id);
			eq(api.envio(situacao({ registro: false, momento: 'alterado', card: card })).corpo.momento, 'alterado');
			eq(api.envio(situacao({ registro: true, atracao: conhecida })).corpo.atracao.nova, false);
		});

		// jmbillard/TEXTAO#144: com a chave ligada, O PROJETISTA manda ao PROMeiro (o mesmo corpo), no lugar do n8n
		test('com o endereço do PROMeiro: monta o envio mesmo sem a URL do n8n (url vazia); no modo local, nada', function () {
			const e = api.envio(situacao({ url: '', promeiro: true }));

			eq(e.url, '');
			eq(e.corpo, api.envio(situacao()).corpo);
			eq(api.envio(situacao({ url: '  ', promeiro: true })).url, '');
			eq(api.envio(situacao({ promeiro: true })).url, URL_DO_PROJETO);
			eq(api.envio(situacao({ url: '', promeiro: true, modoLocal: true })), null);
			eq(api.envio(situacao({ url: '', promeiro: 'sim' })), null);
			eq(api.envio(situacao({ url: '', promeiro: true, momento: 'alterado' })), null);
		});

		// #50: a atração escolhida por um card do Trello. o card só vai no envio (ADR 0001)
		const CARD = { id: '6650a1b2c3d4e5f6a7b8c9d0', claquete: 'LA NA MINHA TERRA 25/11' };

		test('atração nova por card: envia o cadastro com o card (o n8n liga o card à atração nova) e o designer', function () {
			eq(api.envio(situacao({ card: CARD })), {
				url: URL_DO_PROJETO,
				corpo: {
					momento: 'criado',
					atracao: { nome: 'Lá na Minha Terra', tipo: 'PROGRAMAS', nova: true, quadro: '', pasta: '//srv/VFX/PROGRAMAS/LA NA MINHA TERRA', output: '//srv/OUT/PROGRAMAS/LA NA MINHA TERRA', aep: '//srv/VFX/PROGRAMAS/LA NA MINHA TERRA/01_PROJETOS/LA NA MINHA TERRA CHAMADA.aep' },
					card: { id: '6650a1b2c3d4e5f6a7b8c9d0', claquete: 'LA NA MINHA TERRA 25/11' },
					designer: { login: 'jmbillard', sigla: 'JMBILLARD' },
					versao: '2.0 beta9'
				}
			});
		});

		test('atração conhecida por card: envia (só para pôr o designer no card), com a atração nova: false', function () {
			const e = api.envio(situacao({ atracao: Object.assign(situacao().atracao, { nova: false }), card: CARD }));

			eq(e.url, URL_DO_PROJETO);
			eq(e.corpo.atracao.nova, false);
			eq(e.corpo.card, CARD);
			eq(e.corpo.designer, { login: 'jmbillard', sigla: 'JMBILLARD' });
		});

		test('o card: só o id e a claquete (o resto do card fica fora), sem espaços nas pontas', function () {
			const e = api.envio(situacao({ card: { id: ' abc ', claquete: ' X 01/12 ', atr: 'Y', des: 'TMOTA', lista: 'FAZENDO' } }));

			eq(e.corpo.card, { id: 'abc', claquete: 'X 01/12' });
		});

		test('o card sem id é como sem card: a atração conhecida envia o registro sem card; a nova envia sem card', function () {
			eq(api.envio(situacao({ atracao: Object.assign(situacao().atracao, { nova: false }), card: { id: '', claquete: 'X' } })).corpo.card, null);
			eq(api.envio(situacao({ card: { id: '  ', claquete: 'X' } })).corpo.card, null);
		});

		test('por card, no modo local ou sem a URL: não envia', function () {
			eq(api.envio(situacao({ card: CARD, modoLocal: true })), null);
			eq(api.envio(situacao({ card: CARD, url: '' })), null);
		});

		// #51: abrir o .aep pelo JÁ NA PASTA de um card e o Alterar ligando o projeto a um card: só o designer no card
		const ABERTO = { nome: 'Domingão com Huck', tipo: '', nova: false, quadro: '', pasta: '//srv/VFX/PROGRAMAS/DOMINGAO COM HUCK/2026', output: '//srv/OUT/PROGRAMAS/DOMINGAO COM HUCK', aep: '//srv/VFX/PROGRAMAS/DOMINGAO COM HUCK/2026/01 PROJETOS/DOMINGAO COM HUCK CHAMADA.aep' };

		test('abrir pelo JÁ NA PASTA de um card: envia o momento aberto, a atração do projeto aberto, o card e o designer', function () {
			eq(api.envio(situacao({ momento: 'aberto', atracao: ABERTO, card: CARD })), {
				url: URL_DO_PROJETO,
				corpo: {
					momento: 'aberto',
					atracao: ABERTO,
					card: { id: '6650a1b2c3d4e5f6a7b8c9d0', claquete: 'LA NA MINHA TERRA 25/11' },
					designer: { login: 'jmbillard', sigla: 'JMBILLARD' },
					versao: '2.0 beta9'
				}
			});
		});

		test('Alterar para um card: envia o momento alterado, com a atração e o .aep salvo', function () {
			const e = api.envio(situacao({ momento: 'alterado', atracao: ABERTO, card: CARD }));

			eq(e.corpo.momento, 'alterado');
			eq(e.corpo.atracao, ABERTO);
			eq(e.corpo.card, CARD);
			eq(e.corpo.designer, { login: 'jmbillard', sigla: 'JMBILLARD' });
		});

		test('abrir ou alterar nunca cadastra: a atração vai com nova: false, mesmo a que não está no índice', function () {
			eq(api.envio(situacao({ momento: 'aberto', card: CARD })).corpo.atracao.nova, false);
			eq(api.envio(situacao({ momento: 'alterado', card: CARD })).corpo.atracao.nova, false);
		});

		test('abrir pelo JÁ NA PASTA sem card: envia o registro (momento aberto, nova: false, card: null)', function () {
			const e = api.envio(situacao({ momento: 'aberto', atracao: ABERTO }));

			eq(e.corpo.momento, 'aberto');
			eq(e.corpo.atracao, ABERTO);
			eq(e.corpo.card, null);
			eq(api.envio(situacao({ momento: 'aberto' })).corpo.atracao.nova, false);
			eq(api.envio(situacao({ momento: 'aberto', atracao: ABERTO, card: { id: '', claquete: 'X' } })).corpo.card, null);
		});

		test('Alterar sem card: não envia (o Alterar só liga o projeto a um card)', function () {
			eq(api.envio(situacao({ momento: 'alterado' })), null);
			eq(api.envio(situacao({ momento: 'alterado', atracao: ABERTO, card: { id: '', claquete: 'X' } })), null);
		});

		test('o registro sem card, no modo local ou sem a URL: não envia', function () {
			eq(api.envio(situacao({ atracao: Object.assign(situacao().atracao, { nova: false }), modoLocal: true })), null);
			eq(api.envio(situacao({ momento: 'aberto', atracao: ABERTO, url: '' })), null);
		});

		test('abrir ou alterar por card, no modo local ou sem a URL: não envia', function () {
			eq(api.envio(situacao({ momento: 'aberto', card: CARD, modoLocal: true })), null);
			eq(api.envio(situacao({ momento: 'alterado', card: CARD, url: '' })), null);
		});

		test('o clique num card sem ação (sem momento) ou um momento desconhecido: não envia', function () {
			eq(api.envio(situacao({ momento: '', card: CARD })), null);
			eq(api.envio(situacao({ momento: undefined, card: CARD })), null);
			eq(api.envio(situacao({ momento: 'escolhido', card: CARD })), null);
		});

		// a resposta do n8n: { itens: [{ codigo, texto }] }
		const ENVIO = api.envio(situacao());
		const resposta = function (itens) {
			return { itens: itens };
		};

		test('atracaoCadastrada → aviso verde com o texto do n8n, e a cópia do índice fica velha', function () {
			eq(api.avisos(resposta([{ codigo: 'atracaoCadastrada', texto: 'LA NA MINHA TERRA cadastrada no banco' }]), ENVIO), {
				avisos: [{ kind: 'success', codigo: 'atracaoCadastrada', texto: 'LA NA MINHA TERRA cadastrada no banco' }],
				copiaVelha: true
			});
		});

		test('atracaoJaExistia → aviso verde (já existia: nada duplicado), e a cópia do índice fica velha', function () {
			eq(api.avisos(resposta([{ codigo: 'atracaoJaExistia', texto: '' }]), ENVIO), {
				avisos: [{ kind: 'success', codigo: 'atracaoJaExistia', texto: 'Lá na Minha Terra já estava no banco das atrações' }],
				copiaVelha: true
			});
		});

		test('sem texto, cada código tem o texto padrão; os do card e do designer (#50) já têm a cor certa', function () {
			const got = api.avisos(resposta([
				{ codigo: 'atracaoCadastrada' },
				{ codigo: 'cardLigado' },
				{ codigo: 'designerEntrouNoCard' },
				{ codigo: 'designerJaEstavaNoCard' },
				{ codigo: 'designerNaoEncontrado' },
				{ codigo: 'erro' }
			]), ENVIO);

			eq(got.avisos, [
				{ kind: 'success', codigo: 'atracaoCadastrada', texto: 'Lá na Minha Terra cadastrada no banco das atrações' },
				{ kind: 'success', codigo: 'cardLigado', texto: 'card ligado à atração' },
				{ kind: 'success', codigo: 'designerEntrouNoCard', texto: 'você entrou no card' },
				{ kind: 'success', codigo: 'designerJaEstavaNoCard', texto: 'você já estava no card' },
				{ kind: 'warn', codigo: 'designerNaoEncontrado', texto: 'o n8n não achou você na tabela de designers: peça para incluírem' },
				{ kind: 'warn', codigo: 'erro', texto: 'o n8n não conseguiu fazer o pedido: confira à mão' }
			]);
			eq(got.copiaVelha, true);
		});

		test('erro → aviso amarelo com o texto do n8n; a cópia do índice continua valendo', function () {
			eq(api.avisos(resposta([{ codigo: 'erro', texto: 'o banco não respondeu' }]), ENVIO), {
				avisos: [{ kind: 'warn', codigo: 'erro', texto: 'o banco não respondeu' }],
				copiaVelha: false
			});
		});

		test('a resposta em texto (JSON) ou embrulhada numa lista pelo n8n vale igual', function () {
			const um = [{ kind: 'success', codigo: 'atracaoCadastrada', texto: 'ok' }];

			eq(api.avisos('{"itens":[{"codigo":"atracaoCadastrada","texto":"ok"}]}', ENVIO).avisos, um);
			eq(api.avisos([{ itens: [{ codigo: 'atracaoCadastrada', texto: 'ok' }] }], ENVIO).avisos, um);
		});

		const NAO_FEITO = { kind: 'warn', codigo: 'semResposta', texto: 'Lá na Minha Terra não foi cadastrada no banco das atrações (o n8n não respondeu): o projeto foi criado; avise a equipe' };
		const FORA = { kind: 'warn', codigo: 'foraDoFormato', texto: 'não deu para confirmar o cadastro de Lá na Minha Terra no banco das atrações (a resposta do n8n veio fora do formato): o projeto foi criado; confira na busca' };

		test('sem resposta (o n8n fora, o tempo esgotado): um aviso amarelo dizendo o que não foi feito', function () {
			eq(api.avisos(null, ENVIO), { avisos: [NAO_FEITO], copiaVelha: false });
			eq(api.avisos(undefined, ENVIO), { avisos: [NAO_FEITO], copiaVelha: false });
		});

		test('a resposta fora do formato: um aviso amarelo', function () {
			[{}, { itens: [] }, { itens: 'x' }, { itens: [{ texto: 'sem código' }] }, 'não é JSON', '', 42, [], { ok: true }].forEach(function (r) {
				eq(api.avisos(r, ENVIO), { avisos: [FORA], copiaVelha: false }, JSON.stringify(r));
			});
		});

		// #50: as respostas do card e do designer
		const POR_CARD = api.envio(situacao({ card: CARD }));
		const CONHECIDA_POR_CARD = api.envio(situacao({ atracao: Object.assign(situacao().atracao, { nova: false }), card: CARD }));

		test('atração nova por card: cadastrada, card ligado e você entrou no card → verde; a cópia do índice fica velha', function () {
			eq(api.avisos(resposta([
				{ codigo: 'atracaoCadastrada', texto: '' },
				{ codigo: 'cardLigado', texto: '' },
				{ codigo: 'designerEntrouNoCard', texto: '' }
			]), POR_CARD), {
				avisos: [
					{ kind: 'success', codigo: 'atracaoCadastrada', texto: 'Lá na Minha Terra cadastrada no banco das atrações' },
					{ kind: 'success', codigo: 'cardLigado', texto: 'card ligado à atração' },
					{ kind: 'success', codigo: 'designerEntrouNoCard', texto: 'você entrou no card' }
				],
				copiaVelha: true
			});
		});

		test('atração conhecida por card: você entrou no card / já estava no card → verde; a cópia do índice continua valendo', function () {
			eq(api.avisos(resposta([{ codigo: 'designerEntrouNoCard', texto: 'você entrou no card LA NA MINHA TERRA 25/11' }]), CONHECIDA_POR_CARD), {
				avisos: [{ kind: 'success', codigo: 'designerEntrouNoCard', texto: 'você entrou no card LA NA MINHA TERRA 25/11' }],
				copiaVelha: false
			});
			eq(api.avisos(resposta([{ codigo: 'designerJaEstavaNoCard' }]), CONHECIDA_POR_CARD), {
				avisos: [{ kind: 'success', codigo: 'designerJaEstavaNoCard', texto: 'você já estava no card' }],
				copiaVelha: false
			});
		});

		test('cardLigado sozinho: a cópia do índice fica velha (o card do índice ganhou a atração)', function () {
			eq(api.avisos(resposta([{ codigo: 'cardLigado' }]), POR_CARD).copiaVelha, true);
		});

		test('designerNaoEncontrado → amarelo (o cadastro, se houve, continua verde no mesmo aviso)', function () {
			eq(api.avisos(resposta([{ codigo: 'designerNaoEncontrado' }]), CONHECIDA_POR_CARD), {
				avisos: [{ kind: 'warn', codigo: 'designerNaoEncontrado', texto: 'o n8n não achou você na tabela de designers: peça para incluírem' }],
				copiaVelha: false
			});
			eq(api.avisos(resposta([{ codigo: 'atracaoCadastrada' }, { codigo: 'cardLigado' }, { codigo: 'designerNaoEncontrado' }]), POR_CARD).avisos.map(function (a) { return a.kind; }), ['success', 'success', 'warn']);
		});

		test('sem resposta, por card: o aviso amarelo diz que você não entrou no card (e, na atração nova, que ela não foi cadastrada)', function () {
			eq(api.avisos(null, CONHECIDA_POR_CARD), { avisos: [{ kind: 'warn', codigo: 'semResposta', texto: 'você não entrou no card LA NA MINHA TERRA 25/11 (o n8n não respondeu): o projeto foi criado; entre no card à mão' }], copiaVelha: false });
			eq(api.avisos(null, POR_CARD), { avisos: [{ kind: 'warn', codigo: 'semResposta', texto: 'Lá na Minha Terra não foi cadastrada no banco das atrações e você não entrou no card LA NA MINHA TERRA 25/11 (o n8n não respondeu): o projeto foi criado; avise a equipe' }], copiaVelha: false });
		});

		test('fora do formato, por card: o aviso amarelo fala do card', function () {
			eq(api.avisos({}, CONHECIDA_POR_CARD).avisos, [{ kind: 'warn', codigo: 'foraDoFormato', texto: 'não deu para confirmar a sua entrada no card LA NA MINHA TERRA 25/11 (a resposta do n8n veio fora do formato): o projeto foi criado; confira no Trello' }]);
			eq(api.avisos({}, POR_CARD).avisos, [{ kind: 'warn', codigo: 'foraDoFormato', texto: 'não deu para confirmar o cadastro de Lá na Minha Terra no banco das atrações nem a sua entrada no card LA NA MINHA TERRA 25/11 (a resposta do n8n veio fora do formato): o projeto foi criado; confira na busca e no Trello' }]);
		});

		// #51: os avisos amarelos dizem o que aconteceu com o projeto (aberto, salvo), não 'criado'
		const ABERTO_POR_CARD = api.envio(situacao({ momento: 'aberto', atracao: ABERTO, card: CARD }));
		const ALTERADO_POR_CARD = api.envio(situacao({ momento: 'alterado', atracao: ABERTO, card: CARD }));

		test('aberto ou alterado por card: você entrou no card → verde; a cópia do índice continua valendo', function () {
			eq(api.avisos(resposta([{ codigo: 'designerEntrouNoCard' }]), ABERTO_POR_CARD), { avisos: [{ kind: 'success', codigo: 'designerEntrouNoCard', texto: 'você entrou no card' }], copiaVelha: false });
			eq(api.avisos(resposta([{ codigo: 'designerJaEstavaNoCard' }]), ALTERADO_POR_CARD).avisos[0].kind, 'success');
		});

		test('sem resposta, aberto ou alterado por card: o projeto foi aberto / salvo; entre no card à mão', function () {
			eq(api.avisos(null, ABERTO_POR_CARD), { avisos: [{ kind: 'warn', codigo: 'semResposta', texto: 'você não entrou no card LA NA MINHA TERRA 25/11 (o n8n não respondeu): o projeto foi aberto; entre no card à mão' }], copiaVelha: false });
			eq(api.avisos(null, ALTERADO_POR_CARD).avisos[0].texto, 'você não entrou no card LA NA MINHA TERRA 25/11 (o n8n não respondeu): o projeto foi salvo; entre no card à mão');
		});

		test('fora do formato, aberto ou alterado por card: o aviso amarelo fala do card e do projeto aberto / salvo', function () {
			eq(api.avisos({}, ABERTO_POR_CARD).avisos, [{ kind: 'warn', codigo: 'foraDoFormato', texto: 'não deu para confirmar a sua entrada no card LA NA MINHA TERRA 25/11 (a resposta do n8n veio fora do formato): o projeto foi aberto; confira no Trello' }]);
			eq(api.avisos({}, ALTERADO_POR_CARD).avisos[0].texto, 'não deu para confirmar a sua entrada no card LA NA MINHA TERRA 25/11 (a resposta do n8n veio fora do formato): o projeto foi salvo; confira no Trello');
		});

		// o registro do projeto: o envio sem cadastro e sem card (a atração conhecida, o filme, o JÁ NA PASTA sem card)
		const SO_REGISTRO = api.envio(situacao({ atracao: Object.assign(situacao().atracao, { nova: false }) }));
		const ABERTO_SO_REGISTRO = api.envio(situacao({ momento: 'aberto', atracao: ABERTO }));

		// o registro roda calado (os projetos recentes, em segundo plano): nem o verde, nem o amarelo da falha
		test('o envio só de registro não mostra aviso nenhum: o projetoRegistrado, os itens vazios, sem resposta e fora do formato', function () {
			const calado = { avisos: [], copiaVelha: false };

			eq(api.avisos(resposta([{ codigo: 'projetoRegistrado' }]), SO_REGISTRO), calado);
			eq(api.avisos(resposta([{ codigo: 'projetoRegistrado', texto: 'registrado no banco' }]), ABERTO_SO_REGISTRO), calado);
			eq(api.avisos(resposta([]), SO_REGISTRO), calado);
			eq(api.avisos('{"itens":[]}', ABERTO_SO_REGISTRO), calado);
			eq(api.avisos(null, SO_REGISTRO), calado);
			eq(api.avisos(null, ABERTO_SO_REGISTRO), calado);
			eq(api.avisos({}, SO_REGISTRO), calado);
			eq(api.avisos(resposta([{ codigo: 'erro', texto: 'o banco não respondeu' }]), SO_REGISTRO), calado);
		});

		test('com cadastro ou card, itens vazio continua fora do formato, e o projetoRegistrado junto dos outros é verde', function () {
			eq(api.avisos(resposta([]), ENVIO).avisos[0].codigo, 'foraDoFormato');
			eq(api.avisos(resposta([]), CONHECIDA_POR_CARD).avisos[0].codigo, 'foraDoFormato');
			eq(api.avisos(resposta([{ codigo: 'designerEntrouNoCard' }, { codigo: 'projetoRegistrado' }]), CONHECIDA_POR_CARD).avisos[1], { kind: 'success', codigo: 'projetoRegistrado', texto: 'projeto registrado' });
		});

		// a pasta do Mac lida como Mac Roman (o til separado, CC 83, virou 'ÃÉ'): vai ao banco das atrações consertada
		test('o envio conserta o acento do Mac lido errado na pasta, no output, no .aep e no nome (LUISAÃÉO → LUISÃO)', function () {
			// como no host e no painel: a regra do acento do Mac é uma variável global
			global.PAD_ACENTO_DO_MAC = require(path.join(DIR, 'acento-do-mac.js'));
			const a = api.envio(situacao({ atracao: { nome: 'Pablo & Luis\u00c3o', nova: true, pasta: '/Volumes/VFX/SERIES/PABLO E LUISA\u00c3\u00c9O/01PROJETOS', output: '/Volumes/OUT/PABLO E LUISA\u0303O', aep: '/Volumes/VFX/SERIES/PABLO E LUISA\u00c3\u00c9O/01PROJETOS/PABLO.aep' } })).corpo.atracao;

			eq(a.pasta, '/Volumes/VFX/SERIES/PABLO E LUIS\u00c3O/01PROJETOS');
			eq(a.output, '/Volumes/OUT/PABLO E LUIS\u00c3O');
			eq(a.aep, '/Volumes/VFX/SERIES/PABLO E LUIS\u00c3O/01PROJETOS/PABLO.aep');
			eq(a.nome, 'Pablo & Luis\u00c3o');
		});

		test('um código desconhecido vira amarelo (com o texto do n8n, ou o código)', function () {
			eq(api.avisos(resposta([{ codigo: 'outraCoisa', texto: 'algo novo' }]), ENVIO).avisos, [{ kind: 'warn', codigo: 'outraCoisa', texto: 'algo novo' }]);
			eq(api.avisos(resposta([{ codigo: 'outraCoisa' }]), ENVIO).avisos, [{ kind: 'warn', codigo: 'outraCoisa', texto: 'o n8n respondeu outraCoisa' }]);
		});
	},
	es3: function (api) {
		eq(api.envio(situacao()).corpo.atracao.nova, true);
		eq(api.envio(situacao({ modoLocal: true })), null);
		eq(api.avisos('{"itens":[{"codigo":"atracaoCadastrada","texto":"ok"}]}', api.envio(situacao())).avisos[0].kind, 'success');
		eq(api.avisos(null, api.envio(situacao())).avisos[0].kind, 'warn');
		eq(api.envio(situacao({ atracao: { nome: 'X', nova: false }, card: { id: 'abc', claquete: 'X 01/12' } })).corpo.card.id, 'abc');
		eq(api.envio(situacao({ momento: 'aberto', card: { id: 'abc', claquete: 'X' } })).corpo.atracao.nova, false);
		eq(api.envio(situacao({ momento: 'alterado' })), null);
		eq(api.envio(situacao({ momento: 'aberto' })).corpo.card, null);
		eq(api.envio(situacao({ atracao: { nome: 'X', nova: false, filme: { ano: 2021 } } })).corpo.atracao.filme.ano, '2021');
		eq(api.avisos('{"itens":[]}', api.envio(situacao({ atracao: { nome: 'X', nova: false } }))).avisos.length, 0);
		eq(api.avisos('{"itens":[{"codigo":"projetoRegistrado"}]}', api.envio(situacao({ momento: 'aberto' }))).avisos.length, 0);
	}
});

// ---- o acento do Mac lido errado: o til separado (NFD) em UTF-8 lido como Mac Roman (LUISAÃÉO → LUISÃO) ----

REGRAS.push({
	arquivo: 'acento-do-mac.js',
	global: 'PAD_ACENTO_DO_MAC',
	titulo: 'o acento do Mac lido errado (o til separado lido como Mac Roman: LUISAÃÉO)',
	casos: function (api) {
		// o caso do índice da equipe: a PASTA DO PROJETO de Pablo & Luisão, como veio do banco das atrações
		const PABLO = '//srv-sp.exemplo.local/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais/PABLO E LUISA\u00c3\u00c9O/01PROJETOS';

		test('o til separado lido como Mac Roman (A + Ã + É) volta a ser o Ã, junto (NFC)', function () {
			eq(api.consertar(PABLO), '//srv-sp.exemplo.local/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais/PABLO E LUIS\u00c3O/01PROJETOS');
			eq(api.consertar('PABLO E LUISA\u00c3\u00c9O'), 'PABLO E LUIS\u00c3O');
		});

		test('os outros acentos separados: o agudo (CC 81 → Ã + Å), o cedilha (CC A7 → Ã + ß), o circunflexo (CC 82 → Ã + Ç)', function () {
			eq(api.consertar('REPO\u00c3\u00c5RTER'), 'REP\u00d3RTER');
			eq(api.consertar('EDIC\u00c3\u00dfA\u00c3\u00c9O'), 'EDI\u00c7\u00c3O');
			eq(api.consertar('VOCE\u00c3\u00c7'), 'VOC\u00ca');
		});

		test('a letra acentuada junta lida como Mac Roman (C3 A3 → √ + £) volta a ser ã', function () {
			eq(api.consertar('S\u221a\u00a3O PAULO'), 'S\u00e3O PAULO');
		});

		test('o texto certo fica igual: ÃO, ÇÃO, ÕES, NÃO É, o til separado de verdade e o que não tem acento', function () {
			['PABLO E LUIS\u00c3O', 'EDI\u00c7\u00c3O', 'CORA\u00c7\u00d5ES', 'N\u00c3O \u00c9 ISSO', 'N\u00c3O!\u00c9', 'MELHOR EDI\u00c7\u00c3O DE PRA\u00c7A TV1 \u2013 G5', 'PABLO E LUISAO', ''].forEach(function (t) {
				eq(api.consertar(t), t, t);
			});
			// o til separado de verdade (o nome como o macOS grava) só fica junto
			eq(api.consertar('LUISA\u0303O'), 'LUIS\u00c3O');
			// 'Ã' + 'É' sem uma letra antes não é o acento separado (não há onde ele caia)
			eq(api.consertar('\u00c3\u00c9'), '\u00c3\u00c9');
			eq(api.consertar(' \u00c3\u00c9O'), ' \u00c3\u00c9O');
		});

		test('consertarTudo: todo texto do índice (listas e objetos), o resto igual', function () {
			eq(api.consertarTudo({ v: 2, atracoes: [{ name: 'Pablo & Luis\u00e3o', proj: PABLO, pattern: ['PABLO E LUISAO'], ano: 2026, ok: true, nada: null }] }),
				{ v: 2, atracoes: [{ name: 'Pablo & Luis\u00e3o', proj: api.consertar(PABLO), pattern: ['PABLO E LUISAO'], ano: 2026, ok: true, nada: null }] });
			eq(api.consertarTudo('PABLO E LUISA\u00c3\u00c9O'), 'PABLO E LUIS\u00c3O');
			eq(api.consertarTudo(null), null);
		});
	},
	es3: function (api) {
		// sem normalize (o ExtendScript): o acento volta, separado
		eq(api.consertar('PABLO E LUISA\u00c3\u00c9O'), 'PABLO E LUISA\u0303O');
		eq(api.consertar('EDI\u00c7\u00c3O'), 'EDI\u00c7\u00c3O');
		eq(api.consertarTudo({ a: ['LUISA\u00c3\u00c9O'] }).a[0], 'LUISA\u0303O');
	}
});

// ---- caminhos e rede: o lugar do arquivo, neste computador ou na rede (a etiqueta "neste computador" d'O CATADOR) ----
REGRAS.push({
	arquivo: 'caminhos.js',
	global: 'PAD_CAMINHOS',
	titulo: "caminhos e rede: o lugar do arquivo, neste computador ou na rede (O CATADOR)",
	casos: function (api) {
		const SP = 'srv-sp.exemplo.local';
		const MAPA = {
			drives: [{ letter: 'L', path: '//' + SP + '/VFX/imagem/drive_l' }, { letter: 'K', path: '//' + SP + '/VFX/imagem/drive_k' }, { letter: 'V', path: '//' + SP + '/EDIT_IN_PLACE' }],
			shares: [{ share: 'VFX', server: SP }, { share: 'share_exemplo', server: '192.0.2.13' }],
			defaultServer: SP
		};
		// o mount de um Mac (sem as marcas de disco interno, que o parser ignora) com o VFX, o PROMO_SP e o srv-cpp-sp da rede e um SSD externo
		const MOUNT = [
			'/dev/disk3s1s1 on / (apfs, sealed, read-only, journaled)',
			'/dev/disk3s5 on /System/Volumes/Data (apfs, journaled, nobrowse)',
			'//JMBILLARD@' + SP + '/VFX on /Volumes/VFX (smbfs, nodev, nosuid, mounted by jmbillard)',
			'//corp%5Cjmbillard@srv-cpp-sp.exemplo.local/REDE_EXEMPLO on /Volumes/REDE_EXEMPLO (smbfs, nodev, nosuid, mounted by jmbillard)',
			'//jmbillard@nas-sp/PROMO SP on /Volumes/PROMO_SP (smbfs, nodev, nosuid, mounted by jmbillard)',
			'//jmbillard@srv-cpp-sp/srv-cpp-sp on /Volumes/srv-cpp-sp (smbfs, nodev, nosuid, mounted by jmbillard)',
			'afp_xyz@arquivo-sp on /Volumes/ARQUIVO\\040SP (afpfs, nodev, nosuid, mounted by jmbillard)',
			'/dev/disk5s1 on /Volumes/SSD (apfs, nodev, nosuid, journaled, noowners, mounted by jmbillard)'
		].join('\n');
		// o net use de um Windows com o M: mapeado para o servidor de SP
		const NET_USE = [
			'New connections will be remembered.',
			'',
			'-------------------------------------------------------------------------------',
			'OK           M:        \\\\srv-cpp-sp.exemplo.local\\REDE_EXEMPLO',
			'                                                Microsoft Windows Network',
			'Unavailable  N:        \\\\nas-sp\\PROMO          Microsoft Windows Network',
			'OK                     \\\\' + SP + '\\IPC$       Microsoft Windows Network',
			'The command completed successfully.'
		].join('\r\n');
		const MAC = { volumes: api.volumesDaRede(MOUNT) };
		const WIN = { letras: api.letrasDaRede(NET_USE) };
		// o lugar do arquivo (foraDaRede): o caminho, o que está montado e o mapa (sem ele, o MAPA)
		const deste = function (p, montados, mapa) {
			return api.foraDaRede(p, mapa === undefined ? MAPA : mapa, montados);
		};

		test('os volumes da rede saem do mount do Mac (smbfs, afpfs…; o SSD e o disco do Mac não)', function () {
			eq(api.volumesDaRede(MOUNT), ['VFX', 'REDE_EXEMPLO', 'PROMO_SP', 'srv-cpp-sp', 'ARQUIVO SP']);
			eq(api.volumesDaRede(''), []);
		});

		test('as letras da rede saem do net use do Windows (as conectadas e as indisponíveis)', function () {
			eq(api.letrasDaRede(NET_USE), ['M', 'N']);
			eq(api.letrasDaRede(''), []);
		});

		test('servidor de SP fora do mapa de drives, montado no Mac: na rede, não neste computador', function () {
			eq(deste('/Volumes/PROMO_SP/BRUTOS/a.mov', MAC), false);
			eq(deste('/Volumes/srv-cpp-sp/REDE_EXEMPLO/a.mov', MAC), false);
			eq(deste('/Volumes/REDE_EXEMPLO/PROJETOS_EXEMPLO/a.mov', MAC), false);
			eq(deste('/Volumes/ARQUIVO SP/a.mov', MAC), false);
			eq(deste('/Volumes/PROMO_SP-1/BRUTOS/a.mov', MAC), false); // o mesmo share montado de novo
		});

		test('caminho de rede (\\\\servidor\\share ou //servidor/share): na rede, em qualquer sistema', function () {
			eq(deste('\\\\srv-cpp-sp.exemplo.local\\REDE_EXEMPLO\\PROJETOS_EXEMPLO\\a.mov', WIN), false);
			eq(deste('//servidor/share/a.mov', MAC), false);
			eq(deste('//servidor/share/a.mov', {}, null), false);
		});

		test('letra do Windows: a do mapa de drives e a mapeada para a rede (net use) são da rede; C: e D: são deste computador', function () {
			eq(deste('K:\\3_ABERTURAS\\a.mov', WIN), false);
			eq(deste('k:/3_ABERTURAS/a.mov', WIN), false);
			eq(deste('M:\\BRUTOS\\a.mov', WIN), false);
			eq(deste('C:\\Users\\joao\\a.mov', WIN), true);
			eq(deste('D:\\BRUTOS\\a.mov', WIN), true);
			eq(deste('X:\\a.mov'), true); // sem o net use: só o mapa diz
		});

		test('no Mac, as pastas do mapa de drives valem mesmo sem saber o que está montado (/Volumes/VFX, /Volumes/imagem/drive_k)', function () {
			eq(deste('/Volumes/imagem/drive_k/a.mov', MAC), false);
			eq(deste('/Volumes/drive_k/a.mov', { volumes: [] }), false);
			eq(deste('/Volumes/VFX-1/imagem/a.mov', { volumes: [] }), false);
			eq(deste('/Volumes/EDIT_IN_PLACE/a.mov', { volumes: [] }), false);
			eq(deste('/Volumes/share_exemplo/a.mov', { volumes: [] }), false);
		});

		test('o disco do Mac e um disco externo: neste computador', function () {
			eq(deste('/Users/joao/Desktop/a.mov', MAC), true);
			eq(deste('~/Desktop/a.mov', MAC), true);
			eq(deste('/Volumes/Macintosh HD/Users/joao/a.mov', MAC), true);
			eq(deste('/Volumes/SSD/a.mov', MAC), true);
			eq(deste('/private/tmp/a.mov', MAC), true);
		});

		test('sem saber o que está montado (o mount não respondeu): o volume fora do mapa conta como da rede', function () {
			eq(deste('/Volumes/PROMO_SP/a.mov'), false);
			eq(deste('/Volumes/SSD/a.mov'), false);
		});

		test('a produção da equipe com caminho deste computador: a pasta do usuário, o disco do Mac e a letra fora do mapa (Mac e Windows)', function () {
			eq(api.desteComputador('~/PRODUCOES', MAPA), true);
			eq(api.desteComputador('/Users/ana/PRODUCOES', MAPA), true);
			eq(api.desteComputador('/home/ana/PRODUCOES', MAPA), true);
			eq(api.desteComputador('/Volumes/Macintosh HD/PRODUCOES', MAPA), true);
			eq(api.desteComputador('C:\\PRODUCOES', MAPA), true);
			eq(api.desteComputador('l:\\PRODUCOES', { drives: [{ letter: 'L:', path: '//s/VFX/l' }] }), false); // a letra com os dois pontos
			eq(api.desteComputador('//' + SP + '/VFX/PRODUCOES', MAPA), false);
			eq(api.desteComputador('/Volumes/VFX/PRODUCOES', MAPA), false);
			eq(api.desteComputador('  ', MAPA), false);
		});

		// a regra da df28afe (padIsLocalPath e isLocalPath): só a pasta do usuário, o disco do Mac e a letra que não é da
		// rede. o que não é nem um nem outro (o caminho do Mac que o After mostra para o Windows, /mnt, o relativo) não some
		// das produções da equipe
		test('desteComputador, Mac e Windows: /K/…, /mnt/…, /Volumes/X e o caminho relativo não são deste computador', function () {
			['/K/3_ABERTURAS/PRODUCOES', '/mnt/rede/PRODUCOES', 'PRODUCOES/TEMPLATES', '/Volumes/SSD/PRODUCOES', '/private/tmp/PRODUCOES', '//' + SP + '/VFX/PRODUCOES', 'K:\\3_ABERTURAS'].forEach(function (p) {
				eq(api.desteComputador(p, MAPA), false, p);
			});
		});

		test('desteComputador sem mapa de drives (o arquivo da equipe sem DRIVES): só o C: e as pastas do usuário; a letra da equipe fica', function () {
			[null, {}, { drives: [] }].forEach(function (semMapa) {
				eq(api.desteComputador('L:\\PRODUCOES', semMapa), false);
				eq(api.desteComputador('D:\\PRODUCOES', semMapa), false);
				eq(api.desteComputador('C:\\PRODUCOES', semMapa), true);
				eq(api.desteComputador('/Users/ana/PRODUCOES', semMapa), true);
				eq(api.desteComputador('~/PRODUCOES', semMapa), true);
				eq(api.desteComputador('/Volumes/VFX/PRODUCOES', semMapa), false);
			});
		});

		test('desteComputador com o mapa: a letra fora dele é deste computador, a do mapa não', function () {
			const L = { drives: [{ letter: 'L', path: '//srv.exemplo.local/VFX/imagem/drive_l' }] };

			eq(api.desteComputador('D:\\PRODUCOES', L), true);
			eq(api.desteComputador('L:\\PRODUCOES', L), false);
		});

		test('quem é deste computador nunca é da rede (daRede), com e sem mapa', function () {
			const casos = ['~/a', '/Users/ana/a', '/home/ana/a', '/Volumes/Macintosh HD/a', 'C:\\a', 'D:\\a', 'L:\\a', '/K/a', '/mnt/a', 'a/b', '/Volumes/VFX/a', '//' + SP + '/VFX/a'];

			[MAPA, null, { drives: [{ letter: 'L', path: '//srv.exemplo.local/VFX/l' }] }].forEach(function (mapa) {
				casos.forEach(function (p) {
					if (api.desteComputador(p, mapa)) eq(api.daRede(p, mapa), false, p);
				});
			});
		});

		test('daRede: o .aep do registro (UNC, /Volumes, letra do mapa de drives); C: nunca, nem no mapa', function () {
			const L = { drives: [{ letter: 'L', path: '\\\\srv\\VFX\\drive_l' }] };

			eq(api.daRede('/Volumes/VFX/SHOWS/FESTA.aep'), true);
			eq(api.daRede('\\\\srv\\VFX\\SHOWS\\FESTA.aep'), true);
			eq(api.daRede('L:\\SHOWS\\FESTA.aep', L), true);
			eq(api.daRede('l:/SHOWS/FESTA.aep', L), true);
			eq(api.daRede('Z:\\SHOWS\\FESTA.aep', L), false);
			eq(api.daRede('L:\\SHOWS\\FESTA.aep'), false);
			eq(api.daRede('C:\\Users\\ana\\Desktop\\TESTE.aep', { drives: [{ letter: 'C', path: '//x/y' }] }), false);
			eq(api.daRede('/Users/ana/Desktop/TESTE.aep'), false);
			eq(api.daRede('/Volumes/Macintosh HD/Users/ana/TESTE.aep'), false);
			eq(api.daRede(''), false);
		});

		test('mesmoNome: sem contar a caixa nem o acento junto ou separado', function () {
			eq(api.mesmoNome('PROMO\u00c7\u00c3O', 'promoc\u0327a\u0303o'), true);
			eq(api.mesmoNome('A\u0301gua', '\u00e1GUA'), true);
			eq(api.mesmoNome('PROMOCAO', 'PROMO\u00c7\u00c3O'), false);
			eq(api.mesmoNome('VFX', 'VFX2'), false);
		});

		test('chave: o mesmo lugar dito de jeitos diferentes (a letra do mapa, \\\\servidor, /Volumes com e sem sufixo)', function () {
			// a chave que não junta dois lugares (religar, outputs)
			const M2 = { drives: [{ letter: 'L', path: '//srvA.empresa.com/VFX/imagem' }], shares: [{ share: 'VFX', server: '10.0.0.5' }, { share: 'PROMO', server: 'srvA' }, { share: 'EDIT-1', server: 'srvC' }], defaultServer: 'srvA' };
			const L = (p) => api.chaveDoLugar(p, M2);

			['\\\\srvA\\VFX\\imagem\\a', '//SRVA.empresa.com/VFX/imagem/a/', '//10.0.0.5/VFX/imagem/a', '/Volumes/VFX/imagem/a', '/Volumes/VFX-1/imagem/a'].forEach((p) => eq(L(p), L('L:\\a'), p));
			[['//srvA/PROMO/out', '//srvB/PROMO/out'], ['//srvB/VFX/a', '/Volumes/VFX/a'], ['/Volumes/SSD-1/a', '/Volumes/SSD-2/a'], ['/Volumes/SSD/a', '/Volumes/SSD-1/a'], ['//10.0.0.5/VFX/a', '//10.0.0.6/VFX/a']].forEach((d) => eq(L(d[0]) === L(d[1]), false, d.join(' x ')));
			eq(L('/Volumes/EDIT-1/a'), 'rede:srvc/edit-1/a/'); // o share que acaba em -1 no mapa
			eq(L('/Volumes/Macintosh HD/a'), '/volumes/macintosh hd/a/');
			eq(api.chaveDoLugar('/Volumes/VFX-1/a'), '/volumes/vfx-1/a/'); // sem o mapa

			// fora do mapa, o sufixo sai pelo que está montado: [a, b, volumes, o mesmo lugar?]
			[
				['/Volumes/ACERVO-1/a', '/Volumes/ACERVO/a', ['ACERVO'], true], // o projeto de quando ele montou como -1
				['/Volumes/ACERVO-1/a', '/Volumes/ACERVO/a', ['ACERVO-1'], true],
				['/Volumes/ACERVO-1/a', '/Volumes/ACERVO/a', ['ACERVO', 'ACERVO-1'], false], // dois discos
				['/Volumes/ACERVO-1/a', '/Volumes/ACERVO/a', [], false],
				['/Volumes/SSD-1/a', '/Volumes/SSD-2/a', ['SSD-1', 'SSD-2'], false],
				['/Volumes/SSD-1/a', '/Volumes/SSD-2/a', ['SSD-1'], false],
				['/Volumes/VFX-1/a', '/Volumes/VFX/a', ['VFX', 'VFX-1'], true] // o compartilhamento do mapa
			].forEach((c) => eq(api.chaveDoLugar(c[0], M2, c[2]) === api.chaveDoLugar(c[1], M2, c[2]), c[3], c.join(' ')));

			// o acento junto (NFC) e o separado (NFD, do Mac), na pasta, no share do mapa e no volume montado
			const ACENTO = { drives: [{ letter: 'L', path: '//srvA/V\u00cdDEO/l' }], shares: [{ share: 'PROMO\u00c7\u00c3O', server: 'srvB' }, { share: 'A\u0301UDIO', server: 'srvC' }], defaultServer: 'srvA' };

			[
				['//srvC/\u00c1UDIO/a', '/Volumes/\u00c1UDIO-1/a', null], // separado no mapa
				['//srvA/VFX/ABERTURA\u00c7\u00c3O/a', '//srvA/VFX/aberturac\u0327a\u0303o/a', null],
				['//srvB/PROMO\u00c7\u00c3O/a', '/Volumes/PROMOC\u0327A\u0303O-1/a', null],
				['L:/a', '/Volumes/VI\u0301DEO/l/a', null],
				['/Volumes/SESS\u00c3O-1/a', '/Volumes/SESSA\u0303O/a', ['SESSA\u0303O']]
			].forEach((c) => eq(api.chaveDoLugar(c[0], ACENTO, c[2]), api.chaveDoLugar(c[1], ACENTO, c[2]), c[0]));
			eq(api.chaveDoLugar('/Volumes/SESS\u00c3O-1/a', ACENTO, ['SESSA\u0303O', 'SESSA\u0303O-1']) === api.chaveDoLugar('/Volumes/SESSAO/a', ACENTO, ['SESSA\u0303O']), false);

			// o share que o mapa põe em dois servidores é um lugar só; o servidor que o mapa não liga a ele, não
			const DOIS = { drives: [{ letter: 'L', path: '//srvD/VFX/l' }], shares: [{ share: 'VFX', server: 'srvE' }], defaultServer: 'srvD' };

			['//srvD/VFX/l/a', '//srvE/VFX/l/a', '/Volumes/VFX/l/a'].forEach((p) => eq(api.chaveDoLugar(p, DOIS), api.chaveDoLugar('L:/a', DOIS), p));
			eq(api.chaveDoLugar('//srvD/PROMO/a', DOIS) === api.chaveDoLugar('//srvE/PROMO/a', DOIS), false);

			// dois nomes completos de domínios diferentes, com e sem o mapa; o curto vale pelo do mapa
			[[M2, 'srva', 'srvA.empresa.com', 'srvA.outra.com'], [{}, 'srvf', 'srvF.um.com', 'srvF.dois.com']].forEach(function (c) {
				const k = (h) => api.chaveDoLugar('//' + h + '/VFX/a', c[0]);

				eq([k(c[2]) === k(c[3]), k(c[1]) === k(c[2]), k(c[3]) === k(c[3].toUpperCase())], [false, true, true], c[2]);
			});

			const K = api.chave('K:\\3_ABERTURAS\\A.mov', MAPA);

			eq(K, 'rede:vfx/imagem/drive_k/3_aberturas/a.mov/');
			eq(api.chave('\\\\' + SP + '\\VFX\\imagem\\drive_k\\3_ABERTURAS\\A.mov', MAPA), K);
			eq(api.chave('//outro-nome/VFX/imagem/drive_k/3_ABERTURAS/A.mov/', MAPA), K); // o servidor não entra
			eq(api.chave('/Volumes/VFX-2/imagem/drive_k/3_ABERTURAS/A.mov', MAPA), K);
			eq(api.chave('/Volumes/Macintosh HD/Users/a', MAPA), '/volumes/macintosh hd/users/a/');
			eq(api.chave('C:\\Users\\Ana\\\\x\\', MAPA), 'c:/users/ana/x/');
			eq(api.chave('X:\\a', MAPA), 'x:/a/'); // a letra fora do mapa fica como está
			eq(api.chave('/Users/ana/x'), '/users/ana/x/'); // sem o mapa
			eq(api.chave(''), '/');
		});

		test('chave e mesmoNome: o acento junto (NFC, o Windows) e o separado (NFD, o Mac) são o mesmo lugar', function () {
			const nome = 'PROMOÇÃO É AQUI ÀÁÂÃÄ ÈÉÊË ÌÍÎÏ ÒÓÔÕÖ ÙÚÛÜ Ñ Å';

			eq(api.chave('/Users/a/' + nome.normalize('NFD') + '/x.png'), api.chave('/Users/a/' + nome.normalize('NFC') + '/x.png'));
			eq(api.chaveDoLugar('//srv/A/' + nome.normalize('NFD') + '/x.png'), api.chaveDoLugar('//srv/A/' + nome.normalize('NFC') + '/x.png'));
			eq(api.mesmoNome(nome.normalize('NFD'), nome.toLowerCase()), true);
			eq(api.mesmoNome('ação', 'acao'), false); // o acento conta
			eq(api.mesmoNome('a\u0327b', 'ab'), false); // o que não está na tabela fica como está
		});

		test('barras: as barras normais e sem a do fim, na caixa e com os espaços de antes', function () {
			eq(api.barras('C:\\Pasta\\Sub \\'), 'C:/Pasta/Sub ');
			eq(api.barras('/Volumes/VFX/a//'), '/Volumes/VFX/a');
			eq(api.barras(null), '');
		});

		test('servidorDoVolume: o da letra (o share no começo ou no fim do caminho dela), o dos volumes sem letra', function () {
			eq(api.servidorDoVolume('VFX', MAPA), SP);
			eq(api.servidorDoVolume('drive_k', MAPA), SP);
			eq(api.servidorDoVolume('EDIT_IN_PLACE', MAPA), SP);
			eq(api.servidorDoVolume('share_exemplo', MAPA), '192.0.2.13');
			eq(api.servidorDoVolume('OUTRO', MAPA), '');
		});

		test('paraMac: a letra do mapa e o caminho de rede viram /Volumes/share/…; o resto só ganha as barras normais', function () {
			eq(api.paraMac('K:\\3_ABERTURAS\\a.mov', MAPA), '/Volumes/VFX/imagem/drive_k/3_ABERTURAS/a.mov');
			eq(api.paraMac('\\\\' + SP + '\\EDIT_IN_PLACE\\PROMO\\', MAPA), '/Volumes/EDIT_IN_PLACE/PROMO');
			eq(api.paraMac('//' + SP, MAPA), ''); // sem o share
			eq(api.paraMac('X:\\a', MAPA), 'X:/a'); // a letra fora do mapa
			eq(api.paraMac("  /Volumes/VFX/D'AVILA \"X\"  ", MAPA), "/Volumes/VFX/D'AVILA \"X\""); // sem escapar as aspas
			eq(api.paraMac(null, MAPA), '');
		});

		test('paraWin: /Volumes/SHARE (com ou sem sufixo) vira //servidor/SHARE pelo mapa ou pelo servidor padrão', function () {
			eq(api.paraWin('/Volumes/VFX-1/imagem/drive_k/a.mov/', MAPA), '//' + SP + '/VFX/imagem/drive_k/a.mov');
			eq(api.paraWin('/Volumes/share_exemplo/a', MAPA), '//192.0.2.13/share_exemplo/a');
			eq(api.paraWin('/Volumes/OUTRO/a', MAPA), '//' + SP + '/OUTRO/a'); // o servidor padrão
			eq(api.paraWin('/Volumes/OUTRO/a', { drives: [], shares: [] }), '/Volumes/OUTRO/a'); // sem servidor: como está
			eq(api.paraWin('K:\\a', MAPA), '//' + SP + '/VFX/imagem/drive_k/a');
			eq(api.paraWin('C:\\Users\\a', MAPA), 'C:/Users/a');
			eq(api.paraWin('\\\\srv\\x\\a', MAPA), '//srv/x/a');
		});

		test('conversor: o texto colado nos dois formatos (as aspas e o smb:// saem; C:\\Users e /Users trocam de lado)', function () {
			eq(api.conversor('"K:\\3_ABERTURAS\\a.mov"', MAPA), { mac: '/Volumes/VFX/imagem/drive_k/3_ABERTURAS/a.mov', win: '\\\\' + SP + '\\VFX\\imagem\\drive_k\\3_ABERTURAS\\a.mov' });
			eq(api.conversor('smb://ana@' + SP + '/VFX/a', MAPA), { mac: '/Volumes/VFX/a', win: '\\\\' + SP + '\\VFX\\a' });
			eq(api.conversor('C:\\Users\\ana\\x', MAPA), { mac: '/Users/ana/x', win: 'C:\\Users\\ana\\x' });
			eq(api.conversor('/Users/ana/x', MAPA), { mac: '/Users/ana/x', win: 'C:\\Users\\ana\\x' });
			eq(api.conversor("/Volumes/VFX/D'AVILA", MAPA).mac, "/Volumes/VFX/D'AVILA");
			eq(api.conversor('  ', MAPA), { mac: '', win: '' });
		});

		test('sem caminho: não é deste computador (não vira etiqueta)', function () {
			eq(deste('', MAC), false);
			eq(deste(null, MAC), false);
		});
	},
	es3: function (g) {
		eq(g.foraDaRede('/Volumes/PROMO_SP/a.mov', null, { volumes: g.volumesDaRede('//x@srv/P on /Volumes/PROMO_SP (smbfs, nodev)') }), false);
		eq(g.foraDaRede('C:\\a.mov', null, {}), true);
		eq(g.desteComputador('/mnt/a', null), false);
		eq(g.desteComputador('C:\\a', null), true);
		eq(g.chave('L:\\A\\', { drives: [{ letter: 'L', path: '//s/VFX/l' }] }), 'rede:vfx/l/a/');
		eq(g.paraWin('/Volumes/VFX-1/a', { shares: [{ share: 'VFX', server: 's' }] }), '//s/VFX/a');
		eq(JSON.stringify(g.letrasDaRede('OK           M:        \\\\srv\\P')), '["M"]'); // a lista vem de outro contexto (vm)
	}
});

// ---------------------------------------------------------------------------------------------------------------

// as pastas que existem num disco de mentira, e as perguntas feitas a ele (na ordem)
function discoDeMentira(pastas) {
	const perguntas = [];

	return {
		perguntas: perguntas,
		existe: function (p) {
			perguntas.push(p);

			return pastas.indexOf(p) >= 0;
		}
	};
}

REGRAS.push({
	arquivo: 'pasta-mais-proxima.js',
	global: 'PAD_PASTA_MAIS_PROXIMA',
	titulo: 'a pasta mais próxima que existe (onde o navegador de pastas abre)',
	casos: function (api) {
		const MAC = ['/', '/Volumes', '/Volumes/VFX', '/Volumes/VFX/PROGRAMAS', '/Volumes/VFX/PROGRAMAS/EXEMPLO'];

		test('a pasta que existe: ela mesma', function () {
			eq(api.achar('/Volumes/VFX/PROGRAMAS/EXEMPLO', discoDeMentira(MAC).existe), '/Volumes/VFX/PROGRAMAS/EXEMPLO');
		});

		test('a pasta que ainda não existe: a mãe, a avó… a primeira que existe subindo pelo caminho', function () {
			eq(api.achar('/Volumes/VFX/PROGRAMAS/EXEMPLO/2026', discoDeMentira(MAC).existe), '/Volumes/VFX/PROGRAMAS/EXEMPLO');
			eq(api.achar('/Volumes/VFX/PROGRAMAS/NOVA/2026/01 PROJETOS', discoDeMentira(MAC).existe), '/Volumes/VFX/PROGRAMAS');
			eq(api.achar('/Volumes/OUT/ENTREGAS/NOVA/', discoDeMentira(MAC).existe), '/Volumes');
		});

		test('pergunta de cima para baixo e para na primeira que não existe (nunca pela filha de uma que não existe)', function () {
			const d = discoDeMentira(MAC);

			api.achar('/Volumes/VFX/PROGRAMAS/NOVA/2026/01 PROJETOS', d.existe);
			eq(d.perguntas, ['/', '/Volumes', '/Volumes/VFX', '/Volumes/VFX/PROGRAMAS', '/Volumes/VFX/PROGRAMAS/NOVA']);
		});

		test('Windows: a letra e o caminho de rede, com as barras normais', function () {
			eq(api.achar('K:\\PROGRAMAS\\NOVA\\2026', discoDeMentira(['K:/', 'K:/PROGRAMAS']).existe), 'K:/PROGRAMAS');
			eq(api.achar('\\\\srv\\VFX\\PROGRAMAS\\NOVA', discoDeMentira(['//srv/VFX', '//srv/VFX/PROGRAMAS']).existe), '//srv/VFX/PROGRAMAS');
		});

		test('nada existe, ou o caminho é vazio ou relativo: vazio', function () {
			eq(api.achar('//srv/VFX/PROGRAMAS', discoDeMentira([]).existe), '');
			eq(api.achar('', discoDeMentira(MAC).existe), '');
			eq(api.achar('PROGRAMAS/NOVA', discoDeMentira(MAC).existe), '');
		});
	},
	es3: function (g) {
		eq(g.achar('/Volumes/VFX/PROGRAMAS/NOVA', function (p) {
			return p !== '/Volumes/VFX/PROGRAMAS/NOVA';
		}), '/Volumes/VFX/PROGRAMAS');
	}
});

REGRAS.push({
	arquivo: 'pasta-lixo.js',
	global: 'PAD_PASTA_LIXO',
	titulo: 'a pasta que não entra nas listas (autosave, logs, OLD, as sem nome)',
	casos: function (api) {
		test('a "X.aep Logs" do After, os logs e o autosave ficam de fora', function () {
			['ATRACAO TESTE.aep Logs', 'ATRACAO.aet_logs', 'Logs', 'log', 'Adobe After Effects Auto-Save', 'auto_save'].forEach(function (n) {
				eq(api.ehLixo(n), true, n);
			});
		});

		test('o que saiu de uso: OLD, _old, NÃO VALE, nao_vale, NÃO USAR', function () {
			['OLD', '_old', 'olds', 'NÃO VALE', 'nao_vale', 'NÃO USAR', ' Nao-Usar '].forEach(function (n) {
				eq(api.ehLixo(n), true, n);
			});
		});

		test('as pastas sem nome e os arquivos do Windows que a rede do Mac lista como pasta', function () {
			['New Folder', 'untitled folder 2', 'Nova pasta (3)', 'Sem título', 'sem titulo', 'Thumbs.db', 'desktop.ini'].forEach(function (n) {
				eq(api.ehLixo(n), true, n);
			});
		});

		test('as pastas do projeto entram', function () {
			['CHAMADAS', 'VERSOES', 'BLOG', 'ATRACAO TESTE.aep', 'GOLD', 'CATALOGS', '01_PROJETOS', ''].forEach(function (n) {
				eq(api.ehLixo(n), false, n);
			});
		});
	},
	es3: function (g) {
		eq(g.ehLixo('NÃO VALE'), true);
		eq(g.ehLixo('CHAMADAS'), false);
	}
});

// a escada da migração da pasta (host/migrate.jsx, padMigrateBuild): o tipo e o caminho novo de cada arquivo
const DESTINOS_DA_MIGRACAO = { projeto: '01_PROJETOS', saidas: '04_SAIDAS', fontes: '02_ARQUIVOS/FONTES', externos: '03_EXTERNOS' };
const PASTAS_DA_MIGRACAO = { imagens: '02_ARQUIVOS/IMAGENS', audio: null };

function contextoDaMigracao(c) {
	return Object.assign({
		eOProjeto: false,
		usado: null,
		naPastaDosExternos: false,
		pastaDeRender: false,
		pastaDeFontes: false,
		pastaDoTipo: function (kind) {
			return PASTAS_DA_MIGRACAO.hasOwnProperty(kind) ? PASTAS_DA_MIGRACAO[kind] : null;
		},
		destinos: DESTINOS_DA_MIGRACAO
	}, c || {});
}

REGRAS.push({
	arquivo: 'destino-na-migracao.js',
	global: 'PAD_DESTINO_NA_MIGRACAO',
	titulo: 'o destino de cada arquivo na migração da pasta (a escada do padMigrateBuild)',
	antes: ['pasta-lixo.js'],
	casos: function (api) {
		const d = function (rel, top, c) {
			return api.destino({ rel: rel, top: top }, contextoDaMigracao(c));
		};

		test('o .aep aberto vai à pasta dos projetos, na mesma subpasta', function () {
			eq(d('01 PROJETOS/versoes/x.aep', '01 PROJETOS', { eOProjeto: true }), { from: '01 PROJETOS/versoes/x.aep', to: '01_PROJETOS/versoes/x.aep', type: 'projeto', top: '01 PROJETOS', id: 0, first: false, project: true });
			eq(d('x.aep', '', { eOProjeto: true }).to, '01_PROJETOS/x.aep');
		});

		test('o .aep aberto ganha até de uma pasta lixo', function () {
			eq(d('OLD/x.aep', 'OLD', { eOProjeto: true }).to, '01_PROJETOS/x.aep');
		});

		test('dentro de uma pasta lixo: os externos com o caminho de antes, mesmo usado ou sendo projeto', function () {
			const op = d('BKP/OLD/foto.png', 'BKP', { usado: { kind: 'imagens', id: 7, first: true } });

			eq([op.type, op.to, op.id], ['externos', '03_EXTERNOS/BKP/OLD/foto.png', 0]);
			eq(d('Adobe After Effects Auto-Save/x.aep', 'Adobe After Effects Auto-Save').type, 'externos');
			eq(d('NÃO VALE/a.png', 'NÃO VALE', { naPastaDosExternos: true }).to, 'NÃO VALE/a.png');
		});

		test('o arquivo chamado OLD (não a pasta) não é lixo', function () {
			eq(api.naPastaLixo('A/OLD'), false);
			eq(api.naPastaLixo('OLD/a'), true);
		});

		test('outro projeto do After: a pasta dos projetos, marcado como outro', function () {
			const op = d('VERSOES/y.aepx', 'VERSOES');

			eq([op.type, op.to, op.other, op.project], ['projeto', '01_PROJETOS/y.aepx', true, false]);
		});

		test('usado pelo projeto: a pasta do tipo, com a sequência e o item do After', function () {
			const op = d('IMG/foto.png', 'IMG', { usado: { kind: 'imagens', id: 7, first: true, seq: 'seq_01' } });

			eq([op.type, op.to, op.id, op.first], ['imagens', '02_ARQUIVOS/IMAGENS/seq_01/foto.png', 7, true]);
			eq(d('foto.png', '', { usado: { kind: 'imagens', id: 3, first: false } }).to, '02_ARQUIVOS/IMAGENS/foto.png');
		});

		test('usado, mas o tipo sem pasta: segue a escada e leva o item do After', function () {
			const op = d('SOM/trilha.wav', 'SOM', { usado: { kind: 'audio', id: 4, first: true } });

			eq([op.type, op.to, op.id, op.first], ['externos', '03_EXTERNOS/SOM/trilha.wav', 4, true]);
			eq(d('RENDER/trilha.wav', 'RENDER', { usado: { kind: 'audio', id: 4, first: true }, pastaDeRender: true }).type, 'saidas');
		});

		test('na pasta de render: as saídas, sem a pasta de cima; na raiz não conta', function () {
			eq(d('RENDER/v1/a.mov', 'RENDER', { pastaDeRender: true }).to, '04_SAIDAS/v1/a.mov');
			eq(d('a.mov', '', { pastaDeRender: true }).type, 'externos');
		});

		test('a fonte numa pasta de fontes: as fontes, só o nome; fora dela ou solta na raiz, os externos', function () {
			eq(d('ARQ/FONTS/Bold.otf', 'ARQ', { pastaDeFontes: true }), { from: 'ARQ/FONTS/Bold.otf', to: '02_ARQUIVOS/FONTES/Bold.otf', type: 'fontes', top: 'ARQ', id: 0, first: false, project: false });
			eq(d('ARQ/Bold.otf', 'ARQ').type, 'externos');
			eq(d('Bold.otf', '', { pastaDeFontes: true }).type, 'externos');
			eq(d('ARQ/FONTS/leia.txt', 'ARQ', { pastaDeFontes: true }).type, 'externos');
		});

		test('o resto: os externos com o caminho de antes; o que já está nos externos fica', function () {
			eq(d('DOCS/roteiro.pdf', 'DOCS').to, '03_EXTERNOS/DOCS/roteiro.pdf');
			eq(d('03_EXTERNOS/roteiro.pdf', '03_EXTERNOS', { naPastaDosExternos: true }).to, '03_EXTERNOS/roteiro.pdf');
		});

		test('a regra não carrega sem a da pasta lixo (o #PAD_099 ao carregar)', function () {
			assert.throws(function () {
				vm.runInContext(fs.readFileSync(path.join(DIR, 'destino-na-migracao.js'), 'utf8'), vm.createContext({}));
			}, /#PAD_099/);
		});
	},
	es3: function (g) {
		eq(g.destino({ rel: 'OLD/a.png', top: 'OLD' }, contextoDaMigracao()).to, '03_EXTERNOS/OLD/a.png');
	}
});

REGRAS.push({
	arquivo: 'nome-de-pasta.js',
	global: 'PAD_NOME_DE_PASTA',
	titulo: "o nome que o Windows aceita (a pasta nova d'O PROJETISTA, o arquivo novo)",
	casos: function (api) {
		test('sem acento, em maiúsculas e com os espaços juntos (como antes)', function () {
			eq(api.limpar('  festa   anual  são joão '), { nome: 'FESTA ANUAL SAO JOAO', tirados: false, recusado: false });
		});

		test('saem os caracteres que o Windows não aceita no nome: \\ : * ? " < > |', function () {
			eq(api.limpar('a\\b:c*d?e"f<g>h|i'), { nome: 'ABCDEFGHI', tirados: true, recusado: false });
			eq(api.limpar('?'), { nome: '', tirados: true, recusado: false });
		});

		test('. e .. não viram pasta (o caminho sairia da pasta da atração)', function () {
			eq(api.limpar('..'), { nome: '', tirados: false, recusado: true });
			eq(api.limpar(' . '), { nome: '', tirados: false, recusado: true });
			eq(api.limpar('...'), { nome: '', tirados: false, recusado: true });
			eq(api.limpar('.oculta').nome, '.OCULTA');
		});

		test('o ponto do fim sai: o Windows o tira calado, e a pasta seria outra', function () {
			eq(api.limpar('s.o.s.'), { nome: 'S.O.S', tirados: true, recusado: false });
			eq(api.limpar('fim . .'), { nome: 'FIM', tirados: true, recusado: false });
			eq(api.limpar('fim '), { nome: 'FIM', tirados: false, recusado: false });
		});

		test('os nomes que o Windows reserva não viram pasta; os parecidos, sim', function () {
			['con', 'PRN', 'aux', 'NUL', 'com1', 'LPT9', 'com¹', 'nul.', 'CON.X', 'c:on'].forEach(function (n) {
				eq([n, api.limpar(n).nome, api.limpar(n).recusado], [n, '', true]);
			});
			['CONTRA', 'COM', 'COM10', 'COM0', 'NULO', 'CON 2', 'MEU CON', 'AUXILIAR', 'QUEM AMA 17/11'].forEach(function (n) {
				eq(api.limpar(n), { nome: n, tirados: false, recusado: false });
			});
		});

		test('o nome longo demais (255 cabem)', function () {
			eq(api.limpar(new Array(256).join('a')).nome.length, 255);
			eq(api.limpar(new Array(257).join('a')).recusado, true);
		});

		test('recusa: o nome como está, com o motivo; nada é tirado', function () {
			['FESTA', 'CON 2.aep', '.oculta', 'AÇÃO (2)', '', null].forEach(function (n) {
				eq([n, api.recusa(n)], [n, '']);
			});
			[['nul.aep', /reserva/], ['CON', /reserva/], ['O QUE?', /caractere/], ['A/B', /caractere/], ['A\tB', /caractere/], ['S.O.S.', /ponto/], ['FIM ', /espaço/], [new Array(257).join('a'), /256 caracteres/]].forEach(function (c) {
				eq([c[0], c[1].test(api.recusa(c[0]))], [c[0], true]);
			});
		});
	},
	es3: function (g) {
		eq(g.limpar('a:..').nome, 'A');
		eq(g.recusa('nul.aep') != '', true);
		eq(g.limpar('..').recusado, true);
	}
});

REGRAS.push({
	arquivo: 'entrada-no-tipo.js',
	global: 'PAD_ENTRADA_NO_TIPO',
	titulo: 'o nome digitado entra no tipo (O PROJETISTA, o chip do tipo; a tabela em docs/projetista-fluxo.md)',
	casos: function (api) {
		const R = '/Volumes/VFX/INSTITUCIONAL';
		const FIM = R + '/FIM DE ANO/{ano}/{atracao}';
		const QUADROS = '/Volumes/VFX/PROGRAMAS/{atracao}/{ano}/01 PROJETOS';
		const FIXO = R + '/CARNAVAL/CARNAVAL {ano}';
		const MOOD = R + '/MOOD MENSAL/{ano_proximo_mes}/{proximo_mes_num} {proximo_mes}';
		// as funções do painel: a chave (sem acento e símbolo) e a pasta nova (sem acento, em maiúsculas)
		const chave = function (t) {
			return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
		};
		const pasta = function (t) {
			return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
		};
		// → 'campo · passo' (e a atração que já existe, quando vem)
		const dec = function (pattern, label, nome, mais) {
			const r = api.decidir(Object.assign({ pattern: pattern, label: label, nome: nome, chave: chave, pasta: pasta, nomeDaAtracao: chave }, mais));

			return [r.campo, r.passo].concat(r.existente ? ['existe ' + r.existente] : []).join(' · ');
		};

		test('a forma do caminho do tipo', function () {
			eq(api.forma(FIM), 'atracao');
			eq(api.forma(FIM + '/'), 'atracao');
			eq(api.forma(QUADROS), 'atracao-niveis');
			eq(api.forma(FIXO), 'fixo');
			eq(api.forma(MOOD), 'fixo');
		});

		test('os níveis: a barra separa, menos a de uma data', function () {
			eq(api.niveis('TITA/2026'), ['TITA', '2026']);
			eq(api.niveis('QUEM AMA 17/11/'), ['QUEM AMA 17/11', '']);
		});

		test('A1 {atracao}, com nome: a atração nova', function () {
			eq(dec(FIM, 'FIM DE ANO', 'tita'), 'TITA/ · pastas');
		});

		test('A2 {atracao}, sem nome: pede o nome', function () {
			eq(dec(FIM, 'FIM DE ANO', ''), ' · pedir-nome');
			eq(dec(QUADROS, 'PROGRAMAS', '   '), ' · pedir-nome');
		});

		test('A3 {atracao} com níveis depois: a atração nova (os níveis vêm depois dela)', function () {
			eq(dec(QUADROS, 'PROGRAMAS', 'tita'), 'TITA/ · pastas');
		});

		test('A4 {atracao}, o nome que já é atração desse tipo: entra nela, sem cadastrar outra', function () {
			eq(dec(FIM, 'FIM DE ANO', 'festa  anual', { atracoes: ['FESTA ANUAL', 'RETROSPECTIVA'] }), 'FESTA ANUAL/ · pastas · existe FESTA ANUAL');
			eq(dec(FIM, 'FIM DE ANO', 'festa', { atracoes: ['FESTA ANUAL'] }), 'FESTA/ · pastas');
		});

		test('A5 {atracao}, a barra no texto é nível', function () {
			eq(dec(FIM, 'FIM DE ANO', 'tita/2026'), 'TITA/2026/ · pastas');
		});

		test('A6 {atracao}, o acento sai do nome da atração nova', function () {
			eq(dec(FIM, 'FIM DE ANO', 'são joão'), 'SAO JOAO/ · pastas');
		});

		test('A8 {atracao}, o nome igual ao tipo: não cria a atração, fica como sem nome (a existente com esse nome entra)', function () {
			eq(dec(FIM, 'FIM DE ANO', 'fim de ano'), ' · pedir-nome');
			eq(dec(FIM, 'FIM DE ANO', '  Fim  de ANO/2026'), ' · pedir-nome');
			eq(dec(QUADROS, 'PROGRAMAS', 'programas'), ' · pedir-nome');
			eq(dec(FIM, 'FIM DE ANO', 'fim de ano tita'), 'FIM DE ANO TITA/ · pastas');
			eq(dec(FIM, 'FIM DE ANO', 'fim de ano', { atracoes: ['FIM DE ANO'] }), 'FIM DE ANO/ · pastas · existe FIM DE ANO');
		});

		test('A7 {atracao} com padrão do .aep: o texto continua sendo a atração (o .aep sai do padrão com ela)', function () {
			eq(dec(FIM, 'FIM DE ANO', 'tita', { arquivo: true }), 'TITA/ · pastas');
			eq(dec(QUADROS, 'PROGRAMAS', 'tita', { arquivo: true }), 'TITA/ · pastas');
		});

		test('F1 a F3 tipo fixo, com nome: um quadro dentro da pasta do tipo (o walkPath vê se ele existe)', function () {
			eq(dec(FIXO, 'CARNAVAL', 'tita'), 'CARNAVAL/TITA/ · pastas');
			eq(dec(FIXO, 'CARNAVAL', 'globeleza'), 'CARNAVAL/GLOBELEZA/ · pastas');
			eq(dec(FIXO, 'CARNAVAL', 'apoteose'), 'CARNAVAL/APOTEOSE/ · pastas');
		});

		test('F4 tipo fixo, sem nome: as pastas do tipo', function () {
			eq(dec(FIXO, 'CARNAVAL', ''), 'CARNAVAL/ · pastas');
		});

		test('F5 tipo fixo, o nome igual ao tipo: como sem nome', function () {
			eq(dec(FIXO, 'CARNAVAL', 'carnaval'), 'CARNAVAL/ · pastas');
			eq(dec(MOOD, 'MOOD MENSAL', 'mood  mensal'), 'MOOD MENSAL/ · pastas');
		});

		test('F6 tipo fixo, a palavra do tipo no começo sai', function () {
			eq(dec(FIXO, 'CARNAVAL', 'carnaval tita'), 'CARNAVAL/TITA/ · pastas');
			eq(dec(FIXO, 'CARNAVAL', 'carnaval/tita'), 'CARNAVAL/TITA/ · pastas');
			eq(dec(FIXO, 'CARNAVAL', 'carnavalesco'), 'CARNAVAL/CARNAVALESCO/ · pastas');
		});

		test('F7 tipo fixo, a barra no texto é nível', function () {
			eq(dec(FIXO, 'CARNAVAL', 'tita/2026'), 'CARNAVAL/TITA/2026/ · pastas');
			eq(dec(FIXO, 'CARNAVAL', 'tita//2026/'), 'CARNAVAL/TITA/2026/ · pastas');
		});

		test('F8 tipo fixo, o acento sai do quadro novo', function () {
			eq(dec(FIXO, 'CARNAVAL', 'são joão'), 'CARNAVAL/SAO JOAO/ · pastas');
		});

		test('F9 e F10 tipo fixo com padrão do .aep (com ou sem {o_que_e}): a pasta do tipo, e o texto sai', function () {
			eq(dec(MOOD, 'MOOD MENSAL', 'tita', { arquivo: true }), 'MOOD MENSAL/ · o-que-e');
			eq(dec(MOOD, 'MOOD MENSAL', 'mood mensal são joão', { arquivo: true }), 'MOOD MENSAL/ · o-que-e');
		});

		test('F11 tipo fixo com padrão do .aep, sem nome: as pastas do tipo', function () {
			eq(dec(MOOD, 'MOOD MENSAL', '', { arquivo: true }), 'MOOD MENSAL/ · pastas');
			eq(dec(MOOD, 'MOOD MENSAL', 'mood mensal', { arquivo: true }), 'MOOD MENSAL/ · pastas');
		});

		test('sem as funções do chamador: só a caixa e os espaços', function () {
			eq(api.decidir({ pattern: FIXO, label: 'carnaval', nome: ' glo  na rua ' }).campo, 'CARNAVAL/GLO NA RUA/');
		});
	},
	es3: function (g) {
		eq(g.forma('/x/{atracao}'), 'atracao');
		eq(g.decidir({ pattern: '/x/FIXO', label: 'FIXO', nome: 'fixo tita' }).campo, 'FIXO/TITA/');
	}
});

// ---- os projetos recentes: o registro de cada .aep aberto (sem repetir) e a lista d'O PROJETISTA ----
REGRAS.push({
	arquivo: 'projetos-recentes.js',
	global: 'PAD_PROJETOS_RECENTES',
	titulo: "os projetos recentes (o registro de cada .aep aberto e a lista d'O PROJETISTA)",
	antes: ['texto.js'],
	casos: function (api) {
		const AGORA = new Date(2026, 11, 15, 14, 30).getTime();
		const MIN = 60000;
		const MAC = '/Volumes/VFX/SHOWS/FESTA/01_PROJETOS/FESTA CHAMADA.aep';

		test('o .aep que não foi registrado vai, e fica marcado', function () {
			eq(api.devoRegistrar({}, MAC, AGORA), { enviar: true, marcas: { '/volumes/vfx/shows/festa/01_projetos/festa chamada.aep': AGORA } });
		});

		test('o mesmo .aep (sem caixa, com a barra do Windows) registrado há menos de 10 min não vai de novo', function () {
			const marcas = api.devoRegistrar({}, MAC, AGORA).marcas;

			eq(api.devoRegistrar(marcas, MAC.toUpperCase(), AGORA + 9 * MIN).enviar, false);
			eq(api.devoRegistrar({ '//srv/vfx/festa.aep': AGORA }, '\\\\srv\\VFX\\FESTA.aep', AGORA + MIN).enviar, false);
			eq(api.devoRegistrar(marcas, MAC, AGORA + 11 * MIN).enviar, true);
		});

		test('as marcas vencidas saem; as outras ficam', function () {
			const r = api.devoRegistrar({ '/a.aep': AGORA - 20 * MIN, '/b.aep': AGORA - 2 * MIN }, '/c.aep', AGORA);

			eq(r.marcas, { '/b.aep': AGORA - 2 * MIN, '/c.aep': AGORA });
		});

		test('aepDoRegistro: o .aep vai; o Auto-Save, o (converted) e o .aet ficam de fora (a rede, PAD_CAMINHOS.daRede)', function () {
			eq(api.aepDoRegistro(MAC), true);
			eq(api.aepDoRegistro('\\\\srv\\VFX\\SHOWS\\FESTA.aep'), true);
			eq(api.aepDoRegistro('C:\\Users\\ana\\Desktop\\TESTE.aep'), true);
			eq(api.aepDoRegistro('/Volumes/VFX/SHOWS/Adobe After Effects 2025 Auto-Save/FESTA-auto-save1.aep'), false);
			eq(api.aepDoRegistro('/Volumes/VFX/SHOWS/FESTA (converted).aep'), false);
			eq(api.aepDoRegistro('/Volumes/VFX/SHOWS/FESTA.aet'), false);
			eq(api.aepDoRegistro(''), false);
		});

		test('sem .aep, nada vai', function () {
			eq(api.devoRegistrar({}, '', AGORA).enviar, false);
		});

		test('a lista: o objeto, o texto ou embrulhado pelo n8n; o item sem .aep ou sem data fica de fora; sem designer, o login', function () {
			const resposta = {
				atualizado_em: '2026-12-15T14:30:00-03:00',
				projetos: [
					{ nome: 'FESTA CHAMADA', aep: MAC, designer: 'Ana Souza', sigla: 'ANA', login: 'ana.souza', quando: '2026-12-15T17:18:33.621Z', momento: 'aberto' },
					{ aep: '//srv/VFX/X/01_PROJETOS/OUTRO.aep', sigla: 'BL', login: 'bruno', quando: '2026-12-14T12:00:00.000Z', momento: 'criado' },
					{ nome: 'SEM AEP', aep: '', quando: '2026-12-14T12:00:00.000Z' },
					{ nome: 'SEM DATA', aep: '/x.aep', quando: '' },
					null
				]
			};
			const lida = api.lista(resposta);

			eq(lida, [
				{ nome: 'FESTA CHAMADA', aep: MAC, designer: 'Ana Souza', sigla: 'ANA', login: 'ana.souza', quando: Date.parse('2026-12-15T17:18:33.621Z'), momento: 'aberto' },
				{ nome: 'OUTRO', aep: '//srv/VFX/X/01_PROJETOS/OUTRO.aep', designer: 'bruno', sigla: 'BL', login: 'bruno', quando: Date.parse('2026-12-14T12:00:00.000Z'), momento: 'criado' }
			]);
			eq(api.lista(JSON.stringify(resposta)), lida);
			eq(api.lista([resposta]), lida);
			eq(api.lista({ projetos: [] }), []);
		});

		test('a lista fora do formato: null', function () {
			eq(api.lista(null), null);
			eq(api.lista('não é json'), null);
			eq(api.lista({ itens: [] }), null);
			eq(api.lista([{ projetos: [] }, { projetos: [] }]), null);
		});

		test('nomes: o mapa da resposta e o designer de cada projeto, por login ou sigla sem caixa; sem nome, vazio', function () {
			const resposta = {
				designers: { TMota: 'Tânia Mota', vazio: '', ' ': 'Sem chave' },
				projetos: [
					{ nome: 'A', aep: MAC, designer: 'Ana Souza', sigla: 'ANA', login: 'ana.souza', quando: '2026-12-15T17:18:33.621Z' },
					{ nome: 'B', aep: MAC, designer: 'bruno', sigla: 'BL', login: 'bruno', quando: '2026-12-15T17:18:33.621Z' },
					{ nome: 'C', aep: MAC, designer: 'Outra Ana', sigla: 'TMOTA', login: 'ana.souza', quando: '2026-12-15T17:18:33.621Z' }
				]
			};
			const mapa = { tmota: 'Tânia Mota', ana: 'Ana Souza', 'ana.souza': 'Ana Souza' };

			eq(api.nomes(resposta), mapa);
			eq(api.nomes(JSON.stringify(resposta)), mapa);
			eq(api.nomes([resposta]), mapa);
			eq(api.nomes({ projetos: [] }), {});
			eq(api.nomes(null), {});
			eq(api.nomes('não é json'), {});
			eq(api.nomes([{ projetos: [] }, { projetos: [] }]), {});
		});

		test('nomeNaTela: o nome do login ou da sigla (sem caixa); sem cadastro, o próprio usuário', function () {
			const mapa = { jmbillard: 'J M Billard', tmota: 'Tânia Mota' };

			eq(api.nomeNaTela(mapa, 'JMBILLARD'), 'J M Billard');
			eq(api.nomeNaTela(mapa, ' tmota '), 'Tânia Mota');
			eq(api.nomeNaTela(mapa, 'ZECA'), 'ZECA');
			eq(api.nomeNaTela({}, 'ZECA'), 'ZECA');
			eq(api.nomeNaTela(null, 'ZECA'), 'ZECA');
			eq(api.nomeNaTela(mapa, ''), '');
			eq(api.nomeNaTela(mapa, 'constructor'), 'constructor');
		});

		test('separar: os seus pelo login ou pela sigla (sem caixa); os outros são da equipe', function () {
			const a = { login: 'ana.souza', sigla: 'ANA' };
			const b = { login: 'ana-mac', sigla: 'ana' };
			const c = { login: 'bruno', sigla: 'BL' };

			eq(api.separar([a, b, c], { login: 'ANA.SOUZA', sigla: 'ANA' }), { seus: [a, b], daEquipe: [c] });
			eq(api.separar([a, c], { login: '', sigla: '' }), { seus: [], daEquipe: [a, c] });
		});

		test('quando: hoje, ontem ou o dia da semana com a data', function () {
			eq(api.quandoNaTela(new Date(2026, 11, 15, 14, 18).getTime(), AGORA), 'hoje 14:18');
			eq(api.quandoNaTela(new Date(2026, 11, 15, 0, 5).getTime(), AGORA), 'hoje 00:05');
			eq(api.quandoNaTela(new Date(2026, 11, 14, 9, 10).getTime(), AGORA), 'ontem 09:10');
			eq(api.quandoNaTela(new Date(2026, 11, 11, 9, 34).getTime(), AGORA), 'sex 11/12 09:34');
		});

		test('dosUltimosDias: desde a meia-noite de N dias antes, na hora deste computador, na mesma ordem', function () {
			const em = (d, h, m) => ({ nome: d + ' ' + h + ':' + m, quando: new Date(2026, 11, d, h, m).getTime() });
			const itens = [em(15, 14, 0), em(15, 0, 0), em(14, 23, 59), em(12, 0, 0), em(11, 23, 59), em(12, 9, 30), em(10, 12, 0)];

			// hoje é terça 15: com 3 dias, vale desde segunda 12 à 00:00 (o limite exato entra; 1 min antes, não)
			eq(api.dosUltimosDias(itens, AGORA, 3).map((p) => p.nome), ['15 14:0', '15 0:0', '14 23:59', '12 0:0', '12 9:30']);
			eq(api.dosUltimosDias(itens, AGORA, 0).map((p) => p.nome), ['15 14:0', '15 0:0']);
			eq(api.dosUltimosDias(itens, AGORA, 1).map((p) => p.nome), ['15 14:0', '15 0:0', '14 23:59']);
			eq(api.dosUltimosDias([], AGORA, 3), []);
			eq(api.DIAS_DO_CAMPO_VAZIO, 3);
		});

		test('dosUltimosDias: a virada do dia move a janela inteira', function () {
			const em = (d, h, m) => ({ nome: d + ' ' + h + ':' + m, quando: new Date(2026, 11, d, h, m).getTime() });
			const itens = [em(15, 8, 0), em(12, 0, 0), em(11, 23, 59)];

			eq(api.dosUltimosDias(itens, new Date(2026, 11, 15, 23, 59).getTime(), 3).map((p) => p.nome), ['15 8:0', '12 0:0']);
			// um minuto depois já é quarta 16: o de segunda 12 à 00:00 sai
			eq(api.dosUltimosDias(itens, new Date(2026, 11, 16, 0, 0).getTime(), 3).map((p) => p.nome), ['15 8:0']);
			eq(api.dosUltimosDias(itens, new Date(2026, 11, 16, 0, 1).getTime(), 0), []);
		});

		test('dosUltimosDias: na segunda-feira mostra sexta, sábado e domingo; o rótulo diferencia os 4 dias', function () {
			const segunda = new Date(2026, 11, 14, 10, 0).getTime();
			const em = (d, h, m, nome) => ({ nome: nome, quando: new Date(2026, 11, d, h, m).getTime() });
			const itens = [em(14, 9, 0, 'seg'), em(13, 22, 0, 'dom'), em(12, 11, 0, 'sab'), em(11, 0, 0, 'sex'), em(10, 23, 59, 'qui')];

			eq(api.dosUltimosDias(itens, segunda, 3).map((p) => p.nome), ['seg', 'dom', 'sab', 'sex']);
			eq(api.quandoNaTela(itens[0].quando, segunda), 'hoje 09:00');
			eq(api.quandoNaTela(itens[1].quando, segunda), 'ontem 22:00');
			eq(api.quandoNaTela(itens[2].quando, segunda), 'sáb 12/12 11:00');
			eq(api.quandoNaTela(itens[3].quando, segunda), 'sex 11/12 00:00');
		});

		test('aConferir: com 400 recentes, só os que aparecem vão à rede, e cada um no máximo uma vez por minuto', function () {
			const todos = [];

			for (let i = 0; i < 400; i++) todos.push({ aep: '/Volumes/VFX/X/01_PROJETOS/P' + i + '.aep', quando: AGORA - i * MIN });

			const visiveis = todos.slice(0, 5).map((p) => p.aep);
			const pedidos = api.aConferir(visiveis, {}, AGORA);

			eq(pedidos, visiveis);

			const conferidos = {};

			pedidos.forEach((aep) => {
				conferidos[aep] = { existe: true, em: AGORA };
			});
			eq(api.aConferir(visiveis.concat(visiveis), conferidos, AGORA + 30000), []);
			eq(api.aConferir([todos[2].aep, todos[7].aep], conferidos, AGORA + 30000), [todos[7].aep]);
			eq(api.aConferir(visiveis, conferidos, AGORA + api.PRAZO_DA_CONFERENCIA), visiveis);
			eq(api.aConferir(['/a.aep', '', '/a.aep'], null, AGORA), ['/a.aep']);
		});

		test('aConferir: a conferência em andamento (existe: null) não vai de novo', function () {
			eq(api.aConferir(['/a.aep', '/b.aep'], { '/a.aep': { existe: null, em: AGORA } }, AGORA + 1000), ['/b.aep']);
		});

		test('semOsQueSumiram: sai só o que a conferência achou fora; o que não foi conferido fica', function () {
			const a = { aep: '/a.aep' };
			const b = { aep: '/b.aep' };
			const c = { aep: '/c.aep' };
			const d = { aep: '/d.aep' };
			const conferidos = { '/a.aep': { existe: true, em: AGORA }, '/b.aep': { existe: false, em: AGORA - 5 * MIN }, '/c.aep': { existe: null, em: AGORA } };

			eq(api.semOsQueSumiram([a, b, c, d], conferidos), [a, c, d]);
			eq(api.semOsQueSumiram([a, b], {}), [a, b]);
			eq(api.semOsQueSumiram([], conferidos), []);
		});
	},
	es3: function (g) {
		eq(g.aConferir(['/a.aep', '/b.aep', '/a.aep'], { '/b.aep': { existe: true, em: 1000 } }, 2000).join('|'), '/a.aep');
		eq(g.semOsQueSumiram([{ aep: '/a.aep' }, { aep: '/b.aep' }], { '/a.aep': { existe: false, em: 1 } }).length, 1);
		eq(g.devoRegistrar({}, '/a.aep', 1000).enviar, true);
		eq(g.devoRegistrar({ '/a.aep': 1000 }, '/A.aep', 2000).enviar, false);
		eq(g.lista('{"projetos":[{"aep":"/x/A.aep","quando":"2026-12-15T10:00:00.000Z"}]}')[0].nome, 'A');
		eq(g.separar([{ login: 'a', sigla: '' }], { login: 'A' }).seus.length, 1);
		eq(g.quandoNaTela(new Date(2026, 11, 11, 9, 34).getTime(), new Date(2026, 11, 15).getTime()), 'sex 11/12 09:34');
		eq(g.dosUltimosDias([{ quando: new Date(2026, 11, 15, 8).getTime() }, { quando: new Date(2026, 11, 14, 23).getTime() }, { quando: new Date(2026, 11, 11, 23).getTime() }], new Date(2026, 11, 15, 12).getTime(), 3).length, 2);
	}
});

REGRAS.push({
	arquivo: 'ultimo-render.js',
	global: 'PAD_ULTIMO_RENDER',
	titulo: 'o último render (o botão Copiar output: o item da fila, o texto e a geometria da imagem)',
	casos: function (api) {
		// uma letra = 7 pontos: dá para conferir o que cabe sem canvas
		const medir = function (t) {
			return String(t).length * 7;
		};
		const MAC = '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/2026/DOMINGAO COM HUCK CHAMADA 1.mov';
		const WIN = '\\\\srv-sp.exemplo.local\\EDIT_IN_PLACE\\PROMO\\cdesign_output\\PROGRAMAS\\DOMINGAO COM HUCK\\2026\\DOMINGAO COM HUCK CHAMADA 1.mov';
		const CRIADO = new Date(2026, 10, 27, 14, 32).getTime();
		// 30 s em 29,97: o After guarda 900 quadros (900 / 29,97 s), como mostra 00:00:30:00
		const FINAL = { nome: 'DOMINGAO COM HUCK CHAMADA 1.mov', mac: MAC, win: WIN, segundos: 900 / 29.97, fps: 29.97, largura: 1920, altura: 1080, preset: 'ProRes 422 HQ', bytes: 827400000, criado: CRIADO };
		const PREVIEW = Object.assign({}, FINAL, { nome: 'DOMINGAO COM HUCK CHAMADA 1_preview.mp4', mac: MAC.replace('1.mov', '1_preview.mp4'), win: WIN.replace('1.mov', '1_preview.mp4'), largura: 1280, altura: 720, preset: 'H.264 preview', bytes: 18600000 });

		test('o último render: o mais embaixo dos prontos (DONE), com arquivo do render', function () {
			eq(api.escolher([{ status: 'DONE', arquivos: 2 }, { status: 'DONE', arquivos: 1 }, { status: 'QUEUED', arquivos: 1 }]), { indice: 1, feito: true });
			eq(api.escolher([{ status: 'DONE', arquivos: 1 }, { status: 'DONE', arquivos: 0 }]), { indice: 0, feito: true });
		});

		test('nenhum pronto (a fila não rodou, ou foi pelo Media Encoder): o último com arquivo, como o botão Pastas', function () {
			eq(api.escolher([{ status: 'QUEUED', arquivos: 1 }, { status: 'UNQUEUED', arquivos: 1 }, { status: '', arquivos: 0 }]), { indice: 1, feito: false });
		});

		test('a fila vazia ou sem arquivo do render: null', function () {
			eq(api.escolher([]), null);
			eq(api.escolher([{ status: 'DONE', arquivos: 0 }]), null);
		});

		test('o lote: os DONE com pausa de até 5 minutos entre um e o próximo, na ordem da fila (sem o começo, vale o fim)', function () {
			const M = 60000;
			const T = 1000 * M; // o fim mais recente

			eq(api.lote([
				{ status: 'DONE', arquivos: 2, fim: T - 30 * M }, // meia hora antes: fora
				{ status: 'DONE', arquivos: 2, fim: T - 4 * M },
				{ status: 'QUEUED', arquivos: 1, fim: null },
				{ status: 'DONE', arquivos: 1, fim: T - 5 * M }, // no limite: entra
				{ status: 'DONE', arquivos: 1, fim: T }
			]), { indices: [1, 3, 4], feito: true, fora: 0 });
			eq(api.MINUTOS, 5);
		});

		test('o lote vale mesmo clicando depois: a conta é entre os renders, não da hora do clique', function () {
			eq(api.lote([{ status: 'DONE', arquivos: 1, fim: 10 }, { status: 'DONE', arquivos: 1, fim: 20 }]), { indices: [0, 1], feito: true, fora: 0 });
		});

		test('o lote inteiro: a pausa de 5 minutos conta do fim de um render ao começo do próximo', function () {
			const M = 60000;
			// a partir de [pausa antes, duração] em minutos, um atrás do outro; de 23h em diante, para passar da meia-noite
			const fila = (lista) => {
				let t = new Date(2026, 11, 31, 23, 50).getTime();

				return lista.map(([pausa, dura]) => {
					const comeco = (t += pausa * M);

					return { status: 'DONE', arquivos: 2, comeco: comeco, fim: (t += dura * M) };
				});
			};
			const indices = (itens) => api.lote(itens).indices;
			const todos = (n) => Array.from({ length: n }, (x, i) => i);

			eq(indices(fila(todos(30).map(() => [0, 40 / 60]))), todos(30)); // 30 comps de 40 s: 20 min no total
			eq(indices(fila([[0, 1], [6, 1], [0, 1]])), [1, 2]); // a pausa de 6 min separa
			eq(indices(fila([[0, 1], [4, 1], [4, 1]])), [0, 1, 2]); // a de 4 min, não
			eq(indices(fila([[0, 1], [5, 1]])), [0, 1]); // no limite: entra
			eq(indices(fila([[0, 1], [0, 20], [0, 1]])), [0, 1, 2]); // o render de 20 min no meio não separa
			eq(indices(fila([[0, 1], [1, 1], [6, 1], [1, 1]])), [2, 3]); // depois da pausa maior, nada mais entra
		});

		test('o lote: renders sobrepostos, fora da ordem da fila, na mesma hora e com o começo que não serve', function () {
			const M = 60000;
			const T = 1000 * M;
			const r = (comeco, fim, caminhos) => ({ status: 'DONE', arquivos: 1, comeco: comeco, fim: fim, caminhos: caminhos });
			const indices = (itens) => api.lote(itens).indices;

			// um render de 20 min com um curto dentro dele: a pausa conta do começo do longo
			eq(indices([r(T - 5 * M, T - 3 * M), r(T, T + 20 * M), r(T + 15 * M, T + 16 * M)]), [0, 1, 2]);
			// fora da ordem da fila, e dois na mesma hora
			eq(indices([r(T + 2 * M, T + 3 * M), r(T, T + M), r(T, T + M), r(T - 60 * M, T - 59 * M)]), [0, 1, 2]);
			// sem o começo, inválido ou depois do fim: vale o fim
			[null, undefined, NaN, '', 'x', 0, -1, T + 99 * M].forEach((ruim) => {
				eq(indices([r(0, T), r(ruim, T + 6 * M)]), [1]);
				eq(indices([r(0, T), r(ruim, T + 4 * M)]), [0, 1]);
			});
			// o relógio que voltou uma hora no meio: a ordem é a das horas, e a pausa separa
			eq(indices([r(T, T + M), r(T + M, T + 2 * M), r(T - 60 * M, T - 59 * M)]), [0, 1]);
			// o render substituído sai do lote, mas o tempo dele conta: a fila não parou
			eq(indices([r(T, T + M, ['a/']), r(T + M, T + 11 * M, ['b/']), r(T + 11 * M, T + 12 * M, ['b/'])]), [0, 2]);
		});

		test('o lote: o render que falhou, foi interrompido ou ficou sem arquivo é tempo de fila, não pausa; não entra nem conta no teto', function () {
			const M = 60000;
			const T = 1000 * M;
			const r = (status, comeco, fim, arquivos) => ({ status: status, arquivos: arquivos == null ? 1 : arquivos, comeco: comeco, fim: fim });
			const A = r('DONE', T, T + M);
			const B = r('DONE', T + 11 * M, T + 12 * M);
			const lote = (itens, teto) => api.lote(itens, 5, teto);

			// A pronta, E parada depois de 10 min, B pronta
			[r('ERR_STOPPED', T + M, T + 11 * M), r('USER_STOPPED', T + M, T + 11 * M), r('DONE', T + M, T + 11 * M, 0)].forEach((E) => {
				eq(lote([A, E, B]), { indices: [0, 2], feito: true, fora: 0 });
				eq(lote([A, E, B], 2), { indices: [0, 2], feito: true, fora: 0 });
				eq(lote([A, E, B], 1), { indices: [2], feito: true, fora: 1 });
			});
			// sem o começo ou a duração, ou sem ter rodado: não diz nada
			[r('ERR_STOPPED', null, T + 11 * M), r('ERR_STOPPED', NaN, T + 11 * M), r('ERR_STOPPED', T + M, null), r('ERR_STOPPED', T + 99 * M, T + 11 * M), r('QUEUED', T + M, T + 11 * M), r('DONE', null, T + 11 * M, 0)].forEach((E) => {
				eq(lote([A, E, B]), { indices: [2], feito: true, fora: 0 });
			});
			// o que falhou não emenda uma pausa de verdade, nem o que veio depois do último pronto
			eq(lote([A, r('ERR_STOPPED', T + 7 * M, T + 11 * M), B]).indices, [2]);
			eq(lote([A, B, r('ERR_STOPPED', T + 30 * M, T + 40 * M)]).indices, [1]);
			// só falhas: como sem nenhum pronto
			eq(lote([r('ERR_STOPPED', T, T + M)]), { indices: [0], feito: false, fora: 0 });
			eq(lote([r('DONE', T, T + M, 0)]), null);
		});

		test('sem hora: conta os prontos que ficaram de fora por isso (não os do lote, os apagados nem os substituídos)', function () {
			const r = (fim, caminhos, semHora, status) => ({ status: status || 'DONE', arquivos: 1, fim: fim, caminhos: caminhos, semHora: semHora });
			const itens = [r(10, ['a/']), r(null, ['b/'], true), r(null, ['c/'], false), r(null, ['a/'], true), r(null, ['d/'], true, 'QUEUED'), r(null, null, true), r(20, ['e/'])];

			eq(api.lote(itens).indices, [0, 6]);
			eq(api.semHora(itens, [0, 6]), 2);
			eq(api.semHora(itens, [0, 1, 6]), 1);
			eq(api.semHora([r(10, ['a/'])], [0]), 0);
		});

		test('o nome de um quadro da sequência, com os zeros do marcador', function () {
			const seq = api.sequencia('CHAMADA_[#####].png');

			eq([0, 119, 123456].map((n) => api.nomeDoQuadro(seq, n)), ['CHAMADA_00000.png', 'CHAMADA_00119.png', 'CHAMADA_123456.png']);
		});

		test('o lote de um item só (ou sem o fim de nenhum): como antes, o último render', function () {
			eq(api.lote([{ status: 'DONE', arquivos: 2, fim: 5 }, { status: 'QUEUED', arquivos: 1 }]), { indices: [0], feito: true, fora: 0 });
			eq(api.lote([{ status: 'DONE', arquivos: 1, fim: null }, { status: 'DONE', arquivos: 2 }]), { indices: [1], feito: true, fora: 0 });
			eq(api.lote([{ status: 'QUEUED', arquivos: 1 }]), { indices: [0], feito: false, fora: 0 });
			eq(api.lote([]), null);
		});

		test('o teto de arquivos (60): 30 comps com dois arquivos cada entram todas; a 31ª, a mais antiga, fica de fora', function () {
			const fila = (n) => Array.from({ length: n }, (x, i) => ({ status: 'DONE', arquivos: 2, fim: 1000 * i, caminhos: [i + 'final/', i + 'preview/'] }));

			eq(api.lote(fila(30)), { indices: fila(30).map((x, i) => i), feito: true, fora: 0 });
			eq(api.lote(fila(31)), { indices: fila(30).map((x, i) => i + 1), feito: true, fora: 1 });
			eq(api.TETO, 60);
		});

		test('o teto: entram os mais recentes, o mais recente sempre, e fora conta os que ficaram', function () {
			const itens = [];

			for (let i = 0; i < 8; i++) itens.push({ status: 'DONE', arquivos: 2, fim: 100 + i });
			eq(api.lote(itens, 5, 12), { indices: [2, 3, 4, 5, 6, 7], feito: true, fora: 2 });
			eq(api.lote([{ status: 'DONE', arquivos: 80, fim: 1 }]), { indices: [0], feito: true, fora: 0 });
			eq(api.lote([{ status: 'DONE', arquivos: 1, fim: 1 }, { status: 'DONE', arquivos: 1, fim: 1 }], 5, 1), { indices: [1], feito: true, fora: 1 });
		});

		test('o render substituído: o mesmo arquivo em dois itens da fila entra uma vez, o do render mais recente', function () {
			const M = 60000;
			const rdp = 'rede:edit_in_place/fim de ano/2026/retrospectiva 2026/rdp - imagem gerada por ia.mov/';

			// os 10 s e depois os 8 s, por cima do mesmo arquivo: o lote fica só com o segundo
			eq(api.lote([
				{ status: 'DONE', arquivos: 1, fim: 10 * M, caminhos: [rdp] },
				{ status: 'DONE', arquivos: 1, fim: 12 * M, caminhos: [rdp] }
			]), { indices: [1], feito: true, fora: 0 });

			// o repetido não come o teto: os 3 arquivos diferentes cabem no teto de 3
			eq(api.lote([
				{ status: 'DONE', arquivos: 1, fim: 1, caminhos: ['a/'] },
				{ status: 'DONE', arquivos: 1, fim: 2, caminhos: ['b/'] },
				{ status: 'DONE', arquivos: 1, fim: 3, caminhos: ['a/'] },
				{ status: 'DONE', arquivos: 1, fim: 4, caminhos: ['c/'] }
			], 5, 3), { indices: [1, 2, 3], feito: true, fora: 0 });

			// o item com um arquivo repetido e um novo fica no lote; os arquivos repetidos saem no unicos
			eq(api.lote([
				{ status: 'DONE', arquivos: 2, fim: 1, caminhos: ['final/', 'preview/'] },
				{ status: 'DONE', arquivos: 1, fim: 2, caminhos: ['final/'] }
			]), { indices: [0, 1], feito: true, fora: 0 });

			const linhas = api.unicos([
				{ nome: 'RDP - IMAGEM GERADA POR IA.mov', chave: rdp, fim: 10 * M, item: 1, segundos: 10 },
				{ nome: 'RDP - IMAGEM GERADA POR IA.mov', chave: rdp, fim: 12 * M, item: 2, segundos: 8 }
			]);

			eq(linhas.length, 1);
			eq(api.colunas(Object.assign({ fps: 30 }, linhas[0]), 'Mac').duracao, '00:00:08:00');

			// sem o fim (ou no empate): o mais embaixo na fila; sem a chave, o caminho; a ordem fica a de chegada
			eq(api.unicos([
				{ caminho: '/x.mov', item: 3, fim: null, segundos: 10 },
				{ caminho: '/y.mov', item: 4, fim: null },
				{ caminho: '/x.mov', item: 5, fim: null, segundos: 8 }
			]).map(function (a) { return a.item; }), [4, 5]);
			eq(api.unicos([]), []);
		});

		test('timecode: sem drop frame, os quadros pela taxa arredondada', function () {
			eq(api.timecode(900 / 29.97, 29.97), '00:00:30:00');
			eq(api.timecode(30, 29.97), '00:00:29:29');
			eq(api.timecode(15.5, 30), '00:00:15:15');
			eq(api.timecode(3725, 25), '01:02:05:00');
			eq(api.timecode(1 / 24, 23.976), '00:00:00:01');
		});

		test('os números com vírgula e sem os zeros do fim', function () {
			eq(api.numero(29.97, 3), '29,97');
			eq(api.numero(30, 3), '30');
			eq(api.numero(23.976, 3), '23,976');
		});

		test('tamanho: o Finder de 1000 em 1000, o Explorer de 1024 em 1024', function () {
			eq(api.tamanho(827400000, 'Mac'), '827,4 MB');
			eq(api.tamanho(18000000, 'Mac'), '18,0 MB');
			eq(api.tamanho(512, 'Mac'), '512 bytes');
			eq(api.tamanho(1500000000, 'Mac'), '1,5 GB');
			eq(api.tamanho(827400000, 'Win'), '789,1 MB');
			eq(api.tamanho(2048, 'Win'), '2 KB');
		});

		test('as colunas de uma linha', function () {
			eq(api.colunas(FINAL, 'Mac'), { nome: 'DOMINGAO COM HUCK CHAMADA 1.mov', tamanho: '827,4 MB', criado: '27/11/2026, 14:32', duracao: '00:00:30:00', resolucao: '1920 × 1080', fps: '29,97', tipo: 'MOV · ProRes 422 HQ' });
			eq(api.colunas({ nome: 'X.mp4' }, 'Mac'), { nome: 'X.mp4', tamanho: '', criado: '', duracao: '', resolucao: '', fps: '', tipo: 'MP4' });
		});

		test('o texto: um arquivo (nome, dados, Mac, Windows)', function () {
			eq(api.texto([FINAL], 'Mac'), [
				'DOMINGAO COM HUCK CHAMADA 1.mov',
				'827,4 MB · MOV · ProRes 422 HQ · 1920 × 1080 · 29,97 fps · 00:00:30:00 · criado em 27/11/2026, 14:32',
				'',
				'Mac:',
				MAC,
				'',
				'Windows:',
				WIN
			].join('\n'));
		});

		test('o texto: vários arquivos, um bloco por arquivo na ordem da lista, separados por uma linha em branco', function () {
			const t = api.texto([FINAL, PREVIEW], 'Mac');
			const blocos = t.split('\n\n');

			eq(t.indexOf('DOMINGAO COM HUCK CHAMADA 1.mov') === 0, true);
			eq(t.indexOf('\n\nDOMINGAO COM HUCK CHAMADA 1_preview.mp4\n18,6 MB · MP4 · H.264 preview · 1280 × 720') > 0, true);
			eq(blocos.length, 6);
		});

		test('no Windows, a barra de status e o texto continuam em MB', function () {
			eq(api.status([FINAL], 'Win'), '1 item    1 item selecionado · 789,1 MB');
			eq(api.texto([FINAL], 'Win').split('\n')[1].indexOf('789,1 MB · MOV') === 0, true);
		});

		test('o render num disco deste computador: o caminho do outro sistema (vazio) não entra no texto, nem o rótulo', function () {
			const local = Object.assign({}, FINAL, { mac: '/Users/designer/Desktop/A.mov', win: '' });
			const t = api.texto([local], 'Mac');

			eq(t.split('\n').slice(2), ['', 'Mac:', '/Users/designer/Desktop/A.mov']);
			eq(/Windows/.test(t), false);
			eq(/Mac:/.test(api.texto([Object.assign({}, FINAL, { mac: '', win: 'D:\\RENDER\\A.mov' })], 'Win')), false);
		});

		test('sequência de imagens: o marcador dos quadros no nome', function () {
			eq(api.sequencia('CHAMADA_[#####].png'), { prefixo: 'CHAMADA_', digitos: 5, sufixo: '.png' });
			eq(api.sequencia('CHAMADA [####].tif'), { prefixo: 'CHAMADA ', digitos: 4, sufixo: '.tif' });
			eq(api.sequencia('CHAMADA.mov'), null);
		});

		test('sequência de imagens: os quadros dela na pasta (com os dígitos, sem caixa), e não os outros arquivos', function () {
			const seq = api.sequencia('CHAMADA_[#####].png');

			eq(api.quadroDaSequencia(seq, 'CHAMADA_00000.png'), true);
			eq(api.quadroDaSequencia(seq, 'chamada_00012.PNG'), true);
			eq(api.quadroDaSequencia(seq, 'CHAMADA_123456.png'), true);
			eq(api.quadroDaSequencia(seq, 'CHAMADA_0001.png'), false);
			eq(api.quadroDaSequencia(seq, 'CHAMADA_0001a.png'), false);
			eq(api.quadroDaSequencia(seq, 'CHAMADA_00001.jpg'), false);
			eq(api.quadroDaSequencia(seq, 'OUTRA_00001.png'), false);
			eq(api.quadroDaSequencia(seq, 'CHAMADA_[#####].png'), false);
		});

		test('sequência de imagens: uma linha só, o tamanho somado e a data do primeiro quadro; nenhum quadro, não existe', function () {
			eq(api.juntarQuadros([{ nome: 'C_00002.png', bytes: 10, criado: 300 }, { nome: 'C_00000.png', bytes: 20, criado: 100 }, { nome: 'C_00001.png', bytes: 30, criado: 200 }]), { existe: true, bytes: 60, criado: 100, quadros: 3 });
			eq(api.juntarQuadros([]), { existe: false, bytes: 0, criado: null, quadros: 0 });
		});

		test('sequência de imagens no texto: o caminho com o marcador e o número de quadros', function () {
			const seq = Object.assign({}, FINAL, { nome: 'CHAMADA_[#####].png', mac: '/Volumes/VFX/X/CHAMADA_[#####].png', win: '\\\\srv\\VFX\\X\\CHAMADA_[#####].png', preset: 'PNG Sequence', bytes: 3000, quadros: 900 });
			const linhas = api.texto([seq], 'Mac').split('\n');

			eq(linhas[0], 'CHAMADA_[#####].png');
			eq(linhas[1].indexOf('3 KB · 900 quadros · PNG · PNG Sequence') === 0, true);
			eq(linhas[4], '/Volumes/VFX/X/CHAMADA_[#####].png');
		});

		test('medidas: sem Render Settings nem output module, as da comp', function () {
			eq(api.medidas({ largura: 1920, altura: 1080, fps: 29.97 }, null, null), { largura: 1920, altura: 1080, fps: 29.97 });
			eq(api.medidas({ largura: 1920, altura: 1080, fps: 29.97 }, { texto: { Resolution: 'Full' }, numero: {} }, { Crop: false, Resize: false }), { largura: 1920, altura: 1080, fps: 29.97 });
		});

		test('medidas: Resolution Half / Third / Quarter (ou o fator em número) dividem a comp, arredondando para cima', function () {
			const comp = { largura: 1920, altura: 1080, fps: 30 };

			eq(api.medidas(comp, { texto: { Resolution: 'Half' } }, null), { largura: 960, altura: 540, fps: 30 });
			eq(api.medidas(comp, { texto: { Resolution: 'Third' } }, null), { largura: 640, altura: 360, fps: 30 });
			eq(api.medidas({ largura: 1921, altura: 1081, fps: 30 }, { texto: { Resolution: 'Quarter' } }, null), { largura: 481, altura: 271, fps: 30 });
			eq(api.medidas(comp, { texto: { Resolution: 'Custom' }, numero: { Resolution: { x: 5, y: 5 } } }, null), { largura: 384, altura: 216, fps: 30 });
		});

		test('medidas: "Use this frame rate" troca o fps da comp; "Use comp\'s frame rate", não', function () {
			const comp = { largura: 1920, altura: 1080, fps: 29.97 };

			eq(api.medidas(comp, { texto: { 'Frame Rate': 'Use this frame rate', 'Use this frame rate': '25' } }, null).fps, 25);
			eq(api.medidas(comp, { texto: { 'Frame Rate': "Use comp's frame rate", 'Use this frame rate': '25' } }, null).fps, 29.97);
			eq(api.medidas(comp, { numero: { 'Frame Rate': 1, 'Use this frame rate': 24 } }, null).fps, 24);
		});

		test('medidas: o Crop do output module tira dos lados; o Resize decide o tamanho final', function () {
			const comp = { largura: 1920, altura: 1080, fps: 30 };

			eq(api.medidas(comp, null, { Crop: true, 'Crop Left': 10, 'Crop Right': 10, 'Crop Top': 20, 'Crop Bottom': 0 }), { largura: 1900, altura: 1060, fps: 30 });
			eq(api.medidas(comp, { texto: { Resolution: 'Half' } }, { Crop: 1, 'Crop Left': 60, 'Crop Right': 0, 'Crop Top': 0, 'Crop Bottom': 0, Resize: false }), { largura: 900, altura: 540, fps: 30 });
			eq(api.medidas(comp, null, { Crop: true, 'Crop Left': 10, Resize: true, 'Resize to': { x: 1280, y: 720 } }), { largura: 1280, altura: 720, fps: 30 });
			eq(api.medidas(comp, null, { Resize: false, 'Resize to': { x: 1280, y: 720 } }), { largura: 1920, altura: 1080, fps: 30 });
		});

		test('status do Explorer: os itens e a soma do tamanho', function () {
			eq(api.status([FINAL, PREVIEW], 'Mac'), '2 itens    2 itens selecionados · 846,0 MB');
			eq(api.status([FINAL], 'Mac'), '1 item    1 item selecionado · 827,4 MB');
		});

		test('caber: no meio (guarda a extensão) ou no fim, sem passar da largura', function () {
			eq(api.caber('CURTO.mov', 100, medir, 'meio'), 'CURTO.mov');

			const meio = api.caber('DOMINGAO COM HUCK CHAMADA 1_preview.mp4', 140, medir, 'meio');

			eq(medir(meio) <= 140, true);
			eq(/…/.test(meio) && /\.mp4$/.test(meio) && /^DOMIN/.test(meio), true);

			const fim = api.caber('MOV · ProRes 422 HQ', 70, medir, 'fim');

			eq(medir(fim) <= 70, true);
			eq(/…$/.test(fim), true);
		});

		test('pastas: do volume (ou do compartilhamento) até a pasta do arquivo', function () {
			eq(api.pastas(MAC), ['EDIT_IN_PLACE', 'PROMO', 'cdesign_output', 'PROGRAMAS', 'DOMINGAO COM HUCK', '2026']);
			eq(api.pastas(WIN), ['EDIT_IN_PLACE', 'PROMO', 'cdesign_output', 'PROGRAMAS', 'DOMINGAO COM HUCK', '2026']);
			eq(api.pastas('C:\\Users\\eu\\Desktop\\A.mov'), ['C:', 'Users', 'eu', 'Desktop']);
		});

		test('barra de caminho: cabendo, tudo; não cabendo, … só nas pastas do meio, da segunda para a penúltima', function () {
			const nomes = api.pastas(MAC);

			eq(api.barra(nomes, 2000, medir, 30).filter(function (x) {
				return x.reticencias;
			}).length, 0);

			const curta = api.barra(nomes, 500, medir, 30);

			eq(curta[0], { nome: 'EDIT_IN_PLACE', reticencias: false });
			eq(curta[curta.length - 1], { nome: '2026', reticencias: false });
			eq(curta[1].reticencias, true);
			eq(curta.reduce(function (s, x) {
				return s + 30 + medir(x.reticencias ? '…' : x.nome);
			}, 0) <= 500, true);
		});

		test('geometria do Mac: título 40 · cabeçalho 24 · linhas de 24 · barra 25, e a imagem termina na barra (os caminhos vão só no texto)', function () {
			const g = api.geometria('Mac', 2);

			eq(g.largura, 800);
			eq([g.titulo.y, g.titulo.h, g.cabecalho.y, g.cabecalho.h], [0, 40, 40, 24]);
			eq(g.linhas, [{ y: 68, h: 24 }, { y: 92, h: 24 }]);
			eq([g.barra.y, g.barra.h, g.altura], [120, 25, 145]);
			eq(g.titulos.criado, 'Criado em');
			eq([g.abas, g.caminhos], [undefined, undefined]);
		});

		test('geometria do Windows: abas 34 · endereço 40 · cabeçalho 24 · linhas · status 24, e a imagem termina no status', function () {
			const g = api.geometria('Win', 1);

			eq([g.abas.h, g.endereco.y, g.endereco.h, g.cabecalho.y], [34, 34, 40, 74]);
			eq(g.linhas, [{ y: 102, h: 24 }]);
			eq([g.status.y, g.status.h, g.altura], [130, 24, 154]);
			eq(g.titulos.criado, 'Data de criação');
			eq([g.barra, g.caminhos], [undefined, undefined]);
		});

		test('as colunas cabem na largura, uma depois da outra', function () {
			const g = api.geometria('Mac', 1);

			g.colunas.forEach(function (c, i) {
				if (i) eq(c.x, g.colunas[i - 1].x + g.colunas[i - 1].w);
			});
			eq(g.colunas[g.colunas.length - 1].x + g.colunas[g.colunas.length - 1].w <= g.largura - 12, true);
		});

		test('a imagem com 800 de largura, sem o tamanho, o tipo, a resolução e o fps (só no texto): o nome com o resto, nos dois sistemas', function () {
			['Mac', 'Win'].forEach(function (s) {
				const g = api.geometria(s, 1);
				const ultima = g.colunas[g.colunas.length - 1];

				eq(g.largura, 800);
				eq(g.colunas.map(function (c) {
					return c.chave;
				}), ['nome', 'criado', 'duracao']);
				eq(g.colunas[0].w, 544);
				eq(ultima.x + ultima.w, 800 - 12);
				eq([g.titulos.tamanho, g.titulos.tipo, g.titulos.resolucao, g.titulos.fps], [undefined, undefined, undefined, undefined]);
			});
			eq(api.texto([FINAL], 'Win').split('\n')[1], '789,1 MB · MOV · ProRes 422 HQ · 1920 × 1080 · 29,97 fps · 00:00:30:00 · criado em 27/11/2026, 14:32');
		});
	},
	es3: function (g) {
		eq(JSON.stringify(g.escolher([{ status: 'DONE', arquivos: 1 }, { status: 'QUEUED', arquivos: 1 }])), '{"indice":0,"feito":true}');
		eq(JSON.stringify(g.lote([{ status: 'DONE', arquivos: 1, fim: 0 }, { status: 'DONE', arquivos: 1, fim: 400000 }])), '{"indices":[1],"feito":true,"fora":0}');
		eq(JSON.stringify(g.lote([{ status: 'DONE', arquivos: 1, fim: 100000 }, { status: 'DONE', arquivos: 1, fim: 400000 }])), '{"indices":[0,1],"feito":true,"fora":0}');
		eq(g.timecode(900 / 29.97, 29.97), '00:00:30:00');
		eq(g.tamanho(827400000, 'Mac'), '827,4 MB');
		eq(g.geometria('Win', 1).colunas.length, 3);
		eq(g.geometria('Mac', 1).largura, 800);
		eq(JSON.stringify(g.medidas({ largura: 1920, altura: 1080, fps: 30 }, { texto: { Resolution: 'Half' } }, null)), '{"largura":960,"altura":540,"fps":30}');
		eq(g.quadroDaSequencia(g.sequencia('C_[###].png'), 'C_001.png'), true);
		eq(g.texto([{ nome: 'A.mov', mac: '/Users/a/A.mov', win: '' }], 'Mac').indexOf('Windows'), -1);
		eq(g.barra(['A', 'B', 'C'], 1000, function (t) {
			return t.length;
		}, 10).length, 3);
		eq(g.geometria('Win', 2).altura, 34 + 40 + 24 + 56 + 24);
	}
});

// ---- as fontes que faltam, achadas na pasta de arquivos do projeto (O TIPÓGRAFO: 02ARQUIVOS/FONT/FONTS) ----

// as subpastas de cada pasta, como o Node ou o host listariam
function lister(tree) {
	return function (p) {
		return tree[p] || null;
	};
}

REGRAS.push({
	arquivo: 'fontes-do-projeto.js',
	global: 'PAD_FONTES_DO_PROJETO',
	titulo: 'as fontes que faltam, achadas na pasta de arquivos do projeto (O TIPÓGRAFO)',
	antes: ['texto.js'],
	casos: function (api) {
		const ATR = '/Volumes/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais/PABLO E LUISA\u0303O';
		const ROOTS = [ATR, '/Volumes/VFX/imagem/drive_l/Fileserver_1/SERIES nacionais', '/Volumes/VFX/imagem/drive_l/Fileserver_1'];

		test('o caso do relato: 02_ARQUIVOS/FONTS da estrutura é 02ARQUIVOS/FONT na atração', function () {
			const tree = {};

			tree[ATR] = ['01PROJETOS', '02ARQUIVOS', '03SAIDA'];
			tree[ATR + '/02ARQUIVOS'] = ['FONT', 'IMAGENS'];
			eq(api.ondeProcurar(ROOTS, '02_ARQUIVOS/FONTS', lister(tree)), { fontes: ATR + '/02ARQUIVOS/FONT', arquivos: ATR + '/02ARQUIVOS' });
		});

		test('com o nome da estrutura, ele; 02 ARQUIVOS (com espaço) também vale', function () {
			const tree = {};

			tree[ATR] = ['02 ARQUIVOS', '02_ARQUIVOS'];
			tree[ATR + '/02_ARQUIVOS'] = ['FONTS'];
			eq(api.ondeProcurar(ROOTS, '02_ARQUIVOS/FONTS', lister(tree)).fontes, ATR + '/02_ARQUIVOS/FONTS');
			tree[ATR] = ['02 ARQUIVOS'];
			tree[ATR + '/02 ARQUIVOS'] = ['FONTS'];
			eq(api.ondeProcurar(ROOTS, '02_ARQUIVOS/FONTS', lister(tree)).fontes, ATR + '/02 ARQUIVOS/FONTS');
		});

		test('sem a pasta de fontes: a de arquivos existe (procura nela) e a de fontes fica com o nome da estrutura', function () {
			const tree = {};

			tree[ATR] = ['02ARQUIVOS'];
			tree[ATR + '/02ARQUIVOS'] = ['IMAGENS'];
			eq(api.ondeProcurar(ROOTS, '02_ARQUIVOS/FONTS', lister(tree)), { fontes: ATR + '/02ARQUIVOS/FONTS', arquivos: ATR + '/02ARQUIVOS' });
		});

		test('o .aep fora da pasta de projetos (01PROJETOS/2026): a pasta de arquivos fica numa raiz de cima', function () {
			const tree = {};
			const deep = ATR + '/01PROJETOS/2026';

			tree[deep] = [];
			tree[ATR + '/01PROJETOS'] = ['2026'];
			tree[ATR] = ['01PROJETOS', '02ARQUIVOS'];
			tree[ATR + '/02ARQUIVOS'] = ['FONTS'];
			eq(api.ondeProcurar([deep, ATR + '/01PROJETOS', ATR], '02_ARQUIVOS/FONTS', lister(tree)), { fontes: ATR + '/02ARQUIVOS/FONTS', arquivos: ATR + '/02ARQUIVOS' });
		});

		test('nada em lugar nenhum: o caminho da estrutura na primeira raiz, sem pasta de arquivos', function () {
			eq(api.ondeProcurar(ROOTS, '02_ARQUIVOS/FONTS', lister({})), { fontes: ATR + '/02_ARQUIVOS/FONTS', arquivos: '' });
			eq(api.ondeProcurar([], '02_ARQUIVOS/FONTS', lister({})), { fontes: '', arquivos: '' });
			eq(api.ondeProcurar(ROOTS, '', lister({})), { fontes: '', arquivos: '' });
		});

		test('a pasta de fontes na raiz (FONTS): procura-se nela mesma', function () {
			const tree = {};

			tree[ATR] = ['Fontes do Projeto', 'FONT'];
			eq(api.ondeProcurar(ROOTS, 'FONTS', lister(tree)), { fontes: ATR + '/FONT', arquivos: ATR + '/FONT' });
		});

		test('acharPasta: o nome igual, a mesma chave e, de longe, a primeira em ordem alfabética', function () {
			eq(api.acharPasta('/x', '02_ARQUIVOS', lister({ '/x': ['05 ARQUIVO', '03 ARQUIVOS'] })), '03 ARQUIVOS');
			eq(api.acharPasta('/x', 'ÁUDIOS', lister({ '/x': ['AUDIOS'] })), 'AUDIOS');
			eq(api.acharPasta('/x', 'FONTS', lister({ '/x': ['IMAGENS'] })), '');
			eq(api.acharPasta('/x', 'FONTS', lister({})), '');
		});

		test('chaveDaFonte e chaveDoArquivo: o nome PostScript e o nome do arquivo casam', function () {
			eq(api.chaveDaFonte('SupraW03-BoldRoundedItalic'), 'supraw03boldroundeditalic');
			eq(api.chaveDoArquivo('Supra W03 BoldRoundedItalic.ttf'), api.chaveDaFonte('SupraW03-BoldRoundedItalic'));
			eq(api.chaveDoArquivo('/a/b/Supra_W03-BlackRoundedItalic.OTF'), api.chaveDaFonte('SupraW03-BlackRoundedItalic'));
			assert.notStrictEqual(api.chaveDoArquivo('Supra W03 BoldRoundedItalic.ttf'), api.chaveDaFonte('SupraW03-BlackRoundedItalic'));
		});

		test('ehArquivoDeFonte: .otf .ttf .ttc .otc .dfont, e não o ._ do macOS na rede', function () {
			eq(['a.otf', 'b.TTF', 'c.ttc', 'd.otc', 'e.dfont', '._a.ttf', 'f.png', 'g.ttf.part', 'ttf'].map(api.ehArquivoDeFonte), [true, true, true, true, true, false, false, false, false]);
		});
	},
	es3: function (api) {
		var tree = {};

		tree['/A'] = ['02ARQUIVOS'];
		tree['/A/02ARQUIVOS'] = ['FONT'];
		eq(api.ondeProcurar(['/A'], '02_ARQUIVOS/FONTS', lister(tree)).fontes, '/A/02ARQUIVOS/FONT');
		eq(api.chaveDoArquivo('Supra W03 BoldRoundedItalic.ttf'), 'supraw03boldroundeditalic');
	}
});

// ---------------------------------------------------------------------------------------------------------------
// a linha de comando do curl (regras/curl.js): o corpo num arquivo, os tempos, as aspas de cada sistema
// ---------------------------------------------------------------------------------------------------------------

REGRAS.push({
	arquivo: 'curl.js',
	global: 'PAD_CURL',
	titulo: 'a linha de comando do curl (o plano B do host)',
	casos: function (api) {
		const URL = 'https://n8n.exemplo.com/webhook/log';
		// o que já quebrou a linha do registro de uso no Windows: %, &, aspas, acentos e a barra invertida no fim
		const DIFICIL = 'ação 100% "certa" & C:\\pasta\\';

		test('o POST: o corpo num arquivo (--data-binary @), -s, os dois tempos e o TLS da empresa, nos dois sistemas', function () {
			eq(api.command({ os: 'Mac', url: URL, bodyFile: '/tmp/corpo.json', connectTimeout: 3, maxTime: 5, companyTls: true }),
				"curl -s -k --tlsv1.2 --connect-timeout 3 --max-time 5 -X POST -H \"Content-Type: application/json\" --data-binary @'/tmp/corpo.json' '" + URL + "'");
			eq(api.command({ os: 'Win', url: URL, bodyFile: 'C:\\temp\\corpo.json', connectTimeout: 3, maxTime: 5, companyTls: true }),
				'cmd.exe /c curl.exe -s -k --tlsv1.2 --connect-timeout 3 --max-time 5 -X POST -H "Content-Type: application/json" --data-binary @"C:\\temp\\corpo.json" "' + URL + '"');
		});

		test('sem tempo dado: 5 s para conectar e 10 s no total (nunca sem --max-time)', function () {
			const cmd = api.command({ os: 'Win', url: URL, bodyFile: 'C:\\c.json' });

			assert.ok(/--connect-timeout 5 --max-time 10 /.test(cmd), cmd);
		});

		test('o -k mora num lugar só: sem companyTls, sem -k', function () {
			eq(api.COMPANY_TLS, '-k --tlsv1.2');
			assert.ok(api.command({ os: 'Mac', url: URL }).indexOf('-k') < 0);
		});

		test('no Mac, aspas simples: a aspa simples de dentro vira \'\\\'\', o resto (%, &, ", acento, \\) passa inteiro', function () {
			const cmd = api.command({ os: 'Mac', url: URL, outputFile: "/Users/x/d'água/" + DIFICIL });

			assert.ok(cmd.indexOf("-o '/Users/x/d'\\''água/" + DIFICIL + "' ") > 0, cmd);
		});

		test('no Windows, aspas duplas: a aspa de dentro sai e a barra invertida no fim dobra (não escapa a aspa que fecha)', function () {
			const cmd = api.command({ os: 'Win', url: URL, outputFile: 'C:\\saída\\' + DIFICIL });

			assert.ok(cmd.indexOf('-o "C:\\saída\\ação 100% certa & C:\\pasta\\\\" ') > 0, cmd);
			eq(api.command({ os: 'Win', url: URL, bodyFile: 'C:\\a"b.json' }).indexOf('@"C:\\ab.json"') > 0, true);
		});

		test('o download do índice: -L --compressed e -o, sem POST', function () {
			eq(api.command({ os: 'Mac', url: URL, outputFile: '/tmp/i.part', connectTimeout: 5, maxTime: 25, followRedirects: true }),
				"curl -s -L --compressed --connect-timeout 5 --max-time 25 -o '/tmp/i.part' '" + URL + "'");
		});

		test('com status: o -w do código HTTP; a resposta separa o texto do código da última linha', function () {
			assert.ok(api.command({ os: 'Win', url: URL, bodyFile: 'c', withStatus: true }).indexOf(' -w "\\n%{http_code}" "') > 0);
			eq(api.parseResponse('{"ok":true}\n200\n'), { status: 200, text: '{"ok":true}' });
			eq(api.parseResponse('linha 1\r\nlinha 2\r\n404'), { status: 404, text: 'linha 1\nlinha 2' });
			eq(api.parseResponse(''), { status: 0, text: '' });
			eq(api.parseResponse(null), { status: 0, text: '' });
		});
	},
	es3: function (api) {
		eq(api.command({ os: 'Mac', url: 'https://a/b', bodyFile: "/tmp/it's.json", connectTimeout: 3, maxTime: 8 }),
			"curl -s --connect-timeout 3 --max-time 8 -X POST -H \"Content-Type: application/json\" --data-binary @'/tmp/it'\\''s.json' 'https://a/b'");
		eq(api.parseResponse('x\n201').status, 201);
	}
});

// o texto (regras/texto.js): as três cópias de antes, tal e qual, para provar que cada uso dá o mesmo resultado
const TEXTO_ANTES = {
	// regras/regra-do-renomear.js (specials)
	specials: function (text) {
		const t = String(text).replace(/À|Á|Â|Ã|Ä/g, 'A').replace(/à|á|â|ã|ä/g, 'a').replace(/È|É|Ê|Ë/g, 'E').replace(/è|é|ê|ë/g, 'e')
			.replace(/Ì|Í|Î|Ï/g, 'I').replace(/ì|í|î|ï/g, 'i').replace(/Ò|Ó|Ô|Õ|Ö/g, 'O').replace(/ò|ó|ô|õ|ö/g, 'o')
			.replace(/Ù|Ú|Û|Ü/g, 'U').replace(/ù|ú|û|ü/g, 'u').replace(/Ç/g, 'C').replace(/ç/g, 'c')
			.replace(/[^\w\s-]/g, ' ').replace(/[\s_]+/g, ' ').replace(/^\W+|\W+$/, '');

		return t.replace(/^\s+|\s+$/g, '');
	},
	// regras/configuracao.js (semEspeciais: o î e o ï viravam I maiúsculo; quem chama põe em maiúsculas antes ou depois)
	semEspeciais: function (value) {
		return String(value).replace(/[\u00C0-\u00C4]/g, 'A').replace(/[\u00E0-\u00E4]/g, 'a').replace(/[\u00C8-\u00CB]/g, 'E')
			.replace(/[\u00E8-\u00EB]/g, 'e').replace(/[\u00CC-\u00CF\u00EE\u00EF]/g, 'I').replace(/[\u00EC-\u00EF]/g, 'i')
			.replace(/[\u00D2-\u00D6]/g, 'O').replace(/[\u00F2-\u00F6]/g, 'o').replace(/[\u00D9-\u00DC]/g, 'U')
			.replace(/[\u00F9-\u00FC]/g, 'u').replace(/\u00C7/g, 'C').replace(/\u00E7/g, 'c').replace(/[^\w\s-]/g, ' ')
			.replace(/[\s_]+/g, ' ').replace(/^\W+|\W+$/, '').replace(/^\s+|\s+$/g, '');
	},
	// regras/fontes-do-projeto.js (semAcento)
	semAcento: function (texto) {
		const ACENTOS = [
			[/[\u00C0-\u00C5]/g, 'A'], [/[\u00E0-\u00E5]/g, 'a'], [/[\u00C8-\u00CB]/g, 'E'], [/[\u00E8-\u00EB]/g, 'e'],
			[/[\u00CC-\u00CF]/g, 'I'], [/[\u00EC-\u00EF]/g, 'i'], [/[\u00D2-\u00D6]/g, 'O'], [/[\u00F2-\u00F6]/g, 'o'],
			[/[\u00D9-\u00DC]/g, 'U'], [/[\u00F9-\u00FC]/g, 'u'], [/\u00C7/g, 'C'], [/\u00E7/g, 'c'], [/\u00D1/g, 'N'], [/\u00F1/g, 'n'],
			[/[\u0300-\u036F]/g, '']
		];
		let s = String(texto == null ? '' : texto);

		ACENTOS.forEach(function (a) {
			s = s.replace(a[0], a[1]);
		});

		return s;
	}
};

// os textos que as três recebem: o Latin-1 e o Latin Extended-A inteiros, os símbolos, as pontas e o NFD
const NOMES_DO_TEXTO = (function () {
	let todos = '';

	for (let c = 0xc0; c <= 0x17f; c++) todos += String.fromCharCode(c);

	return [todos, todos.toUpperCase(), todos.toLowerCase(), 'Café_+ Já!', '  _a_ ', '!x!', 'Ação Ñ Å', 'a\u0301b', 'são joão / 2026', '', 'RODAPÉ_JOÃO silva', 'SupraW03-BoldRoundedItalic'];
})();

REGRAS.push({
	arquivo: 'texto.js',
	global: 'PAD_TEXTO',
	titulo: 'o texto: as pontas, os acentos e os símbolos (as três cópias de antes numa regra só)',
	casos: function (api) {
		test('semEspeciais dá o mesmo que o specials da regra do renomear', function () {
			NOMES_DO_TEXTO.forEach(function (n) {
				eq(api.semEspeciais(n), TEXTO_ANTES.specials(n), n);
			});
		});

		test('semEspeciais dá o mesmo que o da configuração, em cada uso (em maiúsculas antes, ou depois)', function () {
			NOMES_DO_TEXTO.forEach(function (n) {
				eq(api.semEspeciais(n.toUpperCase()), TEXTO_ANTES.semEspeciais(n.toUpperCase()), n);
				eq(api.semEspeciais(n).toUpperCase(), TEXTO_ANTES.semEspeciais(n).toUpperCase(), n);
			});
		});

		test('semAcento dá o mesmo que o das fontes do projeto', function () {
			NOMES_DO_TEXTO.concat([null, undefined]).forEach(function (n) {
				eq(api.semAcento(n), TEXTO_ANTES.semAcento(n), String(n));
			});
		});

		test('trim: as pontas, e null ou undefined viram vazio', function () {
			eq(api.trim('  a b \n'), 'a b');
			eq(api.trim(null), '');
			eq(api.trim(undefined), '');
			eq(api.trim(12), '12');
		});

		test('a regra que usa o texto não carrega sem ele (o #PAD_099 ao carregar, não na hora do uso)', function () {
			const ctx = vm.createContext({});

			assert.throws(function () {
				vm.runInContext(fs.readFileSync(path.join(DIR, 'configuracao.js'), 'utf8'), ctx);
			}, /#PAD_099/);
		});
	},
	es3: function (g) {
		eq(g.semEspeciais('São João!'), 'Sao Joao');
		eq(g.trim('  x '), 'x');
	}
});

// os tokens do caminho e o nome do .aep: O PROJETISTA, a prévia da configuração e as pastas de output do template
REGRAS.push({
	arquivo: 'tokens-do-caminho.js',
	global: 'PAD_TOKENS_DO_CAMINHO',
	titulo: 'os tokens do caminho e o nome do .aep',
	antes: ['texto.js'],
	casos: function (api) {
		const NOV = new Date(2026, 10, 12); // novembro
		const DEZ = new Date(2026, 11, 3);

		test('valores de data: o mês, o próximo mês e o ano dele (em dezembro, o ano que vem)', function () {
			eq(api.valores(NOV), { ano: '2026', mes: '11', mes_extenso: 'NOVEMBRO', proximo_mes: 'DEZEMBRO', proximo_mes_num: '12', ano_proximo_mes: '2026' });
			eq(api.valores(DEZ).proximo_mes, 'JANEIRO');
			eq(api.valores(DEZ).proximo_mes_num, '01');
			eq(api.valores(DEZ).ano_proximo_mes, '2027');
		});

		test('o ano escolhido n\'O PROJETISTA vale para o {ano} e o {ano_proximo_mes}', function () {
			const v = api.valores(DEZ, { ano: 2028 });

			eq([v.ano, v.ano_proximo_mes, v.mes], ['2028', '2028', '12']);
		});

		test('o mês do card vale mais que a data (JANEIRO NA GLOBO)', function () {
			const v = api.valores(NOV, { mes: { index: 0, year: 2027 } });

			eq([v.ano, v.ano_proximo_mes, v.mes, v.proximo_mes_num, v.mes_extenso, v.proximo_mes], ['2027', '2027', '01', '01', 'JANEIRO', 'JANEIRO']);
		});

		test('os outros tokens só quando vêm, como vieram; os nomes antigos valem o mesmo', function () {
			const v = api.valores(NOV, { atracao: 'MAIS VOCE', tipo: 'PROGRAMAS', letra: 'M', designer: 'JMB', ano_producao: '', o_que_e: 'SERVICO' });

			eq([v.atracao, v.tipo, v.letra, v.designer, v.ano_producao, v.o_que_e, v.categoria, v.usuario], ['MAIS VOCE', 'PROGRAMAS', 'M', 'JMB', '', 'SERVICO', 'PROGRAMAS', 'JMB']);
			eq(api.valores(NOV, { atracao: null }).hasOwnProperty('atracao'), false);
			eq(api.valores(NOV).hasOwnProperty('categoria'), false);
		});

		test('preencher: troca os tokens; o desconhecido e o sem valor ficam como estão', function () {
			const v = api.valores(NOV, { atracao: 'BBB' });

			eq(api.preencher('/x/{atracao}/BBB {ano}/{mes}_{mes_extenso}/{tipo}/{nada}', v), '/x/BBB/BBB 2026/11_NOVEMBRO/{tipo}/{nada}');
			eq(api.preencher('{constructor}', v), '{constructor}');
			eq(api.preencher(null, v), '');
		});

		test('preencher: o ano de produção vazio sai com os parênteses (ou colchetes) e o espaço antes', function () {
			eq(api.preencher('{atracao} ({ano_producao}) {o_que_e}', api.valores(NOV, { atracao: 'FILME', ano_producao: '', o_que_e: 'X' })), 'FILME X');
			eq(api.preencher('{atracao} [ {ano_producao} ]', api.valores(NOV, { atracao: 'FILME', ano_producao: '' })), 'FILME');
			eq(api.preencher('{atracao} {ano_producao}', api.valores(NOV, { atracao: 'FILME', ano_producao: '' })), 'FILME');
			eq(api.preencher('{atracao} ({ano_producao})', api.valores(NOV, { atracao: 'FILME', ano_producao: '2022' })), 'FILME (2022)');
			eq(api.preencher('{atracao} ({ano_producao})', api.valores(NOV, { atracao: 'FILME' })), 'FILME ({ano_producao})'); // o host não troca
		});

		test('o token do caminho: os da lista, os antigos e os do output do template', function () {
			eq(api.TOKENS.length, 12);
			eq(api.ANTIGOS, { categoria: 'tipo', usuario: 'designer' });
			eq(api.DO_OUTPUT, ['ano', 'mes', 'mes_extenso', 'proximo_mes', 'proximo_mes_num', 'ano_proximo_mes', 'atracao']);
			eq(api.MESES[2], 'MARCO');
		});

		test('nomeDoAep: sem acento e sem símbolos, em maiúsculas (o Ñ e o acento separado do Mac também)', function () {
			eq(api.nomeDoAep('Não! Não olhe!'), 'NAO NAO OLHE');
			eq(api.nomeDoAep('S.Tarde 3/11'), 'S TARDE 3 11');
			eq(api.nomeDoAep('Edição_Especial  — Ação'), 'EDICAO ESPECIAL ACAO');
			eq(api.nomeDoAep('España Åçaí îï ÿ'), 'ESPANA ACAI II Y');
			eq(api.nomeDoAep('JOA\u0303O'), 'JOAO');
			eq(api.nomeDoAep(null), '');
		});

		test('nomeDoAepComAno: o ano de produção fica entre parênteses', function () {
			eq(api.nomeDoAepComAno('Não, não olhe (2022) chamada'), 'NAO NAO OLHE (2022) CHAMADA');
			eq(api.nomeDoAepComAno('A (2020) B (2021)'), 'A (2020) B (2021)');
			eq(api.nomeDoAepComAno('A (20) B'), 'A 20 B');
		});

		test('nomeDoProjeto: o quadro, o nome do tipo ({o_que_e}) ou a atração, + o que é', function () {
			eq(api.nomeDoProjeto({ atracao: 'Dança dos Famosos', quadro: 'DANÇA DOS FAMOSOS/Final', what: 'chamada' }), 'FINAL CHAMADA');
			eq(api.nomeDoProjeto({ atracao: 'Mood Mensal', fileName: '{proximo_mes} NA GLOBO {o_que_e}', what: 'tarja' }), 'PROXIMO MES NA GLOBO TARJA');
			eq(api.nomeDoProjeto({ atracao: 'Mood Mensal', fileName: 'JANEIRO NA GLOBO', what: 'tarja' }), 'JANEIRO NA GLOBO TARJA');
			eq(api.nomeDoProjeto({ atracao: 'X', quadro: 'X/Y', fileName: 'Z {o_que_e}', what: 'w' }), 'Y W'); // o quadro vale mais que o nome do tipo
			eq(api.nomeDoProjeto({ atracao: 'Não Olhe (2022)', what: 'chamada' }), 'NAO OLHE (2022) CHAMADA');
			eq(api.nomeDoProjeto({ atracao: 'Mais Você', what: '' }), 'MAIS VOCE');
			eq(api.nomeDoProjeto({}), '');
		});

		test('letra: a primeira do título sem o artigo; # para números', function () {
			eq(api.letra('O Poderoso Chefão'), 'P');
			eq(api.letra('The Batman'), 'B');
			eq(api.letra('Os'), 'O');
			eq(api.letra('2 Filhos'), '#');
			eq(api.letra(''), '#');
		});
	},
	es3: function (api) {
		eq(api.preencher('{atracao} {mes_extenso}', api.valores(new Date(2026, 2, 1), { atracao: api.nomeDoAep('Ação') })), 'ACAO MARCO');
		eq(api.letra('Um Lugar'), 'L');
		eq(api.nomeDoAepComAno('X (2022)'), 'X (2022)');
		eq(api.nomeDoProjeto({ atracao: 'Ação', quadro: '', what: 'x' }), 'ACAO X');
	}
});

REGRAS.push({
	arquivo: 'busca-da-atracao.js',
	global: 'PAD_BUSCA_DA_ATRACAO',
	titulo: 'a busca da atração pela claquete',
	antes: ['texto.js', 'tokens-do-caminho.js'],
	casos: function (api) {
		function pts(nome, claquete) {
			return api.pontos(api.chave(nome), global.PAD_TOKENS_DO_CAMINHO.nomeDoAep(claquete).split(' ').filter(Boolean));
		}

		test('chave: as palavras juntas e onde cada uma começa', function () {
			eq(api.chave('Mais Você'), { f: 'MAISVOCE', s: '10001000' });
			eq(api.chave('G. Repórter'), { f: 'GREPORTER', s: '110000000' });
			eq(api.chave(''), { f: '', s: '' });
		});

		// a captura do After: "Domingão" n'O PROJETISTA. com acento e sem, e o acento decomposto (o nome que vem do disco do Mac)
		test('pontos: "Domingão", "domingao" e o ã decomposto acham DOMINGÃO COM HUCK pelo começo', function () {
			['Domingão', 'domingao', 'DOMINGAO', 'Domingão'.normalize('NFD')].forEach(function (claq) {
				eq(pts('Domingão com Huck', claq), 8, claq);
				eq(pts('Domingão com Huck'.normalize('NFD'), claq), 8, claq + ' (o nome decomposto)');
			});
			eq(pts('Domingão com Huck', 'domingao com huck'), 1015);
		});

		test('pontos: o nome inteiro abrindo a claquete vale 1000 + o tamanho', function () {
			eq(pts('Mais Você', 'mais voce 30 10'), 1008);
			eq(pts('Mais Você', 'maisvoce'), 0); // tudo junto não marca onde começa cada palavra
		});

		test('pontos: o começo do nome, palavra a palavra (a última pela metade, ou antes de um número)', function () {
			eq(pts('Lá na Minha Terra', 'la na minha'), 9);
			eq(pts('G Repórter', 'GREP 6 11'), 4);
			eq(pts('A Nobreza do Amor', 'a nobre dama'), 0);
			eq(pts('Mais Você', 'ma'), 0); // menos de 3 letras
		});

		test('pontosNoMeio: a partir de uma palavra do meio, entre 1 e 2', function () {
			const words = ['BRASILEIRO'];

			eq(api.pontosNoMeio(api.chave('Campeonato Brasileiro Masculino'), words), 1.1);
			eq(api.pontosNoMeio(api.chave('Mais Você'), ['MAIS']), 4);
			eq(api.pontosNoMeio(api.chave('Mais Você'), ['XY']), 0);
		});

		test('chavesDaPasta: a pasta da atração, sem a de projetos e as de ano', function () {
			eq(api.chavesDaPasta('/Volumes/VFX/PROGRAMAS/BBB/BBB 2026/01 PROJETOS'), [api.chave('BBB 2026')]);
			eq(api.chavesDaPasta('//srv/VFX/NOVELAS/QUEM AMA CUIDA/01PROJETOS'), [api.chave('QUEM AMA CUIDA')]);
			eq(api.chavesDaPasta('/Volumes/VFX/PROGRAMAS/2026'), []);
			eq(api.chavesDaPasta(''), []);
		});

		test('pelaClaquete: o maior nome que abre a claquete, tudo junto', function () {
			eq(api.pelaClaquete('mais voce 30 10', ['MAIS VOCE', 'Mais']), 8);
			eq(api.pelaClaquete('S.Tarde hoje', ['S TARDE', 'STARDE']), 6);
			eq(api.pelaClaquete('domingão', ['DOMINGAO COM HUCK']), 0);
			eq(api.pelaClaquete('constructor', ['constructor']), 11);
			eq(api.pelaClaquete('', ['X']), 0);
		});

		// a tabela do Enter (docs/projetista-fluxo.md): [o caso, o digitado, as achadas, as da lista, o tipo no começo, o passo, i]
		test('enter: o que o Enter faz com o digitado e a lista da busca', function () {
			[
				['com parecida na lista: marca a primeira', 'domingao', ['Domingão com Huck'], ['Domingão com Huck'], false, 'marca', 0],
				['o acento e a caixa não fazem parecida', 'domingão com huck', ['DOMINGAO COM HUCK'], ['DOMINGAO COM HUCK'], false, 'entra', 0],
				['nome igual depois de outra: entra na igual', 'bbb', ['BBB 26', 'BBB'], ['BBB 26', 'BBB'], false, 'entra', 1],
				['duas de nome igual: marca, nunca entra sozinho', 'bbb', ['BBB', 'BBB'], ['BBB', 'BBB'], false, 'marca', 0],
				['o filme de nome igual (fora de ATRAÇÕES): entra', 'encanto', ['ENCANTO', 'ENCANTO DE NATAL'], ['ENCANTO DE NATAL'], false, 'entra', 0],
				['só um filme parecido: os tipos', 'encan', ['ENCANTO'], [], false, 'tipos', -1],
				['nada achado: os tipos', 'festa da lua', [], [], false, 'tipos', -1],
				['o tipo no começo: direto no tipo, mesmo com parecida', 'vt reunião', ['VT REUNIÃO GERAL'], ['VT REUNIÃO GERAL'], true, 'tipo', -1],
				['nome igual vale mais que o tipo no começo', 'vt reunião', ['VT REUNIAO'], ['VT REUNIAO'], true, 'entra', 0],
				['só símbolos: nunca igual a um nome vazio', '!!!', ['???'], [], false, 'tipos', -1]
			].forEach(function (c) {
				eq(api.enter({ digitado: c[1], achadas: c[2], atracoes: c[3], tipoNoComeco: c[4] }), { passo: c[5], i: c[6] }, c[0]);
			});
			eq(api.enter({ digitado: 'x' }), { passo: 'tipos', i: -1 });
		});

		test('parecida: a que já existe e fica no aviso da atração nova', function () {
			eq(api.parecida('DOMINGAO', [{ name: 'DOMINGÃO COM HUCK' }, { name: 'DOMINGO NA TV' }]), 0);
			eq(api.parecida('BBB', [{ name: 'BBB' }]), 0); // a de mesmo nome em outro tipo também avisa
			eq(api.parecida('BBB', [{ name: 'BBB', noBase: true }]), -1); // a do índice sem tipo: escolher o tipo é entrar nela
			eq(api.parecida('BBB', [{ name: 'BBB', noBase: true }, { name: 'BBB 26' }]), 1);
			eq(api.parecida('BBB', []), -1);
			eq(api.parecida('BBB'), -1);
		});
	},
	es3: function (api) {
		eq(api.pelaClaquete('Mais Você hoje', ['mais voce']), 8);
		eq(JSON.stringify(api.chavesDaPasta('/a/PROGRAMAS/X/2026')), '[{"f":"X","s":"1"}]');
		eq(api.enter({ digitado: 'domingao', achadas: ['Domingão com Huck'], atracoes: ['Domingão com Huck'] }).passo, 'marca');
		eq(api.parecida('domingao', [{ name: 'Domingão com Huck' }]), 0);
	}
});

REGRAS.push({
	arquivo: 'config-do-template.js',
	global: 'PAD_CONFIG_DO_TEMPLATE',
	titulo: 'a config do template: caixas, nome da comp e validação',
	casos: function (api) {
		function cfgBoa() {
			return {
				atracao: { name: 'MAIS VOCE', path: '/x', out: '' },
				configName: 'SERVICO',
				compName: 'COMP TEMPLATE',
				textCase: 'upperCase',
				refTime: 2,
				inputLayers: [{ layerIndex: 1, method: 'textContent' }, { layerIndex: 2, method: 'layerName' }],
				outputPath: ['~/Desktop'],
				importPath: '~/Downloads'
			};
		}

		function campos(cfg) {
			return api.validar(cfg).map(function (e) {
				return e.campo + ': ' + e.texto;
			});
		}

		test('blocos: a linha vazia separa (também a que só tem espaço ou tab); as das pontas não viram bloco', function () {
			eq(api.blocos('ANA\n\nBIA'), ['ANA', 'BIA']);
			eq(api.blocos('ANA\n\n'), ['ANA']);
			eq(api.blocos('\n\nANA'), ['ANA']);
			eq(api.blocos(' \n\nANA\n\n\u00A0\n\n'), ['ANA']);
			eq(api.blocos('ANA\r\n\r\nBIA\r\r'), ['ANA', 'BIA']);
			eq(api.blocos('ANA\nDIRETORA\n \nBRUNO\nREPÓRTER\n\t\nCARLA\nAPRESENTADORA'), ['ANA\nDIRETORA', 'BRUNO\nREPÓRTER', 'CARLA\nAPRESENTADORA']);
			eq(api.blocos('ANA\n\n \n\nBIA'), ['ANA', 'BIA']);
			eq(api.blocos('ANA\n \t \n\u00A0\n\nBIA'), ['ANA', 'BIA']);
			eq(api.blocos('ANA\r\n\t\r\nBIA'), ['ANA', 'BIA']);
			eq(api.blocos('ANA\r\nATRIZ'), ['ANA\nATRIZ']); // a quebra do Windows é uma quebra só
			eq(api.blocos('ANA\n\n  BIA'), ['ANA', '  BIA']); // o recuo da linha com texto fica
			eq(api.blocos('\nCARGO'), ['\nCARGO']); // uma quebra só: o 1º campo vazio (esconde o layer), não uma versão
			eq(api.blocos(''), []);
			eq(api.blocos(' \n\n '), []);
			eq(api.blocos(' \n\t\n '), []);
			eq(api.blocos(null), []);
		});

		// decisão do usuário: a linha só com espaço ou tab separa também n'A FORMA, onde antes ela era o jeito de deixar um
		// layer vazio no meio da versão. as duas janelas contam igual; o layer vazio se faz com o separador do template
		test('a linha só com um espaço, n\'A FORMA: separa versões; o layer vazio do meio vem do separador', function () {
			const campos = function (texto, sep) { return api.blocos(texto).map(function (b) { return api.campos(b, sep); }); };

			eq(campos('ANA\n \nSP', '\n'), [['ANA'], ['SP']]); // antes: 1 versão, com o 2º de 3 layers vazio
			eq(campos('TÍTULO\n \nTEXTO', ''), [['TÍTULO'], ['TEXTO']]); // antes: 1 versão, com um respiro entre os parágrafos
			eq(campos('ANA\n---\n \n---\nSP', '---'), [['ANA\n', ''], ['', '\nSP']]); // antes: 1 versão, com a parte do meio vazia
			eq(campos('ANA| |SP', '|'), [['ANA', ' ', 'SP']]); // na mesma linha: como antes
			// as saídas para o layer vazio do meio
			eq(campos('ANA||SP', '|'), [['ANA', '', 'SP']]);
			eq(campos('ANA\n---\n---\nSP', '---'), [['ANA\n', '\n', '\nSP']]);
		});

		test('versoes: os mesmos blocos, uma linha por layer; com 1 layer, o bloco inteiro', function () {
			const T = 'ANA\nDIRETORA\n \nBRUNO\nREPÓRTER\n\t\nCARLA\nAPRESENTADORA';

			eq(api.versoes(T, '', 2), [['ANA', 'DIRETORA'], ['BRUNO', 'REPÓRTER'], ['CARLA', 'APRESENTADORA']]);
			eq(api.versoes(T, '', 1), [['ANA\nDIRETORA'], ['BRUNO\nREPÓRTER'], ['CARLA\nAPRESENTADORA']]);
			eq(api.versoes(' ANA \n\n BIA ', '---', 1), [['ANA'], ['BIA']]);
			eq(api.versoes('ANA\nATRIZ\nSP\n\nBIA', '', 2), [['ANA', 'ATRIZ', 'SP'], ['BIA']]); // o que sobra e o que falta ficam à vista
			eq(api.versoes('\nCARGO', '', 2), [['', 'CARGO']]); // como n'A FORMA: o 1º layer sem texto
			eq(api.versoes('ANA\n', '', 2), [['ANA']]);
			eq(api.versoes('', '', 2), []);
			eq(api.versoes(' \n\t\n', '---', 2), []);
			eq(api.versoes(null, null, 2), []);
		});

		test('versoes: com o separador, cada parte é de um layer; só a linha inteira separa', function () {
			eq(api.versoes('JOÃO\nGOMES\n---\nCANTOR\n\nIVETE\n --- \nCANTORA', '---', 2), [['JOÃO\nGOMES', 'CANTOR'], ['IVETE', 'CANTORA']]);
			eq(api.versoes('JEAN-LUC\n-\nATOR', '-', 2), [['JEAN-LUC', 'ATOR']]);
			eq(api.versoes('---\nCARGO', '---', 2), [['', 'CARGO']]);
			eq(api.versoes('ANA\n---\n---\nSP\n---', '---', 3), [['ANA', '', 'SP']]);
			eq(api.versoes('---\n---\n\nANA', '---', 2), [['ANA']]);
			eq(api.versoes('ANA\n---\nATRIZ', '', 2), [['ANA', '---', 'ATRIZ']]); // sem separador, o --- é uma linha
		});

		test('blocos e versoes contam o mesmo, em qualquer mistura de linhas vazias', function () {
			const linhas = ['ANA', 'BIA', '', ' ', '\t', '\u00A0'];

			for (let n = 0; n < 6 * 6 * 6 * 6 * 6; n++) {
				let k = n;
				const t = [0, 0, 0, 0, 0].map(function () { const l = linhas[k % 6]; k = Math.floor(k / 6); return l; }).join('\n');

				[1, 2].forEach(function (layers) {
					eq(api.versoes(t, '', layers).length, api.blocos(t).length, JSON.stringify(t) + ' com ' + layers);
				});
			}
		});

		test('campos: o separador é texto literal, sem diferenciar a caixa; o espaço dele vale qualquer espaço', function () {
			['|', '.', '+', '(', ')', '*', '?', '^', '$', '[', ']', '{', '}', '\\', '/', '-', '---', '$&'].forEach(function (sep) {
				eq(api.campos('ANA' + sep + 'ATRIZ', sep), ['ANA', 'ATRIZ'], sep);
			});
			eq(api.campos('ANA X ATRIZ', ' x '), ['ANA', 'ATRIZ']);
			eq(api.campos('ANA\u00A0X\nATRIZ', ' x '), ['ANA', 'ATRIZ']);
			eq(api.campos('ANA\nATRIZ\rBR', '\n'), ['ANA', 'ATRIZ', 'BR']);
			eq(api.campos('ANA||BR', '|'), ['ANA', '', 'BR']);
			eq(api.campos('ANA\nATRIZ', ''), ['ANA\nATRIZ']);
			eq(api.campos('ANA', undefined), ['ANA']);
			eq(api.campos('ANA\nATRIZ', '\\n'), ['ANA', 'ATRIZ']); // a barra e a letra n, por extenso
			['\\r\\n', '\\r', '\r\n', '\r'].forEach((sep) => eq(api.campos('ANA\nATRIZ', sep), ['ANA', 'ATRIZ'], JSON.stringify(sep)));
			eq(api.campos('ANA\r\nATRIZ', '\n'), ['ANA', 'ATRIZ']); // a quebra do Windows é uma só
			eq(api.campos('ANA\\B', '\\'), ['ANA', 'B']);
		});

		test('as caixas do editor, na ordem do seletor', function () {
			eq(api.CAIXAS.map(function (c) { return c[0]; }), ['upperCase', 'lowerCase', 'titleCase', 'freeCase']);
		});

		test('aplicarCaixa: alta, baixa, título; livre e desconhecida ficam como vieram', function () {
			eq(api.aplicarCaixa('João da silva', 'upperCase'), 'JOÃO DA SILVA');
			eq(api.aplicarCaixa('João DA Silva', 'lowerCase'), 'joão da silva');
			eq(api.aplicarCaixa('JOÃO DA SILVA\nrua x', 'titleCase'), 'João Da Silva\nRua X');
			eq(api.aplicarCaixa('JoÃo', 'freeCase'), 'JoÃo');
			eq(api.aplicarCaixa('JoÃo', undefined), 'JoÃo');
		});

		test('limparNome: os acentos do português saem, os símbolos viram espaço', function () {
			eq(api.limparNome('TARJA - JOÃO D\'ÁVILA'), 'TARJA - JOAO D AVILA');
			eq(api.limparNome('Ação_Especial!!'), 'Acao Especial');
			eq(api.limparNome('A/B\\C  x — y'), 'A B C x y');
			eq(api.limparNome(null), '');
		});

		test('limparNome: o que a prévia do painel mostra é o que grava (a letra perde o sinal, as pontas ficam)', function () {
			eq(api.limparNome('ESPAÑA'), 'ESPANA');
			eq(api.limparNome('ŠKODA'), 'SKODA');
			eq(api.limparNome('STRASSE'.replace('SS', 'ß').toUpperCase()), 'STRASSE'); // a prévia põe em maiúsculas antes
			eq(api.limparNome('straße'), 'stra e');
			eq(api.limparNome('-ABC-'), '-ABC-');
			eq(api.limparNome('ABC-'), 'ABC-');
			eq(api.limparNome('pîn ïx'), 'pin ix');
			eq(api.limparNome('JOA\u0303O'), 'JOAO'); // o til solto (o nome que veio do Mac)
			eq(api.limparNome('ØRSTED Ł'), 'RSTED');
		});

		// a regra de antes, do painel (confeiteiro.js e config-editor.js): o limparNome dá o mesmo em toda letra do BMP
		function cleanName(str) {
			return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s-]/g, ' ').replace(/[\s_]+/g, ' ').trim();
		}

		test('limparNome: igual à limpeza do painel (NFD sem os sinais) em cada caractere e em frases', function () {
			const diferentes = [];

			for (let c = 0; c < 0x10000; c++) {
				if (c >= 0xd800 && c < 0xe000) continue;

				const t = 'A' + String.fromCharCode(c) + 'B';

				if (api.limparNome(t) !== cleanName(t)) diferentes.push(c.toString(16));
			}
			eq(diferentes, []);
			['TARJA - JOÃO D\'ÁVILA', ' Crème Brûlée  _x_ ', 'Ångström — Øre', 'Ação_Especial!!', 'naïve café 2ª ed.'].forEach(function (t) {
				eq(api.limparNome(t), cleanName(t));
				eq(api.limparNome(t.toUpperCase()), cleanName(t.toUpperCase()));
			});
		});

		test('validar: a config completa passa', function () {
			eq(api.validar(cfgBoa()), []);
		});

		test('validar: todos os problemas, na ordem dos campos do editor', function () {
			const cfg = cfgBoa();

			cfg.atracao = null;
			cfg.configName = ' ';
			cfg.compName = '';
			cfg.textCase = 'x';
			cfg.refTime = NaN;
			cfg.importPath = ''; // a pasta de import não é conferida (a regra do host de antes)
			eq(campos(cfg), [
				'atracao: escolha a atração do template (ou crie uma nova).',
				'configName: preencha o que é.',
				'compName: preencha o nome da comp principal.',
				'textCase: tipo de caixa de texto inválido: x',
				'refTime: o tempo de referência precisa ser um número maior ou igual a 0.'
			]);
		});

		test('validar: layers e pastas de output', function () {
			const cfg = cfgBoa();

			cfg.inputLayers = [{ layerIndex: 0, method: 'textContent' }, { layerIndex: 3, method: 'x' }];
			cfg.outputPath = ['~/a', ' ']; // a pasta de output vazia na lista não é conferida (a regra do host de antes)
			eq(campos(cfg), [
				'null: campo 1: o índice do layer precisa ser um número maior que 0.',
				'null: campo 2: método inválido.'
			]);
			cfg.inputLayers = null;
			cfg.outputPath = [];
			eq(campos(cfg), ['null: lista de layers inválida.', 'null: informe ao menos uma pasta de output.']);
			eq(campos(null), ['null: configuração inválida.']);
		});

		test('validar: o efeito de variações, quando tem', function () {
			const cfg = cfgBoa();

			cfg.inputFx = { layerIndex: 1, fxName: 'LAYOUT', optionIndex: 1, options: ['A', 'B'] };
			eq(api.validar(cfg), []);
			cfg.inputFx = { layerIndex: NaN, fxName: '', optionIndex: 0, options: [] };
			// os índices do efeito não são conferidos (a regra do host de antes): só o nome e os sufixos
			eq(api.validar(cfg).map(function (e) { return e.campo; }), ['fxName', 'fxOptions']);
			cfg.inputFx = { layerIndex: 1, fxName: 'X', optionIndex: 1, kind: 'checkbox', options: ['A', 'B', 'C'] };
			eq(campos(cfg), ['fxOptions: variações: o checkbox tem só 2 sufixos (desligado e ligado).']);
			cfg.inputFx = null;
			eq(api.validar(cfg), []);
		});
	},
	es3: function (api) {
		eq(api.limparNome('AÇÃO! ÑO'), 'ACAO NO');
		eq(api.aplicarCaixa('ana maria', 'titleCase'), 'Ana Maria');
		eq(JSON.stringify(api.versoes('ANA\n \nBIA\nATRIZ', '', 2)), '[["ANA"],["BIA","ATRIZ"]]');
		eq(api.validar({}).length > 0, true);
	}
});

// juntar, seção a seção, o que esta pessoa mudou com o que outra salvou (O PRODUTOR)
REGRAS.push({
	arquivo: 'juntar-secoes.js',
	global: 'PAD_JUNTAR_SECOES',
	titulo: 'juntar as seções da configuração da equipe quando duas pessoas salvam',
	antes: ['texto.js', 'tokens-do-caminho.js', 'configuracao.js'],
	casos: function (api) {
		const T = require(path.join(DIR, 'configuracao.js'));
		const prods = (nomes) => nomes.map((n) => ({ name: n, icon: '', templatesPath: '//s/' + n }));
		const arquivo = (extra) => Object.assign({ PRODUCTIONS: prods(['A']), RENAME: T.padrao('regraDoRenomear'), SEARCH: { url: 'https://n8n.exemplo.com/webhook/buscar', caminhosFixos: [] }, LINKS: [{ name: 'um', url: 'https://um.exemplo.com', icon: '' }], DE_FORA: 1 }, extra || {});
		const le = (doc, campo) => T.lerDe(doc, T.CAMPOS_DO_PAINEL[campo]);
		const lk = (n) => [{ name: n, url: 'https://' + n + '.exemplo.com', icon: '' }];

		test('iguais: a ordem dos campos e o campo que falta não contam; a ordem da lista, o tipo e o vazio contam', function () {
			eq(api.iguais({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 }), true);
			eq(api.iguais({ a: 1, b: undefined }, { a: 1 }), true);
			eq(api.iguais({ a: 1 }, { a: 1, b: undefined }), true);
			eq(api.iguais([1, 2], [2, 1]), false);
			eq(api.iguais([1], [1, 2]), false);
			eq(api.iguais([], {}), false);
			eq(api.iguais('', null), false);
			eq(api.iguais(1, '1'), false);
			eq(api.iguais(null, {}), false);
			eq(api.iguais({ a: null }, { a: null }), true);
			eq(api.iguais({ hasOwnProperty: 1 }, { hasOwnProperty: 1 }), true);
		});

		test('juntar: só eu mudei → a minha; só a rede mudou → a dela; as duas iguais → nada; as duas diferentes → conflito', function () {
			eq(api.juntar({ a: 1, b: 1, c: 1, d: 1, e: 1 }, { a: 2, b: 1, c: 3, d: 2, e: 1 }, { a: 1, b: 2, c: 3, d: 3, e: 1 }),
				{ gravar: ['a'], daRede: ['b'], iguais: ['c', 'e'], conflitos: ['d'] });
		});

		test('sem saber de onde a pessoa partiu, a versão diferente da rede é conflito, nunca gravada por cima', function () {
			eq(api.juntar({}, { a: 1, b: 2 }, { a: 1, b: 3 }), { gravar: [], daRede: [], iguais: ['a'], conflitos: ['b'] });
			eq(api.juntar(null, { b: 2 }, { b: 3 }).conflitos, ['b']);
		});

		test('no documento: a seção que só eu mudei entra, a da outra pessoa fica, e o que está fora da tabela também', function () {
			const lido = arquivo();
			const agora = arquivo({ LINKS: lk('dela') });
			const minha = Object.assign(le(lido, 'rename'), { separator: ' _ ' });
			const antes = JSON.stringify(agora);
			const r = api.noDocumento(T, agora, { rename: minha }, { rename: le(lido, 'rename') });

			eq([r.gravadas, r.conflitos], [['rename'], []]);
			eq(r.doc.RENAME.separator, ' _ ');
			eq(r.doc.LINKS, lk('dela'));
			eq(r.doc.DE_FORA, 1);
			eq(JSON.stringify(agora), antes, 'o documento lido não muda');
		});

		test('no documento: a mesma seção mudada pelas duas não é gravada, e as outras são', function () {
			const lido = arquivo();
			const agora = arquivo({ LINKS: lk('dela') });
			const r = api.noDocumento(T, agora, { links: lk('minha'), productions: prods(['A', 'B']) }, { links: le(lido, 'links'), productions: le(lido, 'productions') });

			eq([r.gravadas, r.conflitos], [['productions'], ['links']]);
			eq(r.doc.LINKS, lk('dela'));
			eq(r.doc.PRODUCTIONS, prods(['A', 'B']));

			// a pessoa viu a da rede e escolheu a dela: a base agora é a da rede
			const escolha = api.noDocumento(T, r.doc, { links: lk('minha') }, { links: lk('dela') });

			eq([escolha.gravadas, escolha.doc.LINKS], [['links'], lk('minha')]);
		});

		test('no documento: a outra pessoa apagou um item que eu mudei, ou a seção sumiu do arquivo → conflito', function () {
			const lido = arquivo();

			eq(api.noDocumento(T, arquivo({ LINKS: [] }), { links: lk('minha') }, { links: le(lido, 'links') }).conflitos, ['links']);

			const sem = arquivo();

			delete sem.RENAME;
			sem.LINKS = undefined;
			eq(api.noDocumento(T, sem, { links: lk('minha') }, { links: le(lido, 'links') }).conflitos, ['links']);
		});

		test('no documento: as diferenças que a limpeza desfaz (espaços, barras, o campo do host) não são conflito', function () {
			const lido = arquivo();
			const base = le(lido, 'productions').map((p) => Object.assign({ path: p.templatesPath, ignored: false }, p, { icon: null }));

			eq(api.noDocumento(T, lido, { productions: prods(['A', 'B']) }, { productions: base }).gravadas, ['productions']);
			eq(api.noDocumento(T, lido, { productions: [{ name: ' A ', icon: '', templatesPath: '//s/A' }] }, { productions: base }).gravadas, []);
		});

		test('no documento: o valor que não serve lança a mensagem da limpeza, e um campo que o painel não tem é ignorado', function () {
			const lido = arquivo();

			assert.throws(function () { api.noDocumento(T, lido, { productions: [] }, { productions: le(lido, 'productions') }); }, /#PAD_051/);
			eq(api.noDocumento(T, lido, { CHAVE: 1, toString: 2 }, {}).gravadas, []);
		});

		test('mudar o endereço da busca não troca os webhooks que saíam dele (o arquivo da equipe de antes)', function () {
			const lido = arquivo();
			const antes = le(lido, 'webhookDoProjeto');

			assert.ok(/^https:\/\/n8n\.exemplo\.com/.test(antes.url), 'o caso não testa nada: ' + JSON.stringify(antes));

			const r = api.noDocumento(T, lido, { search: { url: 'https://outro.exemplo.com/webhook/buscar', caminhosFixos: [] } }, { search: le(lido, 'search') });

			eq(r.doc.SEARCH.url, 'https://outro.exemplo.com/webhook/buscar');
			eq(le(r.doc, 'webhookDoProjeto'), antes);
			eq(le(r.doc, 'projetosRecentes'), le(lido, 'projetosRecentes'));
		});
	},
	es3: function (g) {
		eq(JSON.parse(JSON.stringify(g.juntar({ a: 1 }, { a: 2 }, { a: 1 }))).gravar, ['a']);
	}
});

REGRAS.forEach(function (r) {
	const file = path.join(DIR, r.arquivo);

	console.log('\n' + r.titulo + ' (regras/' + r.arquivo + ')');

	let api = null;

	test('carrega em Node (require)', function () {
		api = require(file);
		assert.ok(api && typeof api === 'object', 'sem module.exports');
	});
	if (api) r.casos(api);

	test('carrega como no ExtendScript (ES3, variável global ' + r.global + ')', function () {
		const g = loadEs3(file, r.global, r.antes);

		assert.ok(g, 'a variável global ' + r.global + ' não existe');
		r.es3(g);
	});

	// o painel do After liga o Node (--enable-nodejs --mixed-context): a página tem window e também module
	test('carrega como no painel do After (window e module juntos): vira window.' + r.global, function () {
		const ctx = vm.createContext({ module: { exports: {} } });

		vm.runInContext('var window = this;', ctx);
		(r.antes || []).forEach(function (dep) {
			const depFile = path.join(DIR, dep);

			vm.runInContext(fs.readFileSync(depFile, 'utf8'), ctx, { filename: depFile });
		});
		vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
		assert.ok(ctx.window[r.global], 'window.' + r.global + ' não existe');
	});

	if (r.semHost) return console.log('- o host ainda não inclui ../regras/' + r.arquivo + ': ' + r.semHost);

	test('o host inclui a regra (host/index.jsx: #include "../regras/' + r.arquivo + '")', function () {
		const index = path.resolve(__dirname, '..', 'host', 'index.jsx');
		const inc = fs.readFileSync(index, 'utf8').match(/^#include\s+"([^"]+)"/gm) || [];
		const hit = inc.map(function (l) {
			return path.resolve(path.dirname(index), l.replace(/^#include\s+"|"$/g, ''));
		}).filter(function (p) {
			return p === file;
		});

		assert.ok(hit.length === 1 && fs.existsSync(hit[0]), 'index.jsx não inclui ../regras/' + r.arquivo);
	});
});

console.log('');

if (failed) {
	console.log(failed + ' de ' + (failed + passed) + ' casos falharam nas regras.');
	process.exit(1);
}

console.log('regras: ' + passed + ' casos passaram.');
