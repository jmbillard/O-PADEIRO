#!/usr/bin/env node
/*

---------------------------------------------------------------
> as checagens num comando só
---------------------------------------------------------------

Sem argumento: vê o que mudou contra a origin/main (os commits do branch e o que ainda não foi commitado) e roda só as
checagens que cobrem esses arquivos. Quem cobre o quê está na tabela, bateria.js.

  node extension/scripts/rodar.js                    o que cobre a mudança
  node extension/scripts/rodar.js --quais            só mostra quais seriam, e por quê (vale com os outros)
  node extension/scripts/rodar.js --rapidas          todas as que rodam só no Node (as do GitHub)
  node extension/scripts/rodar.js --tudo             todas
  node extension/scripts/rodar.js barra regras       as que têm isto no nome (o nome inteiro: só ela)

  --layout[=REGEX]     junta as checagens de layout: das janelas do .js que mudou, ou das telas com esse nome ('^projeto'). com
                       o nome de uma, só ela: rodar.js check-overlap --layout='^projeto'
  --dia=2027-01-01     com o relógio nesse dia (outro-dia.js)
  --chromium=88        no Chromium do After 2022: baixa na primeira vez (140 MB, em ~/.cache/o-padeiro). ou o caminho de um
  --juntas=N           quantas de navegador ao mesmo tempo (sem ele, duas por núcleo do computador: elas quase só
                       esperam a tela; a do Node, que ocupa o núcleo, vale por duas)
  --desde=REF          contra outro ponto (sem ele, origin/main)

Uma linha por checagem; a saída inteira, só da que falha. Sai com 1 quando alguma falha ou passa do prazo, com 2 quando o
pedido não dá para entender e com 130 no Ctrl+C, que encerra as que estavam rodando. O NODE_PATH sai do npm root -g.

*/

const childProcess = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RAIZ = path.resolve(process.env.PAD_RAIZ || path.join(__dirname, '../..')); // PAD_RAIZ e PAD_BATERIA: o test-rodar.js
const TABELA = path.resolve(process.env.PAD_BATERIA || path.join(__dirname, 'bateria.js'));
const SCRIPTS = 'extension/scripts/';
const PRAZO_MINIMO = 120;
const VEZES_O_TEMPO = 5;

// ---------------------------------------------------------------
// quais
// ---------------------------------------------------------------

// * dentro da pasta, ** com as de dentro
function casa(padrao, arquivo) {
	const re = padrao.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*\*|\*/g, (m) => (m === '**' ? '.*' : '[^/]*'));

	return new RegExp('^' + re + '$').test(arquivo);
}

function cobertos(padroes, arquivos) {
	return arquivos.filter((a) => padroes.some((p) => casa(p, a)));
}

// → [{ checagem, porque: [arquivos], env }], na ordem da tabela
function escolher(checagens, mudados, paginas) {
	return checagens.map((c) => {
		const proprio = SCRIPTS + c.script + '.js';
		const porque = cobertos(c.cobre.concat(proprio), mudados);
		let env = {};
		let nota = '';

		if (!porque.length && c.parte) {
			porque.push(...cobertos(c.parte.cobre, mudados));
			if (porque.length) [env, nota] = [c.parte.env, c.parte.nome];
		} else if (porque.length && c.telas && paginas) {
			const regex = telasDe(porque, paginas);

			if (regex) [env, nota] = [{ TELAS: regex }, 'telas ' + regex];
		}

		return { checagem: c, porque, env, nota };
	}).filter((e) => e.porque.length);
}

// só o CSS ou o HTML de algumas janelas: o REGEX das telas delas. '' : todas
function telasDe(arquivos, paginas) {
	const nomes = new Set();

	for (const a of arquivos) {
		const delas = paginas.filter((p) => p.arquivos.includes(a));

		// o que não é de uma página (o manifest, o ui-states), ou é de quase todas
		if (!delas.length || delas.length > paginas.length / 2) return '';
		delas.forEach((p) => p.telas.forEach((t) => nomes.add(t)));
	}

	return nomes.size ? '^(' + [...nomes].join('|') + ')' : '';
}

// as páginas do painel: os arquivos que cada uma carrega e o começo do nome das telas dela no ui-states.js
function lerPaginas() {
	const { CHECKS } = require('./ui-states.js');
	const client = path.join(RAIZ, 'extension/client');

	return fs.readdirSync(client).filter((n) => /\.html$/.test(n)).map((n) => ({
		arquivos: ['extension/client/' + n].concat([...fs.readFileSync(path.join(client, n), 'utf8').matchAll(/(?:src|href)="([^":]+\.(?:js|css))"/g)].map((m) => path.posix.join('extension/client', m[1]))),
		telas: [...new Set(CHECKS.filter((c) => c[1].split('?')[0] === n).map((c) => c[0].split(':')[0]))]
	}));
}

function git(args) {
	const r = childProcess.spawnSync('git', args, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1 << 28 });

	if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + String(r.stderr || r.error || '').trim());

	return r.stdout;
}

// os commits do branch, o que está na árvore e os arquivos novos. o que mudou de nome conta com os dois
function mudou(desde) {
	let base;

	try {
		base = git(['merge-base', desde, 'HEAD']).trim();
	} catch (err) {
		sair(2, 'não achei de onde comparar (' + desde + '): rode "git fetch origin main", ou passe --desde=REF, --rapidas ou --tudo.\n' + err.message);
	}

	const lista = git(['diff', '--name-only', '--no-renames', '-z', base]) + git(['ls-files', '--others', '--exclude-standard', '-z']);

	return [...new Set(lista.split('\0').filter(Boolean))].sort();
}

// ---------------------------------------------------------------
// o que elas precisam
// ---------------------------------------------------------------

function modulosGlobais() {
	const r = childProcess.spawnSync('npm root -g', { shell: true, encoding: 'utf8' });

	return [process.env.NODE_PATH, r.status === 0 ? r.stdout.trim() : ''].filter(Boolean).join(path.delimiter);
}

function falta(modulo, nodePath) {
	try {
		require.resolve(modulo, { paths: [__dirname].concat(nodePath.split(path.delimiter)) });

		return false;
	} catch (err) {
		return !nodePath.split(path.delimiter).some((p) => p && fs.existsSync(path.join(p, modulo)));
	}
}

// o instantâneo 827102 do Chromium 88, conferido pelo sha256
const CHROMIUM_88 = {
	linux: ['Linux_x64', 'chrome-linux', 'chrome', 'e2720836e44063796a9be3c9fa6522a753f92a7ed5e3686a5e9246b0e45cf161'],
	darwin: ['Mac', 'chrome-mac', 'Chromium.app/Contents/MacOS/Chromium', '9e053a67e2be04c39ab51021aff30010681d2e9c616a3b8195a9ae32c5aed3b5'],
	win32: ['Win_x64', 'chrome-win', 'chrome.exe', '2da638ef626446141b7a4e463e270dfd7053327ca6f3bf128588e96d1ff6ce48']
};

function chromium88() {
	const [sistema, nome, programa, sha] = CHROMIUM_88[process.platform] || sair(2, 'não há um Chromium 88 para este sistema: passe o caminho de um em --chromium=');
	const pasta = path.join(os.homedir(), '.cache', 'o-padeiro', 'chromium-88');
	const pronto = path.join(pasta, nome, programa);

	if (fs.existsSync(pronto)) return pronto;

	// numa pasta à parte, que só troca de nome inteira: o Ctrl+C no meio não deixa um pela metade
	fs.mkdirSync(path.dirname(pasta), { recursive: true });

	const parte = fs.mkdtempSync(pasta + '-baixando-');
	const zip = path.join(parte, 'chromium.zip');

	console.log('baixando o Chromium 88 (140 MB) para ' + pasta + ' …');
	try {
		childProcess.execFileSync('curl', ['-fsSL', '-o', zip, 'https://storage.googleapis.com/chromium-browser-snapshots/' + sistema + '/827102/' + nome + '.zip'], { stdio: 'inherit' });

		const veio = require('crypto').createHash('sha256').update(fs.readFileSync(zip)).digest('hex');

		if (veio !== sha) throw new Error('o arquivo que veio não é o esperado (sha256 ' + veio + ')');
		if (process.platform === 'win32') childProcess.execFileSync('tar', ['-xf', zip, '-C', parte], { stdio: 'inherit' });
		else childProcess.execFileSync('unzip', ['-q', zip, '-d', parte], { stdio: 'inherit' });
		fs.unlinkSync(zip);
		fs.rmSync(pasta, { recursive: true, force: true });
		fs.renameSync(parte, pasta);
	} catch (err) {
		fs.rmSync(parte, { recursive: true, force: true });
		sair(1, 'não deu para baixar o Chromium 88: ' + err.message);
	}

	return pronto;
}

// ---------------------------------------------------------------
// rodar
// ---------------------------------------------------------------

const rodando = new Set();
let parando = false; // o Ctrl+C: nenhuma outra começa

function segundos(ms) {
	return ms >= 60000 ? Math.floor(ms / 60000) + ' min ' + String(Math.round(ms / 1000) % 60).padStart(2, '0') + ' s' : (ms / 1000).toFixed(1).replace('.', ',') + ' s';
}

// o da tabela, redondo
function duracao(s) {
	return s >= 90 ? Math.round(s / 60) + ' min' : s + ' s';
}

// o processo e os filhos dele: cada checagem é a dona do seu grupo (no Windows, o taskkill acha a árvore)
function matar(filho, sinal) {
	try {
		if (process.platform === 'win32') childProcess.spawnSync('taskkill', ['/PID', String(filho.pid), '/T', '/F']);
		else process.kill(-filho.pid, sinal);
	} catch (err) { } // já saiu
}

// o SIGTERM deixa o Playwright fechar o navegador, que não é do grupo; quem não sai em 3 s sai à força
function encerrar(filho) {
	matar(filho, 'SIGTERM');

	return setTimeout(() => matar(filho, 'SIGKILL'), 3000);
}

function rodarUma(escolha, o) {
	const c = escolha.checagem;
	const args = [];
	// SO e TELAS esquecidos no terminal pulariam casos calados: só os da escolha valem
	const env = Object.assign({}, process.env, { NODE_PATH: o.nodePath, SO: '', TELAS: '' }, escolha.env);
	const prazo = (c.prazo || Math.max(PRAZO_MINIMO, c.tempo * VEZES_O_TEMPO)) * 1000;

	if (o.dia) {
		env.DIA = o.dia;
		args.push('-r', path.join(__dirname, 'outro-dia.js'));
	}
	if (o.chromium && c.navegador) {
		env.PAD_CHROMIUM = o.chromium;
		args.push('-r', path.join(__dirname, 'chromium-escolhido.js'));
	}
	args.push(path.join(path.dirname(TABELA), c.script + '.js'));

	return new Promise((resolve) => {
		const comeco = Date.now();
		const saida = [];
		const filho = childProcess.spawn(process.execPath, args, { cwd: RAIZ, env, stdio: ['ignore', 'pipe', 'pipe'], detached: process.platform !== 'win32', windowsHide: true });
		let passou = false;
		let forca = null;
		const relogio = setTimeout(() => {
			passou = true;
			forca = encerrar(filho);
		}, prazo);
		const fim = (motivo) => {
			clearTimeout(relogio);
			clearTimeout(forca);
			rodando.delete(filho);
			matar(filho, 'SIGKILL'); // o neto que ficou
			filho.stdout.destroy();
			filho.stderr.destroy();
			resolve({ escolha, ms: Date.now() - comeco, motivo: passou ? 'passou do prazo de ' + segundos(prazo) : motivo, saida: Buffer.concat(saida).toString('utf8') });
		};

		rodando.add(filho);
		filho.stdout.on('data', (d) => saida.push(d));
		filho.stderr.on('data', (d) => saida.push(d));
		filho.on('error', (err) => fim('não começou: ' + err.message));
		// o exit, e não o close: um neto vivo segura a saída aberta. o que ela já escreveu chega antes do setImmediate
		filho.on('exit', (codigo, sinal) => setTimeout(fim, 50, codigo === 0 ? '' : sinal ? 'saiu pelo sinal ' + sinal : 'saiu com ' + codigo));
	});
}

// a mais longa primeiro; a do Node, que ocupa um núcleo inteiro, leva duas vagas; as que medem tempo, uma por vez, no fim
async function rodarTodas(escolhas, o, pronta) {
	const peso = (e) => Math.min(o.juntas, e.checagem.navegador ? 1 : 2);
	const espera = escolhas.filter((e) => !e.checagem.sozinha).sort((a, b) => b.checagem.tempo - a.checagem.tempo);
	const feitas = [];
	const uma = async (e) => {
		const r = await rodarUma(e, o);

		feitas.push(r);
		pronta(r);
	};

	await new Promise((resolve) => {
		let vagas = o.juntas;
		const anda = () => {
			for (let i = 0; i < espera.length && !parando; i++) {
				if (peso(espera[i]) > vagas) continue;

				const e = espera.splice(i--, 1)[0];

				vagas -= peso(e);
				uma(e).then(() => {
					vagas += peso(e);
					anda();
				});
			}
			if (!espera.length && vagas === o.juntas) resolve();
		};

		anda();
	});
	for (const e of escolhas.filter((x) => x.checagem.sozinha)) if (!parando) await uma(e);

	return feitas;
}

// ---------------------------------------------------------------
// o pedido
// ---------------------------------------------------------------

function sair(codigo, texto) {
	console.error(texto);
	process.exit(codigo);
}

function lerPedido(argv) {
	const o = { nomes: [], juntas: Math.max(2, Math.min(os.cpus().length * 2, Math.floor(os.totalmem() / 1e9))) }; // até 1 GB por navegador

	for (const a of argv) {
		const m = /^--([a-z]+)(?:=(.*))?$/.exec(a);
		const com = m && m[2] !== undefined;

		if (!m) {
			if (a[0] === '-') sair(2, 'não conheço ' + a + ' (o uso está no começo do rodar.js).');
			o.nomes.push(a.replace(/^.*[\\\/]/, '').replace(/\.js$/, ''));
		} else if (/^(tudo|rapidas|quais)$/.test(m[1]) && !com) o[m[1]] = true;
		else if (m[1] === 'layout') o.layout = com ? m[2] : true;
		else if (/^(dia|chromium|desde)$/.test(m[1]) && m[2]) o[m[1]] = m[2];
		else if (m[1] === 'juntas' && /^[1-9]\d*$/.test(m[2] || '')) o.juntas = Number(m[2]);
		else sair(2, 'não entendi ' + a + ' (o uso está no começo do rodar.js).');
	}
	if (o.dia && !/^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(o.dia)) sair(2, 'o dia é assim: --dia=2027-01-01');
	if (o.chromium && o.chromium !== '88' && !fs.existsSync(o.chromium)) sair(2, 'não achei o Chromium em ' + o.chromium);

	return o;
}

function resumir(lista) {
	const nomes = lista.map((a) => a.replace(/^extension\//, ''));

	return nomes.slice(0, 3).join(', ') + (nomes.length > 3 ? ' e mais ' + (nomes.length - 3) : '');
}

function montar(o) {
	const { CHECAGENS, FORA } = require(TABELA);
	const todas = (porque) => CHECAGENS.map((checagem) => ({ checagem, porque: [], nota: porque, env: {} }));
	let escolhas;

	if (o.tudo || o.rapidas || o.nomes.length) {
		escolhas = todas('').filter((e) => !o.rapidas || !e.checagem.navegador);
		for (const n of o.nomes) {
			if (FORA[n]) sair(2, n + ' fica fora daqui: ' + FORA[n]);
			if (!CHECAGENS.some((c) => c.script.includes(n))) sair(2, 'nenhuma checagem com "' + n + '" no nome.');
		}
		if (o.nomes.length) escolhas = escolhas.filter((e) => o.nomes.some((n) => (CHECAGENS.some((c) => c.script === n) ? e.checagem.script === n : e.checagem.script.includes(n))));
		if (o.nomes.length && !escolhas.length) sair(2, 'as checagens com esse nome usam o navegador: não vão com --rapidas.');
	} else {
		const mudados = mudou(o.desde || 'origin/main');
		const usaTelas = CHECAGENS.some((c) => c.telas);
		const paginas = usaTelas ? lerPaginas() : [];

		if (!mudados.length && typeof o.layout !== 'string') {
			console.log('nada mudou contra ' + (o.desde || 'origin/main') + '.');
			process.exit(0);
		}
		escolhas = escolher(CHECAGENS, mudados, paginas);

		// o .js de uma janela, com --layout: as telas dela
		if (o.layout === true) {
			const deJanela = mudados.filter((a) => paginas.some((p) => p.arquivos.includes(a)));

			if (deJanela.length) {
				CHECAGENS.filter((c) => c.telas).forEach((checagem) => {
					const porque = [...new Set(deJanela.concat(cobertos(checagem.cobre, mudados)))];
					const regex = telasDe(porque, paginas);

					escolhas = escolhas.filter((e) => e.checagem !== checagem).concat({ checagem, porque, env: regex ? { TELAS: regex } : {}, nota: regex ? 'telas ' + regex : '' });
				});
			}
		}

		const cobre = (a) => escolhas.some((e) => !e.checagem.geral && e.porque.includes(a));
		const sem = mudados.filter((a) => !cobre(a));
		const deTodas = mudados.filter((a) => paginas.length && paginas.filter((p) => p.arquivos.includes(a)).length > paginas.length / 2);

		console.log(mudados.length + (mudados.length === 1 ? ' arquivo mudou' : ' arquivos mudaram') + ' contra ' + (o.desde || 'origin/main') + '.');
		if (sem.length) console.log('sem um teste próprio: ' + resumir(sem));
		if (deTodas.length) console.log('de quase todas as janelas: ' + resumir(deTodas) + ' (o --tudo passa pelos testes de todas)');
	}
	if (typeof o.layout === 'string') {
		// com nomes, só nas pedidas; sem eles, as seis
		const pedidas = o.nomes.length ? escolhas.map((e) => e.checagem).filter((c) => c.telas) : [];

		(pedidas.length ? pedidas : CHECAGENS.filter((c) => c.telas)).forEach((checagem) => {
			escolhas = escolhas.filter((e) => e.checagem !== checagem).concat({ checagem, porque: [], env: { TELAS: o.layout }, nota: 'telas ' + o.layout });
		});
	}

	return escolhas;
}

async function main() {
	const o = lerPedido(process.argv.slice(2));
	const escolhas = montar(o);
	const largura = Math.max(0, ...escolhas.map((e) => e.checagem.script.length));
	const detalhe = (e) => [e.nota, e.porque.length ? resumir(e.porque) : ''].filter(Boolean).join(' · ');

	if (!escolhas.length) return console.log('nenhuma checagem cobre isso.');
	if (o.quais) {
		escolhas.forEach((e) => console.log(('  ' + e.checagem.script.padEnd(largura) + '  ' + duracao(e.checagem.tempo).padEnd(8) + '  ' + detalhe(e)).trimEnd()));

		return;
	}

	o.nodePath = modulosGlobais();
	if (escolhas.some((e) => e.checagem.navegador)) {
		if (falta('playwright', o.nodePath)) sair(2, 'falta o Playwright (npm i -g playwright e npx playwright install chromium). sem navegador: --rapidas.');
		if (o.chromium === '88') o.chromium = chromium88();
		else if (o.chromium) o.chromium = path.resolve(o.chromium);
	}

	const comeco = Date.now();
	const parar = (codigo) => {
		const filhos = [...rodando];

		if (parando) return filhos.forEach((f) => matar(f, 'SIGKILL')); // o segundo Ctrl+C não espera
		parando = true;
		console.error('\nparando ' + filhos.length + ' …');
		filhos.forEach(encerrar);
		(function espera() {
			if (rodando.size) return setTimeout(espera, 50);
			process.exit(codigo);
		})();
	};

	process.on('SIGINT', () => parar(130));
	process.on('SIGTERM', () => parar(143));
	process.on('SIGHUP', () => parar(129));

	const feitas = await rodarTodas(escolhas, o, (r) => {
		if (parando) return;
		console.log((r.motivo ? '✗ ' : '✓ ') + r.escolha.checagem.script.padEnd(largura) + '  ' + segundos(r.ms) + (r.motivo ? '  ' + r.motivo : '') + (r.escolha.nota ? '  (' + r.escolha.nota + ')' : ''));
		if (r.motivo) console.log(r.saida.replace(/\s+$/, '').replace(/^/gm, '    '));
	});

	if (parando) return;

	const ruins = feitas.filter((r) => r.motivo).map((r) => r.escolha.checagem.script);

	console.log('');
	console.log(ruins.length ? ruins.length + ' de ' + feitas.length + ' falharam em ' + segundos(Date.now() - comeco) + ': ' + ruins.join(', ') : feitas.length + (feitas.length === 1 ? ' checagem passou' : ' checagens passaram') + ' em ' + segundos(Date.now() - comeco) + ' (nada disto é teste no After de verdade).');
	process.exitCode = ruins.length ? 1 : 0;
}

if (require.main === module) {
	main().catch((err) => sair(2, err.message));
} else {
	module.exports = { casa, cobertos, escolher, telasDe, lerPaginas, RAIZ };
}
