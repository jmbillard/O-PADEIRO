#!/usr/bin/env node
/*

---------------------------------------------------------------
> O PADEIRO — conferir os webhooks reais contra o contrato
---------------------------------------------------------------

Lê com GET os três webhooks de verdade que O PROJETISTA usa (projetos-recentes, filmes-recentes e buscar) e confere
que a resposta ainda tem o formato do contrato (contrato/formato.js), o mesmo das respostas gravadas que o
test-contrato-dos-webhooks.js passa pelo código. É o passo do gestor antes de cada envio ao main: se o n8n mudou o
formato, o teste com as respostas gravadas não vê.

Não roda no CI. O script só faz GET, mas o de buscar não é só leitura no n8n: antes de responder, ele importa as mensagens
novas do Teams e apaga os arquivos já lidos, como em toda busca feita no painel. A URL de base vem do argumento, nunca do repositório (ele é público). Nada
da resposta é mostrado além dos nomes dos campos, dos tipos e da contagem.

uso: node extension/scripts/conferir-webhooks-reais.js <base dos webhooks>
     ex.: node extension/scripts/conferir-webhooks-reais.js https://n8n.exemplo.com/webhook
     (sai com 1 se algum webhook não respondeu ou mudou um campo que o padeiro usa; os campos novos só aparecem)

*/

const { execFileSync } = require('child_process');
const FORMATO = require('./contrato/formato');

const base = String(process.argv[2] || '').replace(/\/+$/, '');

if (!/^https?:\/\/\S+$/.test(base)) {
	console.log('uso: node extension/scripts/conferir-webhooks-reais.js <base dos webhooks, ex.: https://n8n.exemplo.com/webhook>');
	process.exit(2);
}

const WEBHOOKS = ['projetos-recentes', 'filmes-recentes', 'buscar'];

// pelo curl (segue o proxy do ambiente, como o host), com o URL num argumento à parte, nunca numa linha de comando
function ler(nome) {
	const out = execFileSync('curl', ['-sS', '--max-time', '60', '-H', 'Accept: application/json', '-w', '\n%{http_code}', base + '/' + nome], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
	const fim = out.lastIndexOf('\n');
	const status = out.slice(fim + 1).trim();

	if (status !== '200') throw new Error('HTTP ' + status);

	return JSON.parse(out.slice(0, fim));
}

(async function () {
	let falhas = 0;

	for (const nome of WEBHOOKS) {
		let data;

		try {
			data = ler(nome);
		} catch (err) {
			falhas++;
			console.log('✗ ' + nome + ': sem resposta (' + String(err && err.message ? err.message : err).split('\n')[0] + ')');
			continue;
		}

		const r = FORMATO.conferir(nome, data);
		const contagem = Object.keys(FORMATO[nome].listas).map((l) => l + ' ' + (Array.isArray(data[l]) ? data[l].length : '?')).join(', ');

		if (r.erros.length) {
			falhas++;
			console.log('✗ ' + nome + ' (' + contagem + '): o formato mudou');
			// o mesmo problema em muitos itens: uma linha por problema, com quantas vezes
			const vezes = {};

			r.erros.forEach((e) => {
				const k = e.replace(/\[\d+\]/, '[…]');

				vezes[k] = (vezes[k] || 0) + 1;
			});
			Object.keys(vezes).forEach((k) => console.log('    ' + k + (vezes[k] > 1 ? ' (' + vezes[k] + ' itens)' : '')));
		} else {
			console.log('✓ ' + nome + ' (' + contagem + ')');
		}
		r.novos.forEach((n) => console.log('    · ' + n + ': o contrato não diz (confira se o padeiro devia usar)'));
	}

	console.log(falhas ? '\n' + falhas + ' webhook(s) fora do contrato: atualize o código e contrato/ juntos.' : '\nos três webhooks seguem o contrato.');
	process.exit(falhas ? 1 : 0);
})();
