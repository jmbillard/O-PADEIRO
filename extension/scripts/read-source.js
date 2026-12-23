/*

---------------------------------------------------------------
> a leitura do código para as checagens do host
---------------------------------------------------------------

O que as checagens de extension/scripts/ repetiam, num lugar só:

- loadTypescript(nome): o pacote typescript (o da pasta ou o do npm root -g). Sem ele a checagem não confere nada,
  então sai com 1 e diz como instalar (antes saía com 0 e "nada conferido", e passava sem olhar);
- readText(file): o texto de um arquivo em UTF-8 ou UTF-16 (o JSON lib.js do host é UTF-16 LE com BOM), sem o
  BOM. Lido como UTF-8, um arquivo UTF-16 vira lixo com um zero a cada letra e nenhuma checagem acha nada nele;
- readSource(file): o readText com os #include, #target… em branco (a contagem das linhas fica a mesma);
- hostFiles(): os arquivos do host/index.jsx, na ordem dos #include (e o próprio index.jsx).

*/

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadTypescript(nome) {
	try {
		return require('typescript');
	} catch (err) {
		try {
			return require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'typescript'));
		} catch (err2) {
			console.log(nome + ': falta o pacote typescript, e sem ele nada é conferido. instale com "npm i -g typescript" e rode de novo.');
			process.exit(1);
		}
	}
}

// UTF-16 sem BOM: um zero em quase toda posição par (BE) ou ímpar (LE) do começo
function utf16WithoutBom(buf) {
	const n = Math.min(buf.length, 512) & ~1;
	let even = 0;
	let odd = 0;

	for (let i = 0; i < n; i += 2) {
		if (buf[i] === 0) even++;
		if (buf[i + 1] === 0) odd++;
	}

	if (n < 4) return '';
	if (odd > n / 2 * 0.4 && even === 0) return 'le';
	if (even > n / 2 * 0.4 && odd === 0) return 'be';

	return '';
}

function swapBytes(buf) {
	const out = Buffer.from(buf.slice(0, buf.length & ~1));

	return out.swap16();
}

function readText(file) {
	const buf = fs.readFileSync(file);

	if (buf[0] === 0xff && buf[1] === 0xfe) return buf.slice(2).toString('utf16le');
	if (buf[0] === 0xfe && buf[1] === 0xff) return swapBytes(buf.slice(2)).toString('utf16le');

	const semBom = utf16WithoutBom(buf);

	if (semBom === 'le') return buf.toString('utf16le');
	if (semBom === 'be') return swapBytes(buf).toString('utf16le');

	return buf.toString('utf8').replace(/^\uFEFF/, '');
}

function readSource(file) {
	return readText(file).replace(/^#(include|target|targetengine|script).*$/gm, '');
}

function hostFiles() {
	const host = path.join(ROOT, 'host');
	const index = path.join(host, 'index.jsx');
	const list = [index];

	readText(index).split('\n').forEach(function (line) {
		const m = line.match(/^#include\s+"([^"]+)"/);

		if (m) list.push(path.resolve(host, m[1]));
	});

	return list;
}

module.exports = { ROOT, loadTypescript, readText, readSource, hostFiles };
