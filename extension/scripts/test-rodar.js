#!/usr/bin/env node
/*

---------------------------------------------------------------
> o rodar.js: quais escolhe, e o que faz com a que falha, a que trava e o Ctrl+C
---------------------------------------------------------------

Com uma tabela, checagens e um repositório de mentira, numa pasta temporária.

  node extension/scripts/test-rodar.js   (sai com 1 se algum caso falhar)

*/

const assert = require('assert');
const childProcess = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const R = require('./rodar');
const { CHECAGENS } = require('./bateria');

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'padeiro-rodar-')));
const REPO = path.join(TMP, 'repo');
const WIN = process.platform === 'win32';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
let falharam = 0;
let passaram = 0;

async function test(nome, fn) {
	try {
		await fn();
		passaram++;
		console.log('✓ ' + nome);
	} catch (err) {
		falharam++;
		console.log('✗ ' + nome + '\n    ' + String((err && err.message) || err).replace(/\n/g, '\n    '));
	}
}

function grava(nome, texto) {
	fs.mkdirSync(path.dirname(path.join(TMP, nome)), { recursive: true });
	fs.writeFileSync(path.join(TMP, nome), texto);
}

const git = (...args) => childProcess.execFileSync('git', ['-c', 'user.name=teste', '-c', 'user.email=teste@exemplo.com', '-c', 'commit.gpgsign=false', ...args], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function comeca(args) {
	const env = Object.assign({}, process.env, { PAD_RAIZ: REPO, PAD_BATERIA: path.join(TMP, 'bateria.js'), SO: 'R1' });
	const filho = childProcess.spawn(process.execPath, [path.join(__dirname, 'rodar.js')].concat(args), { env });

	filho.texto = '';
	filho.stdout.on('data', (d) => { filho.texto += d; });
	filho.stderr.on('data', (d) => { filho.texto += d; });
	filho.fim = new Promise((r) => filho.on('close', (codigo) => r({ codigo, texto: filho.texto })));

	return filho;
}

const roda = (...args) => comeca(args).fim;

function vivo(arquivo) {
	try {
		process.kill(Number(fs.readFileSync(path.join(TMP, arquivo), 'utf8')), 0);

		return true;
	} catch (err) {
		return false;
	}
}

// o processo morto ainda responde até o sistema o recolher
async function morreu(arquivo) {
	for (let i = 0; i < 50 && vivo(arquivo); i++) await espera(100);

	return !vivo(arquivo);
}

// uma checagem que deixa um neto rodando e nunca acaba; surda: ignora o SIGTERM
const TRAVA = (nome, surda) => `
	const n = require('child_process').spawn(process.execPath, ['-e', "${surda ? "process.on('SIGTERM', () => {});" : ''}setInterval(() => {}, 1000)"], { stdio: 'inherit' });
	require('fs').writeFileSync(${JSON.stringify(TMP)} + '/${nome}.pid', String(n.pid));
	${surda ? "process.on('SIGTERM', () => {});" : ''}
	console.log('antes de travar');
	setInterval(() => {}, 1000);`;

const ANOTA = (nome) => `
	const fs = require('fs');
	fs.appendFileSync(${JSON.stringify(TMP)} + '/vez.txt', '+${nome} ');
	setTimeout(() => fs.appendFileSync(${JSON.stringify(TMP)} + '/vez.txt', '-${nome} '), 1500);`;

(async () => {
	grava('bateria.js', `module.exports = { FORA: { 'e2e-x': 'pede outro repositório' }, CHECAGENS: [
		{ script: 'test-boa', tempo: 1, cobre: ['a/**'], parte: { cobre: ['c.js'], env: { SO: 'B' }, nome: 'só os B' } },
		{ script: 'test-ruim', tempo: 1, cobre: ['b/*.js'] },
		{ script: 'test-trava', tempo: 1, prazo: 1, cobre: ['x'] },
		{ script: 'test-surda', tempo: 1, prazo: 1, cobre: ['x'] },
		{ script: 'test-janela', tempo: 1, navegador: true, cobre: ['x'] },
		{ script: 'vez-1', tempo: 1, cobre: ['x'] },
		{ script: 'vez-2', tempo: 1, cobre: ['x'] },
		{ script: 'vez-3', tempo: 1, sozinha: true, cobre: ['x'] },
		{ script: 'vez-4', tempo: 1, sozinha: true, cobre: ['x'] },
		{ script: 'longa-1', tempo: 1, cobre: ['x'] },
		{ script: 'longa-2', tempo: 1, cobre: ['x'] }
	] };`);
	grava('test-boa.js', "console.log('o que a boa diz'); require('fs').writeFileSync(" + JSON.stringify(TMP) + " + '/boa.txt', 'SO=' + process.env.SO + ' dia=' + new Date().getFullYear() + ' ' + (process.env.NODE_PATH ? 'com' : 'sem') + ' NODE_PATH');");
	grava('test-ruim.js', "console.log('na saída'); console.error('no erro'); process.exitCode = 3;");
	grava('test-trava.js', TRAVA('trava'));
	grava('test-surda.js', TRAVA('surda', true));
	grava('test-janela.js', '');
	[1, 2, 3, 4].forEach((n) => grava('vez-' + n + '.js', ANOTA(n)));
	grava('longa-1.js', TRAVA('longa'));
	grava('longa-2.js', "require('fs').writeFileSync(" + JSON.stringify(TMP) + " + '/longa-2.txt', '')");
	grava('repo/a/com acento é.js', '1');
	grava('repo/a/sai.js', '1');
	grava('repo/b/velho.js', '1');
	grava('repo/c.js', '1');
	grava('repo/.gitignore', 'fora/\n');
	git('init', '-q');
	git('add', '.');
	git('commit', '-q', '-m', 'um');
	git('branch', 'base');

	await test('o padrão: * fica na pasta, ** entra nas de dentro, e o ponto é um ponto', () => {
		assert.deepStrictEqual(['a/b.js', 'a/c/b.js', 'a/bxjs'].map((a) => R.casa('a/*.js', a)), [true, false, false]);
		assert.deepStrictEqual(['a/b.js', 'a/c/b.js', 'xa/b.js'].map((a) => R.casa('a/**', a)), [true, true, false]);
		assert.ok(R.casa('INSTALAR O PADEIRO.jsx', 'INSTALAR O PADEIRO.jsx'));
	});

	await test('a tabela de verdade: o CSS de uma janela roda só as telas dela, o de todas roda todas, e o host não abre o navegador', () => {
		const paginas = R.lerPaginas();
		const quais = (a) => R.escolher(CHECAGENS, [a], paginas);
		const telas = (a) => quais(a).find((e) => e.checagem.script === 'check-overlap').env.TELAS;

		assert.strictEqual(telas('extension/client/css/projetista.css'), '^(projeto)');
		assert.strictEqual(telas('extension/client/css/styles.css'), undefined);
		assert.strictEqual(telas('extension/CSXS/manifest.xml'), undefined);
		assert.ok(quais('extension/host/coletar.jsx').every((e) => !e.checagem.navegador));
		assert.ok(quais('extension/host/coletar.jsx').some((e) => e.checagem.script === 'test-coletar-e-migrar'));
		assert.ok(quais('extension/scripts/test-forminha.js').some((e) => e.checagem.script === 'test-forminha'), 'o próprio teste mudou');
	});

	await test('sem argumento: nada mudou; o que mudou (commit, árvore, arquivo novo, o que saiu); o ignorado e o sem checagem', async () => {
		let r = await roda('--desde=base');

		assert.deepStrictEqual([r.codigo, /nada mudou/.test(r.texto)], [0, true], r.texto);

		grava('repo/fora/a.js', '1');
		grava('repo/a/com acento é.js', '2');
		r = await roda('--desde=base', '--quais');
		assert.ok(/test-boa .*com acento é\.js/.test(r.texto) && !/test-ruim|fora/.test(r.texto), r.texto);

		git('mv', 'b/velho.js', 'nada.txt');
		git('commit', '-q', '-am', 'dois');
		grava('repo/a/novo.js', '1');
		r = await roda('--desde=base', '--quais');
		assert.ok(/3 arquivos|4 arquivos/.test(r.texto) && /test-ruim .*b\/velho\.js/.test(r.texto) && /test-boa .*a\/novo\.js/.test(r.texto) && /sem um teste próprio: nada\.txt/.test(r.texto), r.texto);
		assert.ok(!fs.existsSync(path.join(TMP, 'boa.txt')), 'o --quais rodou');
		git('stash', '-q', '-u');
		git('reset', '-q', '--hard', 'base');

		grava('repo/c.js', '2');
		r = await roda('--desde=base');
		assert.ok(r.codigo === 0 && /só os B/.test(r.texto), r.texto);
		assert.ok(/^SO=B /.test(fs.readFileSync(path.join(TMP, 'boa.txt'), 'utf8')));

		r = await roda('--desde=nao-existe');
		assert.deepStrictEqual([r.codigo, /git fetch/.test(r.texto)], [2, true], r.texto);
	});

	await test('a que passa é uma linha; a que falha mostra a saída inteira, e o código é 1', async () => {
		let r = await roda('test-boa', '--dia=2031-01-01');

		assert.ok(r.codigo === 0 && !/o que a boa diz/.test(r.texto), r.texto);
		assert.strictEqual(fs.readFileSync(path.join(TMP, 'boa.txt'), 'utf8'), 'SO= dia=2031 com NODE_PATH'); // o SO do terminal não passa
		r = await roda('boa', 'ruim');
		assert.ok(r.codigo === 1 && /na saída/.test(r.texto) && /no erro/.test(r.texto) && /1 de 2 falharam.*: test-ruim/.test(r.texto), r.codigo + r.texto);
	});

	await test('o pedido errado sai com 2, sem rodar nada', async () => {
		for (const a of [['--tdo'], ['nao-existe'], ['e2e-x'], ['test-janela', '--rapidas'], ['--dia=amanha', 'boa'], ['--chromium=/nao/existe', 'boa'], ['--juntas=0', 'boa'], ['-x']]) {
			const r = await roda(...a);

			assert.strictEqual(r.codigo, 2, a.join(' ') + ': ' + r.codigo + ' ' + r.texto);
		}
	});

	await test('as que medem tempo rodam sozinhas, uma por vez, no fim', async () => {
		const r = await roda('vez-', '--juntas=4');
		const vez = fs.readFileSync(path.join(TMP, 'vez.txt'), 'utf8').trim().split(' ');

		assert.strictEqual(r.codigo, 0, r.texto);
		assert.ok(vez.slice(0, 2).every((v) => v[0] === '+'), vez.join(' '));
		assert.deepStrictEqual(vez.slice(4), ['+3', '-3', '+4', '-4']);
	});

	await test('a que passa do prazo falha, com o que já disse, e não deixa nenhum processo (nem a que ignora o pedido de sair)', async () => {
		const r = await roda('test-trava', 'test-surda');

		assert.ok(r.codigo === 1 && /passou do prazo de 1,0 s/.test(r.texto) && /antes de travar/.test(r.texto) && /2 de 2/.test(r.texto), r.texto);
		assert.deepStrictEqual([await morreu('trava.pid'), await morreu('surda.pid')], [true, true]);
	});

	// no Windows não há como mandar um Ctrl+C a outro processo
	if (!WIN) await test('o Ctrl+C encerra as que estavam rodando, não começa outra e sai com 130', async () => {
		const filho = comeca(['longa', '--juntas=1']);

		for (let i = 0; i < 100 && !fs.existsSync(path.join(TMP, 'longa.pid')); i++) await espera(100);
		await espera(200);
		assert.ok(vivo('longa.pid'), 'não começou');
		filho.kill('SIGINT');

		const r = await filho.fim;

		assert.deepStrictEqual([r.codigo, await morreu('longa.pid'), fs.existsSync(path.join(TMP, 'longa-2.txt'))], [130, true, false], r.texto);
	});

	fs.rmSync(TMP, { recursive: true, force: true });
	console.log('\n' + passaram + ' passaram, ' + falharam + ' falharam (rodar.js).');
	process.exit(falharam ? 1 : 0);
})();
