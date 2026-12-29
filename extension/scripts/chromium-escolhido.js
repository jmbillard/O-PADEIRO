/*

---------------------------------------------------------------
> os testes noutro Chromium (o do After 2022 é o 88)
---------------------------------------------------------------

Carregado antes de um teste, o Playwright abre o Chromium deste caminho. O teste não muda. Quem baixa o 88 e carrega
isto é o rodar.js (--chromium=88 ou --chromium=/caminho/do/chrome); à mão:

  PAD_CHROMIUM=/caminho/do/chrome node -r ./extension/scripts/chromium-escolhido.js extension/scripts/test-barra.js

*/

const fs = require('fs');
const Module = require('module');

const caminho = process.env.PAD_CHROMIUM || '';

if (!caminho || !fs.existsSync(caminho)) {
	console.error('chromium-escolhido: o PAD_CHROMIUM não aponta para um arquivo: ' + (caminho || '(vazio)'));
	process.exit(1);
}

const carregar = Module._load;

Module._load = function (nome) {
	const modulo = carregar.apply(this, arguments);

	if (nome === 'playwright' && !modulo.chromium.escolhido) {
		const abrir = modulo.chromium.launch.bind(modulo.chromium);

		modulo.chromium.escolhido = true;
		modulo.chromium.launch = (opcoes) => abrir(Object.assign({}, opcoes, { executablePath: caminho }));
	}

	return modulo;
};
