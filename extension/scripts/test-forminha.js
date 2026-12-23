/*

---------------------------------------------------------------
> A FORMINHA: o input, o separador, a dica e o desfazer do lote
---------------------------------------------------------------

Os casos da janela, no navegador com o mock-host.js (não é o After de verdade):

  - uma linha por layer como padrão; quem já mexeu no separador neste computador continua com o dele;
  - a dica quando sobra ou falta uma linha, e o --- do texto antigo que liga o separador com um clique;
  - o texto colado com espaço ou tab na linha vazia: o botão, a tabela e o que vai ao host batem, como n'A FORMA;
  - o foco no input ao abrir; a tabela à vista na janela mínima;
  - o fim: a contagem, o Desfazer (com o segundo clique quando as versões estão em uso ou mudaram depois de criadas, que o
    clique duplo não vence),
    o que falhou por extenso e a recusa com outro projeto aberto.

  NODE_PATH=$(npm root -g) node extension/scripts/test-forminha.js

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CHECKS, CLIENT, prepareContext } = require('./ui-states');

let passed = 0;
let failed = 0;
let browser;

const TRES = 'JOÃO GOMES\nCANTOR\n\nMARIA LUZ\nREPÓRTER\n\nTONI REIS\nCHEF';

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

	/* ---------- o separador ---------- */

	await check('quem nunca mexeu: uma linha por layer, sem avisos', null, async (p) => {
		assert.strictEqual(await p.inputValue('#lt-sep'), '');
		assert.strictEqual(await p.getAttribute('#lt-sep', 'placeholder'), 'linha');
		await digita(p, TRES);
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 3');
		assert.strictEqual(await p.locator('#lt-rows .is-warn').count(), 0);
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		assert.strictEqual(await p.evaluate(() => localStorage.getItem('pad.duplicar.sep')), null, 'abrir não grava nada');
	});

	for (const [chave, valor] of [['pad.duplicar.sep', '---'], ['pad.duplicar.sep', '//'], ['pad.light.sep', '---'], ['pad.duplicar.sep', '']]) {
		await check('quem guardou ' + JSON.stringify(valor) + ' em ' + chave + ' continua com ele', { init: ([k, v]) => localStorage.setItem(k, v), arg: [chave, valor] }, async (p) => {
			assert.strictEqual(await p.inputValue('#lt-sep'), valor);
		});
	}

	await check('com o separador guardado: as partes de cada layer, e a dica diz que falta uma', { init: () => localStorage.setItem('pad.duplicar.sep', '---') }, async (p) => {
		await digita(p, 'JOÃO\nGOMES\n---\nCANTOR\n\nMARIA');
		assert.strictEqual(await texto(p, 'lt-dica'), 'falta uma parte no bloco 2: o layer 2 (APRESENTADORA) fica escondido nessa versão.');
		await digita(p, 'JOÃO\nGOMES\n---\nCANTOR');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
	});

	/* ---------- a dica ---------- */

	await check('sobra uma linha: diz o bloco e a linha, e some quando o texto se acerta', null, async (p) => {
		await digita(p, 'JOÃO\nCANTOR\n\nMARIA\nREPÓRTER\nSÃO PAULO');
		assert.strictEqual(await texto(p, 'lt-dica'), 'sobra uma linha no bloco 2 (SÃO PAULO): são 2 layers. duas linhas no mesmo layer? escreva um separador, ex: ---');
		assert.strictEqual(await p.locator('#lt-go').isDisabled(), false, 'Duplicar continua liberado');
		await digita(p, 'JOÃO\nCANTOR\n\nMARIA\nREPÓRTER');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
	});

	await check('sobram duas linhas, falta uma e o primeiro campo vazio: a dica diz o que é', null, async (p) => {
		await digita(p, 'JOÃO\nCANTOR\nSP\nBR');
		assert.ok(/^sobram 2 linhas no bloco 1 \(SP \/ BR\): são 2 layers\./.test(await texto(p, 'lt-dica')), await texto(p, 'lt-dica'));
		await digita(p, 'JOÃO\nCANTOR\n\nMARIA');
		assert.strictEqual(await texto(p, 'lt-dica'), 'falta uma linha no bloco 2: o layer 2 (APRESENTADORA) fica escondido nessa versão.');
		await digita(p, '\nCANTOR');
		assert.strictEqual(await texto(p, 'lt-dica'), 'o bloco 1 não tem texto para o layer 1 (ANA MARIA): ele fica escondido nessa versão.');
	});

	await check('a linha com cara de HTML entra na dica como texto', null, async (p) => {
		await digita(p, 'A\nB\n<img src=x onerror=alert(1)>');
		assert.strictEqual(await p.locator('#lt-dica img').count(), 0);
		assert.ok((await texto(p, 'lt-dica')).includes('<img src=x'));
	});

	await check('texto antigo com ---: um clique liga o separador, guarda e volta ao input', null, async (p) => {
		await digita(p, 'JOÃO GOMES\n---\nCANTOR\nE COMPOSITOR\n\nMARIA LUZ\n---\nREPÓRTER');
		assert.strictEqual(await texto(p, 'lt-dica'), 'o texto tem linhas ---: usar como separador? usar ---');
		await p.click('#lt-dica button');
		await p.waitForTimeout(600);
		assert.strictEqual(await p.inputValue('#lt-sep'), '---');
		assert.strictEqual(await p.evaluate(() => localStorage.getItem('pad.duplicar.sep')), '---');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		assert.strictEqual(await p.locator('#lt-rows .is-warn').count(), 0);
		assert.strictEqual(await p.evaluate(() => document.activeElement.id), 'lt-input');
	});

	await check('digitar "linha" no separador é o mesmo que deixar vazio: uma linha por layer', null, async (p) => {
		await digita(p, TRES);
		for (const s of ['linha', 'LINHA ']) {
			await p.fill('#lt-sep', s);
			await p.waitForTimeout(700);
			assert.strictEqual(await texto(p, 'lt-dica'), '', s);
			assert.strictEqual(await p.locator('#lt-rows .tag-chip').count(), 6, s);
		}
	});

	await check('a dica espera a digitação parar para aparecer', null, async (p) => {
		// os dois relógios são da página: a ordem deles não depende da carga da máquina
		const visto = await p.evaluate(async () => {
			const i = document.getElementById('lt-input');
			const olha = (ms) => new Promise((r) => setTimeout(() => r(!document.getElementById('lt-dica').hidden), ms));

			i.value = 'JOÃO\nCANTOR\nSP';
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
		for (const bloco of ['JOÃO\nCANTOR', 'MARIA\nREPÓRTER', 'TONI']) {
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
		assert.ok(/^falta uma linha no bloco 3: o layer 2 /.test(await texto(p, 'lt-dica')), 'saiu do input: ' + await texto(p, 'lt-dica'));

		// a dica que já está à vista não some enquanto a pessoa corrige o bloco dela
		await p.focus('#lt-input');
		await p.keyboard.press('Control+End');
		await p.keyboard.type(' ');
		assert.ok(/^falta uma linha no bloco 3/.test(await texto(p, 'lt-dica')), 'corrigindo');
		await p.keyboard.type('CHEF');
		assert.strictEqual(await texto(p, 'lt-dica'), '', 'corrigido');

		// o bloco 1, com o cursor no 3: fala; e sem tecla por 2 s, fala do bloco do cursor também
		await digita(p, '');
		await p.keyboard.type('JOÃO\n\nMARIA');
		await p.waitForTimeout(700);
		assert.ok(/^falta uma linha no bloco 1/.test(await texto(p, 'lt-dica')), 'outro bloco: ' + await texto(p, 'lt-dica'));
		await digita(p, '');
		await p.keyboard.type('JOÃO');
		await p.waitForTimeout(700);
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		await p.waitForTimeout(2200);
		assert.ok(/^falta uma linha no bloco 1/.test(await texto(p, 'lt-dica')), 'parou: ' + await texto(p, 'lt-dica'));
	});

	await check('com 1 layer o bloco inteiro vai para ele: sem dica, também com ---', { url: 'light.html?mock=onelayer' }, async (p) => {
		await digita(p, 'A\n---\nB\nC');
		assert.strictEqual(await texto(p, 'lt-dica'), '');
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 1');
	});

	/* ---------- os blocos (U1) ---------- */

	const COLADO = 'ANA\nDIRETORA\n \nBRUNO\nREPÓRTER\n\t\nCARLA\nAPRESENTADORA\n\n \n\n';

	await check('colado de uma planilha (espaço ou tab na linha vazia): botão, tabela e host com 3 versões', null, async (p) => {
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

	await check('na janela mínima, com 2 a 8 layers e a dica que falta, os botões ficam na janela', { size: { width: 360, height: 380 } }, async (p) => {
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

	await check('na janela mínima a tabela mostra ao menos uma versão inteira, com a dica à vista', { size: { width: 360, height: 380 } }, async (p) => {
		for (const t of [TRES, 'JOÃO GOMES\nCANTOR\nSÃO PAULO\n\nMARIA LUZ\nREPÓRTER']) {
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

		const lotes = await chamadas(p, 'duplicar');

		assert.strictEqual(new Set(lotes.map((a) => a.lote)).size, 1, 'um lote só');
		assert.deepStrictEqual(lotes.map((a) => a.restam), [2, 1, 0]);
		await p.click('#lt-undo');
		await p.waitForTimeout(600);
		assert.deepStrictEqual((await chamadas(p, 'duplicarDesfazer')).map((a) => a.lote), [lotes[0].lote]);
		assert.strictEqual(await p.inputValue('#lt-input'), TRES);
		assert.strictEqual(await texto(p, 'fw-status'), '3 desfeitas · ' + await p.evaluate(() => PAD_UTIL.undoKey) + ' traz de volta');
		assert.strictEqual(await texto(p, 'lt-go'), 'Duplicar: 3');
		assert.strictEqual(await texto(p, 'lt-undo'), '');
		assert.strictEqual(await p.inputValue('#lt-rows .fl-row:first-child .fl-new'), 'RDP - JOAO GOMES', 'o nome volta a ficar livre');
	});

	await check('uma versão só: tudo no singular', null, async (p) => {
		await duplica(p, 'JOÃO\nCANTOR');
		assert.strictEqual(await texto(p, 'lt-progress-label'), 'Pronto · 1 versão criada');
		assert.strictEqual(await texto(p, 'fw-status'), await p.evaluate(() => PAD_UTIL.undoKey) + ' desfaz');
		await p.click('#lt-undo');
		await p.waitForTimeout(600);
		assert.ok(/^1 desfeita · /.test(await texto(p, 'fw-status')));
	});

	const EM_USO = { init: () => { window.PAD_MOCK_DUPLICAR_AVISO = { versoes: 2, comps: ['ABERTURA'], naFila: false, mudaram: 0, chave: 'k1' }; } };

	await check('em uso: o clique duplo não vence a confirmação; o segundo clique, depois, desfaz', EM_USO, async (p) => {
		await duplica(p);
		await p.dblclick('#lt-undo');
		await p.waitForTimeout(250);
		await p.click('#lt-undo'); // menos de 700 ms
		await p.waitForTimeout(200);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 1, 'só o primeiro pedido');
		assert.strictEqual(await texto(p, 'lt-progress-label'), '2 versões já estão na comp ABERTURA');
		assert.strictEqual(await texto(p, 'lt-undo'), 'Confirmar: 3');
		assert.strictEqual(await texto(p, 'fw-status'), 'saem de lá também');
		await p.waitForTimeout(700);
		await p.click('#lt-undo');
		await p.waitForTimeout(500);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer'))[1].confirmado, 'k1');
		assert.strictEqual(await p.inputValue('#lt-input'), TRES);
	});

	await check('mexidas depois de criadas: o segundo clique confirma; em uso também, a linha diz os dois sem cortar', null, async (p) => {
		const pede = async (aviso) => {
			await p.evaluate((a) => { window.PAD_MOCK_DUPLICAR_AVISO = a; }, aviso);
			await p.waitForTimeout(750);
			await p.click('#lt-undo');
			await p.waitForTimeout(200);

			const r = [await texto(p, 'lt-progress-label'), await texto(p, 'fw-status'), await texto(p, 'lt-undo'), await p.getAttribute('#lt-progress-label', 'title')];

			await p.waitForFunction(() => /^Desfazer/.test(document.getElementById('lt-undo').textContent)); // expira

			return r;
		};

		await duplica(p);
		assert.deepStrictEqual(await pede({ versoes: 0, comps: [], naFila: false, mudaram: 2, chave: 'a' }), ['2 versões mudaram depois de criadas', 'as mudanças saem junto', 'Confirmar: 3', '']);
		assert.deepStrictEqual(await pede({ versoes: 0, comps: [], naFila: false, mudaram: 1, chave: 'b' }), ['1 versão mudou depois de criada', 'a mudança sai junto', 'Confirmar: 3', '']);
		assert.deepStrictEqual(await pede({ versoes: 1, comps: ['ABERTURA'], naFila: true, mudaram: 2, chave: 'c' }), ['2 mudaram · 1 já em uso', 'sai de lá também', 'Confirmar: 3', '2 versões mudaram depois de criadas\n1 versão já está na comp ABERTURA e na fila de render']);
		assert.strictEqual(await p.getAttribute('#lt-progress-label', 'title') || '', '', 'expirado, sem a dica');

		// na janela mínima cabe numa linha
		await p.setViewportSize({ width: 360, height: 380 });
		for (const m of [0, 1]) {
			await p.evaluate((a) => { window.PAD_MOCK_DUPLICAR_AVISO = a; }, { versoes: m * 120, comps: ['ABERTURA'], naFila: true, mudaram: 120, chave: 'd' + m });
			await p.waitForTimeout(750);
			await p.click('#lt-undo');
			await p.waitForTimeout(200);

			const r = await p.$eval('#lt-progress-label', (e) => { const q = document.createRange(); q.selectNodeContents(e); return { linhas: new Set(Array.from(q.getClientRects()).map((c) => Math.round(c.top))).size, direita: q.getBoundingClientRect().right, alto: e.getBoundingClientRect().height }; });

			assert.ok(r.linhas === 1 && r.direita <= 350 && r.alto < 26, JSON.stringify(r));
			await p.waitForFunction(() => /^Desfazer/.test(document.getElementById('lt-undo').textContent));
		}
	});

	await check('na janela estreita a consequência vai para a linha do andamento, e o rodapé fica com os botões', { init: EM_USO.init, size: { width: 380, height: 600 } }, async (p) => {
		await duplica(p);
		await p.click('#lt-undo');
		await p.waitForTimeout(200);
		assert.strictEqual(await texto(p, 'lt-progress-label'), '2 versões já estão na comp ABERTURA: saem de lá também');
		assert.strictEqual(await texto(p, 'fw-status'), '');
	});

	for (const [aviso, linha] of [
		[{ versoes: 1, comps: ['ABERTURA'], naFila: false, mudaram: 2, chave: 'a' }, '2 mudaram · 1 já em uso: sai de lá também'],
		[{ versoes: 0, comps: [], naFila: false, mudaram: 2, chave: 'b' }, '2 versões mudaram depois de criadas: saem junto']
	]) {
		await check('na janela estreita, ' + linha, { init: (a) => { window.PAD_MOCK_DUPLICAR_AVISO = a; }, arg: aviso, size: { width: 360, height: 380 } }, async (p) => {
			await duplica(p);
			await p.click('#lt-undo');
			await p.waitForTimeout(200);
			assert.strictEqual(await texto(p, 'lt-progress-label'), linha);
			assert.ok(await p.$eval('#lt-progress-label', (e) => e.getBoundingClientRect().height < 26), 'numa linha');
		});
	}

	await check('digitou e duplicou depressa com uma linha sobrando: o resultado diz o que ficou de fora', { size: { width: 360, height: 380 } }, async (p) => {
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

	await check('em uso: sem o segundo clique em 4 s, volta a pedir o primeiro; a fila de render também conta', { init: () => { window.PAD_MOCK_DUPLICAR_AVISO = { versoes: 1, comps: ['A', 'B'], naFila: true, chave: 'k' }; } }, async (p) => {
		await duplica(p);
		await p.click('#lt-undo');
		await p.waitForTimeout(300);
		assert.strictEqual(await texto(p, 'lt-progress-label'), '1 versão já está em 2 comps e na fila de render');
		await p.waitForTimeout(4000);
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 3');
		assert.strictEqual(await texto(p, 'lt-progress-label'), 'Pronto · 3 versões criadas');
	});

	await check('o clique duplo no Duplicar não cai no Desfazer; o do Desfazer não duplica de novo; Enter preso não confirma', EM_USO, async (p) => {
		await digita(p, 'JOÃO\nCANTOR');
		// o mock responde na hora: o segundo clique chega com o fim na tela, no mesmo lugar
		await p.evaluate(() => { document.getElementById('lt-go').click(); });
		await p.waitForFunction(() => document.getElementById('duplicar').classList.contains('is-done'));
		await p.evaluate(() => { document.getElementById('lt-undo').click(); });
		await p.waitForTimeout(800);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 0);

		await p.focus('#lt-undo');
		await p.keyboard.down('Enter');
		await p.waitForTimeout(800);
		await p.keyboard.down('Enter'); // a repetição da tecla presa
		await p.keyboard.up('Enter');
		await p.waitForTimeout(200);
		assert.strictEqual((await chamadas(p, 'duplicarDesfazer')).length, 1, 'a tecla presa não confirma');

		await p.keyboard.press('Enter');
		await p.waitForFunction(() => !document.getElementById('duplicar').classList.contains('is-done'));
		await p.evaluate(() => { document.getElementById('lt-go').click(); });
		await p.waitForTimeout(300);
		assert.strictEqual((await chamadas(p, 'duplicar')).length, 1, 'não duplicou de novo');
	});

	await check('uma não foi criada: o motivo por extenso; Desfazer conta só as criadas', { init: () => { window.PAD_MOCK_DUPLICAR_ERROS = { 'TONI REIS': '#PAD_116 - a forminha: os layers da comp mudaram. leia de novo a seleção.' }; } }, async (p) => {
		await duplica(p);
		assert.strictEqual(await texto(p, 'lt-progress-label'), '2 versões criadas · 1 não foi criada');
		assert.strictEqual(await texto(p, 'lt-dica'), 'TONI REIS não foi criada: os layers da comp mudaram. leia de novo a seleção · PAD_116');
		assert.strictEqual(await texto(p, 'lt-undo'), 'Desfazer: 2');
	});

	await check('nenhuma criada: sem Desfazer', { init: () => { window.PAD_MOCK_DUPLICAR_ERROS = { JOÃO: 'x', MARIA: 'y' }; } }, async (p) => {
		await duplica(p, 'JOÃO\nA\n\nMARIA\nB');
		assert.strictEqual(await texto(p, 'lt-progress-label'), '2 versões não foram criadas');
		assert.ok(/^JOÃO e mais 1 não foram criadas: x · PAD_099$/.test(await texto(p, 'lt-dica')), await texto(p, 'lt-dica'));
		assert.strictEqual(await texto(p, 'lt-undo'), '');
	});

	await check('criada com um layer que não deu para escrever: conta como criada, com o aviso', { init: () => { window.PAD_MOCK_DUPLICAR_LAYER = { JOÃO: { name: 'info', error: 'bloqueado' } }; } }, async (p) => {
		await duplica(p, 'JOÃO\nA\n\nMARIA\nB');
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

	await browser.close();
	console.log('');
	console.log(failed ? failed + ' de ' + (failed + passed) + ' casos falharam n\'A FORMINHA.' : 'forminha: ' + passed + ' casos passaram.');
	process.exit(failed ? 1 : 0);
})();
