/*

---------------------------------------------------------------
> as telas das checagens de UI (guia de UI)
---------------------------------------------------------------

As janelas e os passos para chegar em cada estado, no modo de teste (mock-host.js). Usado pelas checagens de UI
(check-corners.js, check-footers.js, check-focus-crop.js, check-overlap.js e check-scroll-corners.js), todas pelo
rodarTelas, abaixo: tela ou etapa nova entra aqui.

O rodarTelas abre cada tela, roda os passos e a medida da checagem. A tela falha (e a checagem sai com 1) quando a
medida acha algum problema e também quando não deu para medir de verdade: a página não abriu, deu erro de JavaScript
nela (pageerror), um arquivo dela (de client/) não carregou, um passo falhou ou um botão do passo não existe. Antes,
esses casos só imprimiam "!" e a tela saía com "✓".

*/

const fs = require('fs');
const path = require('path');

const CLIENT = 'file://' + path.resolve(__dirname, '../client') + '/';

// o tamanho padrão de cada janela, lido do manifest (o <Size> de cada <MainPath>): é com ele que o After abre a
// janela quando não há tamanho guardado, e é nele que as checagens olham cada tela
const MANIFEST = fs.readFileSync(path.resolve(__dirname, '../CSXS/manifest.xml'), 'utf8');
const SIZES = {};

// o menor tamanho que o After deixa (MinSize do manifest) por página: com MINIMO=1 as checagens medem a janela assim
const MINIMOS = {};

MANIFEST.replace(/<MainPath>\.\/client\/([^<]+)<\/MainPath>[\s\S]*?<MinSize>\s*<Width>(\d+)<\/Width>\s*<Height>(\d+)<\/Height>/g, (all, page, w, h) => {
	MINIMOS[page] = { width: +w, height: +h };
});

MANIFEST.replace(/<MainPath>\.\/client\/([^<]+)<\/MainPath>[\s\S]*?<Size>\s*<Width>(\d+)<\/Width>\s*<Height>(\d+)<\/Height>/g, (all, page, w, h) => {
	SIZES[page] = { width: +w, height: +h };
});

// url ('projetista.html?mock=created') → { width, height } do manifest
function windowSize(url) {
	const size = (process.env.MINIMO ? MINIMOS : SIZES)[url.split('?')[0]];

	if (!size) throw new Error('a página ' + url + ' não está no manifest');

	return size;
}

// as janelas e os passos para chegar em cada estado (o mock responde)
// index.html?lists: dois fixados e um recente na lista de templates do mock
const LISTS = { 'DIA-A-DIA': { favorites: ['/mock/TARJAS/TARJA SIMPLES.aep', '/mock/RODAPES/RODAPE PLACAR.aep'], recents: ['/mock/TEMPLATES PADEIRO/LETTERING SOLTO.aep'], renderPresets: {} } };

// os tipos de projeto: um com {atracao}, o de filmes e um fixo (MOOD MENSAL: o tipo é a atração, o mês pelo card,
// com uma categoria que não está no índice do mock)
const TIPOS_DE_PROJETO = { tipos: [{ name: 'PROGRAMAS', path: '/Volumes/VFX/PROGRAMAS/{atracao}/{ano}', output: '/Volumes/OUT/PROGRAMAS/{atracao}', icon: 'tv' }, { name: 'FILME', path: '/Volumes/VFX/FILMES/TITULOS/_{letra}_/{atracao}', output: '/Volumes/OUT/FILMES/TITULOS/_{letra}_/{atracao}', icon: 'pelicula' }, { name: 'MOOD MENSAL', path: '/Volumes/VFX/MOOD MENSAL/{ano_proximo_mes}/{proximo_mes_num} {proximo_mes}', output: '/Volumes/OUT/MOOD MENSAL/{ano_proximo_mes}', file: '{proximo_mes} NA GLOBO {o_que_e}', icon: 'calendario', categoria: 'INSTITUCIONAL' }] };

// a linha de um card do Trello na lista (a do projeto recente também é .card-row)
const CARD_DO_TRELLO = '.card-row:not(.recente-row)';

// a janela de projeto: digita no campo (como uma pessoa, para a busca responder) e escolhe a linha da lista
async function projectPick(page, text, row) {
	await page.click('#claq');
	await page.type('#claq', text, { delay: 20 });
	await page.waitForTimeout(1300);
	if (!row) return;
	await page.locator('#atr-list ' + row).first().click();
	await page.waitForTimeout(1500);
}

// digita um nome parecido com o de uma atração que já existe e Enter (a que existe fica marcada); nova: escolhe o tipo
// assim mesmo (a seta até ele e Enter)
async function projectSimilar(page, nova) {
	await projectPick(page, 'domingao');
	await page.press('#claq', 'Enter');
	await page.waitForTimeout(500);
	if (!nova) return;
	await page.press('#claq', 'ArrowDown');
	await page.press('#claq', 'Enter');
	await page.waitForTimeout(1500);
}

// O PROJETISTA com o JÁ NA PASTA cheio, pelo pedido da janela PROMeiro: dois .aep do card (em amarelo) e os comuns, com
// um marcado pelo nome que o "o que é" dá: o do card ('g5') ou o comum ('servico')
async function projectFolder(page, what) {
	await page.evaluate(async () => {
		window.PAD_MOCK_EXISTING = [
			{ name: 'PREMIO REDE GLOBO G5 V2', sub: 'CHAMADAS' },
			{ name: 'PREMIO REDE GLOBO G5', modified: Date.now() - 72 * 3600000 },
			{ name: 'PREMIO REDE GLOBO REGIONAL' },
			{ name: 'PREMIO REDE GLOBO SERVICO', modified: Date.now() - 30 * 3600000 }
		];
		await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recUi', claq: 'Premio Rede Globo G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '' } });
	});
	await page.waitForTimeout(5000);
	await page.fill('#arq-what', what);
	await page.waitForSelector('.wz-file.is-on', { timeout: 4000 });
	await page.waitForTimeout(500);
}

// O CONFEITEIRO, salvar com o nome de outro template da pasta: a pergunta no rodapé
async function criadorMesmoNome(page) {
	await page.fill('#atr-picker input', 'domingao');
	await page.waitForTimeout(900);
	await page.press('#atr-picker input', 'Enter');
	await page.fill('#f-config', 'SERVICO');
	await page.click('#btn-save');
	await page.waitForFunction(() => document.querySelector('#save-hint').textContent, null, { timeout: 6000 });
	await page.waitForTimeout(300);
}

// O ARQUIVISTA abre vazio: a pasta é digitada no campo (o mock responde com uma pasta de exemplo)
async function filesFolder(page) {
	await page.fill('#fl-path', '/Volumes/VFX/imagem/drive_l/Fileserver_3/SHOWS/PREMIO MULTISHOW/2026/_serviço');
	await page.press('#fl-path', 'Enter');
	await page.waitForTimeout(500);
}

// O ARQUIVISTA renomeando de verdade (o mock em lotes, 100 arquivos): segura o lote n (window.SOLTAR() libera) ou faz
// ele falhar (falhaNoLote), e clica no Renomear duas vezes (a pausa do segundo clique no meio). opts: segurar, falhaNoLote, parar
async function filesRenomeando(page, opts) {
	const o = opts || {};

	await page.evaluate((o) => {
		const nomes = ['convidado', 'abertura', 'fundo palco', 'tarja_nome', 'crédito_final', 'vinheta'];
		const real = window.PAD_MOCK_HOST.call;
		let lote = 0;

		window.PAD_MOCK_FILES = Array.from({ length: 100 }, (_, i) => ({ dir: '', name: '_' + nomes[i % 6] + '_' + String(i + 1).padStart(3, '0'), ext: i % 5 ? 'mov' : 'png', kind: 'file', use: i % 8 === 0 }));
		window.PAD_MOCK_HOST.call = async function (method, args) {
			if (method === 'filesRename') {
				lote++;
				if (o.falhaNoLote && lote === o.falhaNoLote) throw new Error('#PAD_058 - a rede caiu');
				if (o.segurar && lote === o.segurar) await new Promise((r) => { window.SOLTAR = r; });
			}

			return real.call(this, method, args);
		};
	}, o);
	await page.fill('#fl-path', '/Volumes/VFX/SHOWS/PREMIO MULTISHOW/2026/_serviço');
	await page.press('#fl-path', 'Enter');
	await page.waitForTimeout(500);
	await page.click('#fl-go');
	await page.waitForTimeout(800);
	await page.click('#fl-go');
	await page.waitForTimeout(900);
	if (o.parar) {
		await page.click('#fl-go');
		await page.waitForTimeout(200);
	}
	if (o.soltar) {
		await page.evaluate(() => window.SOLTAR());
		await page.waitForTimeout(900);
	}
}

async function projectTo(page, screen) {
	// o campo do projeto: digita e Enter sem atração achada nem tipo no começo abre os tipos da atração nova na
	// lista (os chips, o primeiro em realce)
	await page.fill('#claq', 'TESTE NOVO');
	await page.waitForTimeout(800);
	await page.press('#claq', 'Enter');
	await page.waitForTimeout(500);
	if (screen === 'nova') return;

	// o resto da tela: Enter cria no chip em realce (a lista recolhe), o o que é e o output
	await page.press('#claq', 'Enter');
	await page.waitForTimeout(1000);
	await page.fill('#arq-what', 'vt');
	await page.waitForTimeout(600);
}

// A FORMINHA: o texto do input (3 blocos de 2 partes); o do bloco com uma parte a mais; e o lote feito (passo 'fim') ou
// com o Desfazer clicado ('desfazer'). a última versão ocupa duas fileiras de chips: com uma só, a bolinha da situação
// cai por acaso a 22 px dos dois lados do canto da tabela, e o check-corners.js a toma por um canto dentro do outro
const FORMINHA_TRES = 'JOÃO GOMES\n---\nCANTOR\n\nMARIA LUZ\n---\nREPÓRTER\n\nTONI REIS\n---\nCHEF DE COZINHA';
const FORMINHA_SOBRA = 'JOÃO GOMES\n---\nCANTOR\n\nMARIA LUZ\n---\nREPÓRTER\n---\nSÃO PAULO';

function forminha(texto, passo, size) {
	return async (page) => {
		if (size) await page.setViewportSize(size);
		await page.fill('#lt-input', texto);
		await page.waitForTimeout(800); // os nomes e a dica
		if (!passo) return;
		await page.click('#lt-go');
		await page.waitForTimeout(1200);
		if (passo === 'desfazer') await page.click('#lt-undo');
		await page.waitForTimeout(400);
	};
}

async function openTemplate(page) {
	await page.locator('.tree-row:visible', { hasText: 'LETTERING SOLTO' }).first().click();
	await page.waitForTimeout(500);
}

// o preset de render no rodapé do preenchimento (entre os botões redondos e o Preencher), no tamanho padrão e em
// 340 px (o seletor no vão da linha dos botões redondos, o Preencher na de baixo): aberto, com o nome longo (o curto,
// em duas linhas) e o template sem output (o seletor some)
const PRESET_LONGO = 'GLOBO PROMO - ProRes 422 HQ 1080i59 - entrega VT sem áudio';

function presetStates() {
	const out = [];

	[['', null], [' (340 px)', { width: 340, height: 760 }]].forEach(([suffix, size]) => {
		async function resize(p) {
			if (size) await p.setViewportSize(size);
		}

		out.push(['templates: preset no rodapé' + suffix, 'index.html?mock', async (p) => {
			await resize(p);
			await openTemplate(p);
		}]);
		out.push(['templates: preset aberto' + suffix, 'index.html?mock', async (p) => {
			await resize(p);
			await openTemplate(p);
			await p.locator('#fill-preset .dropdown-trigger').click();
			await p.waitForTimeout(300);
		}]);
		out.push(['templates: preset de nome longo' + suffix, 'index.html?mock', async (p) => {
			await resize(p);
			await p.evaluate((name) => localStorage.setItem('padeiro.outputTemplate', name), PRESET_LONGO);
			await openTemplate(p);
		}]);
		out.push(['templates: sem output' + suffix, 'index.html?mock', async (p) => {
			await resize(p);
			await p.locator('.tree-row:visible', { hasText: 'ASSINATURA JORNAL' }).first().click();
			await p.waitForTimeout(800);
		}]);
	});

	return out;
}

// O PRODUTOR com duas abas mudadas e não salvas (BUSCAR e RENOMEAR, a que fica aberta)
async function mudarDuasAbas(p) {
	await p.click('.tab[data-tab="search"]');
	await p.fill('#search-webhook', 'https://n8n.exemplo.com/webhook/buscar-novo');
	await p.click('.tab[data-tab="rename"]');
	await p.fill('#rename-sep', ' + ');
}

// O PRODUTOR reaberto com o rascunho das duas abas, das 14:32. sai do disco do navegador: não aparece nas outras telas
async function rascunhoGuardado(p) {
	await mudarDuasAbas(p);
	await p.waitForTimeout(500);

	const texto = await p.evaluate(() => {
		const chave = Object.keys(localStorage).filter((k) => /^pad\.configuracao\.rascunho\./.test(k))[0];

		return JSON.stringify(Object.assign(JSON.parse(localStorage.getItem(chave)), { em: new Date().setHours(14, 32, 0, 0) }));
	});

	// posto de novo ao abrir: o Chromium novo às vezes perde o localStorage do file:// ao recarregar
	await p.addInitScript((t) => {
		Object.keys(localStorage).filter((k) => /^pad\.configuracao\.rascunho\./.test(k)).forEach((k) => localStorage.removeItem(k));
		localStorage.setItem('pad.configuracao.rascunho.tela', t);
	}, texto);
	await p.reload();
	await p.waitForSelector('#sec-aviso:not([hidden])');
	await p.evaluate(() => localStorage.removeItem('pad.configuracao.rascunho.tela'));
	await p.waitForTimeout(400);
}

// as abas da configuração, lidas do HTML (os .tab[data-tab] do productions.html): aba nova entra sozinha
function configTabs() {
	const html = fs.readFileSync(path.resolve(__dirname, '../client/productions.html'), 'utf8');
	const tabs = [];

	html.replace(/<[^>]*\bclass="tab"[^>]*>/g, (tag) => {
		const m = tag.match(/\bdata-tab="([^"]+)"/);

		if (m) tabs.push(m[1]);
	});

	if (!tabs.length) throw new Error('nenhuma .tab[data-tab] no productions.html');

	return tabs;
}

// clica no botão do passo, que tem de existir (um só): sem ele, a tela seria medida no estado errado
async function clickOne(page, selector) {
	const button = page.locator(selector);
	const count = await button.count();

	if (count !== 1) throw new Error((count ? count + ' botões' : 'nenhum botão') + ' para "' + selector + '"');
	await button.click();
}

// O VERSIONADOR com um disco em memória e o aepversion.js de verdade: o Node de mentira entra no lugar do PAD_NODE assim que o
// bridge.js o cria. window.ARQ(caminho, versão) põe um .aep; window.DISCO guarda os bytes; window.ERROS[caminho] = código faz o
// statSync falhar; window.GANCHO.link roda antes de o arquivo entrar (alguém grava no meio)
const discoEmMemoria = `(() => {
	const arquivos = {};
	const pastas = { '/vfx/PROJ': true, '/vfx/COPIAS': true };
	const erro = (code, p) => Object.assign(new Error(code + ': ' + p), { code });
	const mk = (u8) => { u8.toString = (enc, a, b) => String.fromCharCode.apply(null, Array.from(u8.slice(a || 0, b == null ? u8.length : b))); return u8; };
	const confere = (p) => { if (window.ERROS[p]) throw erro(window.ERROS[p], p); };

	window.DISCO = arquivos; window.ERROS = {}; window.GANCHO = {}; window.GRAVADAS = [];
	window.Buffer = { alloc: (n) => mk(new Uint8Array(n)) };
	window.ARQ = (p, major, marca) => { const u = new Uint8Array(64); 'RIFX'.split('').forEach((c, i) => { u[i] = c.charCodeAt(0); }); u[33] = 0x5b + major - 20; u[40] = marca || 0; arquivos[p] = u; };

	const fs = {
		constants: { COPYFILE_EXCL: 1 },
		statSync: (p) => { confere(p); if (!(p in arquivos) && !pastas[p]) throw erro('ENOENT', p); return {}; },
		openSync: (p) => ({ p }),
		readSync: (fd, buf, o, len) => { buf.set(arquivos[fd.p].slice(0, len), o); return len; },
		closeSync: () => { },
		promises: {
			mkdir: async () => { },
			readFile: async (p) => mk(new Uint8Array(arquivos[p])),
			writeFile: async (p, d) => { window.GRAVADAS.push(p); arquivos[p] = mk(new Uint8Array(d)); },
			rename: async (a, b) => { window.GRAVADAS.push(b); arquivos[b] = arquivos[a]; delete arquivos[a]; },
			link: async (a, b) => { if (window.GANCHO.link) window.GANCHO.link(b); if (b in arquivos) throw erro('EEXIST', b); window.GRAVADAS.push(b); arquivos[b] = arquivos[a]; },
			copyFile: async (a, b, flag) => { if (flag === 1 && b in arquivos) throw erro('EEXIST', b); window.GRAVADAS.push(b); arquivos[b] = arquivos[a]; },
			unlink: async (p) => { if (window.ERROS_UNLINK) throw erro('EPERM', p); delete arquivos[p]; }
		}
	};
	const path = {
		join: (...a) => a.join('/').replace(/\\/+/g, '/'),
		extname: (p) => { const m = /\\.[^./]*$/.exec(p); return m ? m[0] : ''; },
		basename: (p, e) => { const b = p.split('/').pop(); return e && b.slice(-e.length) === e ? b.slice(0, -e.length) : b; },
		dirname: (p) => p.split('/').slice(0, -1).join('/') || '/'
	};
	let v;

	Object.defineProperty(window, 'PAD_NODE', { configurable: true, get: () => v, set: (x) => { x.fs = fs; x.path = path; x.os = { tmpdir: () => '/tmp' }; v = x; } });
})()`;

// a pergunta do VERSIONADOR (a cópia AE24 já está na pasta): o disco em memória entra antes da página e o projeto aberto é o de /vfx/PROJ
async function perguntaDoVersionador(p) {
	await p.addInitScript(discoEmMemoria);
	await p.reload();
	await p.waitForTimeout(800);
	await p.evaluate(() => {
		const real = window.PAD_MOCK_HOST.call;

		window.ARQ('/vfx/PROJ/X.aep', 25);
		window.ARQ('/vfx/PROJ/X_AE24.aep', 24, 7);
		window.PAD_MOCK_HOST.call = async function (m, a) {
			if (m === 'versionInfo') return { major: 25, version: '25.2x45', path: '/vfx/PROJ/X.aep', name: 'X.aep', folder: '/vfx/PROJ', dirty: false };
			if (m === 'versionSave') return { path: '/vfx/PROJ/X.aep' };

			return real.call(this, m, a);
		};
		window.dispatchEvent(new Event('focus'));
	});
	await p.waitForTimeout(500);
	await p.click('#vs-go');
	await p.waitForFunction(() => /^Substituir/.test(document.getElementById('vs-go').textContent));
	await p.waitForTimeout(300);
}

// a primeira leitura do projeto que demora: a janela mostra "lendo…" (a leitura de mentira só responde depois de 20 s)
async function leituraLenta(p) {
	await p.addInitScript(`(() => {
		let v;
		const atrasa = (f) => async function (m, a) {
			if (/^(fontsProject|coletarList)$/.test(m)) await new Promise((r) => setTimeout(r, 20000));

			return f.call(this, m, a);
		};

		Object.defineProperty(window, 'PAD_MOCK_HOST', { configurable: true, get: () => v, set: (x) => { v = { call: atrasa(x.call), callComAvisos: atrasa(x.callComAvisos) }; } });
	})()`);
	await p.reload();
	await p.waitForTimeout(700);
}

// abre o tour da turma e avança até o passo da ferramenta com esse apelido
async function tourTool(p, name) {
	await p.setViewportSize(SIZES['bar.html']);
	await p.evaluate(() => PAD_TOUR.start({}));
	await p.waitForTimeout(600);
	await p.click('[data-go="tool"]');

	for (let i = 0; i < 20; i++) {
		await p.waitForTimeout(500);
		if ((await p.textContent('.tour-title')).indexOf(name) >= 0) {
			await p.waitForTimeout(1200); // a gaveta da ferramenta abre e ela volta à vista
			return;
		}
		await p.click('[data-go="next"]');
	}
	throw new Error('o tour não chegou em ' + name);
}

const CHECKS = [
	['barra', 'bar.html?mock'],
	['tour', 'bar.html?mock=nosetup'],
	// o painel da barra deitado e em pé, no mínimo (86 px no menor lado)
	['barra: horizontal 86 px', 'bar.html?mock', async (p) => {
		await p.setViewportSize({ width: 900, height: 86 });
		await p.waitForTimeout(500);
	}],
	['barra: vertical 86 px', 'bar.html?mock', async (p) => {
		await p.setViewportSize({ width: 86, height: 720 });
		await p.waitForTimeout(500);
	}],
	// o 1º passo da configuração do tour (o texto numa linha só)
	['tour: configuração da equipe', 'bar.html?mock=nosetup', async (p) => {
		await p.keyboard.press('Enter');
		await p.waitForTimeout(700);
	}],
	// os passos das ferramentas do tour, no tamanho do manifest (também com MINIMO=1: mais estreito, o balão corta e não
	// há o que medir): as duas linhas mais longas (o VERSIONADOR) e o Copiar output
	['tour: ferramenta, as duas linhas mais longas', 'bar.html?mock=localfiles', (p) => tourTool(p, 'O VERSIONADOR')],
	['tour: ferramenta, Copiar output', 'bar.html?mock=localfiles', (p) => tourTool(p, 'O CONTINUÍSTA')],
	// as gavetas abertas (Projeto e Templates), nos dois sentidos
	['barra: gaveta projeto, horizontal 86 px', 'bar.html?mock=localfiles', async (p) => {
		await p.setViewportSize({ width: 900, height: 86 });
		await p.waitForTimeout(800);
		await p.click('#drawer-projeto');
		await p.waitForTimeout(700);
	}],
	['barra: gaveta projeto, vertical 86 px', 'bar.html?mock=localfiles', async (p) => {
		await p.setViewportSize({ width: 86, height: 720 });
		await p.waitForTimeout(800);
		await p.click('#drawer-projeto');
		await p.waitForTimeout(700);
	}],
	['barra: gaveta organizar, horizontal 86 px', 'bar.html?mock', async (p) => {
		await p.setViewportSize({ width: 900, height: 86 });
		await p.waitForTimeout(800);
		await p.click('#drawer-organizar');
		await p.waitForTimeout(700);
	}],
	// a vertical larga (as ferramentas em linhas): a gaveta abre para baixo do mesmo jeito
	['barra: gaveta projeto, vertical larga 200 px', 'bar.html?mock=localfiles', async (p) => {
		await p.setViewportSize({ width: 200, height: 720 });
		await p.waitForTimeout(800);
		await p.click('#drawer-projeto');
		await p.waitForTimeout(700);
	}],
	// Copiar output (O CONTINUÍSTA) com o preview fora do disco: o aviso amarelo na barra (o clique esquerdo, o texto; no navegador sem permissão, o .txt baixa)
	['barra: copiar output, aviso, horizontal 86 px', 'bar.html?mock=faltando', async (p) => {
		await p.setViewportSize({ width: 900, height: 86 });
		await p.waitForTimeout(800);
		await p.click('#btn-copiar-output');
		await p.waitForTimeout(900);
	}],
	['barra: gaveta templates, vertical 86 px', 'bar.html?mock', async (p) => {
		await p.setViewportSize({ width: 86, height: 720 });
		await p.waitForTimeout(800);
		await p.click('#drawer-templates');
		await p.waitForTimeout(700);
	}],
	['criador', 'confeiteiro.html?mock', async (p) => {
		await p.click('#btn-import-add');
		await p.waitForTimeout(900); // o campo abre animado (motion.js): mede depois de aberto
		await p.click('#btn-fx'); // as variações de layout (os sufixos)
		await p.waitForTimeout(500);
	}],
	['projeto: editor', 'projetista.html?mock=created'],
	['projeto: os dados', 'projetista.html?mock=created', async (p) => {
		await p.click('#ed-info');
		await p.waitForTimeout(500);
	}],
	['projeto: atração', 'projetista.html?mock'],
	['projeto: nova', 'projetista.html?mock', (p) => projectTo(p, 'nova')],
	// o Enter com uma atração parecida na lista: ela marcada, com o aviso; e a nova criada assim mesmo, com a volta
	['projeto: atração parecida marcada', 'projetista.html?mock', (p) => projectSimilar(p)],
	['projeto: atração parecida marcada (380 px)', 'projetista.html?mock', async (p) => {
		await p.setViewportSize({ width: 380, height: 580 });
		await projectSimilar(p);
	}],
	['projeto: atração nova com uma parecida', 'projetista.html?mock', (p) => projectSimilar(p, true)],
	['projeto: atração nova com uma parecida (380 px)', 'projetista.html?mock', async (p) => {
		await p.setViewportSize({ width: 380, height: 580 });
		await projectSimilar(p, true);
	}],
	['projeto: card do trello', 'projetista.html?mock', async (p) => {
		await p.fill('#claq', 'domingao');
		await p.waitForTimeout(1200);
	}],
	// o clique no campo vazio: os abertos hoje (os seus em cima, os da equipe embaixo), numa caixa que rola até o rodapé
	['projeto: projetos recentes', 'projetista.html?mock', async (p) => {
		await p.waitForTimeout(600);
		await p.click('#claq');
		await p.waitForTimeout(800);
	}],
	// digitando: todos os recentes que batem numa caixa que rola, e as atrações logo abaixo
	['projeto: recentes na busca', 'projetista.html?mock', async (p) => {
		await p.waitForTimeout(600);
		await p.click('#claq');
		await p.type('#claq', 'chef', { delay: 20 });
		await p.waitForTimeout(1300);
	}],
	// digitando: os filmes recentes que batem (o webhook dos filmes), com o pôster; um clique escolhe o filme (o cartão)
	['projeto: filmes recentes', 'projetista.html?mock', async (p) => {
		await p.fill('#claq', 'nao');
		await p.waitForTimeout(1200);
	}],
	['projeto: filme escolhido', 'projetista.html?mock', async (p) => {
		await p.fill('#claq', 'nao');
		await p.waitForTimeout(1200);
		await p.locator('.film-row').first().click();
		await p.waitForTimeout(1200);
		await p.click('#arq-what');
		await p.waitForTimeout(400);
	}],
	['projeto: o que é e output', 'projetista.html?mock', (p) => projectTo(p, 'criar')],
	// a pasta do projeto trocada no clique do caminho (o navegador de pastas respondido aqui)
	['projeto: pasta trocada', 'projetista.html?mock', async (p) => {
		await projectTo(p, 'criar');
		await p.evaluate(() => {
			window.PAD_BRIDGE.pickFolder = () => '/Volumes/EXEMPLO/OUTRA PASTA';
		});
		await p.click('#claq-path');
		await p.waitForTimeout(1200);
	}],
	// o clique no caminho do output abre a lista: as subpastas, a pasta com o o que é e outra pasta…
	['projeto: lista do output', 'projetista.html?mock', async (p) => {
		await projectTo(p, 'criar');
		await p.click('#out-card');
		await p.waitForTimeout(800);
	}],
	// outra pasta… na lista do output: o navegador de pastas (respondido aqui) troca a pasta de output
	['projeto: output em outra pasta', 'projetista.html?mock', async (p) => {
		await projectTo(p, 'criar');
		await p.evaluate(() => {
			window.PAD_BRIDGE.pickFolder = () => '/Volumes/EXEMPLO/OUTPUT EXEMPLO';
		});
		await p.click('#out-card');
		await p.waitForTimeout(800);
		await p.locator('#out-list .combo-item', { hasText: 'outra pasta' }).first().click();
		await p.waitForTimeout(800);
	}],
	// o projeto sem tipo: o nome digitado e a pasta escolhida no navegador de pastas
	['projeto: sem tipo', 'projetista.html?mock', async (p) => {
		await p.evaluate(() => {
			window.PAD_BRIDGE.pickFolder = () => '/Volumes/EXEMPLO/PROJETOS LIVRES';
		});
		await p.fill('#claq', 'PROJETO LIVRE');
		await p.waitForTimeout(800);
		await p.locator('#atr-list .combo-item', { hasText: 'projeto sem tipo' }).first().click();
		await p.waitForTimeout(1500);
	}],
	['projeto: pastas da atração', 'projetista.html?mock', async (p) => {
		await p.fill('#claq', 'domingao com huck/');
		await p.waitForTimeout(1000);
	}],
	// os três passos: os grupos (NO TRELLO com "seu" e o status, a NOVA), o card escolhido (dois .aep em destaque, o
	// chip do ano pelo card), o card sem atração (o nome sugerido e os tipos), o card de filme (o pôster) e o tipo fixo
	['projeto: no trello', 'projetista.html?mock', (p) => projectPick(p, 'premio')],
	['projeto: card escolhido', 'projetista.html?mock', (p) => projectPick(p, 'premio', CARD_DO_TRELLO)],
	['projeto: card escolhido, ano trocado', 'projetista.html?mock', async (p) => {
		await projectPick(p, 'premio', CARD_DO_TRELLO);
		await p.click('.wz-rule');
		await p.waitForTimeout(1200);
	}],
	['projeto: card sem atração', 'projetista.html?mock', (p) => projectPick(p, 'summer', CARD_DO_TRELLO)],
	['projeto: card sem atração, tipo escolhido', 'projetista.html?mock', async (p) => {
		await projectPick(p, 'summer', CARD_DO_TRELLO);
		await p.locator('#card-nova .tipo-chip').first().click();
		await p.waitForTimeout(1500);
	}],
	['projeto: card de filme', 'projetista.html?mock', (p) => projectPick(p, 'encanto')],
	['projeto: card de filme escolhido', 'projetista.html?mock', (p) => projectPick(p, 'encanto', CARD_DO_TRELLO)],
	['projeto: filmes a produzir e já tem projeto', 'projetista.html?mock', (p) => projectPick(p, 'de')],
	['projeto: filme com subpasta', 'projetista.html?mock', (p) => projectPick(p, 'flores', '.film-row')],
	['projeto: tipo fixo pelo card', 'projetista.html?mock', (p) => projectPick(p, 'mood', CARD_DO_TRELLO)],
	['projeto: editor com a lista', 'projetista.html?mock=created', async (p) => {
		await p.fill('#ed-atracao', '');
		await p.type('#ed-atracao', 'premio', { delay: 20 });
		await p.waitForTimeout(1300);
	}],
	// o pedido da janela PROMeiro com dois .aep do card: o foco na primeira linha do JÁ NA PASTA (o anel do guia, P18)
	['projeto: pedido com dois .aep do card', 'projetista.html?mock', async (p) => {
		await p.evaluate(async () => {
			await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recUi', claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '' } });
		});
		await p.waitForTimeout(5000);
	}],
	// o JÁ NA PASTA com as linhas todas: a do card, as comuns e a marcada (o nome do projeto novo)
	['projeto: já na pasta, com uma marcada', 'projetista.html?mock', (p) => projectFolder(p, 'servico')],
	['projeto: já na pasta, com a do card marcada', 'projetista.html?mock', (p) => projectFolder(p, 'g5')],
	// a pasta nova (R7 da revisão do #79): o nome em azul e a etiqueta no fim da linha do projeto e da do output.
	// uma pasta nova abaixo da atração
	['projeto: pasta nova no caminho', 'projetista.html?mock', async (p) => {
		await p.evaluate(() => {
			window.PAD_MOCK_NOVAS = ['ESPECIAL DE NATAL'];
		});
		await p.type('#claq', 'domingao com huck/dança dos famosos/especial de natal', { delay: 15 });
		await p.waitForTimeout(1600);
		await p.press('#claq', 'Enter');
		await p.waitForTimeout(2500);
	}],
	// a atração nova (a pasta dela e a do ano) e uma subpasta: três pastas novas, uma etiqueta só por linha
	['projeto: pastas novas no caminho', 'projetista.html?mock', async (p) => {
		await p.evaluate(() => {
			window.PAD_MOCK_NOVAS = ['RETROSPECTIVA TESTE', 'BASTIDORES'];
		});
		await p.type('#claq', 'retrospectiva teste', { delay: 15 });
		await p.waitForTimeout(1400);
		await p.locator('#atr-list .tipo-chip', { hasText: 'PROGRAMAS' }).click();
		await p.waitForTimeout(1200);
		await p.click('#claq');
		await p.press('#claq', 'End');
		await p.type('#claq', '/bastidores', { delay: 15 });
		await p.waitForTimeout(1400);
		await p.press('#claq', 'Enter');
		await p.waitForTimeout(2500);
	}],
	// tudo já existe: sem etiqueta
	['projeto: caminho que já existe', 'projetista.html?mock', async (p) => {
		await p.type('#claq', 'domingao com huck/dança dos famosos/final', { delay: 15 });
		await p.waitForTimeout(1600);
		await p.press('#claq', 'Enter');
		await p.waitForTimeout(2500);
	}],
	// salvo sem os dados do padeiro e sem nenhuma atração achada: a lista fica fechada, com o aviso à vista (P3)
	['projeto: salvo sem os dados, sem atração achada', 'projetista.html?mock=saved', async (p) => {
		await p.waitForTimeout(1200);
	}],
	// salvo sem os dados do padeiro, com a lista da atração aberta (os tipos da atração nova) numa janela mais baixa
	// que a tela: ela rola, e o aviso embaixo da lista não pode encolher e passar por cima do O QUE É
	['projeto: salvo sem os dados, com a lista', 'projetista.html?mock=saved', async (p) => {
		await p.setViewportSize({ width: 440, height: 560 });
		await p.fill('#ed-atracao', '');
		await p.type('#ed-atracao', 'retrospectiva 2026', { delay: 20 });
		await p.waitForTimeout(1300);
	}],
	// o output escolhido no navegador de pastas: o aviso do rodapé (Salvar grava…) fica embaixo do campo, sem cobrir
	['projeto: output escolhido, com o aviso', 'projetista.html?mock=saved', async (p) => {
		await p.evaluate(() => {
			window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/2026/RETROSPECTIVA 2026';
		});
		await p.click('#ed-output');
		await p.waitForTimeout(500);
	}],
	['projeto: editor trocado por um card', 'projetista.html?mock=created', async (p) => {
		await p.fill('#ed-atracao', '');
		await p.type('#ed-atracao', 'premio', { delay: 20 });
		await p.waitForTimeout(1300);
		await p.locator('#ed-atr-list .card-row').first().click();
		await p.waitForTimeout(800);
	}],
	['busca', 'finder.html?mock'],
	['busca: textos', 'finder.html?mock', async (p) => {
		await p.click('#tab-texts');
		await p.fill('#q-texts', 'a');
		await p.waitForSelector('.text-row');
		await p.waitForTimeout(400);
	}],
	// modo local: a cópia do índice na hora (com a data em cima dos resultados), sem tentar a rede
	['busca: modo local', 'finder.html?mock=modolocal', async (p) => {
		await p.fill('#q-paths', 'globo reporter');
		await p.waitForTimeout(600);
	}],
	// modo local sem cópia do índice neste computador: o aviso no lugar dos resultados, sem tentar a rede
	['busca: modo local sem cópia', 'finder.html?mock=nocopy'],
	['conversor', 'converter.html?mock', async (p) => {
		// a janela fica com a altura do conteúdo (fitHeight no converter.js; no navegador, o mock só registra)
		const h = await p.evaluate(() => Math.ceil(document.getElementById('converter').getBoundingClientRect().height));

		await p.setViewportSize({ width: 720, height: h });
	}],
	['fontes do projeto', 'fonts.html?mock'],
	// a lista das fontes que podem entrar no lugar de uma
	['fontes do projeto: a lista das fontes', 'fonts.html?mock', async (p) => {
		await p.waitForSelector('.fw-head');
		await p.locator('.fw-head').first().click();
		await p.locator('.fw-swap input').first().click();
		await p.waitForSelector('.fw-items button');
		await p.waitForTimeout(400);
	}],
	['coletar', 'catador.html?mock'],
	// o filtro: o nome da situação só na etiqueta ligada (aqui, só neste computador; as outras ficam no sinal e no número)
	['coletar: filtro só neste computador', 'catador.html?mock', async (p) => {
		await p.click('.cw-chip[data-filter="missing"]');
		await p.click('.cw-chip[data-filter="net"]');
		await p.waitForTimeout(400);
	}],
	// 28 em cada situação: números de dois dígitos na fileira
	['coletar: filtro com 28', 'catador.html?mock=muitos'],
	// 28 em cada e as quatro ligadas: a fileira quebra em vez de cortar
	['coletar: filtro com 28, todas ligadas', 'catador.html?mock=muitos', async (p) => {
		await p.click('.cw-chip[data-filter="ok"]');
		await p.waitForTimeout(400);
	}],
	['coletar: migração', 'catador.html?mock', async (p) => {
		await p.setViewportSize({ width: 780, height: 660 });
		await p.click('#app-menu summary');
		await p.waitForTimeout(300);
		await p.click('[data-action="migrate"]');
		await p.waitForTimeout(900);
	}],
	['versionador', 'versioner.html?mock'],
	['versionador: projeto não salvo', 'versioner.html?mock=unsaved'],
	['versionador: a cópia já existe (pergunta)', 'versioner.html?mock', perguntaDoVersionador],
	['fontes do projeto: lendo', 'fonts.html?mock', leituraLenta],
	['coletar: lendo', 'catador.html?mock', leituraLenta],
	['templates: produção sem templates', 'index.html?mock', async (p) => {
		await p.waitForSelector('.tree-row');
		await p.locator('.dropdown-trigger').first().click();
		await p.locator('.dropdown-item', { hasText: 'TESTES' }).click();
		await p.waitForSelector('.picker-state');
	}],
	['etiquetas', 'labels.html?mock'],
	['forminha', 'light.html?mock'],
	['forminha: sem seleção', 'light.html?mock=nolayers'],
	['forminha: três versões', 'light.html?mock', forminha(FORMINHA_TRES)],
	['forminha: sobra uma parte', 'light.html?mock', forminha(FORMINHA_SOBRA)],
	['forminha: feito', 'light.html?mock', forminha(FORMINHA_TRES, 'fim')],
	['forminha: desfeito', 'light.html?mock', forminha(FORMINHA_TRES, 'desfazer')],
	['forminha: uma não foi criada', 'light.html?mock', async (p) => {
		await p.evaluate(() => { window.PAD_MOCK_DUPLICAR_ERROS = { 'TONI REIS': '#PAD_116 - a forminha: os layers da comp mudaram. leia de novo a seleção.' }; });
		await forminha(FORMINHA_TRES, 'fim')(p);
	}],
	['forminha: sobra uma parte (360 × 380)', 'light.html?mock', forminha(FORMINHA_SOBRA, '', { width: 360, height: 380 })],
	['forminha: falta uma parte (360 × 380)', 'light.html?mock', forminha('JOÃO GOMES\n\nMARIA LUZ\n---\nREPÓRTER', '', { width: 360, height: 380 })],
	['forminha: feito (360 × 380)', 'light.html?mock', forminha(FORMINHA_TRES, 'fim', { width: 360, height: 380 })],
	['forminha: uma não saiu (360 × 380)', 'light.html?mock', async (p) => {
		await p.evaluate(() => { window.PAD_MOCK_DUPLICAR_FICAM = { 'RDP - TONI REIS': 'a comp está em uso' }; });
		await forminha(FORMINHA_TRES, 'desfazer', { width: 360, height: 380 })(p);
	}],
	['arquivista: vazio', 'files.html?mock'],
	['arquivista', 'files.html?mock', async (p) => {
		await filesFolder(p);
	}],
	['arquivista: confirmar', 'files.html?mock', async (p) => {
		await filesFolder(p);
		// desliga o que ganhou _2 e pede a confirmação (o botão de voltar aparece no rodapé)
		await p.locator('.fl-row.is-dup .fl-cb').first().click();
		await p.click('#fl-go');
	}],
	['arquivista: ganhou _2', 'files.html?mock', async (p) => {
		await filesFolder(p);
		// o filtro dos que mudam: a linha com o aviso "ganhou _2" e o sufixo antes da extensão
		await p.click('.fl-chip[data-filter="chg"]');
	}],
	['arquivista: renomeando (Parar)', 'files.html?mock', async (p) => {
		await filesRenomeando(p, { segurar: 4 });
	}],
	['arquivista: parando', 'files.html?mock', async (p) => {
		await filesRenomeando(p, { segurar: 4, parar: true });
	}],
	['arquivista: parado', 'files.html?mock', async (p) => {
		await filesRenomeando(p, { segurar: 4, parar: true, soltar: true });
	}],
	['arquivista: erro no meio', 'files.html?mock', async (p) => {
		await filesRenomeando(p, { falhaNoLote: 5 });
	}],
	['arquivista: renomeando, janela mínima', 'files.html?mock', async (p) => {
		await p.setViewportSize({ width: 480, height: 420 });
		await filesRenomeando(p, { segurar: 4 });
	}],
	['templates', 'index.html?mock', openTemplate],
	['templates: fixados e recentes', 'index.html?mock&lists', async (p) => {
		await p.locator('.tree-folder > .tree-row', { hasText: 'TARJAS' }).first().click();
		await p.waitForTimeout(300);
		await p.locator('.tree-item[data-section=""]', { hasText: 'TARJA DUPLA' }).first().locator('.tree-row').click();
		await p.waitForTimeout(900);
	}],
	['templates: menu ⋯', 'index.html?mock', async (p) => {
		await p.click('#app-menu > summary');
		await p.waitForTimeout(300);
	}],
	['templates: produção aberta', 'index.html?mock', async (p) => {
		await p.locator('.picker-prod .dropdown-trigger').click();
		await p.waitForTimeout(300);
	}],
	['criador: atração nova escolhida na lista', 'confeiteiro.html?mock', async (p) => {
		await p.fill('#atr-picker input', 'domingao');
		await p.waitForTimeout(900);
		await p.locator('.combo-item', { hasText: 'nova atração' }).click();
		await p.waitForTimeout(700);
	}],
	['criador: o tipo da atração nova aberto', 'confeiteiro.html?mock', async (p) => {
		await p.fill('#atr-picker input', 'XPTO');
		await p.waitForTimeout(900);
		await p.press('#atr-picker input', 'Enter');
		await p.waitForTimeout(700);
		await p.click('#atr-picker .combo-panel .dropdown-trigger');
		await p.waitForSelector('.dropdown-popover');
		await p.waitForTimeout(300);
	}],
	['criador: nome de outro template', 'confeiteiro.html?mock=mesmo-nome', (p) => criadorMesmoNome(p)],
	['criador: caixa de texto aberta', 'confeiteiro.html?mock', async (p) => {
		await p.locator('.confeiteiro-glass .dropdown-trigger').first().click();
		await p.waitForTimeout(300);
	}],
	// #49: o aviso do webhook do projeto depois de criar a atração nova (o n8n de mentira fora: o aviso amarelo)
	['projeto: aviso do webhook do projeto', 'projetista.html?mock', async (p) => {
		await p.evaluate(async () => {
			const prods = await window.PAD_MOCK_HOST.call('configuracaoDaEquipe', {});

			await window.PAD_MOCK_HOST.call('saveConfiguracaoDaEquipe', { productions: prods.productions, webhookDoProjeto: { url: 'https://n8n.exemplo.com/webhook/projeto' } });
			window.PAD_MOCK_N8N = function () {
				return { status: 0, texto: '' };
			};
		});
		await projectTo(p, 'criar');
		await p.keyboard.press('Escape');
		await p.click('#criar-go');
		await p.waitForSelector('#proj-status.is-warn', { timeout: 6000 });
	}],
	// #50: criado por um card, os avisos do card (o cadastro, o card ligado e o designer fora da tabela de designers)
	['projeto: aviso do webhook do projeto por card', 'projetista.html?mock', async (p) => {
		await p.evaluate(async () => {
			const prods = await window.PAD_MOCK_HOST.call('configuracaoDaEquipe', {});

			await window.PAD_MOCK_HOST.call('saveConfiguracaoDaEquipe', { productions: prods.productions, webhookDoProjeto: { url: 'https://n8n.exemplo.com/webhook/projeto' } });
			window.PAD_MOCK_N8N = function () {
				return { status: 200, texto: JSON.stringify({ itens: [{ codigo: 'atracaoCadastrada', texto: 'RIO SUMMER BEATS cadastrada no banco das atrações' }, { codigo: 'cardLigado' }, { codigo: 'designerNaoEncontrado' }] }) };
			};
		});
		await projectPick(p, 'summer', CARD_DO_TRELLO);
		await p.locator('#card-nova .tipo-chip').first().click();
		await p.waitForTimeout(1200);
		await p.fill('#arq-what', 'teste card');
		await p.waitForTimeout(900);
		await p.click('#criar-go');
		await p.waitForSelector('#proj-status.is-warn', { timeout: 6000 });
	}],
	// #51: o Alterar ligando o projeto a um card: o aviso do webhook do projeto no rodapé do editor (o n8n de mentira
	// fora: o aviso amarelo fica)
	['projeto: aviso do webhook do projeto no Alterar', 'projetista.html?mock=created', async (p) => {
		await p.evaluate(async () => {
			const prods = await window.PAD_MOCK_HOST.call('configuracaoDaEquipe', {});

			await window.PAD_MOCK_HOST.call('saveConfiguracaoDaEquipe', { productions: prods.productions, webhookDoProjeto: { url: 'https://n8n.exemplo.com/webhook/projeto' } });
			window.PAD_MOCK_N8N = function () {
				return { status: 0, texto: '' };
			};
		});
		await p.fill('#ed-atracao', '');
		await p.type('#ed-atracao', 'domingao 25', { delay: 20 });
		await p.waitForTimeout(1300);
		await p.locator('#ed-atr-list .card-row').first().click();
		await p.waitForTimeout(1200);
		await p.click('#ed-save');
		await p.waitForSelector('#proj-status.is-warn', { timeout: 6000 });
	}],
	['projeto: lista de atrações', 'projetista.html?mock', async (p) => {
		await p.fill('#claq', 'dom');
		await p.waitForTimeout(800);
	}],
	// a janela PROMeiro · produções (jmbillard/TEXTAO#148), com o PROMeiro de mentira do mock: a lista, o menu da praça,
	// a Produção aberta (a viewport das checagens é larga: lista e Produção lado a lado) e a chave pendente
	['promeiro: lista', 'promeiro.html?mock=janela'],
	['promeiro: menu da praça', 'promeiro.html?mock=janela', async (p) => {
		await p.click('#pr-praca');
		await p.waitForTimeout(300);
	}],
	['promeiro: produção aberta', 'promeiro.html?mock=janela', async (p) => {
		await p.click('.pr-aba[data-v="produzindo"]');
		await p.locator('.prod-card').first().click();
		await p.waitForTimeout(800);
	}],
	// os botões (#149): a caixinha (Abrir projeto pegou a Produção)
	['promeiro: caixinha', 'promeiro.html?mock=janela', async (p) => {
		await p.locator('.prod-card', { hasText: 'DOMINGAO' }).click();
		await p.waitForSelector('.pr-pe [data-acao="projeto"]');
		await p.click('.pr-pe [data-acao="projeto"]');
		await p.waitForSelector('.pr-caixa-in');
		await p.waitForTimeout(400);
	}],
	// sem rede (#150): a arte marcada vai para a fila, a caixinha diz e o topo conta as guardadas
	['promeiro: sem rede', 'promeiro.html?mock=janela', async (p) => {
		await p.click('.pr-aba[data-v="produzindo"]');
		await p.locator('.prod-card', { hasText: 'NOITE DE JAZZ' }).click();
		await p.waitForSelector('.pr-pe [data-acao="entreguei"]');
		await p.evaluate(() => {
			window.PAD_MOCK_SEM_REDE = true;
		});
		await p.locator('.artes li:nth-child(2) .b').click();
		await p.waitForSelector('.pr-caixa-in');
		await p.waitForTimeout(400);
	}],
	['promeiro: chave pendente', 'promeiro.html?mock=janelapendente'],
	// a CATEGORIA do tipo de projeto: a lista das categorias do índice aberta, filtrada pelo que se digitou
	['configuração: tipos-de-projeto, as categorias', 'productions.html?mock', async (p) => {
		await p.locator('.tab[data-tab="tipos-de-projeto"]').click();
		await p.waitForTimeout(500);
		const campo = p.locator('[aria-label="categoria da atração nova de PROGRAMAS"]');

		await campo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
		await campo.click();
		await campo.type('s');
		await p.waitForSelector('.tipo-categorias');
		await p.waitForTimeout(400);
	}],
	// O PRODUTOR: exportar (o menu e o aviso), o conflito por seção (outra pessoa mudou o RENOMEAR) e salvar sem a rede
	['configuração: menu exportar', 'productions.html?mock', async (p) => {
		await p.click('#app-menu summary');
		await p.waitForTimeout(300);
	}],
	['configuração: exportada', 'productions.html?mock', async (p) => {
		await p.evaluate(() => {
			PAD_BRIDGE.pickSaveFile = (title, name) => '/Users/designer/Desktop/' + name;
		});
		await p.click('#app-menu summary');
		await p.click('#menu-exportar');
		await p.waitForSelector('#toast:not([hidden])');
		await p.waitForTimeout(300);
	}],
	// o rascunho do que não foi salvo: a faixa ao abrir, e recuperado
	['configuração: rascunho', 'productions.html?mock', async (p) => {
		await rascunhoGuardado(p);
	}],
	['configuração: rascunho recuperado', 'productions.html?mock', async (p) => {
		await rascunhoGuardado(p);
		await p.click('#sec-aviso .is-principal');
		await p.waitForTimeout(400);
	}],
	['configuração: conflito', 'productions.html?mock=conflict', async (p) => {
		await mudarDuasAbas(p);
		await p.keyboard.press('Control+s');
		await p.waitForSelector('#sec-aviso.is-warn:not([hidden])');
		await p.waitForSelector('#toast:not([hidden])');
		await p.waitForTimeout(300);
	}],
	['configuração: salvar sem a rede', 'productions.html?mock', async (p) => {
		await p.evaluate(() => {
			window.PAD_MOCK_SEM_REDE = true;
		});
		await mudarDuasAbas(p);
		await p.keyboard.press('Control+s');
		await p.waitForSelector('#toast.is-error:not([hidden])');
		await p.waitForTimeout(300);
	}],
	['editor de config', 'index.html?mock', async (p) => {
		await openTemplate(p);
		await clickOne(p, '#btn-edit-config');
		await p.waitForTimeout(800);
	}]
].concat(presetStates()).concat(configTabs().map(function (tab) {
	return ['configuração: ' + tab, 'productions.html?mock', async (p) => {
		await clickOne(p, '.tab[data-tab="' + tab + '"]');
		await p.waitForTimeout(500);
	}];
}));

// prepara o contexto do navegador: os tipos de projeto e, com ?lists, os fixados e recentes
async function prepareContext(context) {
	await context.addInitScript((data) => {
		// cada tela começa com as gavetas fechadas (a barra lembra a que ficou aberta: sem isto, a de uma tela
		// viria aberta na seguinte)
		localStorage.removeItem('pad.bar.drawer');
		if (data.escuro) localStorage.setItem('pad.mock.appearance', JSON.stringify({ mode: 'dark', background: 'gradient', accent: '#5184f8', gradientStart: '#67b7ff', gradientEnd: '#5649e9', font: 'inter', logo: '' }));
		localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(data.tipos));
		if (/[?&]lists/.test(location.search)) sessionStorage.setItem('mock.templateLists', JSON.stringify(data.lists));
	}, { tipos: TIPOS_DE_PROJETO, lists: LISTS, escuro: process.env.TEMA === 'escuro' });
}

// passa pelas telas (CHECKS) e mede cada uma: medir(page) roda na tela pronta e devolve a lista dos problemas dela.
// opcoes: css (o estilo posto antes dos passos, ex. sem transições), filtro (RegExp do nome da tela), excecoes
// ({ 'nome da tela': ['trecho do problema', …] }: aparecem, mas não falham) e resumo ({ achou(n), nada }).
// Sai com 1 quando há problema fora das exceções ou tela que não deu para medir.
async function rodarTelas(medir, opcoes) {
	const { chromium } = require('playwright');
	const o = opcoes || {};
	const excecoes = o.excecoes || {};
	const browser = await chromium.launch();
	const context = await browser.newContext({ viewport: { width: 1100, height: 1000 } });
	const filtro = o.filtro || (process.env.TELAS ? new RegExp(process.env.TELAS) : null); // TELAS=regex; TEMA=escuro; MINIMO=1
	const telas = CHECKS.filter((c) => !filtro || filtro.test(c[0]));
	let found = 0;
	let known = 0;
	let broken = 0;

	await prepareContext(context);

	for (const [name, url, prepare] of telas) {
		const page = await context.newPage();
		const falhas = [];
		let problemas = [];
		let abriu = true;

		page.on('pageerror', (err) => falhas.push('erro na página: ' + err.message.split('\n')[0]));
		page.on('requestfailed', (req) => {
			// só os arquivos do próprio painel (client/): uma fonte do sistema que o mock aponta (/Library/Fonts/…) não conta
			if (req.url().indexOf(CLIENT) === 0) falhas.push('não carregou: ' + req.url().replace(CLIENT, '') + ' (' + (req.failure() || {}).errorText + ')');
		});

		try {
			await page.setViewportSize(windowSize(url)); // o tamanho padrão da janela (manifest)
			await page.goto(CLIENT + url);
		} catch (err) {
			falhas.push('a página não abriu: ' + err.message.split('\n')[0]);
			abriu = false;
		}

		if (abriu) {
			await page.waitForTimeout(1500);
			if (o.css) await page.addStyleTag({ content: o.css });

			try {
				if (prepare) await prepare(page);
				if (o.css && prepare) await page.addStyleTag({ content: o.css }); // o passo que recarrega a página perde o estilo
			} catch (err) {
				falhas.push('passo: ' + err.message.split('\n')[0]);
			}

			try {
				problemas = await medir(page);
			} catch (err) {
				falhas.push('medida: ' + err.message.split('\n')[0]);
			}
		}

		const conhecidos = problemas.filter((pr) => (excecoes[name] || []).some((trecho) => pr.indexOf(trecho) >= 0));
		const novos = problemas.filter((pr) => conhecidos.indexOf(pr) < 0);

		found += novos.length;
		known += conhecidos.length;
		if (falhas.length) broken++;
		console.log((novos.length || falhas.length ? '✗ ' : '✓ ') + name + (novos.length ? '\n  ' + novos.join('\n  ') : ''));
		if (conhecidos.length) console.log('  (conhecido) ' + conhecidos.join('\n  (conhecido) '));
		if (falhas.length) console.log('  ! ' + falhas.join('\n  ! '));
		await page.close();
	}

	await browser.close();

	const resumo = o.resumo || {};

	console.log('');
	console.log(found ? (resumo.achou ? resumo.achou(found) : found + ' problema(s).') : resumo.nada || 'nada achado.');
	if (known) console.log(known + ' conhecido(s), nas exceções da checagem.');
	if (broken) console.log(broken + ' tela(s) sem medir direito (veja os "!"): a checagem falha até o passo ou a página voltar a funcionar.');
	console.log(telas.length + ' telas.');
	process.exit(found || broken ? 1 : 0);
}

module.exports = { discoEmMemoria, CLIENT, TIPOS_DE_PROJETO, CHECKS, SIZES, windowSize, prepareContext, configTabs, rodarTelas };
