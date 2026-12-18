#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — o teste das fontes que faltam, achadas na pasta de arquivos do projeto (O TIPÓGRAFO)
---------------------------------------------------------------

O caso do Mac: o projeto "PABLO E LUISAO_ (converted).aep" usa SupraW03-BoldRoundedItalic e
SupraW03-BlackRoundedItalic, que faltam neste computador e não estão no banco. Os arquivos estão na pasta da atração,
com outra grafia e mais para dentro do que a estrutura da equipe (02_ARQUIVOS/FONTS):
  PABLO E LUISÃO/02ARQUIVOS/FONT/FONTS/Supra W03 BoldRoundedItalic.ttf

Este teste monta essa pasta num diretório temporário (o nome da atração com o til separado, NFD, como o macOS grava),
carrega o lado do painel (js/fontbank.js, com a regra regras/fontes-do-projeto.js) em Node e confere:

- sem a pasta da estrutura com o nome certo, a fonte que falta é achada na pasta de arquivos (02ARQUIVOS e
  subpastas): pelo nome PostScript de dentro do arquivo (a tabela 'name') e pelo nome do arquivo sem espaços e hífens;
- a fonte achada fica 'install' (o mesmo estado da do banco), com o arquivo para instalar e a prévia;
- a pasta de fontes do projeto (para onde o envio copia) é a que existe (02ARQUIVOS/FONT), não uma 02_ARQUIVOS nova;
- a fonte instalada que já está numa subpasta da pasta de arquivos, com outro nome, não é copiada de novo;
- o host de antes (sem projectRoots) não achava: o caso do relato.

Roda em Node, sem dependências, sem navegador e sem After: não é teste no After de verdade.

uso: node extension/scripts/test-fontes-do-projeto.js   (sai com 1 se algum caso falhar)

*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const EXT = path.resolve(__dirname, '..');

let failed = 0;
let passed = 0;

async function test(name, fn) {
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
	}
}

// um .ttf mínimo: só a tabela 'name', com o nome PostScript (nameID 6) em UTF-16 big-endian (plataforma 3)
function fakeFont(postScriptName, pad) {
	const str = Buffer.from(postScriptName, 'utf16le').swap16();
	const name = Buffer.alloc(6 + 12 + str.length);

	name.writeUInt16BE(0, 0); // formato
	name.writeUInt16BE(1, 2); // um registro
	name.writeUInt16BE(18, 4); // onde começam os textos
	name.writeUInt16BE(3, 6); // plataforma Windows
	name.writeUInt16BE(1, 8);
	name.writeUInt16BE(0x409, 10);
	name.writeUInt16BE(6, 12); // nameID 6: o nome PostScript
	name.writeUInt16BE(str.length, 14);
	name.writeUInt16BE(0, 16);
	str.copy(name, 18);

	const head = Buffer.alloc(12 + 16);

	head.writeUInt32BE(0x00010000, 0);
	head.writeUInt16BE(1, 4); // uma tabela
	head.write('name', 12, 'latin1');
	head.writeUInt32BE(28, 20); // onde ela fica
	head.writeUInt32BE(name.length, 24);

	return Buffer.concat([head, name, Buffer.alloc(pad || 0)]);
}

// ---------------------------------------------------------------
// a pasta da atração, como no servidor
// ---------------------------------------------------------------

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pad-fontes-do-projeto-'));
const ATRACAO = path.join(TMP, 'SERIES nacionais', 'PABLO E LUISA\u0303O'); // o til separado (NFD), como o macOS grava
const PROJETOS = path.join(ATRACAO, '01PROJETOS');
const ARQUIVOS = path.join(ATRACAO, '02ARQUIVOS');
const FONTES = path.join(ARQUIVOS, 'FONT', 'FONTS');
const BOLD = path.join(FONTES, 'Supra W03 BoldRoundedItalic.ttf');
const BLACK = path.join(FONTES, 'Supra W03 BlackRoundedItalic.ttf');
const RENOMEADA = path.join(ARQUIVOS, 'IMAGENS', 'tipografia', 'arquivo qualquer.otf');

fs.mkdirSync(PROJETOS, { recursive: true });
fs.mkdirSync(FONTES, { recursive: true });
fs.mkdirSync(path.dirname(RENOMEADA), { recursive: true });
fs.writeFileSync(path.join(PROJETOS, 'PABLO E LUISAO_ (converted).aep'), '');
// o nome de dentro do arquivo é outro (o arquivo foi renomeado): vale o nome do arquivo
fs.writeFileSync(BOLD, fakeFont('OutroNome-Qualquer', 100));
fs.writeFileSync(BLACK, fakeFont('SupraW03-BlackRoundedItalic', 200));
// o nome do arquivo não diz nada: vale o de dentro
fs.writeFileSync(RENOMEADA, fakeFont('GloboTipo-Heavy', 300));
fs.writeFileSync(path.join(FONTES, '._Supra W03 BoldRoundedItalic.ttf'), 'lixo do macOS na rede');

// ---------------------------------------------------------------
// o lado do painel em Node (o painel do After tem window e o Node juntos)
// ---------------------------------------------------------------

const store = {};

global.window = { PAD_FONTES_DO_PROJETO: require(path.join(EXT, 'regras', 'fontes-do-projeto.js')) };
global.localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } };
// o Node do painel (js/bridge.js: PAD_NODE), com os módulos de verdade
global.PAD_NODE = { fs: require('fs'), path: require('path'), os: require('os'), crypto: require('crypto'), available: () => true };
require(path.join(EXT, 'client', 'js', 'fontbank.js'));

const FB = global.window.PAD_FONTBANK;

// o que o host manda (PADX.fontsProject): a raiz da estrutura (a de cima de 01PROJETOS) e as duas de cima
function info(fonts, extra) {
	return Object.assign({
		supported: true, bank: '', copyToBank: true, copyToProject: true, uploadDesteComputador: true,
		projectFonts: path.join(ATRACAO, '02_ARQUIVOS', 'FONTS'),
		projectRoots: [ATRACAO, path.dirname(ATRACAO), path.dirname(path.dirname(ATRACAO))],
		projectFontsSub: '02_ARQUIVOS/FONTS',
		project: 'PABLO E LUISAO_ (converted).aep', sigla: 'TESTE', machine: 'MAC',
		fonts: fonts
	}, extra || {});
}

const FALTANDO = [
	{ name: 'SupraW03-BoldRoundedItalic', family: 'Supra W03', style: 'BoldRoundedItalic', location: '', missing: true, layers: 48 },
	{ name: 'SupraW03-BlackRoundedItalic', family: 'Supra W03', style: 'BlackRoundedItalic', location: '', missing: true, layers: 90 },
	{ name: 'GloboTipo-Heavy', family: 'GloboTipo', style: 'Heavy', location: '', missing: true, layers: 1 },
	{ name: 'NaoExiste-Regular', family: 'Nao Existe', style: 'Regular', location: '', missing: true, layers: 2 }
];

function byName(checked) {
	const out = {};

	checked.fonts.forEach((f) => {
		out[f.name] = f;
	});

	return out;
}

(async function () {
	await test('o host de antes (sem projectRoots): as fontes da pasta 02ARQUIVOS não eram achadas (o relato)', async function () {
		const old = info(FALTANDO, { projectRoots: undefined, projectFontsSub: undefined });
		const f = byName(await FB.check(old));

		assert.strictEqual(f['SupraW03-BoldRoundedItalic'].state, 'nofile');
		assert.strictEqual(f['SupraW03-BlackRoundedItalic'].state, 'nofile');
	});

	const checked = await FB.check(info(FALTANDO));
	const f = byName(checked);

	await test('pelo nome do arquivo sem espaços e hífens: Supra W03 BoldRoundedItalic.ttf = SupraW03-BoldRoundedItalic', function () {
		assert.strictEqual(f['SupraW03-BoldRoundedItalic'].state, 'install');
		assert.strictEqual(f['SupraW03-BoldRoundedItalic'].installFrom, 'projeto');
		assert.strictEqual(f['SupraW03-BoldRoundedItalic'].installFile, BOLD);
	});

	await test('pelo nome PostScript de dentro do arquivo (a tabela name)', function () {
		assert.strictEqual(f['SupraW03-BlackRoundedItalic'].installFile, BLACK);
		assert.strictEqual(f['GloboTipo-Heavy'].installFile, RENOMEADA, 'numa subpasta qualquer, com um nome que não diz nada');
	});

	await test('a que não está em lugar nenhum continua sem arquivo (trocar por outra)', function () {
		assert.strictEqual(f['NaoExiste-Regular'].state, 'nofile');
		assert.strictEqual(f['NaoExiste-Regular'].installFile, '');
	});

	await test('a pasta de fontes do projeto (o envio copia para lá) é a que existe: 02ARQUIVOS/FONT', function () {
		assert.strictEqual(checked.projectFonts, path.join(ARQUIVOS, 'FONT'));
	});

	await test('a fonte instalada que já está numa subpasta da pasta de arquivos (com outro nome) não é copiada de novo', async function () {
		const local = path.join(TMP, 'Library', 'Fonts');

		fs.mkdirSync(local, { recursive: true });
		fs.copyFileSync(BOLD, path.join(local, 'SupraW03-BoldRoundedItalic.ttf'));

		const res = byName(await FB.check(info([{ name: 'SupraW03-BoldRoundedItalic', family: 'Supra W03', style: 'BoldRoundedItalic', location: path.join(local, 'SupraW03-BoldRoundedItalic.ttf'), missing: false, layers: 48 }], { copyToBank: false })));

		assert.strictEqual(res['SupraW03-BoldRoundedItalic'].inProject, true);
		assert.strictEqual(res['SupraW03-BoldRoundedItalic'].state, 'ok');
	});

	await test('postScriptNames: o nome de dentro de um .ttf de verdade (o mesmo que o fc-query lê)', function () {
		const dir = '/usr/share/fonts/truetype';
		let file = '';

		try {
			execFileSync('fc-query', ['--version'], { stdio: 'ignore' });
			(function walk(d) {
				fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
					if (file) return;
					if (e.isDirectory()) walk(path.join(d, e.name));
					else if (/\.ttf$/i.test(e.name)) file = path.join(d, e.name);
				});
			})(dir);
		} catch (err) {
			file = '';
		}

		if (!file) {
			console.log('    (sem .ttf do sistema ou sem fc-query: só o arquivo de mentira)');
			assert.deepStrictEqual(FB.postScriptNames(fakeFont('Teste-Regular')), ['Teste-Regular']);
			return;
		}

		const want = execFileSync('fc-query', ['-f', '%{postscriptname}\\n', file], { encoding: 'utf8' }).split('\n')[0];

		assert.ok(FB.postScriptNames(fs.readFileSync(file)).indexOf(want) >= 0, file + ': ' + want);
	});

	await test('postScriptNames: um arquivo cortado ou que não é fonte não quebra (lista vazia)', function () {
		assert.deepStrictEqual(FB.postScriptNames(Buffer.from('não é fonte')), []);
		assert.deepStrictEqual(FB.postScriptNames(fakeFont('Corte-Regular').slice(0, 30)), []);
	});

	fs.rmSync(TMP, { recursive: true, force: true });

	console.log('');
	if (failed) {
		console.log(failed + ' de ' + (failed + passed) + ' casos falharam.');
		process.exit(1);
	}
	console.log('fontes do projeto: ' + passed + ' casos passaram (Node; não é teste no After de verdade).');
})();
