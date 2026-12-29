#!/usr/bin/env node
/*

---------------------------------------------------------------
> a tabela das checagens (bateria.js) está inteira
---------------------------------------------------------------

- todo test-* e check-* de extension/scripts/ está na tabela, uma vez, e todo nome dela existe;
- todo arquivo de extension/client/js, extension/host e extension/regras é coberto por alguma, fora as que leem o
  repositório inteiro (geral);
- todo padrão da tabela ainda acha algum arquivo (o que mudou de nome);
- quem usa o Playwright está como navegador: o --rapidas roda sem ele.

uso: node extension/scripts/check-bateria.js   (sai com 1 se achar algum problema)

*/

const fs = require('fs');
const path = require('path');
const { CHECAGENS, FORA } = require('./bateria');
const { casa } = require('./rodar');

const RAIZ = path.resolve(__dirname, '../..');
const problemas = [];

function andar(dir) {
	return fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).reduce((out, e) => out.concat(e.isDirectory() ? (e.name === 'node_modules' || e.name === '.git' ? [] : andar(path.posix.join(dir, e.name))) : path.posix.join(dir, e.name)), []);
}

const arquivos = andar('extension').concat(andar('docs'), fs.readdirSync(RAIZ));
const scripts = fs.readdirSync(__dirname).filter((n) => /\.js$/.test(n)).map((n) => n.replace(/\.js$/, ''));
const nomes = CHECAGENS.map((c) => c.script);

scripts.filter((n) => /^(test|check)-/.test(n) && !nomes.includes(n) && !FORA[n]).forEach((n) => problemas.push(n + ': falta uma linha na tabela (extension/scripts/bateria.js)'));
nomes.concat(Object.keys(FORA)).forEach((n, i, todos) => {
	if (!scripts.includes(n)) problemas.push(n + ': está na tabela, e o script não existe');
	if (todos.indexOf(n) !== i) problemas.push(n + ': está duas vezes na tabela');
});

CHECAGENS.forEach((c) => {
	if (!(c.tempo > 0)) problemas.push(c.script + ': falta o tempo');
	c.cobre.concat(c.parte ? c.parte.cobre : []).filter((p) => !arquivos.some((a) => casa(p, a))).forEach((p) => problemas.push(c.script + ': nenhum arquivo é ' + p));

	if (!scripts.includes(c.script)) return;

	const fonte = fs.readFileSync(path.join(__dirname, c.script + '.js'), 'utf8');
	const usa = /require\('playwright'\)|\brodarTelas\(/.test(fonte);

	if (usa !== !!c.navegador) problemas.push(c.script + (usa ? ': usa o Playwright e não está como navegador' : ': está como navegador e não usa o Playwright'));
	if (/\brodarTelas\(/.test(fonte) !== !!c.telas) problemas.push(c.script + ': o telas da tabela não bate com o rodarTelas do script');
});

const proprias = CHECAGENS.filter((c) => !c.geral);

arquivos.filter((a) => /^extension\/(client\/js|host|regras)\//.test(a)).forEach((a) => {
	if (!proprias.some((c) => c.cobre.some((p) => casa(p, a)))) problemas.push(a + ': nenhuma checagem cobre');
});

if (problemas.length) {
	console.log(problemas.join('\n') + '\n\n' + problemas.length + ' problema(s) na tabela das checagens.');
	process.exit(1);
}

console.log('a tabela tem as ' + nomes.length + ' checagens, e todo arquivo do painel, do host e das regras é coberto.');
