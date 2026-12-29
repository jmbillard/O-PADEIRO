/*

---------------------------------------------------------------
> A FORMINHA: o input, o separador, a dica e o desfazer do lote
---------------------------------------------------------------

Os casos da janela, no navegador com o mock-host.js (não é o After de verdade):

  - o --- como padrão do separador; quem já mexeu nele neste computador continua com o dele, também vazio;
  - a dica quando sobra ou falta uma parte (ou uma linha, com o separador vazio);
  - o texto colado com espaço ou tab na linha vazia: o botão, a tabela e o que vai ao host batem, como n'A FORMA;
  - os nomes do texto de antes, que chegam atrasados, não entram; apagar o input limpa os nomes na hora;
  - o foco no input ao abrir; a tabela à vista na janela mínima;
  - o fim: a contagem, o Desfazer num clique, o que falhou por extenso e a recusa com outro projeto aberto; o foco no fim
    (A FORMINHA e A FORMA) e a produção sem templates d'A FORMA (U4, U13).

  NODE_PATH=$(npm root -g) node extension/scripts/test-forminha.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CHECKS, CLIENT, prepareContext } = require('./ui-states');

let passed = 0;
let failed = 0;
let browser;

const TRES = 'JOÃO GOMES\n---\nCANTOR\n\nMARIA LUZ\n---\nREPÓRTER\n\nTONI REIS\n---\nCHEF';
const guardou = (sep) => ({ init: (v) => localStorage.setItem('pad.duplicar.sep', v), arg: sep });
const LINHAS = guardou(''); // o separador vazio: uma linha por layer

async function open(opts) {
	const o = opts || {};
	const context = await browser.newContext({ viewport: o.size || { width: 460, height: 600 }, reducedMotion: 'reduce' });

	await prepareContext(context);
	if (o.init) await context.addInitScript(o.init, o.arg);

	const page = await context.newPage();

	page.erros = [];
	page.on('pageerror', (e) => page.erros.push(e.message));
	await page.goto(CLIENT + (o.url || 'light.html?mock'));
	await page.waitForTimeout(700);
	// as chamadas ao host, na ordem
	await page.evaluate(() => {
		window.CHAMADAS = [];

		const antes = PAD_MOCK_HOST.call;

		PAD_MOCK_HOST.call = (m, a) => {
			window.CHAMADAS.push([m, a]);

			return antes(m, a);
		};
	});

	return page;
}

async function check(name, opts, fn) {
	const page = await open(opts);

	try {
		await fn(page);
		assert.deepStrictEqual(page.erros, [], 'erro na página');
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed++;
		console.log('✗ ' + name + '\n    ' + String(err.message).split('\n').slice(0, 12).join('\n    '));
	} finally {
		await page.context().close();
	}
}

const texto = (page, id) => page.$eval('#' + id, (e) => (e.hidden || !e.getClientRects().length ? '' : e.innerText.replace(/\s+/g, ' ').trim()));
const chamadas = (page, m) => page.evaluate((x) => window.CHAMADAS.filter((c) => c[0] === x).map((c) => c[1]), m);
const digita = async (page, t) => {
	await page.fill('#lt-input', t);
	await page.waitForTimeout(800);
};
const duplica = async (page, t) => {
	await digita(page, t || TRES);
	await page.click('#lt-go');
	await page.waitForFunction(() => document.getElementById('duplicar').classList.contains('is-done'));
	await page.waitForTimeout(750); // o clique que cai logo depois do fim não vale (clique duplo)
};

(async () => {
	browser = await chromium.launch();

	/* ---------- os nomes: a resposta atrasada ---------- */

	// o duplicarPlan fica preso até o teste responder: PLANOS[i].responde() dá a cada versão o nome "N:" + texto dela
	const prendeNomes = (p) => p.evaluate(() => {
		const antes = PAD_MOCK_HOST.call;

		window.PLANOS = [];
		PAD_MOCK_HOST.call = (m, a) => (m !== 'duplicarPlan' ? antes(m, a) : new Promise((ok, erro) => {
			window.PLANOS.push({
				responde: () => ok({ names: a.versions.map((v) => ({ name: 'N:' + v.join('+'), taken: false })), existing: [] }),
				erra: (msg) => erro(new Error(msg))
			});
		}));
		window.ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));
		window.ESCREVE = (t) => {
			const i = document.getElementById('lt-input');

			i.value = t;
			i.dispatchEvent(new Event('input'));
		};
		window.NOMES = () => Array.from(document.querySelectorAll('#lt-rows .fl-new')).map((i) => i.value || i.placeholder);
	});

	await check('os nomes do texto de antes não entram: nem na pausa do texto novo, nem depois da resposta dele', LINHAS, async (p) => {
		await prendeNomes(p);
		assert.deepStrictEqual(await p.evaluate(async () => {
			const visto = [];

			ESCREVE('ANA');
			await ESPERA(300);
			ESCREVE('ANA\n\nBIA');
			PLANOS[0].responde();
			await ESPERA(20); // ainda na pausa
			visto.push(NOMES().indexOf('N:ANA'));
			await ESPERA(300);
			ESCREVE('ANA\n\nBIA\n\nLEO');
			await ESPERA(300);
			PLANOS[2].responde();
			await ESPERA(20);
			PLANOS[1].erra('#PAD_058 - atrasado');
			await ESPERA(20);
			visto.push(NOMES(), document.getElementById('fw-status').textContent, PLANOS.length);

			return visto;
		}), [-1, ['N:ANA', 'N:BIA', 'N:LEO'], '', 3]);
	});

	await check('apagar o input limpa os nomes na hora: o texto seguinte não nasce com o nome do que saiu', LINHAS, async (p) => {
		await prendeNomes(p);
		assert.deepStrictEqual(await p.evaluate(async () => {
			ESCREVE('ANA');
			await ESPERA(300);
			PLANOS[0].responde();
			await ESPERA(20);

			const antes = NOMES();

			ESCREVE('');
			ESCREVE('BIA');

			return [antes, NOMES().indexOf('N:ANA')];
		}), [['N:ANA'], -1]);
	});

	await check('o erro dos nomes aparece no rodapé, e a comp relida no meio da pausa pede os nomes uma vez só', LINHAS, async (p) => {
		await prendeNomes(p);
		assert.deepStrictEqual(await p.evaluate(async () => {
			ESCREVE('ANA');
			await ESPERA(300);
			PLANOS[0].erra('#PAD_058 - sem os nomes');
			await ESPERA(20);

			const erro = /sem os nomes/.test(document.getElementById('fw-status').textContent);

			ESCREVE('BIA');
			document.getElementById('lt-reread').click();
			await ESPERA(500);

			return [erro, PLANOS.length];
		}), [true, 2]);
	});

	/* ---------- o separador ---------- */

	await check('quem nunca mexeu: o --- separa o texto de cada layer, sem avisos', null, async (p) => {
		assert.strictEqual(await p.inputValue('#lt-sep'), '---');
		assert.ok((await p.getAttribute('#lt-input', 'placeholder')).includes('uma linha com ---'));
		await digita(p, TRES);
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 3');
		assert.strictEqual(await p.locator('#lt-rows .is-warn').count(), 0);
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		assert.strictEqual(await p.evaluate(() => localStorage.getItem('pad.duplicar.sep')), null, 'abrir não grava nada');
	});

	for (const [chave, valor] of [['pad.duplicar.sep', '//'], ['pad.light.sep', '//'], ['pad.duplicar.sep', '']]) {
		await check('quem guardou ' + JSON.stringify(valor) + ' em ' + chave + ' continua com ele', { init: ([k, v]) => localStorage.setItem(k, v), arg: [chave, valor] }, async (p) => {
			assert.strictEqual(await p.inputValue('#lt-sep'), valor);
		});
	}

	await check('as partes de cada layer têm várias linhas, e a dica diz a que falta e a que sobra', null, async (p) => {
		await digita(p, 'JOÃO\nGOMES\n---\nCANTOR\n\nMARIA');
		assert.strictEqual(await texto(p, 'lt-dica'), 'falta uma parte no bloco 2: o layer 2 (APRESENTADORA) fica escondido nessa versão.');
		await digita(p, 'JOÃO\nGOMES\n---\nCANTOR\n---\nSP');
		assert.strictEqual(await texto(p, 'lt-dica'), 'sobra uma parte no bloco 1 (SP): são 2 layers.');
		await digita(p, 'JOÃO\nGOMES\n---\nCANTOR');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
	});

	/* ---------- a dica ---------- */

	await check('sobra uma linha: diz o bloco e a linha, e some quando o texto se acerta', LINHAS, async (p) => {
		await digita(p, 'JOÃO\nCANTOR\n\nMARIA\nREPÓRTER\nSÃO PAULO');
		assert.strictEqual(await texto(p, 'lt-dica'), 'sobra uma linha no bloco 2 (SÃO PAULO): são 2 layers.');
		assert.strictEqual(await p.locator('#lt-go').isDisabled(), false, 'Duplicar continua liberado');
		await digita(p, 'JOÃO\nCANTOR\n\nMARIA\nREPÓRTER');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
	});

	await check('sobram duas linhas, falta uma e o primeiro campo vazio: a dica diz o que é', LINHAS, async (p) => {
		await digita(p, 'JOÃO\nCANTOR\nSP\nBR');
		assert.ok(/^sobram 2 linhas no bloco 1 \(SP \/ BR\): são 2 layers\./.test(await texto(p, 'lt-dica')), await texto(p, 'lt-dica'));
		await digita(p, 'JOÃO\nCANTOR\n\nMARIA');
		assert.strictEqual(await texto(p, 'lt-dica'), 'falta uma linha no bloco 2: o layer 2 (APRESENTADORA) fica escondido nessa versão.');
		await digita(p, '\nCANTOR');
		assert.strictEqual(await texto(p, 'lt-dica'), 'o bloco 1 não tem texto para o layer 1 (ANA MARIA): ele fica escondido nessa versão.');
	});

	await check('a linha com cara de HTML entra na dica como texto', null, async (p) => {
		await digita(p, 'A\n---\nB\n---\n<img src=x onerror=alert(1)>');
		assert.strictEqual(await p.locator('#lt-dica img').count(), 0);
		assert.ok((await texto(p, 'lt-dica')).includes('<img src=x'));
	});

	await check('a dica espera a digitação parar para aparecer', null, async (p) => {
		// os dois relógios são da página: a ordem deles não depende da carga da máquina
		const visto = await p.evaluate(async () => {
			const i = document.getElementById('lt-input');
			const olha = (ms) => new Promise((r) => setTimeout(() => r(!document.getElementById('lt-dica').hidden), ms));

			i.value = 'JOÃO\n---\nCANTOR\n---\nSP';
			i.dispatchEvent(new Event('input'));

			return [await olha(200), await olha(600)];
		});

		assert.deepStrictEqual(visto, [false, true]);
	});

	await check('digitando três versões tecla a tecla, a dica não fala do bloco do cursor; parou ou saiu do input, fala', null, async (p) => {
		await p.evaluate(() => {
			const d = document.getElementById('lt-dica');

			window.VISTAS = [];
			new MutationObserver(() => { if (!d.hidden) window.VISTAS.push(d.innerText); }).observe(d, { attributes: true, childList: true });
		});
		await p.focus('#lt-input');
		for (const bloco of ['JOÃO\n---\nCANTOR', 'MARIA\n---\nREPÓRTER', 'TONI']) {
			for (const linha of bloco.split('\n')) {
				await p.keyboard.type(linha);
				await p.waitForTimeout(600); // mais que a espera da dica, menos que o "parou de digitar"
				await p.keyboard.press('Enter');
			}
			await p.keyboard.press('Enter');
		}
		await p.keyboard.press('Backspace');
		await p.waitForTimeout(600);
		assert.deepStrictEqual(await p.evaluate(() => window.VISTAS), [], 'nada enquanto digita');
		await p.focus('#lt-reread');
		await p.waitForTimeout(600);
		assert.ok(/^falta uma parte no bloco 3: o layer 2 /.test(await texto(p, 'lt-dica')), 'saiu do input: ' + await texto(p, 'lt-dica'));

		// a dica que já está à vista não some enquanto a pessoa corrige o bloco dela
		await p.focus('#lt-input');
		await p.keyboard.press('Control+End');
		await p.keyboard.type(' ');
		assert.ok(/^falta uma parte no bloco 3/.test(await texto(p, 'lt-dica')), 'corrigindo');
		await p.keyboard.type('---\nCHEF');
		assert.strictEqual(await texto(p, 'lt-dica'), '', 'corrigido');

		// o bloco 1, com o cursor no 3: fala; e sem tecla por 2 s, fala do bloco do cursor também
		await digita(p, '');
		await p.keyboard.type('JOÃO\n\nMARIA');
		await p.waitForTimeout(700);
		assert.ok(/^falta uma parte no bloco 1/.test(await texto(p, 'lt-dica')), 'outro bloco: ' + await texto(p, 'lt-dica'));
		await digita(p, '');
		await p.keyboard.type('JOÃO');
		await p.waitForTimeout(700);
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		await p.waitForTimeout(2200);
		assert.ok(/^falta uma parte no bloco 1/.test(await texto(p, 'lt-dica')), 'parou: ' + await texto(p, 'lt-dica'));
	});

	await check('com 1 layer o bloco inteiro vai para ele: sem dica, também com ---', { url: 'light.html?mock=onelayer' }, async (p) => {
		await digita(p, 'A\n---\nB\nC');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 1');
	});

	/* ---------- os blocos (U1) ---------- */

	const COLADO = 'ANA\nDIRETORA\n \nBRUNO\nREPÓRTER\n\t\nCARLA\nAPRESENTADORA\n\n \n\n';

	await check('colado de uma planilha (espaço ou tab na linha vazia): botão, tabela e host com 3 versões', LINHAS, async (p) => {
		await digita(p, COLADO);
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 3');
		assert.strictEqual(await p.locator('#lt-rows .fl-row').count(), 3);
		await duplica(p, COLADO);
		assert.deepStrictEqual((await chamadas(p, 'duplicar')).map((a) => a.versions[0]), [['ANA', 'DIRETORA'], ['BRUNO', 'REPÓRTER'], ['CARLA', 'APRESENTADORA']]);
	});

	await check('o mesmo texto n\'A FORMA dá o mesmo número', { url: 'index.html?mock', size: { width: 1000, height: 800 } }, async (p) => {
		await p.locator('.tree-row:visible', { hasText: 'LETTERING SOLTO' }).first().click();
		await p.waitForTimeout(500);
		await p.fill('#input', COLADO);
		await p.waitForTimeout(200);
		assert.strictEqual(await texto(p, 'btn-fill'), 'Preencher: 3');
	});

	await check('o exemplo que O CONFEITEIRO monta dos layers é um bloco só, também com um respiro no texto', { url: 'confeiteiro.html?mock', size: { width: 760, height: 900 } }, async (p) => {
		await p.evaluate(() => {
			const antes = PAD_MOCK_HOST.call;

			PAD_MOCK_HOST.call = async (m, a) => {
				const r = await antes(m, a);

				if (m === 'confeiteiroLayers') r.layers.forEach((l) => { if (l) l.text = 'TÍTULO\r \r\r\t\rTEXTO'; });

				return r;
			};
		});
		await CHECKS.find((c) => c[0] === 'criador')[2](p);
		await p.evaluate(() => {
			const s = document.getElementById('f-separator');

			s.value = '|'; // o separador de linha já junta as quebras de um texto
			s.dispatchEvent(new Event('input'));
			document.getElementById('btn-example').click();
		});
		await p.waitForTimeout(500);

		const exemplo = await p.inputValue('#f-example');

		assert.ok(/^TÍTULO\nTEXTO/.test(exemplo) && !/\n\s*\n/.test(exemplo), JSON.stringify(exemplo));
		assert.strictEqual(await p.evaluate(() => PAD_CONFIG_DO_TEMPLATE.blocos(document.getElementById('f-example').value).length), 1);
	});

	/* ---------- o foco e o tamanho mínimo ---------- */

	await check('abre com o foco no input', null, async (p) => {
		assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'lt-input');
	});

	// a comp sem layers escolhidos, até a pessoa escolher no After (ESCOLHEU)
	const ESCOLHE = { url: 'light.html?mock=nolayers' };
	const escolher = async (p) => {
		await p.evaluate(() => {
			const antes = PAD_MOCK_HOST.call;

			PAD_MOCK_HOST.call = (m, a) => (m === 'duplicarRead' ? Promise.resolve({ comp: 'X', id: 1, layers: [{ index: 1, name: 'a', text: 'A' }], parts: [{ text: 'X' }], nameLayer: false, separator: ' - ' }) : antes(m, a));
		});
		await p.waitForFunction(() => !document.getElementById('lt-input').disabled);
	};
	const foco = (p) => p.evaluate(() => document.activeElement.id);

	await check('o foco não sai de quem já clicou em outro lugar da janela', ESCOLHE, async (p) => {
		await p.focus('#lt-reread');
		await escolher(p);
		assert.strictEqual(await foco(p), 'lt-reread');
	});

	await check('com a pessoa no After, a janela não puxa o foco: ele entra no input quando ela vem', ESCOLHE, async (p) => {
		await p.evaluate(() => { document.hasFocus = () => false; });
		await escolher(p);
		assert.strictEqual(await foco(p), '');
		await p.evaluate(() => { delete document.hasFocus; window.dispatchEvent(new Event('focus')); });
		assert.strictEqual(await foco(p), 'lt-input');
	});

	await check('na janela mínima, com 2 a 8 layers e a dica que falta, os botões ficam na janela', { ...LINHAS, size: { width: 360, height: 380 } }, async (p) => {
		for (const n of [2, 4, 8]) {
			await p.evaluate((q) => {
				window.LAYERS = Array.from({ length: q }, (_, i) => ({ index: i + 1, name: 'l' + i, text: 'NOME COMPRIDO DE LAYER QUE OCUPA A LINHA TODA' }));
				if (window.TROCOU) return;
				window.TROCOU = true;

				const antes = PAD_MOCK_HOST.call;

				PAD_MOCK_HOST.call = (m, a) => (m === 'duplicarRead' ? Promise.resolve({ comp: 'X', id: 1, layers: window.LAYERS, parts: [{ text: 'X' }], nameLayer: false, separator: ' - ' }) : antes(m, a));
			}, n);
			await p.waitForFunction((q) => document.querySelectorAll('#lt-layers .lt-layer').length === q, n);

			const cheio = Array.from({ length: n }, (_, i) => 'T' + i).join('\n');

			// certo; falta uma; só a 1ª linha (com 8 layers, a dica mais comprida); o 1º layer vazio; sobram
			for (const t of [cheio, cheio + '\nUMA LINHA MUITO COMPRIDA QUE PASSA DE SESSENTA LETRAS MAIÚSCULAS E LARGAS', cheio.replace(/\n[^\n]*$/, ''), 'T0', '\n' + cheio.replace(/^[^\n]*\n/, ''), cheio + '\nA\nB']) {
				await digita(p, t + '\n\n' + cheio);

				const m = await p.evaluate(() => ({ botao: document.getElementById('lt-go').getBoundingClientRect().bottom, pagina: document.documentElement.scrollHeight, dica: document.getElementById('lt-dica').getBoundingClientRect().height, input: document.getElementById('lt-input-box').getBoundingClientRect().height, tabela: document.getElementById('lt-scroll').getBoundingClientRect().height }));

				assert.ok(m.botao <= 372 && m.pagina <= 380 && m.dica <= 34 && m.input >= 70 && m.tabela >= 48, n + ' layers, ' + JSON.stringify(t) + ': ' + JSON.stringify(m));
			}
		}
	});

	await check('na janela mínima a tabela mostra ao menos uma versão inteira, com a dica à vista', { ...LINHAS, size: { width: 360, height: 380 } }, async (p) => {
		for (const t of [TRES.replace(/---\n/g, ''), 'JOÃO GOMES\nCANTOR\nSÃO PAULO\n\nMARIA LUZ\nREPÓRTER']) {
			await digita(p, t);

			const m = await p.evaluate(() => {
				const c = (s) => document.querySelector(s).getBoundingClientRect();

				return { rola: c('#lt-scroll').height, linha: c('#lt-rows .fl-row').height, input: c('#lt-input-box').height, fim: c('#lt-table').bottom, rodape: c('#lt-go').top, pagina: document.documentElement.scrollHeight };
			});

			assert.ok(m.rola >= Math.min(m.linha, 60), 'a tabela: ' + JSON.stringify(m));
			assert.ok(m.input >= 70 && m.fim <= m.rodape && m.pagina <= 380, JSON.stringify(m));
		}
		assert.strictEqual(await texto(p, 'lt-dica'), 'sobra uma linha no bloco 1: SÃO PAULO fica de fora.');
	});

	/* ---------- o fim e o desfazer ---------- */

	await check('o fim diz quantas; Desfazer pede ao host o lote e devolve o texto', null, async (p) => {
		await duplica(p);
		assert.strictEqual(await texto(p, 'lt-progress-label'), 'Pronto · 3 versões criadas');
		assert.strictEqual(await texto(p, 'fw-status'), await p.evaluate(() => PAD_UTIL.undoKey) + ' desfaz uma por vez');
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 3');
		// as setas: a do Desfazer é curva (tem arco), a do voltar é reta; as duas para a esquerda
		assert.deepStrictEqual(await p.evaluate(() => ['lt-undo', 'lt-back'].map((id) => { const d = Array.from(document.querySelectorAll('#' + id + ' path')).map((x) => x.getAttribute('d')).join(''); return !!d && /a/i.test(d); })), [true, false]);

		const lotes = await chamadas(p, 'duplicar');

		assert.strictEqual(new Set(lotes.map((a) => a.lote)).size, 1, 'um lote só');
		assert.deepStrictEqual(lotes.map((a) => a.restam), [2, 1, 0]);
		await p.click('#lt-undo');
		await p.waitForTimeout(600);
		assert.deepStrictEqual(await chamadas(p, 'duplicarDesfazer'), [{ lote: lotes[0].lote }], 'um clique só');
		assert.strictEqual(await p.inputValue('#lt-input'), TRES);
		assert.strictEqual(await texto(p, 'fw-status'), '3 desfeitas · ' + await p.evaluate(() => PAD_UTIL.undoKey) + ' traz de volta');
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 3');
		assert.strictEqual(await texto(p, 'lt-undo'), '');
		assert.strictEqual(await p.inputValue('#lt-rows .fl-row:first-child .fl-new'), 'RDP - JOAO GOMES', 'o nome volta a ficar livre');
	});

	await check('uma versão só: tudo no singular', null, async (p) => {
		await duplica(p, 'JOÃO\n---\nCANTOR');
		assert.strictEqual(await texto(p, 'lt-progress-label'), 'Pronto · 1 versão criada');
		assert.strictEqual(await texto(p, 'fw-status'), await p.evaluate(() => PAD_UTIL.undoKey) + ' desfaz');
		await p.click('#lt-undo');
		await p.waitForTimeout(600);
		assert.ok(/^1 desfeita · /.test(await texto(p, 'fw-status')));
	});

	await check('digitou e duplicou depressa com uma linha sobrando: o resultado diz o que ficou de fora', { ...LINHAS, size: { width: 360, height: 380 } }, async (p) => {
		await p.focus('#lt-input');
		await p.keyboard.type('JOÃO\nCANTOR\n\nMARIA\nREPÓRTER\nSÃO PAULO');
		await p.waitForTimeout(500);
		assert.strictEqual(await texto(p, 'lt-dica'), '', 'ainda digitando');
		await p.keyboard.press('Control+Enter');
		await p.waitForFunction(() => document.getElementById('duplicar').classList.contains('is-done'));
		assert.strictEqual(await texto(p, 'lt-dica'), 'sobrou uma linha no bloco 2: SÃO PAULO ficou de fora.');
		assert.ok(await p.$eval('#lt-undo', (e) => e.getBoundingClientRect().bottom <= 380));
	});

	await check('uma não saiu: a tela fica com ela, a barra em 100%, e dá para tentar de novo', { init: () => { window.PAD_MOCK_DUPLICAR_FICAM = { 'RDP - TONI REIS': 'em uso' }; } }, async (p) => {
		await duplica(p);
		await p.click('#lt-undo');
		await p.waitForTimeout(750);
		assert.strictEqual(await texto(p, 'lt-progress-label'), 'Pronto · 1 versão criada');
		assert.strictEqual(await texto(p, 'lt-progress-pct'), '100%');
		assert.strictEqual(await p.$eval('#lt-progress-bar', (e) => e.style.width), '100%');
		assert.strictEqual(await texto(p, 'lt-dica'), '2 versões desfeitas; RDP - TONI REIS não saiu: em uso');
		assert.strictEqual(await p.locator('#lt-rows .fl-row').count(), 1);
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 1');
		await p.evaluate(() => { window.PAD_MOCK_DUPLICAR_FICAM = null; });
		await p.click('#lt-undo');
		await p.waitForTimeout(400);
		assert.strictEqual(await p.inputValue('#lt-input'), TRES);
	});

	await check('a comp pela metade que também não sai no Desfazer ganha a linha dela', null, async (p) => {
		await duplica(p);
		await p.evaluate(() => {
			const antes = PAD_MOCK_HOST.call;

			PAD_MOCK_HOST.call = (m, a) => (m === 'duplicarDesfazer' ? Promise.resolve({ desfeitas: 3, total: 3, falhas: [{ id: 99, name: 'RDP - ANA 2', error: 'presa' }] }) : antes(m, a));
		});
		await p.click('#lt-undo');
		await p.waitForTimeout(300);
		assert.strictEqual(await texto(p, 'lt-dica'), '3 versões desfeitas; RDP - ANA 2 não saiu: presa');
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 1');
		assert.strictEqual(await p.innerText('#lt-rows .lt-name'), 'RDP - ANA 2');
	});

	await check('Enter preso no Desfazer, ou no voltar, não enche o input de linhas vazias; solto, volta a valer', null, async (p) => {
		for (const botao of ['#lt-undo', '#lt-back']) {
			await duplica(p);
			await p.focus(botao);
			for (let i = 0; i < 12; i++) {
				await p.keyboard.down('Enter');
				await p.waitForTimeout(40);
			}
			assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'lt-input', botao);
			await p.keyboard.up('Enter');
			assert.strictEqual(await p.inputValue('#lt-input'), botao === '#lt-undo' ? TRES : '', botao);
			await p.keyboard.type('A');
			await p.keyboard.down('Enter');
			await p.keyboard.down('Enter'); // preso no próprio input: repete, como sempre
			await p.keyboard.up('Enter');
			assert.ok(/A\n\n/.test(await p.inputValue('#lt-input')), botao);
			await p.waitForTimeout(750);
		}
	});

	await check('o clique duplo no Duplicar não cai no Desfazer; o do Desfazer não duplica de novo', null, async (p) => {
		await digita(p, TRES);
		// o mock responde na hora: o segundo clique chega com o fim na tela, no mesmo lugar
		await p.evaluate(() => { document.getElementById('lt-go').click(); });
		await p.waitForFunction(() => document.getElementById('duplicar').classList.contains('is-done'));
		await p.evaluate(() => { document.getElementById('lt-undo').click(); });
		await p.waitForTimeout(800);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 0);

		await p.dblclick('#lt-undo');
		await p.waitForFunction(() => !document.getElementById('duplicar').classList.contains('is-done'));
		await p.evaluate(() => { document.getElementById('lt-go').click(); });
		await p.waitForTimeout(300);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 1);
		assert.strictEqual((await chamadas(p, 'duplicar')).length, 3, 'não duplicou de novo');
	});

	await check('uma não foi criada: o motivo por extenso; Desfazer conta só as criadas', { init: () => { window.PAD_MOCK_DUPLICAR_ERROS = { 'TONI REIS': '#PAD_116 - a forminha: os layers da comp mudaram. leia de novo a seleção.' }; } }, async (p) => {
		await duplica(p);
		assert.strictEqual(await texto(p, 'lt-progress-label'), '2 versões criadas · 1 não foi criada');
		assert.strictEqual(await texto(p, 'lt-dica'), 'TONI REIS não foi criada: os layers da comp mudaram. leia de novo a seleção · PAD_116');
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 2');
	});

	await check('nenhuma criada: sem Desfazer', { init: () => { window.PAD_MOCK_DUPLICAR_ERROS = { JOÃO: 'x', MARIA: 'y' }; } }, async (p) => {
		await duplica(p, 'JOÃO\n---\nA\n\nMARIA\n---\nB');
		assert.strictEqual(await texto(p, 'lt-progress-label'), '2 versões não foram criadas');
		assert.ok(/^JOÃO e mais 1 não foram criadas: x · PAD_099$/.test(await texto(p, 'lt-dica')), await texto(p, 'lt-dica'));
		assert.strictEqual(await texto(p, 'lt-undo'), '');
	});

	await check('criada com um layer que não deu para escrever: conta como criada, com o aviso', { init: () => { window.PAD_MOCK_DUPLICAR_LAYER = { JOÃO: { name: 'info', error: 'bloqueado' } }; } }, async (p) => {
		await duplica(p, 'JOÃO\n---\nA\n\nMARIA\n---\nB');
		assert.strictEqual(await texto(p, 'lt-progress-label'), 'Pronto · 2 versões criadas');
		assert.strictEqual(await texto(p, 'lt-dica'), 'JOÃO foi criada, mas o layer info não recebeu o texto: bloqueado');
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 2');
	});

	await check('outro projeto aberto: recusa por extenso, e o botão continua valendo', null, async (p) => {
		await duplica(p);
		await p.evaluate(() => { window.PAD_MOCK_OUTRO_PROJETO = true; });
		await p.click('#lt-undo');
		await p.waitForTimeout(400);
		assert.ok(/^outro projeto foi aberto no meio, e nada foi mexido nele\. .* · PAD_160$/.test(await texto(p, 'lt-dica')), await texto(p, 'lt-dica'));
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 3');
		await p.evaluate(() => { window.PAD_MOCK_OUTRO_PROJETO = false; });
		await p.waitForTimeout(500);
		await p.click('#lt-undo');
		await p.waitForTimeout(500);
		assert.strictEqual(await p.inputValue('#lt-input'), TRES);
	});

	await check('todas já tinham saído pelo desfazer do After: volta ao input e diz', null, async (p) => {
		await duplica(p);
		await p.evaluate(() => { window.PAD_MOCK_DUPLICAR_SAIRAM = true; });
		await p.click('#lt-undo');
		await p.waitForTimeout(500);
		assert.strictEqual(await texto(p, 'fw-status'), 'as versões já tinham saído do projeto');
		assert.strictEqual(await p.inputValue('#lt-input'), TRES);
	});

	await check('o voltar limpa o input e não desfaz nada', null, async (p) => {
		await duplica(p);
		await p.click('#lt-back');
		await p.waitForTimeout(400);
		assert.strictEqual(await p.inputValue('#lt-input'), '');
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 0);
		assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'lt-input');
	});

	await check('U4: no fim o foco não cai no BODY nem em quem apaga trabalho: o Enter por reflexo não desfaz nem limpa o texto', null, async (p) => {
		await duplica(p);
		assert.strictEqual(await p.evaluate(() => document.activeElement.className), 'lt-open');
		await p.keyboard.press('Enter');
		await p.waitForTimeout(400);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 0);
		assert.strictEqual(await p.inputValue('#lt-input'), TRES, 'o Enter limpou o texto');
		assert.ok(await p.isHidden('#lt-back') === false, 'a tela do fim saiu');
	});

	await check('U4: o Enter por reflexo nos primeiros 700 ms depois do fim não abre a comp; depois da pausa, abre', null, async (p) => {
		await digita(p, TRES);
		await p.click('#lt-go');
		await p.waitForFunction(() => document.getElementById('duplicar').classList.contains('is-done'));
		await p.keyboard.press('Enter');
		await p.waitForTimeout(200);
		assert.strictEqual((await chamadas(p, 'duplicarOpen')).length, 0, 'o Enter logo depois do fim abriu a comp');
		await p.waitForTimeout(700);
		await p.keyboard.press('Enter');
		await p.waitForTimeout(200);
		assert.strictEqual((await chamadas(p, 'duplicarOpen')).length, 1, 'depois da pausa o Enter não abriu');
	});

	await check('U4: a duplicação que termina logo (o clique e o fim quase juntos) também deixa o foco num lugar seguro', null, async (p) => {
		await digita(p, TRES);
		await p.click('#lt-go');
		await p.waitForFunction(() => document.getElementById('duplicar').classList.contains('is-done'));
		await p.waitForTimeout(100);
		assert.notStrictEqual(await p.evaluate(() => document.activeElement.id || document.activeElement.className || document.activeElement.tagName), 'BODY');
		assert.ok(!['lt-back', 'lt-undo'].includes(await p.evaluate(() => document.activeElement.id)));
	});

	/* ---------- A FORMA: o mesmo fim e a produção sem templates ---------- */

	await check('U4 (A FORMA): no fim o foco vai para o Novo preenchimento', { url: 'index.html?mock', size: { width: 460, height: 760 } }, async (p) => {
		await p.waitForSelector('.tree-row');
		await p.locator('.tree-item .tree-row', { hasText: 'LETTERING SOLTO' }).click();
		await p.waitForSelector('#input', { state: 'visible' });
		await p.fill('#input', 'ANA\nDIRETORA');
		await p.press('#input', 'Control+Enter');
		await p.waitForFunction(() => !document.getElementById('run-footer').hidden, null, { timeout: 15000 });
		await p.waitForTimeout(500);
		assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'btn-again');
	});

	await check('U13 (A FORMA): produção sem templates diz o que fazer, não só o caminho', { url: 'index.html?mock', size: { width: 460, height: 760 } }, async (p) => {
		await p.waitForSelector('.tree-row');
		await p.locator('.dropdown-trigger').first().click();
		await p.locator('.dropdown-item', { hasText: 'TESTES' }).click();
		await p.waitForSelector('.picker-state');

		const caixa = await p.$eval('.picker-state', (e) => e.innerText.replace(/\s+/g, ' '));

		assert.ok(/nenhum template encontrado/.test(caixa) && /crie um com O CONFEITEIRO/.test(caixa), caixa);
	});

	await browser.close();
	console.log('');
	console.log(failed ? failed + ' de ' + (failed + passed) + ' casos falharam n\'A FORMINHA.' : 'forminha: ' + passed + ' casos passaram.');
	process.exit(failed ? 1 : 0);
})();
