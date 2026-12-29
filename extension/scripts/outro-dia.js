/*

---------------------------------------------------------------
> os testes noutro dia (a virada do ano, meados do ano que vem)
---------------------------------------------------------------

Carregado antes de um teste, o relógio dele começa no dia pedido e anda normalmente: no Node, nos contextos do vm (o
host de verdade) e nas páginas do navegador (Playwright). O teste não muda. A data dos arquivos no disco de verdade é
a de hoje. Um teste que só passa num dia tem o ano escrito onde devia sair do relógio.

  DIA=2027-01-01 node -r ./extension/scripts/outro-dia.js extension/scripts/test-regras.js
  DIA=2027-01-01T00:10 …   (sem a hora: meio-dia)

*/

const Module = require('module');
const vm = require('vm');

const dia = process.env.DIA || '';
const inicio = new Date(/T/.test(dia) ? dia : dia + 'T12:00:00').getTime();

if (isNaN(inicio)) {
	console.error('outro-dia: falta o DIA (ex.: DIA=2027-01-01)');
	process.exit(1);
}

const diferenca = inicio - Date.now();

// roda dentro de cada lugar (o Node, o vm, a página): por isso não usa nada de fora
function adiantar(ms) {
	const Real = Date;
	const agora = Real.now.bind(Real);

	Real.now = () => agora() + ms;
	globalThis.Date = new Proxy(Real, {
		construct: (alvo, args, novo) => Reflect.construct(alvo, args.length ? args : [agora() + ms], novo === globalThis.Date ? alvo : novo),
		apply: () => new Real(agora() + ms).toString()
	});
}

const codigo = '(' + adiantar + ')(' + diferenca + ')';

adiantar(diferenca);

const criarContexto = vm.createContext;

vm.createContext = function (alvo) {
	const contexto = criarContexto.apply(vm, arguments);

	// o teste que põe o Date dele manda no relógio
	if (!alvo || !Object.prototype.hasOwnProperty.call(alvo, 'Date')) vm.runInContext(codigo, contexto);

	return contexto;
};
vm.runInNewContext = (fonte, alvo, opcoes) => vm.runInContext(fonte, vm.createContext(alvo || {}), opcoes);

const carregar = Module._load;

Module._load = function (nome) {
	const modulo = carregar.apply(this, arguments);

	if (nome === 'playwright' && !modulo.chromium.outroDia) {
		const abrir = modulo.chromium.launch.bind(modulo.chromium);

		modulo.chromium.outroDia = true;
		modulo.chromium.launch = async (opcoes) => {
			const browser = await abrir(opcoes);
			const novo = browser.newContext.bind(browser);

			browser.newContext = async (o) => {
				const contexto = await novo(o);

				await contexto.addInitScript(codigo);

				return contexto;
			};
			browser.newPage = async (o) => (await browser.newContext(o)).newPage();

			return browser;
		};
	}

	return modulo;
};
