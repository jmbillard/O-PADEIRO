/*

---------------------------------------------------------------
> O PROJETISTA: os casos da auditoria
---------------------------------------------------------------

Cada caso reproduz um achado da auditoria d'O PROJETISTA no navegador, com o mock-host.js (não é o After de verdade):

  - P3: o projeto salvo sem os dados do padeiro, sem nenhuma atração achada: a lista não abre sozinha, o aviso fica
    à vista, e a lista aberta pela digitação fecha com o Esc e com o clique fora;
  - P1: o pedido da janela PROMeiro com a atração do card que a busca não acha: o nome é o da atração do card (nunca
    o tirado da claquete), falta só o tipo, e o criar não cadastra outra atração (atracaoNova: false);
  - P7: o Tab completa com a atração, nunca com o card de outra pessoa (que poria você no card ao criar ou salvar);
  - P5: o pedido de filme da janela PROMeiro sem o link do card: o filme vem pelo nome mandado (dados.filme);
  - P9: o chip do ano só aparece quando o ano entra no caminho (o tipo com {ano});
  - P10: "festa anual <ano>" sugere primeiro a atração do índice (FESTA ANUAL, com a pasta do ano passado), e ela vai
    para a pasta do ano do projeto; a atração nova continua logo abaixo;
  - P11: no editor, trocar a atração troca o output para o dela (de volta à gravada, volta o gravado); o output
    escolhido à mão fica.
  - P12: o pedido da janela PROMeiro com a pasta do projeto do PROMeiro (o caminho do Windows): O PROJETISTA abre na
    pasta convertida pelo mapa de drives e cria nela; a letra fora do mapa não converte, e fica a pasta do índice;
  - P13: o pedido da janela PROMeiro sem projeto aberto não mostra o voltar ao projeto; sair do pedido (outra
    atração, ou o voltar com um projeto aberto) responde na hora à janela com o cancelado.
  - P16: dois pedidos da janela PROMeiro em seguida (o primeiro ainda convertendo a pasta): os dois recebem resposta,
    e o segundo é o atendido.
  - P14: o Enter com o nome pela metade e pastas na lista fica com a primeira (fin → FINAL), nunca cria a pasta FIN;
    sem nenhuma na lista, fica o digitado;
  - R7: a pasta nova vem em azul, com a etiqueta PASTA NOVA (ou N PASTAS NOVAS) no fim da linha do projeto e da do
    output; o que já existe vem sem etiqueta.
  - P15: o output pela "outra pasta…": escolhida a pasta, a lista do output fecha.
  - R1 (revisão do #79): a atração do índice com a pasta de um ano que passou e sem output no índice: o output segue
    a pasta do projeto (…/FIM DE ANO/<ano>/FESTA ANUAL <ano>), não o nome da atração.
  - R2: na mesma cena, o .aep leva o nome da pasta (FESTA ANUAL <ano>.aep) e o que já está nela fica marcado.
  - R3: o Enter logo depois de digitar no output usa a lista do texto de agora, nunca a da leitura anterior.
  - R5: no editor, trocar para uma atração sem output deixa sem output (nunca o da atração de antes); o escolhido à
    mão fica.
  - PE1 a PE4: no editor, a pasta do projeto se escolhe no campo de cima, como no projeto novo: o clique na atração
    mostra as pastas dela, entrar numa pasta mostra as de dentro, e a pasta escolhida muda a pasta do projeto e o
    output (o escolhido à mão fica), mas não o nome do .aep;
  - H12: outro projeto aberto no After entre a leitura e o Salvar do editor: a janela manda qual projeto mostra, o host
    recusa (#PAD_160) e o editor passa a mostrar o aberto; salvar o mesmo projeto continua valendo;
  - H12b: dois convertidos seguidos da mesma atração, sem arquivo: o editor troca os campos quando o projeto muda;
  - R12: fechar O PROJETISTA no meio de um pedido da janela PROMeiro responde o cancelado (o pagehide);
  - R13: criar com o output que o host não criou: o aviso fica, a janela não fecha, e o pedido recebe uma resposta só.
  - T1 a T9: o chip do tipo com o texto digitado (a tabela de docs/projetista-fluxo.md), com os tipos da configuração
    real: no tipo fixo, o quadro (novo, o que existe, o com pastas dentro), o nome igual ao tipo, a palavra do tipo no
    começo (Enter), o acento (a pasta nova sem ele; a que existe com ele, como está); MOOD MENSAL na pasta do mês, com
    o mês trocado depois, e o {o_que_e} do padrão (o texto sai); a atração que já existe no tipo; o card sem atração
    com o nome trocado depois do chip e o quadro com pastas dentro; o editor; e a leitura lenta, que não apaga o que se digita depois do chip.
  - T10: JÁ NA PASTA: o clique na linha abre o projeto (nunca desmarca); as setas andam e o Enter abre.
  - B1/B2: o botão Projetos da barra pede o modo d'O PROJETISTA (o esquerdo, o fluxo; o direito, sempre o Alterar,
    com ou sem os dados do padeiro e com a conferência da barra falhando), e a janela abre nele, mesmo com o projeto já criado;
  - B3: o Alterar abre sempre o editor: no projeto nunca salvo (vazio, com o aviso, sem voltar sozinho ao projeto
    novo; o Salvar grava na pasta da atração), com a janela já no projeto novo (salvo ou não) e nos dados do projeto;
  - RC: os projetos recentes abrem no clique do campo vazio e somem ao digitar e no Esc;
  - RC9: ao abrir a janela (e ao voltar à frente), a lista dos recentes abre sozinha quando a leitura termina, com o
    foco no campo vazio; não abre depois do Esc, do digitado ou com o foco fora do campo;
  - RC10: com os projetos recentes desligados pela equipe (aba TELEMETRIA), o clique no campo vazio não abre nada;
  - RC11 a RC13: o arquivo da equipe de antes da revisão (os endereços saem do da busca e a lista aparece); sem
    endereço nenhum do n8n (a nota diz que falta o endereço, não que a leitura falhou); os projetos lidos
    e nenhum acessível aqui (a nota diz isso); o PROMeiro que responde as listas vazias não esconde o n8n;
  - N1 a N11 (2ª revisão): o registro da barra do mesmo .aep aberto de novo; o card trocado para uma atração que já
    existe; o nome igual ao tipo (A8); o campo com o acento da pasta do disco; o card sem nome e o Enter nas pastas; o
    Iniciar com edição sem salvar no Alterar; o pedido velho depois de uma leitura que falhou; os recentes no modo
    local, o clique no título do grupo, as notas e a falha fora do cache;
  - BA1: a busca com o índice do webhook no formato real (nomes inventados): a atração com card seu aparece em NO
    TRELLO e continua em ATRAÇÕES; o HORIZONTAL casa com "doming" pela key dele (DOMINGO NA TV);
  - RC2: o .aep que não existe (apagado, ou de um volume que não está montado aqui) não aparece na lista dos recentes,
    e o que some entre a leitura e o clique sai da lista
    sem abrir nada no After; o que provadamente sumiu (a pasta lê e o arquivo não está) é avisado ao servidor, uma vez,
    e o de volume não montado nunca;
  - RC5: abrir um recente (lista do campo vazio ou grupo da busca) fecha a janela; a abertura que falha e o .aep que
    sumiu entre a leitura e o clique a deixam aberta;
  - RC3: ao digitar, os recentes que batem com o texto (o nome do .aep ou a pasta) ficam no topo da lista da busca
    (todos, os seus antes); o .aep que não existe e o texto sem batida não mostram o grupo;
  - RC6: o campo vazio mostra todos os abertos hoje e nos 3 dias anteriores (os seus e os da equipe), numa caixa que
    rola até o rodapé; os mais antigos ficam para a busca; sem nenhum nos 4 dias, a nota diz para digitar;
  - RC7: a busca mostra todos os recentes que batem (de qualquer dia dos 7), os seus antes, numa caixa que rola; as
    atrações aparecem logo abaixo dela, sem rolar a tela;
  - ND: nos dados do projeto, o "criado por" e o "quem salvou" mostram o nome do designer (do mapa da resposta dos
    recentes ou do designer de cada projeto) na mesma caixa alta do login; sem cadastro, ou sem a resposta (rede fora,
    resposta sem o mapa), o login; o metadado do projeto não muda;
  - EN1 a EN23: o Enter com uma atração parecida na lista (a tabela do Enter, docs/projetista-fluxo.md): o primeiro marca
    a primeira linha de ATRAÇÕES, o segundo entra nela; a nova pede a seta ou o clique no tipo, e o aviso fica, com a
    volta a um clique; sem parecida, com o nome igual e com o tipo no começo, nada muda; na rede lenta, o Enter espera a
    lista e só marca; a lista que muda entre os dois Enter, o texto que muda e a tecla presa nunca entram no que a pessoa
    não viu marcado; na janela mínima, a marcada fica à vista; a busca que falha ou não responde mostra o erro e não abre
    os tipos; a atração já escolhida não espera as pastas; usar a que existe mantém as pastas digitadas;
  - ED1 a ED4: no editor, o Enter só salva depois de a pessoa mexer e de a busca sozinha terminar; o projeto que troca
    sozinho não leva o foco nem o Enter, e o Enter a mais depois de criar não salva;
  - NW1: o nome que o Windows não aceita (NUL, ponto no fim) não entra no caminho, e o aviso diz;
  - CD1 a CD4: o clique duplo numa pasta da lista (o campo do projeto, o output, o editor) entra nela uma vez; na rede
    lenta, clicar de novo na lista de antes não repete a pasta; um clique por nível e a pasta A/A continuam valendo;
  - LM1: nas listas, o Enter vale para a última linha usada (setas ou mouse), a única realçada; o mouse parado não marca;
  - CD5 a CD7: outra atração colada por cima (ou outra pasta de output) tira a lista da de antes; o Tab do output e do
    editor espera a lista do texto de agora, sem apagar o digitado; dentro da mesma atração, a lista não pisca;
  - CS1 a CS9: o Criar, o Abrir e o Salvar com a leitura do texto de agora no ar: esperam por ela e valem uma vez só; o
    texto trocado na espera é o que vale; outra tela ou outro projeto cancela; a leitura que falha ou não volta não grava
    nada e avisa (#PAD_194); a subpasta do output vai junto; e o Enter logo depois do Tab vale depois de ele completar;
  - CS10: a sequência de cliques rápidos numa pasta vale um clique só;
  - CS11 a CS14: o nome de pasta que não vale (CON, ..) não grava na pasta de cima; o aviso da pasta que não deu para ler sai
    quando ela é lida; o aviso do nome é do campo que o tem.
  - EN24: o Enter que completa uma pasta e espera por ela é cancelado por digitar, colar ou o Esc;
  - SE1 a SE3: no editor, outra atração só digitada não salva (o campo pede a escolha na lista), fora com a pasta escolhida à mão; a do projeto salva direto;
  - CS15: o Esc com o Enter ou o Tab à espera das pastas (output e editor) larga os dois: o digitado fica como está;
  - AN1 a AN3: a virada do ano (o caso fixa o relógio): a atração do índice com a pasta do ano passado fica nela, com o chip
    do ano, até o clique, que leva a pasta e o output para este ano, e o outro volta; dezembro continua igual;
  - AN4 a AN8: o ano trocado é só do projeto novo em andamento (não passa para o editor, para o pedido da janela PROMeiro nem
    para outro projeto novo); a pasta manda no ano do chip, também a do pedido; e, no editor, a mesma atração fica no ano
    da pasta gravada no projeto;
  - AN9 e AN10: o ano do volume ou das pastas de cima não é o da atração; e, no editor, com a atração em duas pastas de ano no
    índice, as duas continuam na lista, com a gravada antes;
  - AN13: no editor, a mesma atração noutro ano leva o output padrão (com a subpasta), nunca o especial nem o escolhido à mão;
  - AN12: a atração repetida na lista (BBB 2026 e BBB 2027) diz o ano da pasta ao lado do tipo;
  - AN11: o chip troca o ano só da pasta da atração para baixo, nunca o do volume ou o das pastas de cima; só com o ano lá, sem chip;
  - só o clique cria: o Enter, a "nova pasta", a "outra pasta…", a troca de atração e o pedido da janela PROMeiro só
    montam o caminho; nenhuma chamada que cria (projectCreate, projectSave) vai ao host antes do clique em Criar
    projeto (ou Salvar, no editor), nem depois de desistir.

  NODE_PATH=$(npm root -g) node extension/scripts/test-projetista.js
  SO=R1 NODE_PATH=$(npm root -g) node extension/scripts/test-projetista.js   (só os casos que começam com R1)

*/

const assert = require('assert');
const { chromium } = require('playwright');
const { CLIENT, prepareContext } = require('./ui-states');

let passed = 0;
let navegador = null;
const failed = [];

// o caso que falha não para os outros: as falhas são listadas no fim, e o teste sai com 1
async function check(name, fn) {
	if (process.env.SO && !name.startsWith(process.env.SO)) return; // SO=R1: só os casos que começam assim
	try {
		await fn();
		passed++;
		console.log('✓ ' + name);
	} catch (err) {
		failed.push(name);
		console.log('✗ ' + name + '\n    ' + String(err && err.message ? err.message : err).split('\n').join('\n    '));
		// as janelas que o caso deixou abertas não pesam nos seguintes
		for (const c of navegador ? navegador.contexts() : []) await c.close().catch(() => { });
	}
}

async function open(browser, url, init) {
	const context = await browser.newContext({ viewport: { width: 440, height: 840 } });

	await prepareContext(context);
	if (init) await context.addInitScript(init.fn, init.arg);

	const page = await context.newPage();

	await page.goto(CLIENT + url);
	await page.waitForTimeout(1800);

	return page;
}

// FESTA ANUAL do índice (com a pasta do ano passado e sem output), escolhida com "festa anual <ano>" no tipo FIM DE ANO
// existing: a lista da pasta de projetos no mock (window.PAD_MOCK_EXISTING)
async function festaAnual(browser, ano, existing) {
	const tipos = { tipos: [{ name: 'FIM DE ANO', path: '/Volumes/VFX/imagem/drive_l/Fileserver_3/INSTITUCIONAL/FIM DE ANO/{ano}/{atracao}', output: '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/{ano}', icon: 'presente' }] };
	const page = await open(browser, 'projetista.html?mock', {
		fn: (a) => {
			localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(a.tipos));
			if (a.existing) window.PAD_MOCK_EXISTING = a.existing;
		},
		arg: { tipos: tipos, existing: existing || null }
	});

	await page.click('#claq');
	await page.type('#claq', 'festa anual ' + ano, { delay: 15 });
	await page.waitForTimeout(1400);
	await page.locator('#atr-list .combo-item').first().click();
	await page.waitForTimeout(2500);

	return page;
}

// dois cliques de verdade no mesmo ponto: detail é o que o navegador conta (2: o clique duplo; 1: dois cliques separados)
async function doisCliques(page, alvo, pausa, detail) {
	await alvo.scrollIntoViewIfNeeded();
	await page.waitForTimeout(300); // a lista termina de abrir

	const r = await alvo.boundingBox();

	await page.mouse.move(r.x + Math.min(40, r.width / 2), r.y + r.height / 2);
	for (const n of [1, detail || 2]) {
		await page.mouse.down({ clickCount: n });
		await page.mouse.up({ clickCount: n });
		await page.waitForTimeout(pausa);
	}
	await page.waitForTimeout(1200);
}

const tela2 = (p) => p.evaluate(() => ['claquete', 'editor', 'dados'].find((n) => !document.getElementById('sc-' + n).hidden));
const hidden = (page, id) => page.$eval('#' + id, (e) => e.hidden);
const shown = (page, id) => page.$eval('#' + id, (e) => !e.hidden && e.textContent.trim() !== '' && parseFloat(getComputedStyle(e).opacity) > 0.9);

(async () => {
	const browser = navegador = await chromium.launch();

	try {
		await check('P3: salvo sem os dados e sem atração achada: a lista fica fechada e o aviso à vista', async () => {
			const page = await open(browser, 'projetista.html?mock=saved');

			await page.waitForTimeout(800);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), true, 'a lista abriu sozinha');
			assert.strictEqual(await shown(page, 'ed-hint'), true, 'o aviso não está à vista');

			// digitar abre; o Esc fecha
			await page.click('#ed-atracao');
			await page.press('#ed-atracao', 'End');
			await page.type('#ed-atracao', 'X', { delay: 15 });
			await page.waitForTimeout(1300);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), false, 'digitar não abriu a lista');
			await page.press('#ed-atracao', 'Escape');
			await page.waitForTimeout(400);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), true, 'o Esc não fechou a lista');

			// digitar de novo abre; o clique fora fecha
			await page.type('#ed-atracao', 'Y', { delay: 15 });
			await page.waitForTimeout(1300);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), false, 'digitar de novo não abriu a lista');
			await page.click('#ed-what');
			await page.waitForTimeout(500);
			assert.strictEqual(await hidden(page, 'ed-atr-list'), true, 'o clique fora não fechou a lista');
			await page.context().close();
		});

		await check('P1: a atração do card fora da busca: o nome dela, só o tipo, sem cadastrar outra', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.waitForTimeout(800);
			await page.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recTeste', claq: 'ATRACAO NOVA 2026 VT', atr: 'Atração Nova 2026', card: 'cardTeste', filme: '' } });
			});
			await page.waitForTimeout(5000);
			assert.strictEqual(await page.$eval('#card-nova-name', (e) => e.value), 'ATRACAO NOVA 2026');
			assert.ok(!/sem atração/.test(await page.$eval('#card-info', (e) => e.textContent)), 'o card diz "sem atração"');

			const resp = await page.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedido', { para: 'projeto-feito' }));

			assert.ok(resp && resp.dados && resp.dados.pendente, 'o pedido não ficou pendente do tipo: ' + JSON.stringify(resp));
			await page.locator('#card-nova .tipo-chip', { hasText: 'PROGRAMAS' }).first().click();
			await page.waitForTimeout(1500);
			await page.fill('#arq-what', 'vt');
			await page.waitForTimeout(800);
			await page.evaluate(() => {
				window.PAD_MOCK_CREATE = null;
			});
			await page.click('#criar-go');
			await page.waitForTimeout(1500);

			const sent = await page.evaluate(() => window.PAD_MOCK_CREATE);

			assert.ok(sent, 'o criar não chegou ao host');
			assert.strictEqual(sent.atracao, 'ATRACAO NOVA 2026');
			assert.strictEqual(sent.atracaoNova, false, 'o criar cadastraria outra atração');
			await page.context().close();
		});

		await check('P7: o Tab completa com a atração, não com o card de outra pessoa (projeto novo e editor)', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.click('#claq');
			await page.type('#claq', 'domingao', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.press('#claq', 'Tab');
			await page.waitForTimeout(1500);
			assert.strictEqual(await hidden(page, 'card-info'), true, 'o Tab escolheu o card');
			assert.ok(/^DOMING/.test(await page.$eval('#claq', (e) => e.value)), 'o Tab não completou com a atração');
			await page.context().close();

			const ed = await open(browser, 'projetista.html?mock=created');

			await ed.fill('#ed-atracao', '');
			await ed.type('#ed-atracao', 'domingao com huck', { delay: 15 });
			await ed.waitForTimeout(1400);
			await ed.press('#ed-atracao', 'Tab');
			await ed.waitForTimeout(1500);
			await ed.evaluate(() => {
				window.PAD_MOCK_SAVE = null;
			});
			await ed.click('#ed-save');
			await ed.waitForTimeout(1500);

			const saved = await ed.evaluate(() => window.PAD_MOCK_SAVE);

			assert.ok(saved, 'o editor não salvou');
			assert.ok(/DOMING/i.test(saved.atracao), 'a atração não é a do Tab: ' + saved.atracao);
			assert.strictEqual(saved.card, null, 'o Salvar levou o card de outra pessoa');
			await ed.context().close();
		});

		await check('P5: o pedido de filme pelo nome: o filme dos recentes, parado no o que é', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recFilme', claq: 'TELA QUENTE ENCANTO 29-11', atr: '', card: '', filme: 'Encanto' } });
			});
			await page.waitForTimeout(5000);
			assert.strictEqual(await hidden(page, 'film-card'), false, 'o filme não foi escolhido');
			assert.ok(/ENCANTO \(2021\)/.test(await page.$eval('#claq-path', (e) => e.title)), 'a pasta não é a do filme');

			const resp = await page.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedido', { para: 'projeto-feito' }));

			assert.ok(resp && resp.dados && !resp.dados.pendente, 'o pedido ficou pendente: ' + JSON.stringify(resp && resp.dados));
			await page.context().close();
		});

		await check('P9: o chip do ano só no tipo com {ano} no caminho', async () => {
			const tipos = { tipos: [{ name: 'PROGRAMAS', path: '/Volumes/VFX/PROGRAMAS/{atracao}/{ano}', output: '/Volumes/OUT/PROGRAMAS/{atracao}', icon: 'tv' }, { name: 'NOVELAS', path: '/Volumes/VFX/NOVELAS/{atracao}', output: '/Volumes/OUT/NOVELAS/{atracao}', icon: 'mascaras' }] };
			const chip = async (tipo) => {
				const page = await open(browser, 'projetista.html?mock', { fn: (t) => localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(t)), arg: tipos });

				await page.click('#claq');
				await page.type('#claq', 'atracao teste', { delay: 15 });
				await page.waitForTimeout(1300);
				await page.locator('#atr-list .tipo-chip', { hasText: tipo }).click();
				await page.waitForTimeout(1500);

				const text = await page.$eval('#claq-rules', (e) => (e.hidden ? '' : e.textContent));

				await page.context().close();

				return /\d{4}/.test(text);
			};

			assert.strictEqual(await chip('PROGRAMAS'), true, 'sem o chip do ano no tipo com {ano}');
			assert.strictEqual(await chip('NOVELAS'), false, 'o chip do ano no tipo sem {ano}');
		});

		await check('P10: a atração do índice primeiro, na pasta do ano do projeto', async () => {
			const ano = new Date().getFullYear();
			const tipos = { tipos: [{ name: 'FIM DE ANO', path: '/Volumes/VFX/imagem/drive_l/Fileserver_3/INSTITUCIONAL/FIM DE ANO/{ano}/{atracao}', output: '/Volumes/OUT/INSTITUCIONAL/FIM DE ANO/{ano}', icon: 'presente' }] };
			const page = await open(browser, 'projetista.html?mock', { fn: (t) => localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(t)), arg: tipos });

			await page.click('#claq');
			await page.type('#claq', 'festa anual ' + ano, { delay: 15 });
			await page.waitForTimeout(1400);

			const rows = await page.$$eval('#atr-list .combo-item, #atr-list .tipo-chip', (els) => els.map((e) => (e.classList.contains('tipo-chip') ? 'chip:' : '') + e.textContent.trim()));

			assert.ok(/^FESTA ANUAL/.test(rows[0]), 'a primeira sugestão não é a atração do índice: ' + rows.join(' | '));
			assert.ok(rows.some((r) => /^chip:FIM DE ANO/.test(r)), 'a atração nova sumiu');
			await page.locator('#atr-list .combo-item').first().click();
			await page.waitForTimeout(1500);
			assert.ok(new RegExp('/FIM DE ANO/' + ano + '/FESTA ANUAL ' + ano + '/').test(await page.$eval('#claq-path', (e) => e.title)), 'a pasta não é a do ano do projeto: ' + await page.$eval('#claq-path', (e) => e.title));
			await page.context().close();
		});

		// como no n8n real: o card de filme traz só o id longo e o filme recente só o link curto (sem nada em comum). o
		// card liga ao filme pelo título na claquete, aparece em NO TRELLO e leva à pasta do filme
		await check('P10b: o card de filme aparece em NO TRELLO com o link curto no filme (o formato real) e leva ao filme', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.waitForTimeout(1500);
			await page.click('#claq');
			await page.type('#claq', 'encanto', { delay: 15 });
			await page.waitForTimeout(1600);

			const texto = await page.$eval('#atr-list', (e) => e.innerText);

			assert.ok(/NO TRELLO/i.test(texto) && /TELA QUENTE ENCANTO 29-11/.test(texto), 'o card de filme não está em NO TRELLO: ' + texto.replace(/\s+/g, ' ').slice(0, 300));
			await page.locator('#atr-list .combo-item', { hasText: 'TELA QUENTE ENCANTO 29-11' }).first().click();
			await page.waitForTimeout(1500);
			assert.ok(/ENCANTO \(2021\)/.test(await page.$eval('#claq-path', (e) => e.title)), 'o card não levou à pasta do filme: ' + await page.$eval('#claq-path', (e) => e.title));
			await page.context().close();
		});

		// o título do filme em campo próprio (jmbillard/TEXTAO#648): o 'atr' é o título hoje e a sessão depois da troca
		await check('P10c: a Produção do filme é achada pelo filmeTitulo e, sem ele, pelo atr', async () => {
			const page = await open(browser, 'projetista.html?mock', {
				fn: () => {
					let promeiro;

					Object.defineProperty(window, 'PAD_PROMEIRO', {
						configurable: true,
						get: () => promeiro,
						set: (v) => {
							v.productions = async () => [
								{ producao: 'pComTitulo', claq: 'SESSAO INVENTADA 5/12 SP', atr: 'Sessão Inventada', filmeTitulo: 'Encanto', fil: true },
								{ producao: 'pSemTitulo', claq: 'SESSAO DE EXEMPLO 6/12 SP', atr: 'O Farol Inventado', fil: true }
							];
							promeiro = v;
						}
					});
				},
				arg: null
			});

			const achadas = await page.evaluate(async () => [await window.PAD_ATTRACTIONS.filmProduction('Encanto'), await window.PAD_ATTRACTIONS.filmProduction('O Farol Inventado')]);

			assert.deepStrictEqual(achadas, ['pComTitulo', 'pSemTitulo']);
			await page.click('#claq');
			await page.type('#claq', 'encanto', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.locator('#atr-list .combo-item', { hasText: 'SESSAO INVENTADA 5/12' }).first().click();
			await page.waitForTimeout(1500);
			assert.ok(/ENCANTO \(2021\)/.test(await page.$eval('#claq-path', (e) => e.title)), 'o card não levou à pasta do filme: ' + await page.$eval('#claq-path', (e) => e.title));
			await page.context().close();
		});

		await check('P11: editor: o output acompanha a atração trocada; o escolhido à mão fica', async () => {
			const output = (p) => p.$eval('#ed-output', (e) => e.value.replace(/\u200E/g, ''));
			const pick = async (p, text) => {
				await p.fill('#ed-atracao', '');
				await p.type('#ed-atracao', text, { delay: 15 });
				await p.waitForTimeout(1400);
				await p.press('#ed-atracao', 'Tab');
				await p.waitForTimeout(1500);
			};
			const page = await open(browser, 'projetista.html?mock=created');
			const saved = await output(page);

			await pick(page, 'chef de alto');
			assert.ok(/CHEF DE ALTO NIVEL$/.test(await output(page)), 'o output não é o da atração nova: ' + await output(page));
			await pick(page, 'tela quente');
			assert.strictEqual(await output(page), saved, 'de volta à atração gravada, o output não voltou');
			await page.context().close();

			const hand = await open(browser, 'projetista.html?mock=created');

			await hand.evaluate(() => {
				window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA PASTA';
			});
			await hand.click('#ed-output-pick');
			await pick(hand, 'chef de alto');
			assert.strictEqual(await output(hand), '/Volumes/OUT/OUTRA PASTA', 'o output escolhido à mão mudou');
			await hand.context().close();
		});

		// PE: o projeto salvo de DOMINGÃO COM HUCK (dados fictícios), aberto no editor
		const domingao = () => open(browser, 'projetista.html?mock=created', {
			fn: () => {
				const ano = new Date().getFullYear();

				window.PAD_MOCK_CUR = { oQueE: 'CURIOSIDADE DO MILHAO', designer: 'JMBILLARD', criado: '2026-11-12', editores: [{ sigla: 'JMBILLARD', day: '2026-11-12' }], atracao: 'Domingão com Huck', root: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ano, output: '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/' + ano, file: '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + ano + '/01 PROJETOS/DOMINGAO COM HUCK CURIOSIDADE DO MILHAO.aep' };
			},
			arg: null
		});
		const ed = (p) => p.evaluate(() => ({
			campo: document.getElementById('ed-atracao').value,
			lista: !document.getElementById('ed-atr-list').hidden,
			linhas: Array.from(document.querySelectorAll('#ed-atr-list .combo-item')).map((e) => e.textContent.trim()),
			pasta: document.getElementById('ed-root').value.replace(/\u200E/g, ''),
			output: document.getElementById('ed-output').value.replace(/\u200E/g, ''),
			arquivo: document.querySelector('#ed-file b').textContent
		}));
		// a busca pela atração e o clique nela na lista
		const clicarAtracao = async (p) => {
			await p.fill('#ed-atracao', '');
			await p.type('#ed-atracao', 'domingao com huck', { delay: 15 });
			await p.waitForTimeout(1400);
			await p.locator('#ed-atr-list .combo-item:not(.card-row)', { hasText: 'DOMINGÃO COM HUCK' }).first().click();
			await p.waitForTimeout(1500);
		};
		const clicarPasta = async (p, nome) => {
			await p.locator('#ed-atr-list .combo-item', { hasText: nome }).first().click();
			await p.waitForTimeout(1500);
		};
		const PE_PASTA = '/Volumes/VFX/imagem/drive_l/Fileserver_3/PROGRAMAS/DOMINGAO COM HUCK/' + new Date().getFullYear();
		const PE_OUTPUT = '/Volumes/EDIT_IN_PLACE/PROMO/cdesign_output/PROGRAMAS/DOMINGAO COM HUCK/' + new Date().getFullYear();

		await check('PE1: editor: o clique na atração mostra as pastas dela no campo de cima', async () => {
			const page = await domingao();

			await clicarAtracao(page);

			const t = await ed(page);

			assert.strictEqual(t.campo, 'DOMINGÃO COM HUCK/', 'o clique não pôs a barra');
			assert.ok(t.lista && t.linhas.some((l) => /DANÇA DOS FAMOSOS/.test(l)), 'sem as pastas da atração: ' + t.linhas.join(' | '));
			await page.context().close();
		});

		await check('PE2: editor: entrar numa pasta mostra as subpastas', async () => {
			const page = await domingao();

			await clicarAtracao(page);
			await clicarPasta(page, 'DANÇA DOS FAMOSOS');

			const t = await ed(page);

			assert.strictEqual(t.campo, 'DOMINGÃO COM HUCK/DANÇA DOS FAMOSOS/');
			assert.ok(t.lista && t.linhas.some((l) => /SEMIFINAL/.test(l)), 'sem as subpastas: ' + t.linhas.join(' | '));
			await page.context().close();
		});

		await check('PE3: editor: a pasta escolhida muda a pasta do projeto e o output, e o .aep fica com o nome', async () => {
			const page = await domingao();

			await page.click('#ed-atracao');
			await page.press('#ed-atracao', 'End');
			await page.type('#ed-atracao', '/dança dos famosos/semifinal', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.press('#ed-atracao', 'Enter');
			await page.waitForTimeout(1200);

			const t = await ed(page);

			assert.strictEqual(t.pasta, PE_PASTA + '/DANÇA DOS FAMOSOS/SEMIFINAL');
			assert.strictEqual(t.output, PE_OUTPUT + '/DANÇA DOS FAMOSOS/SEMIFINAL', 'o output não acompanhou a pasta');
			assert.strictEqual(t.arquivo, 'DOMINGAO COM HUCK CURIOSIDADE DO MILHAO', 'a pasta trocou o nome do .aep');
			await page.evaluate(() => {
				window.PAD_MOCK_SAVE = null;
			});
			await page.click('#ed-save');
			await page.waitForTimeout(1200);

			const saved = await page.evaluate(() => window.PAD_MOCK_SAVE);

			assert.ok(saved, 'o editor não salvou');
			assert.strictEqual(saved.fileBase, 'DOMINGAO COM HUCK CURIOSIDADE DO MILHAO', 'o Salvar trocou o nome do .aep');
			assert.strictEqual(saved.quadro, 'DANÇA DOS FAMOSOS/SEMIFINAL');
			assert.strictEqual(saved.output, PE_OUTPUT + '/DANÇA DOS FAMOSOS/SEMIFINAL');
			assert.ok(/DANÇA DOS FAMOSOS\/SEMIFINAL\/01 PROJETOS\/DOMINGAO COM HUCK CURIOSIDADE DO MILHAO\.aep$/.test(await page.evaluate(() => window.PAD_MOCK_CUR.file)), 'o .aep não foi para a pasta nova');
			await page.context().close();
		});

		await check('PE4: editor: o output escolhido à mão não acompanha a pasta escolhida no clique', async () => {
			const page = await domingao();

			await page.evaluate(() => {
				window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA PASTA';
			});
			await page.click('#ed-output-pick');
			await clicarAtracao(page);
			await clicarPasta(page, 'DANÇA DOS FAMOSOS');
			await clicarPasta(page, 'SEMIFINAL');

			const t = await ed(page);

			assert.strictEqual(t.pasta, PE_PASTA + '/DANÇA DOS FAMOSOS/SEMIFINAL', 'o clique na pasta não a escolheu');
			assert.strictEqual(t.output, '/Volumes/OUT/OUTRA PASTA', 'o output escolhido à mão mudou');
			assert.strictEqual(t.arquivo, 'DOMINGAO COM HUCK CURIOSIDADE DO MILHAO', 'a pasta trocou o nome do .aep');
			await page.context().close();
		});

		await check('P12: a pasta do PROMeiro no pedido: convertida pelo mapa de drives (a letra L); fora do mapa, a do índice', async () => {
			const pedir = (p, pasta) => p.evaluate(async (pasta) => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recP12', claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '', pasta: pasta } });
			}, pasta);
			const caminho = (p) => p.$eval('#claq-path', (e) => e.title);
			const page = await open(browser, 'projetista.html?mock');

			await pedir(page, 'L:\\PREMIO\\PROJETOS');
			await page.waitForTimeout(5000);
			assert.ok(/\/Volumes\/VFX\/imagem\/drive_l\/PREMIO/.test(await caminho(page)), 'a pasta não é a do PROMeiro: ' + await caminho(page));
			assert.ok(/PROMeiro/.test(await caminho(page)), 'a dica não diz que a pasta veio do PROMeiro');
			await page.fill('#arq-what', 'teste');
			await page.press('#arq-what', 'Enter');
			await page.waitForTimeout(1500);
			assert.ok(/\/drive_l\/PREMIO\/PROJETOS\/[^/]+\.aep$/.test(await page.evaluate(() => (window.PAD_MOCK_CUR || {}).file || '')), 'não criou na pasta do PROMeiro');
			await page.context().close();

			const fora = await open(browser, 'projetista.html?mock');

			await pedir(fora, 'Q:\\PREMIO\\PROJETOS');
			await fora.waitForTimeout(5000);
			assert.ok(/PREMIO REDE GLOBO/.test(await caminho(fora)), 'a letra fora do mapa não ficou com a pasta do índice: ' + await caminho(fora));
			await fora.context().close();
		});

		await check('P13: sem projeto aberto, sem o voltar; sair do pedido responde cancelado', async () => {
			const pedir = (p) => p.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recP13', claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '' } });
			});
			const resposta = (p) => p.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedido', { para: 'projeto-feito' }).then((r) => (r && r.dados) || {}));
			const page = await open(browser, 'projetista.html?mock');

			await pedir(page);
			await page.waitForTimeout(5000);
			assert.ok((await resposta(page)).termine, 'o pedido não parou aqui');
			assert.strictEqual(await hidden(page, 'claq-back'), true, 'o voltar ao projeto aparece sem projeto aberto');
			await page.fill('#claq', '');
			await page.type('#claq', 'domingao', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.press('#claq', 'Tab');
			await page.waitForTimeout(1500);
			assert.strictEqual((await resposta(page)).cancelado, true, 'outra atração não cancelou o pedido');
			await page.context().close();

			const ed = await open(browser, 'projetista.html?mock=created');

			await pedir(ed);
			await ed.waitForTimeout(5000);
			assert.ok((await resposta(ed)).termine, 'o pedido não parou aqui (com projeto aberto)');
			assert.strictEqual(await hidden(ed, 'claq-back'), false, 'o voltar ao projeto sumiu com projeto aberto');
			await ed.click('#claq-back');
			await ed.waitForTimeout(800);
			assert.strictEqual((await resposta(ed)).cancelado, true, 'o voltar não cancelou o pedido');
			await ed.context().close();
		});

		await check('P16: dois pedidos da janela PROMeiro em seguida: o de antes nunca fica sem resposta', async () => {
			const page = await open(browser, 'projetista.html?mock', {
				// a pasta do pedido demora a converter (a rede lenta): o segundo pedido chega com o primeiro no meio
				fn: () => {
					let host;

					window.padRespostas = [];
					Object.defineProperty(window, 'PAD_MOCK_HOST', {
						configurable: true,
						get: () => host,
						set: (v) => {
							host = v;

							const call = v.call;

							v.call = function (name, args) {
								if (name === 'promeiroPedir' && args && args.para === 'projeto-feito') window.padRespostas.push(args.dados);
								if (name === 'localPath') return new Promise((resolve) => setTimeout(resolve, 2500)).then(() => call.apply(this, [name, args]));

								return call.apply(this, arguments);
							};
						}
					});
				},
				arg: null
			});
			const pedir = (p, producao) => p.evaluate((producao) => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: producao, claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '', filme: '', pasta: 'L:\\PREMIO\\PROJETOS' } }).then((r) => r.stamp), producao);

			const a = await pedir(page, 'recP16a');

			await page.waitForTimeout(1500);

			const b = await pedir(page, 'recP16b');

			await page.waitForTimeout(12000);

			const respostas = await page.evaluate(() => window.padRespostas);
			const de = (stamp) => respostas.filter((r) => r.pedido === stamp);

			assert.ok(de(a).length > 0, 'o primeiro pedido ficou sem resposta: ' + JSON.stringify(respostas));
			assert.ok(de(b).length > 0 && !de(b)[de(b).length - 1].cancelado, 'o segundo pedido não foi atendido: ' + JSON.stringify(respostas));
			await page.context().close();
		});

		await check('P14: Enter com o nome pela metade fica com a primeira pasta', async () => {
			const enter = async (p, text) => {
				await p.fill('#claq', '');
				await p.type('#claq', text, { delay: 15 });
				await p.waitForTimeout(1600);
				await p.press('#claq', 'Enter');
				await p.waitForTimeout(2500);
			};
			const path = (p) => p.$eval('#claq-path', (e) => ({ title: e.title, text: e.textContent }));
			// as pastas novas (em azul) e a etiqueta de uma linha
			const novas = (p, id) => p.$eval('#' + id, (e) => {
				const tag = e.querySelector('.dest-new-tag') || (e.closest('.out-card') || e).querySelector('.dest-new-tag');

				return { names: [...e.querySelectorAll('.dest-new')].map((b) => b.textContent), tag: tag ? tag.textContent : '' };
			});
			const page = await open(browser, 'projetista.html?mock');

			await enter(page, 'domingao com huck/dança dos famosos/fin');

			let line = await path(page);

			assert.ok(/\/FINAL\//.test(line.title), 'o Enter não ficou com a FINAL: ' + line.title);
			assert.deepStrictEqual(await novas(page, 'claq-path'), { names: [], tag: '' }, 'a FINAL, que existe, veio como nova');
			await enter(page, 'domingao com huck/dança dos famosos/xyzw');
			line = await path(page);
			assert.ok(/\/XYZW\//.test(line.title), 'sem pasta na lista, não ficou o digitado: ' + line.title);
			assert.deepStrictEqual(await novas(page, 'claq-path'), { names: ['XYZW'], tag: 'PASTA NOVA' }, 'a pasta nova não veio marcada');
			await page.context().close();
		});

		await check('R7: as pastas novas em azul, com uma etiqueta só no fim da linha do projeto e da do output', async () => {
			const novas = (p, id) => p.$eval('#' + id, (e) => {
				const box = e.closest('.out-card') || e;
				const tag = box.querySelector('.dest-new-tag');

				return { names: [...e.querySelectorAll('.dest-new')].map((b) => b.textContent), tag: tag ? tag.textContent : '', tags: box.querySelectorAll('.dest-new-tag').length };
			});
			const page = await open(browser, 'projetista.html?mock');

			await page.evaluate(() => {
				window.PAD_MOCK_NOVAS = ['RETROSPECTIVA TESTE', 'BASTIDORES'];
			});
			await page.type('#claq', 'retrospectiva teste', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.locator('#atr-list .tipo-chip', { hasText: 'PROGRAMAS' }).click();
			await page.waitForTimeout(1200);
			await page.click('#claq');
			await page.press('#claq', 'End');
			await page.type('#claq', '/bastidores', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			assert.deepStrictEqual(await novas(page, 'claq-path'), { names: ['RETROSPECTIVA TESTE', String(new Date().getFullYear()), 'BASTIDORES'], tag: '3 PASTAS NOVAS', tags: 1 });
			assert.deepStrictEqual(await novas(page, 'out-card-path'), { names: ['RETROSPECTIVA TESTE', 'BASTIDORES'], tag: '2 PASTAS NOVAS', tags: 1 });

			// a seta segue na linha do projeto, ao lado da etiqueta, e abre a última pasta que existe antes das novas
			const seta = await page.$eval('#claq-path-open', (b) => {
				const r = b.getBoundingClientRect();
				const row = b.parentElement.getBoundingClientRect();

				return { hidden: b.hidden, open: b.dataset.open, dentro: r.width > 0 && r.left >= row.left && r.right <= row.right + 0.5 && r.top >= row.top - 0.5 && r.bottom <= row.bottom + 0.5 };
			});
			assert.strictEqual(seta.hidden, false, 'a seta que abre a pasta sumiu da linha do projeto');
			assert.ok(seta.dentro, 'a etiqueta empurrou a seta para fora da linha do projeto');
			assert.ok(/\/PROGRAMAS$/.test(seta.open), 'a seta não abre a última pasta que existe: ' + seta.open);
			await page.context().close();
		});

		await check('P15: outra pasta… no output: escolhida a pasta, a lista fecha', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.evaluate(() => {
				window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA PASTA';
			});
			await page.type('#claq', 'domingao com huck/dança dos famosos/final', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			await page.click('#out-card');
			await page.waitForTimeout(800);
			assert.strictEqual(await hidden(page, 'out-list'), false, 'a lista do output não abriu');
			await page.locator('#out-list .combo-item', { hasText: 'outra pasta…' }).click();
			await page.waitForTimeout(800);
			assert.strictEqual(await hidden(page, 'out-list'), true, 'a lista do output ficou aberta');
			assert.ok(/OUTRA PASTA/.test(await page.$eval('#out-row', (e) => e.textContent)), 'a pasta escolhida não entrou no output');
			await page.context().close();
		});

		await check('R1: a atração do índice sem output no índice: o output segue a pasta do projeto', async () => {
			const ano = new Date().getFullYear();
			const page = await festaAnual(browser, ano);
			const out = await page.$eval('#out-card-path', (e) => e.textContent.replace(/\u200E/g, ''));

			assert.ok(new RegExp('/OUT/INSTITUCIONAL/FIM DE ANO/' + ano + '/FESTA ANUAL ' + ano + '$').test(out), 'o output não segue a pasta do projeto: ' + out);
			await page.context().close();
		});

		await check('R2: a atração do índice na pasta com o ano: o .aep leva o nome dela e o que existe fica marcado', async () => {
			const ano = new Date().getFullYear();
			const page = await festaAnual(browser, ano, [{ name: 'FESTA ANUAL ' + ano }]);

			assert.strictEqual(await page.$eval('#criar-go', (e) => e.textContent.trim()), 'Abrir projeto', 'o FESTA ANUAL ' + ano + '.aep que existe não ficou marcado');
			await page.context().close();

			const nova = await festaAnual(browser, ano, []);

			await nova.fill('#arq-what', '');
			await nova.evaluate(() => {
				window.PAD_MOCK_CREATE = null;
			});
			await nova.click('#criar-go');
			await nova.waitForTimeout(1500);

			const sent = await nova.evaluate(() => window.PAD_MOCK_CREATE);

			assert.ok(sent, 'o criar não chegou ao host');
			assert.strictEqual(sent.fileName, 'FESTA ANUAL ' + ano, 'o .aep não leva o nome da pasta: ' + JSON.stringify(sent));
			await nova.context().close();
		});

		await check('R3: o Enter logo depois de digitar no output espera a lista do texto de agora', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.type('#claq', 'domingao com huck/dança dos famosos/final', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			await page.click('#out-card');
			await page.waitForTimeout(1200); // a lista do campo vazio: a pasta 2025
			await page.fill('#out-in', 'xyzw');
			await page.press('#out-in', 'Enter'); // antes da leitura do xyzw

			await page.waitForTimeout(1500);

			const out = await page.$eval('#out-card-path', (e) => e.textContent.replace(/\u200E/g, ''));

			assert.ok(/\/FINAL\/XYZW$/i.test(out), 'o Enter usou a lista de antes: ' + out);
			await page.context().close();
		});

		await check('R5: editor: a atração sem output deixa sem output, não o da anterior', async () => {
			const output = (p) => p.$eval('#ed-output', (e) => e.value.replace(/\u200E/g, ''));
			const pick = async (p, text) => {
				await p.fill('#ed-atracao', '');
				await p.type('#ed-atracao', text, { delay: 15 });
				await p.waitForTimeout(1400);
				await p.press('#ed-atracao', 'Tab');
				await p.waitForTimeout(1500);
			};
			const page = await open(browser, 'projetista.html?mock=created');

			await pick(page, 'chef de alto');
			assert.ok(/CHEF DE ALTO NIVEL$/.test(await output(page)), 'o output não é o da atração: ' + await output(page));
			await pick(page, 'carnaval');
			assert.strictEqual(await output(page), '', 'ficou o output da atração de antes');
			assert.strictEqual(await page.$eval('#ed-output', (e) => e.placeholder), 'sem pasta de output');
			await page.context().close();

			const hand = await open(browser, 'projetista.html?mock=created');

			await hand.evaluate(() => {
				window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA PASTA';
			});
			await hand.click('#ed-output-pick');
			await pick(hand, 'carnaval');
			assert.strictEqual(await output(hand), '/Volumes/OUT/OUTRA PASTA', 'o output escolhido à mão mudou');
			await hand.context().close();
		});

		// o chip do tipo com o texto digitado (docs/projetista-fluxo.md): os tipos da configuração real (CARNAVAL sem
		// padrão do .aep, MOOD MENSAL com ele) e um com {atracao}
		const RAIZ = '/Volumes/VFX/imagem/drive_l/Fileserver_3/INSTITUCIONAL';
		const TIPOS_REAIS = { tipos: [
			{ name: 'FIM DE ANO', path: RAIZ + '/FIM DE ANO/{ano}/{atracao}', output: '/Volumes/OUT/FIM DE ANO/{ano}', icon: 'presente' },
			{ name: 'CARNAVAL', path: RAIZ + '/CARNAVAL/CARNAVAL {ano}', output: '/Volumes/OUT/CARNAVAL/{ano}', icon: 'tv' },
			{ name: 'MOOD MENSAL', path: RAIZ + '/MOOD MENSAL/{ano_proximo_mes}/{proximo_mes_num} {proximo_mes}', output: '/Volumes/OUT/MOOD MENSAL/{ano_proximo_mes}/{proximo_mes_num} {proximo_mes}', file: '{proximo_mes} NA GLOBO', icon: 'calendario' }
		] };
		const ANO = String(new Date().getFullYear());
		const abrirTipos = (url, tipos) => open(browser, url || 'projetista.html?mock', { fn: (a) => localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(a)), arg: tipos || TIPOS_REAIS });
		const comChip = async (texto, chip, url, tipos) => {
			const page = await abrirTipos(url, tipos);

			await page.click('#claq');
			await page.type('#claq', texto, { delay: 15 });
			await page.waitForTimeout(1400);
			await page.locator('#atr-list .tipo-chip', { hasText: chip }).first().click();
			await page.waitForTimeout(2500);

			return page;
		};
		const tela = (page) => page.evaluate(() => ({
			campo: document.getElementById('claq').value,
			pasta: (document.getElementById('claq-path').title || document.getElementById('claq-path').textContent).replace(/[\u200E]/g, '').replace(/PASTAS? NOVAS?$/, '').replace(/\s+/g, ' '),
			nova: /PASTA NOVA/.test(document.getElementById('claq-path').textContent),
			aep: document.getElementById('arq-file').textContent.trim(),
			oQueE: document.getElementById('arq-what').value,
			lista: !document.getElementById('atr-list').hidden,
			linhas: Array.prototype.map.call(document.querySelectorAll('#atr-list .combo-item'), (e) => e.textContent.trim())
		}));

		await check('T1: tipo fixo, com nome: um quadro dentro da pasta do tipo (o novo, o que existe, o com pastas dentro)', async () => {
			let page = await comChip('tita', 'CARNAVAL');
			let t = await tela(page);

			assert.strictEqual(t.campo, 'CARNAVAL/TITA');
			assert.ok(t.pasta.indexOf('CARNAVAL ' + ANO + '/TITA/01 PROJETOS') > 0, t.pasta);
			assert.ok(t.nova, 'sem a etiqueta PASTA NOVA');
			assert.strictEqual(t.lista, false, 'a lista não recolheu');
			await page.context().close();

			page = await comChip('globeleza', 'CARNAVAL');
			t = await tela(page);
			assert.strictEqual(t.campo, 'CARNAVAL/GLOBELEZA');
			assert.ok(t.pasta.indexOf('CARNAVAL ' + ANO + '/GLOBELEZA/01 PROJETOS') > 0 && !t.nova, 'não entrou no quadro que existe');
			await page.context().close();

			// o quadro com pastas dentro: entra e mostra as pastas dele, como digitar à mão
			page = await comChip('apoteose', 'CARNAVAL');
			t = await tela(page);
			assert.strictEqual(t.campo, 'CARNAVAL/APOTEOSE/');
			assert.strictEqual(t.lista, true, 'a lista das pastas do quadro não abriu');
			assert.ok(t.linhas.some((l) => /DESFILE/.test(l)), 'sem as pastas do quadro: ' + t.linhas.join(' | '));
			await page.context().close();
		});

		await check('T2: tipo fixo, o nome igual ao tipo e a palavra do tipo no começo', async () => {
			// "carnaval" no chip CARNAVAL: como sem nome (a pasta do tipo e os quadros dela)
			let page = await comChip('carnaval', 'CARNAVAL');
			let t = await tela(page);

			assert.strictEqual(t.campo, 'CARNAVAL/');
			assert.ok(t.linhas.some((l) => /GLOBELEZA/.test(l)), 'sem os quadros do tipo');
			await page.context().close();

			// "carnaval tita" e Enter: a palavra do tipo sai
			page = await abrirTipos();
			await page.click('#claq');
			await page.type('#claq', 'carnaval tita', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			t = await tela(page);
			assert.strictEqual(t.campo, 'CARNAVAL/TITA');
			assert.ok(t.pasta.indexOf('CARNAVAL ' + ANO + '/TITA/01 PROJETOS') > 0, t.pasta);
			await page.context().close();
		});

		await check('T3: o acento: a pasta nova sai sem ele (no chip e à mão); a que existe com acento é usada como está', async () => {
			let page = await comChip('são joão', 'CARNAVAL');
			let t = await tela(page);

			assert.ok(t.pasta.indexOf('CARNAVAL ' + ANO + '/SAO JOAO/01 PROJETOS') > 0, t.pasta);
			assert.strictEqual(t.aep, 'SAO JOAO.aep');
			await page.context().close();

			page = await abrirTipos();
			await page.click('#claq');
			await page.type('#claq', 'carnaval/são joão', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			t = await tela(page);
			assert.ok(t.pasta.indexOf('CARNAVAL ' + ANO + '/SAO JOAO/01 PROJETOS') > 0, 'à mão, a pasta nova ficou com acento: ' + t.pasta);
			await page.context().close();

			page = await comChip('bloco da praca', 'CARNAVAL');
			t = await tela(page);
			assert.ok(t.pasta.indexOf('CARNAVAL ' + ANO + '/BLOCO DA PRAÇA/01 PROJETOS') > 0 && !t.nova, 'não entrou na pasta com acento: ' + t.pasta);
			await page.context().close();
		});

		await check('T4: MOOD MENSAL (a configuração real): a pasta do mês, sem pasta a mais; o mês trocado refaz a pasta e o .aep', async () => {
			const page = await comChip('tita', 'MOOD MENSAL');
			let t = await tela(page);
			const mes = t.aep.replace(/ NA GLOBO\.aep$/, '');

			assert.strictEqual(t.campo, 'MOOD MENSAL');
			assert.ok(/^[A-ZÇ]+ NA GLOBO\.aep$/.test(t.aep), t.aep);
			assert.ok(new RegExp('/MOOD MENSAL/\\d{4}/\\d\\d ' + mes + '/01 PROJETOS$').test(t.pasta), 'pasta a mais dentro da do mês: ' + t.pasta);

			await page.locator('#claq-rules .wz-rule', { hasText: mes }).first().click();
			await page.waitForTimeout(1500);
			t = await tela(page);

			const outro = t.aep.replace(/ NA GLOBO\.aep$/, '');

			assert.notStrictEqual(outro, mes, 'o mês não mudou');
			assert.ok(new RegExp('/MOOD MENSAL/\\d{4}/\\d\\d ' + outro + '/01 PROJETOS$').test(t.pasta), 'a pasta ficou com o mês velho: ' + t.pasta);
			await page.context().close();
		});

		await check('T5: tipo fixo com {o_que_e} no padrão do .aep: o texto sai e o o que é fica vazio', async () => {
			const tipos = JSON.parse(JSON.stringify(TIPOS_REAIS));

			tipos.tipos[2].file = '{proximo_mes} NA GLOBO {o_que_e}';

			const page = await comChip('tita', 'MOOD MENSAL', null, tipos);
			const t = await tela(page);

			assert.strictEqual(t.campo, 'MOOD MENSAL');
			assert.strictEqual(t.oQueE, '');
			assert.ok(/^[A-ZÇ]+ NA GLOBO\.aep$/.test(t.aep), t.aep);
			await page.context().close();
		});

		await check('T6: tipo com {atracao}: a atração nova, ou a que já existe nesse tipo (sem cadastrar outra)', async () => {
			let page = await comChip('tita', 'FIM DE ANO');
			let t = await tela(page);

			assert.strictEqual(t.campo, 'TITA');
			assert.ok(t.pasta.indexOf('FIM DE ANO/' + ANO + '/TITA/01 PROJETOS') > 0, t.pasta);
			await page.context().close();

			page = await comChip('festa anual', 'FIM DE ANO');
			t = await tela(page);
			assert.ok(t.pasta.indexOf('FIM DE ANO/' + ANO + '/FESTA ANUAL ' + ANO + '/01 PROJETOS') > 0, 'não entrou na atração do índice: ' + t.pasta);
			await page.evaluate(() => {
				window.PAD_MOCK_CREATE = null;
			});
			await page.click('#criar-go');
			await page.waitForTimeout(1500);

			const sent = await page.evaluate(() => window.PAD_MOCK_CREATE);

			assert.ok(sent, 'o criar não chegou ao host');
			assert.strictEqual(sent.atracaoNova, false, 'cadastrou a atração de novo');
			await page.context().close();
		});

		await check('T7: card sem atração: trocar o nome depois do chip refaz o quadro; o quadro com pastas dentro as mostra', async () => {
			const page = await abrirTipos();

			await page.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recT7', claq: 'TITA ESPECIAL ' + new Date().getFullYear() + ' VT', atr: '', card: 'cardT7', filme: '' } });
			});
			await page.waitForTimeout(5000);
			await page.locator('#card-nova .tipo-chip', { hasText: 'CARNAVAL' }).first().click();
			await page.waitForTimeout(2500);
			assert.strictEqual((await tela(page)).campo, 'CARNAVAL/TITA ESPECIAL');
			await page.fill('#card-nova-name', 'outro nome');
			await page.waitForTimeout(2000);

			const t = await tela(page);

			assert.strictEqual(t.campo, 'CARNAVAL/OUTRO NOME');
			assert.ok(t.pasta.indexOf('/OUTRO NOME/01 PROJETOS') > 0, t.pasta);
			assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'card-nova-name', 'o foco saiu do nome');
			await page.context().close();

			// o chip do card num quadro com pastas dentro: mostra as pastas, como no projeto novo
			const quadro = await abrirTipos();

			await quadro.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recT7b', claq: 'APOTEOSE ' + new Date().getFullYear() + ' VT', atr: '', card: 'cardT7b', filme: '' } });
			});
			await quadro.waitForTimeout(5000);
			await quadro.locator('#card-nova .tipo-chip', { hasText: 'CARNAVAL' }).first().click();
			await quadro.waitForTimeout(2500);

			const q = await tela(quadro);

			assert.strictEqual(q.campo, 'CARNAVAL/APOTEOSE/');
			assert.ok(q.lista && q.linhas.some((l) => /DESFILE/.test(l)), 'o card recolheu sem mostrar as pastas do quadro');
			await quadro.context().close();
		});

		await check('T8: o editor usa a mesma regra no chip do tipo fixo', async () => {
			const page = await abrirTipos('projetista.html?mock=saved');

			await page.waitForTimeout(800);
			await page.fill('#ed-atracao', '');
			await page.type('#ed-atracao', 'tita', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.locator('#ed-atr-list .tipo-chip', { hasText: 'CARNAVAL' }).first().click();
			await page.waitForTimeout(2500);

			const ed = await page.evaluate(() => ({ campo: document.getElementById('ed-atracao').value, pasta: document.getElementById('ed-root').value }));

			assert.strictEqual(ed.campo, 'CARNAVAL/TITA');
			assert.ok(/CARNAVAL \d{4}\/TITA$/.test(ed.pasta), ed.pasta);
			await page.context().close();
		});

		await check('T9: a leitura lenta das pastas não apaga o que se digita depois do chip', async () => {
			const page = await abrirTipos('projetista.html?mock=slow');

			await page.click('#claq');
			await page.type('#claq', 'tita', { delay: 15 });
			await page.waitForTimeout(2600);
			await page.locator('#atr-list .tipo-chip', { hasText: 'CARNAVAL' }).first().click();
			await page.keyboard.type('x', { delay: 10 });
			await page.waitForTimeout(5000);
			assert.strictEqual((await tela(page)).campo, 'CARNAVAL/TITA/x');
			await page.context().close();
		});

		await check('T10: JÁ NA PASTA: o clique na linha abre o projeto (nunca desmarca); as setas andam e o Enter abre', async () => {
			const existing = [{ name: 'RETROSPECTIVA 2026' }, { name: 'RETROSPECTIVA 2026 (converted)' }];
			const abrir = async () => {
				const page = await open(browser, 'projetista.html?mock', {
					fn: (a) => {
						localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify(a.tipos));
						window.PAD_MOCK_EXISTING = a.existing;
					},
					arg: { tipos: TIPOS_REAIS, existing: existing }
				});

				await page.click('#claq');
				await page.type('#claq', 'retrospectiva 2026', { delay: 15 });
				await page.waitForTimeout(1300);
				await page.locator('#atr-list .tipo-chip', { hasText: 'FIM DE ANO' }).click();
				await page.waitForTimeout(2000);

				return page;
			};
			const aberto = (page) => page.evaluate(() => (window.PAD_MOCK_OPENED_FILE || '').split('/').pop());

			// o marcado (o nome repetido): o clique nele abre, não desmarca
			let page = await abrir();

			assert.strictEqual(await page.$eval('#criar-go', (e) => e.textContent.trim()), 'Abrir projeto');
			await page.locator('#arq-files-list .wz-file', { hasText: 'RETROSPECTIVA 2026.aep' }).click();
			await page.waitForTimeout(1000);
			assert.strictEqual(await aberto(page), 'RETROSPECTIVA 2026.aep');
			await page.context().close();

			// outro da lista: abre direto
			page = await abrir();
			await page.locator('#arq-files-list .wz-file', { hasText: '(converted)' }).click();
			await page.waitForTimeout(1000);
			assert.strictEqual(await aberto(page), 'RETROSPECTIVA 2026 (converted).aep');
			await page.context().close();

			// teclado: a seta para baixo vai à linha seguinte e o Enter abre
			page = await abrir();
			await page.locator('#arq-files-list .wz-file').first().focus();
			await page.keyboard.press('ArrowDown');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(1000);
			assert.strictEqual(await aberto(page), (await page.locator('#arq-files-list .wz-file .wz-file-name').nth(1).textContent()).trim());
			await page.context().close();
		});

		await check('só o clique cria: montar o caminho e desistir não chamam o criar nem o salvar', async () => {
			// as chamadas ao host, registradas no mock
			const gravar = async (p) => p.evaluate(() => {
				window.PAD_CALLS = [];

				const call = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = function (method, args) {
					window.PAD_CALLS.push(method);

					return call.apply(this, arguments);
				};
			});
			const cria = (p) => p.evaluate(() => window.PAD_CALLS.filter((m) => /^(projectCreate|projectSave)$/.test(m)));
			const page = await open(browser, 'projetista.html?mock');

			await gravar(page);
			await page.evaluate(() => {
				window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA PASTA';
			});
			// o Enter com a pasta nova
			await page.type('#claq', 'domingao com huck/dança dos famosos/xyzw', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			// a "nova pasta" da lista
			await page.fill('#claq', '');
			await page.type('#claq', 'domingao com huck/dança dos famosos/fin', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.locator('#atr-list .combo-item', { hasText: 'nova pasta' }).click();
			await page.waitForTimeout(1500);
			// a "outra pasta…" do output
			await page.click('#out-card');
			await page.waitForTimeout(800);
			await page.locator('#out-list .combo-item', { hasText: 'outra pasta…' }).click();
			await page.waitForTimeout(800);
			// outra atração
			await page.fill('#claq', '');
			await page.type('#claq', 'mais voce', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.press('#claq', 'Tab');
			await page.waitForTimeout(1500);
			// o pedido da janela PROMeiro
			await page.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recCria', claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '' } });
			});
			await page.waitForTimeout(5000);
			// desistir: o campo limpo
			await page.fill('#claq', '');
			await page.waitForTimeout(800);
			assert.deepStrictEqual(await cria(page), [], 'criou antes do clique');

			// o clique em Criar projeto é o que cria
			await page.type('#claq', 'domingao com huck/dança dos famosos/xyzw', { delay: 15 });
			await page.waitForTimeout(1600);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(2500);
			await page.click('#criar-go');
			await page.waitForTimeout(1500);
			assert.deepStrictEqual(await cria(page), ['projectCreate'], 'o clique não criou');
			await page.context().close();

			// no editor: trocar a atração, a pasta nova pela barra e o output não salvam; o clique em Salvar salva
			const ed = await open(browser, 'projetista.html?mock=created');

			await gravar(ed);
			await ed.evaluate(() => {
				window.PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA PASTA';
			});
			await ed.fill('#ed-atracao', '');
			await ed.type('#ed-atracao', 'domingao com huck/xyzw', { delay: 15 });
			await ed.waitForTimeout(1600);
			await ed.click('#ed-output-pick');
			await ed.waitForTimeout(500);
			assert.deepStrictEqual(await cria(ed), [], 'o editor salvou antes do clique');
			await ed.context().close();
		});

		await check('H12: Salvar do editor com outro projeto recém-aberto no After: recusado; o mesmo projeto salva', async () => {
			const page = await open(browser, 'projetista.html?mock=created');

			// o designer abre outro .aep e clica em Salvar antes da releitura (1,5 s)
			await page.evaluate(() => {
				window.PAD_MOCK_CUR = Object.assign({}, window.PAD_MOCK_CUR, { atracao: 'Mais Você', root: '/Volumes/VFX/MAIS VOCE', file: '/Volumes/VFX/MAIS VOCE/01 PROJETOS/MAIS VOCE.aep' });
				document.getElementById('ed-save').click();
			});
			await page.waitForTimeout(700);
			assert.ok(/outro projeto foi aberto.*PAD_160/.test(await page.evaluate(() => document.body.innerText)), 'a janela não avisou');
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CUR.atracao), 'Mais Você', 'o projeto aberto recebeu os dados do outro');

			// a releitura mostra o aberto, e o Salvar dele passa
			await page.waitForTimeout(2200);
			await page.evaluate(() => {
				window.PAD_MOCK_SAVE = null;
				document.getElementById('ed-save').click();
			});
			await page.waitForTimeout(900);
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CUR && window.PAD_MOCK_SAVE && window.PAD_MOCK_SAVE.atracao.toUpperCase()), 'MAIS VOCÊ', 'o Salvar do mesmo projeto não passou');
			await page.context().close();
		});

		await check('H12b: dois convertidos seguidos da mesma atração (sem arquivo): o editor passa a mostrar o segundo', async () => {
			const page = await open(browser, 'projetista.html?mock=converted');
			const abrir = (id, what) => page.evaluate((c) => {
				window.PAD_MOCK_CUR = { created: false, outside: true, unsaved: true, atracao: 'Premio Multishow', oQueE: c.what, designer: 'JMBILLARD', editores: [], salvo: null, output: '', root: '/Volumes/VFX/PREMIO', file: '', fileName: '', modified: 0, aberto: c.id };
			}, { id: id, what: what });
			const tela = () => page.evaluate(() => document.getElementById('ed-what').value);

			await abrir(1, 'PACOTE GRAFICO');
			await page.waitForTimeout(2200);
			assert.strictEqual(await tela(), 'PACOTE GRAFICO', 'o primeiro');

			// a releitura do mesmo projeto não apaga o digitado
			await page.evaluate(() => { document.getElementById('ed-what').value = 'DIGITADO'; });
			await page.waitForTimeout(2200);
			assert.strictEqual(await tela(), 'DIGITADO', 'o digitado sumiu');

			await abrir(2, 'VINHETA');
			await page.waitForTimeout(2200);
			assert.strictEqual(await tela(), 'VINHETA', 'o segundo');
			await page.context().close();
		});

		await check('B1: Projetos na barra: o esquerdo pede o fluxo; o direito, sempre o Alterar', async () => {
			const modo = (p) => p.evaluate(() => (JSON.parse(localStorage.getItem('pad.mock.pedido.projetista') || 'null') || { dados: {} }).dados.modo);
			const clique = async (p, tipo) => {
				await p.evaluate((t) => document.getElementById('btn-projeto').dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true })), tipo);
				await p.waitForTimeout(400);
			};
			const comDados = await open(browser, 'bar.html?mock=created');

			await clique(comDados, 'click');
			assert.strictEqual(await modo(comDados), 'fluxo', 'o clique esquerdo não pediu o fluxo');
			await clique(comDados, 'contextmenu');
			assert.strictEqual(await modo(comDados), 'alterar', 'o clique direito não pediu o Alterar');
			await comDados.context().close();

			// antes, sem os dados do padeiro (bolinha laranja) ou nunca salvo (sem bolinha), o direito pedia o fluxo
			for (const m of ['saved', 'items', '']) {
				const semDados = await open(browser, 'bar.html?mock' + (m ? '?mock=' + m : ''));

				await clique(semDados, 'contextmenu');
				assert.strictEqual(await modo(semDados), 'alterar', 'mock=' + m + ': o clique direito não pediu o Alterar');
				await clique(semDados, 'click');
				assert.strictEqual(await modo(semDados), 'fluxo', 'mock=' + m + ': o clique esquerdo não pediu o fluxo');
				await semDados.context().close();
			}

			// a conferência do projeto ainda não respondeu (ou falhou): o direito pede o Alterar do mesmo jeito
			const semConferir = await open(browser, 'bar.html?mock=created', {
				fn: () => {
					const wrap = () => {
						if (!window.PAD_MOCK_HOST) return setTimeout(wrap, 5);
						const call = window.PAD_MOCK_HOST.call;

						window.PAD_MOCK_HOST.call = function (method) {
							if (method === 'projectStatus') return Promise.reject(new Error('o After não respondeu'));

							return call.apply(this, arguments);
						};
					};

					wrap();
				},
				arg: null
			});

			await clique(semConferir, 'contextmenu');
			assert.strictEqual(await modo(semConferir), 'alterar', 'sem a conferência, o clique direito não pediu o Alterar');
			await semConferir.context().close();
		});

		await check('B3: o Alterar abre sempre o editor do projeto aberto, até o nunca salvo (e o Salvar leva à pasta)', async () => {
			const pedir = async (p, m) => {
				await p.evaluate((mm) => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: mm } }), m);
				await p.waitForTimeout(1600);
			};
			const comPedido = (m) => ({
				fn: (mm) => localStorage.setItem('pad.mock.pedido.projetista', JSON.stringify({ stamp: Date.now(), dados: { modo: mm } })),
				arg: m
			});

			// nunca salvo, sem os dados: a janela abre no editor vazio, com o aviso, e fica nele (antes, o projeto novo)
			const nunca = await open(browser, 'projetista.html?mock', comPedido('alterar'));

			assert.strictEqual(await tela2(nunca), 'editor', 'nunca salvo: o Alterar não abriu o editor');
			assert.ok(/ainda não foi salvo/.test(await nunca.$eval('#ed-hint', (e) => (e.hidden ? '' : e.textContent))), 'nunca salvo: sem o aviso');
			assert.strictEqual(await nunca.$eval('#ed-atracao', (e) => e.value), '', 'nunca salvo: a atração não veio vazia');
			await nunca.waitForTimeout(2000); // o refresh (a cada 1,5 s) não volta ao projeto novo
			assert.strictEqual(await tela2(nunca), 'editor', 'nunca salvo: o editor voltou sozinho ao projeto novo');

			// o esquerdo vai ao projeto novo, com o voltar ao projeto, que volta ao editor
			await pedir(nunca, 'fluxo');
			assert.strictEqual(await tela2(nunca), 'claquete', 'nunca salvo: o fluxo não abriu o projeto novo');
			assert.strictEqual(await hidden(nunca, 'claq-back'), false, 'nunca salvo: sem o voltar ao editor');
			await nunca.click('#claq-back');
			await nunca.waitForTimeout(800);
			assert.strictEqual(await tela2(nunca), 'editor', 'nunca salvo: o voltar não voltou ao editor');

			// escolhida a atração, o Salvar grava na pasta dela
			await nunca.type('#ed-atracao', 'domingao com huck', { delay: 15 });
			await nunca.waitForTimeout(1400);
			await nunca.press('#ed-atracao', 'Tab');
			await nunca.waitForTimeout(1500);
			await nunca.evaluate(() => {
				window.PAD_MOCK_SAVE = null;
			});
			await nunca.click('#ed-save');
			await nunca.waitForTimeout(1500);

			const saved = await nunca.evaluate(() => window.PAD_MOCK_SAVE);

			assert.ok(saved, 'nunca salvo: o Salvar não salvou');
			assert.ok(/DOMING/i.test(saved.atracao) && /DOMING/i.test(saved.root), 'nunca salvo: não foi para a pasta da atração: ' + saved.root);
			await nunca.context().close();

			// a janela já aberta no projeto novo (o clique esquerdo de antes): o direito leva ao editor, salvo ou não
			for (const m of ['', 'saved', 'created', 'outside']) {
				const page = await open(browser, 'projetista.html?mock' + (m ? '?mock=' + m : ''), comPedido('fluxo'));

				assert.strictEqual(await tela2(page), 'claquete', 'mock=' + m + ': o fluxo ao abrir não abriu o projeto novo');
				await pedir(page, 'alterar');
				assert.strictEqual(await tela2(page), 'editor', 'mock=' + m + ': o Alterar com a janela aberta não levou ao editor');
				await page.waitForTimeout(1600);
				assert.strictEqual(await tela2(page), 'editor', 'mock=' + m + ': o editor não ficou');
				await page.context().close();
			}

			// nos dados do projeto: o direito volta ao editor
			const dados = await open(browser, 'projetista.html?mock=created');

			await dados.click('#ed-info');
			await dados.waitForTimeout(400);
			assert.strictEqual(await tela2(dados), 'dados', 'o (i) não abriu os dados do projeto');
			await pedir(dados, 'alterar');
			assert.strictEqual(await tela2(dados), 'editor', 'nos dados, o Alterar não voltou ao editor');
			await dados.context().close();
		});

		await check('B2: O PROJETISTA abre no modo pedido pela barra, mesmo com o projeto já criado', async () => {
			const tela = (p) => p.evaluate(() => ['claquete', 'editor', 'dados'].find((n) => !document.getElementById('sc-' + n).hidden));
			const pedir = async (p, m) => {
				await p.evaluate((mm) => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: mm } }), m);
				await p.waitForTimeout(1600);
			};
			const page = await open(browser, 'projetista.html?mock=created', {
				fn: () => localStorage.setItem('pad.mock.pedido.projetista', JSON.stringify({ stamp: Date.now(), dados: { modo: 'fluxo' } })),
				arg: null
			});

			assert.strictEqual(await tela(page), 'claquete', 'o pedido do fluxo ao abrir não abriu o projeto novo');
			assert.ok(!(await page.$eval('#claq-back', (e) => e.hidden)), 'sem o voltar ao projeto aberto');
			await pedir(page, 'alterar');
			assert.strictEqual(await tela(page), 'editor', 'o pedido do Alterar não voltou ao editor');
			await pedir(page, 'fluxo');
			assert.strictEqual(await tela(page), 'claquete', 'o pedido do fluxo com a janela aberta não abriu o projeto novo');
			// no meio do fluxo, outro clique esquerdo não apaga o digitado
			await page.type('#claq', 'domingao', { delay: 15 });
			await pedir(page, 'fluxo');
			assert.strictEqual(await page.$eval('#claq', (e) => e.value), 'domingao', 'o pedido apagou o digitado');
			await page.context().close();

			// o pedido velho (de antes de abrir a janela) não vale
			const velho = await open(browser, 'projetista.html?mock=created', {
				fn: () => localStorage.setItem('pad.mock.pedido.projetista', JSON.stringify({ stamp: Date.now() - 60000, dados: { modo: 'fluxo' } })),
				arg: null
			});

			assert.strictEqual(await tela(velho), 'editor', 'o pedido velho abriu o fluxo');
			await velho.context().close();
		});

		await check('RC: os projetos recentes abrem no clique do campo vazio (e sozinhos ao abrir, RC9); somem ao digitar e no Esc', async () => {
			const linhas = (p) => p.$$eval('#sc-claquete .recente-row', (rs) => rs.filter((r) => r.offsetParent !== null).length);
			const page = await open(browser, 'projetista.html?mock');

			await page.press('#claq', 'Escape'); // a lista que abriu sozinha ao abrir a janela (RC9)
			await page.waitForTimeout(300);
			assert.strictEqual(await linhas(page), 0, 'o Esc não fechou a lista');
			await page.click('#claq');
			await page.waitForTimeout(600);
			assert.ok((await linhas(page)) > 0, 'o clique não abriu os recentes');
			await page.type('#claq', 'zx', { delay: 15 }); // sem batida com nenhum recente (o que bate fica, RC3)
			await page.waitForTimeout(400);
			assert.strictEqual(await linhas(page), 0, 'a lista não sumiu ao digitar');
			await page.fill('#claq', '');
			await page.click('#claq');
			await page.waitForTimeout(600);
			assert.ok((await linhas(page)) > 0, 'o clique de novo não abriu os recentes');
			await page.press('#claq', 'Escape');
			await page.waitForTimeout(400);
			assert.strictEqual(await linhas(page), 0, 'o Esc não fechou a lista');
			await page.context().close();
		});

		await check('RC9: a leitura dos recentes termina com o foco no campo vazio: a lista abre sozinha (não depois do Esc nem do digitado; de novo ao voltar à frente)', async () => {
			const linhas = (p) => p.$$eval('#sc-claquete .recente-row', (rs) => rs.filter((r) => r.offsetParent !== null).length);
			const lenta = { fn: () => {
				window.PAD_MOCK_RECENTES_ESPERA = 2500;
			}, arg: null };

			// a resposta demora: o foco já está no campo e a lista fechada; quando a leitura termina, ela abre
			let page = await open(browser, 'projetista.html?mock', lenta);

			assert.strictEqual(await page.evaluate(() => document.activeElement && document.activeElement.id), 'claq', 'o foco não está no campo');
			assert.strictEqual(await linhas(page), 0, 'a lista abriu antes da leitura terminar');
			await page.waitForTimeout(1800);
			assert.ok((await linhas(page)) > 0, 'a leitura terminou e a lista não abriu');
			// fechada no Esc, a volta da janela à frente (o foco no campo) abre de novo
			await page.press('#claq', 'Escape');
			await page.waitForTimeout(300);
			assert.strictEqual(await linhas(page), 0, 'o Esc não fechou a lista');
			await page.evaluate(() => document.activeElement.blur());
			await page.evaluate(() => window.dispatchEvent(new Event('focus')));
			await page.waitForTimeout(600);
			assert.ok((await linhas(page)) > 0, 'a janela voltou à frente e a lista não abriu');
			await page.context().close();

			// o Esc durante a leitura: a lista não abre sozinha depois
			page = await open(browser, 'projetista.html?mock', lenta);
			await page.press('#claq', 'Escape');
			await page.waitForTimeout(1800);
			assert.strictEqual(await linhas(page), 0, 'a lista abriu depois do Esc');
			await page.context().close();

			// o digitado durante a leitura: a busca fica, sem a lista dos recentes por cima
			page = await open(browser, 'projetista.html?mock', lenta);
			await page.type('#claq', 'zx', { delay: 15 });
			await page.waitForTimeout(1800);
			assert.strictEqual(await linhas(page), 0, 'a lista dos recentes abriu com o campo digitado');
			await page.fill('#claq', '');
			await page.waitForTimeout(400);
			assert.strictEqual(await linhas(page), 0, 'o campo apagado abriu a lista sozinho (só o clique abre)');
			await page.context().close();

			// o foco fora do campo quando a leitura termina: nada abre
			page = await open(browser, 'projetista.html?mock', lenta);
			await page.evaluate(() => document.activeElement.blur());
			await page.waitForTimeout(1800);
			assert.strictEqual(await linhas(page), 0, 'a lista abriu com o foco fora do campo');
			await page.context().close();
		});

		await check('RF: ao abrir, o foco já está no campo da busca (a lista abre quando os recentes chegam, RC9); no editor, no da atração; o pedido da gaveta devolve o foco', async () => {
			const foco = (p) => p.evaluate(() => document.activeElement && document.activeElement.id);
			const linhas = (p) => p.$$eval('#sc-claquete .recente-row', (rs) => rs.filter((r) => r.offsetParent !== null).length);
			const page = await open(browser, 'projetista.html?mock');

			assert.strictEqual(await foco(page), 'claq', 'sem projeto: o foco não está no campo da busca');
			assert.ok((await linhas(page)) > 0, 'os recentes chegaram e a lista não abriu');
			// a janela volta à frente com o foco perdido: o campo o recebe de novo
			await page.evaluate(() => document.activeElement.blur());
			await page.evaluate(() => window.dispatchEvent(new Event('focus')));
			await page.waitForTimeout(300);
			assert.strictEqual(await foco(page), 'claq', 'a janela voltou à frente e o foco não voltou ao campo');
			await page.context().close();

			// o editor (projeto aberto): o foco no campo da atração, com o cursor no fim, sem abrir a lista (guia de UI: toda
			// janela abre com o foco no primeiro campo)
			for (const mock of ['created', 'saved', 'outside', 'converted']) {
				const p = await open(browser, 'projetista.html?mock=' + mock);

				await p.waitForTimeout(700);
				assert.strictEqual(await tela2(p), 'editor', mock);
				assert.strictEqual(await foco(p), 'ed-atracao', mock + ': o editor abriu sem o foco no campo');
				assert.strictEqual(await p.$eval('#ed-atracao', (e) => e.selectionStart === e.value.length), true, mock + ': o cursor não está no fim');
				assert.strictEqual(await hidden(p, 'ed-atr-list'), true, mock + ': a lista abriu sozinha');
				await p.context().close();
			}

			// quem já está num campo do editor quando ele abre fica nele
			const jaNoCampo = await open(browser, 'projetista.html?mock=created', { fn: () => {
				document.addEventListener('DOMContentLoaded', () => new MutationObserver((_, o) => {
					if (document.getElementById('sc-editor').hidden) return;
					o.disconnect();
					document.getElementById('ed-what').focus();
				}).observe(document.getElementById('sc-editor'), { attributes: true }));
			} });

			assert.strictEqual(await foco(jaNoCampo), 'ed-what', 'a abertura tirou o foco do campo em que a pessoa já estava');
			// a troca de projeto que vem do relógio não põe o foco no editor (ED3: nem salva)
			await jaNoCampo.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: 'fluxo' } }));
			await jaNoCampo.waitForTimeout(2500);
			assert.strictEqual(await tela2(jaNoCampo), 'claquete');
			await jaNoCampo.evaluate(() => {
				window.PAD_MOCK_CUR = { oQueE: 'VT', designer: 'A', output: '', editores: [], atracao: 'TELA QUENTE', root: '/V/TQ', file: '/V/TQ/01 PROJETOS/TELA QUENTE VT.aep' };
			});
			await jaNoCampo.waitForTimeout(2500);
			assert.strictEqual(await tela2(jaNoCampo), 'editor');
			assert.ok(!/^ed-/.test(await foco(jaNoCampo)), 'a troca de projeto pôs o foco no editor');
			await jaNoCampo.context().close();

			const ed = await open(browser, 'projetista.html?mock=created');

			// quem já foi para outro campo fica nele: a atualização de fundo e a janela que volta à frente não mexem no foco
			await ed.click('#ed-what');
			await ed.evaluate(() => window.dispatchEvent(new Event('focus')));
			await ed.waitForTimeout(2000);
			assert.strictEqual(await foco(ed), 'ed-what', 'o editor roubou o foco de outro campo');

			// o botão da gaveta (modo fluxo) abre o projeto novo e o foco vai ao campo
			await ed.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: 'fluxo' } }));
			await ed.waitForTimeout(2500);
			assert.strictEqual(await tela2(ed), 'claquete');
			assert.strictEqual(await foco(ed), 'claq', 'o pedido da gaveta não deu foco ao campo');
			await ed.context().close();
		});

		// ---- o Enter com uma atração parecida na lista ----

		const foco2 = (p) => p.evaluate(() => (document.activeElement ? document.activeElement.id : ''));

		// a lista e o aviso, como a pessoa vê
		const lista = (p) => p.evaluate(() => {
			const visivel = (e) => !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden';
			const texto = (e) => (visivel(e) ? e.innerText.trim() : '');
			const m = [...document.querySelectorAll('#atr-list .is-hover')].filter(visivel);

			return {
				campo: document.getElementById('claq').value,
				marcadas: m.map((e) => (e.querySelector('.combo-title') || e).textContent.trim()),
				card: m.some((e) => e.matches('.card-row')),
				chip: m.some((e) => e.matches('.tipo-chip')),
				nota: m.map((e) => texto(e.querySelector('.combo-meta'))).join('').replace(/\s+/g, ' '),
				aviso: texto(document.querySelector('#atr-list .tipo-aviso')),
				parecida: texto(document.getElementById('parecida')).replace(/\s+/g, ' ')
			};
		});
		// a tecla como o teclado de composição manda (o acento) e a presa
		const tecla = (p, id, o) => p.evaluate((a) => {
			document.getElementById(a.id).dispatchEvent(new KeyboardEvent('keydown', Object.assign({ key: 'Enter', bubbles: true, cancelable: true }, a.o)));
		}, { id: id, o: o });
		const digita = async (p, texto) => {
			await p.click('#claq');
			await p.fill('#claq', '');
			await p.type('#claq', texto, { delay: 15 });
		};
		const enter = async (p, espera) => {
			await p.press('#claq', 'Enter');
			await p.waitForTimeout(espera == null ? 500 : espera);
		};
		// a busca com a demora, as atrações e a falha que o teste manda (window.BUSCA: { ms, muda(matches), erro, nunca }; as
		// pastas com a demora pastasMs, o criar com a criarMs; presa: a busca espera window.SOLTA_BUSCA()), as chamadas que gravam (window.GRAVOU) e os filmes recentes
		// presos até window.SOLTA_FILMES() (quando chegam, a janela busca de novo: a lista muda sozinha)
		const buscaDeTeste = {
			fn: () => {
				let host;
				let atr;

				window.BUSCA = { ms: 0, muda: null, erro: false, nunca: false, pastasMs: 0, criarMs: 0, presa: false };
				window.GRAVOU = [];
				Object.defineProperty(window, 'PAD_MOCK_HOST', { configurable: true, get: () => host, set: (v) => {
					const call = v.call;

					v.call = async function (method, args) {
						const B = Object.assign({}, window.BUSCA);

						if (/^project(Save|Create)$/.test(method)) window.GRAVOU.push(method);
						if (method === 'projectCreate' && B.criarMs) await new Promise((ok) => setTimeout(ok, B.criarMs));
						if (method === 'projectFolders' && B.pastasMs) await new Promise((ok) => setTimeout(ok, B.pastasMs));
						if (method === 'projectLookup' && B.nunca) return new Promise(() => {});

						const r = await call.apply(this, arguments);

						if (method !== 'projectLookup') return r;
						if (B.ms) await new Promise((ok) => setTimeout(ok, B.ms));
						if (B.presa) await new Promise((ok) => { window.SOLTA_BUSCA = ok; });
						if (B.erro) throw new Error('#PAD_058 - não foi possível carregar o índice das atrações. verifique a conexão e o workflow.');

						return window.BUSCA.muda ? Object.assign({}, r, { matches: window.BUSCA.muda(r.matches) }) : r;
					};
					host = v;
				} });
				Object.defineProperty(window, 'PAD_ATTRACTIONS', { configurable: true, get: () => atr, set: (v) => {
					const ler = v.recentFilms;

					v.recentFilms = () => new Promise((ok) => {
						window.SOLTA_FILMES = () => ler().then(ok);
					});
					atr = v;
				} });
			}
		};

		await check('EN1: com uma atração parecida, o primeiro Enter marca a primeira linha de ATRAÇÕES e o segundo entra nela', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await digita(page, 'domingao');
			await page.waitForTimeout(1300);

			let t = await lista(page);

			assert.deepStrictEqual([t.marcadas, t.aviso], [[], ''], 'antes do Enter, a lista é a de sempre');
			await enter(page);
			t = await lista(page);
			assert.deepStrictEqual(t.marcadas, ['DOMINGÃO COM HUCK']);
			assert.strictEqual(t.card, false, 'marcou o card de outra pessoa');
			assert.strictEqual(t.nota, 'já existe · Enter entra nela');
			assert.strictEqual(t.aviso, 'já existe DOMINGÃO COM HUCK. é outra atração? escolha o tipo e DOMINGAO nasce ao lado dela.');
			assert.strictEqual(t.campo, 'domingao', 'o texto digitado sumiu');
			await enter(page, 1500);
			t = await lista(page);
			assert.strictEqual(t.campo, 'DOMINGÃO COM HUCK/');
			assert.strictEqual(t.parecida, '');
			await page.context().close();
		});

		await check('EN2: a seta até o tipo (ou o clique) cria a nova ao lado; o aviso fica, e a volta é um clique', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);
			await page.press('#claq', 'ArrowDown');

			let t = await lista(page);

			assert.ok(t.chip, 'a seta não chegou ao tipo: ' + t.marcadas);
			assert.ok(t.aviso, 'o aviso sumiu com a seta');
			assert.strictEqual((await page.locator('#atr-list .is-parecida .combo-meta').innerText()).replace(/\s+/g, ' '), 'já existe', 'a linha sem a marca ainda promete o Enter');
			await enter(page, 1800);
			t = await lista(page);
			assert.strictEqual(t.campo, 'DOMINGAO');
			assert.strictEqual(t.parecida, 'DOMINGAO é uma atração nova já existe DOMINGÃO COM HUCK usar a que existe');
			// o o que é digitado e o ano trocado não tiram o aviso
			await page.fill('#arq-what', 'chamada');
			await page.locator('#claq-rules button').first().click();
			await page.waitForTimeout(1000);
			assert.ok((await lista(page)).parecida, 'o aviso sumiu antes de criar');
			await page.click('#parecida button');
			await page.waitForTimeout(1500);
			t = await lista(page);
			assert.strictEqual(t.campo, 'DOMINGÃO COM HUCK'); // recolhido: a pasta do ano que vem ainda não tem nada dentro
			assert.ok((await page.$eval('#claq-path', (e) => e.title)).indexOf('DOMINGAO COM HUCK/' + (new Date().getFullYear() + 1)) > 0, 'a volta perdeu o ano trocado');
			assert.strictEqual(t.parecida, '');
			assert.strictEqual(await page.inputValue('#arq-what'), 'chamada', 'o o que é se perdeu na volta');

			// o clique direto no tipo, sem Enter, também avisa
			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await page.locator('#atr-list .tipo-chip').first().click();
			await page.waitForTimeout(1500);
			assert.ok((await lista(page)).parecida, 'o clique no tipo não avisou');
			// outro nome no campo: o aviso era da outra
			await digita(page, 'festa da lua');
			await page.waitForTimeout(1300);
			await page.locator('#atr-list .tipo-chip').first().click();
			await page.waitForTimeout(1500);
			assert.deepStrictEqual([(await lista(page)).campo, (await lista(page)).parecida], ['FESTA DA LUA', '']);
			await page.context().close();
		});

		await check('EN3: sem parecida, com o nome igual, com o tipo no começo e só com o card de outra pessoa, o Enter é o de antes', async () => {
			const page = await open(browser, 'projetista.html?mock');

			for (const texto of ['festa da lua', 'summer']) {
				await digita(page, texto);
				await page.waitForTimeout(1300);
				await enter(page);

				const t = await lista(page);

				assert.deepStrictEqual([t.marcadas, t.chip, t.aviso], [['PROGRAMAS'], true, ''], texto);
			}
			await enter(page, 1500); // o segundo cria no tipo em realce, sem aviso
			assert.deepStrictEqual([(await lista(page)).campo, (await lista(page)).parecida], ['SUMMER', '']);

			await digita(page, 'domingao com huck');
			await page.waitForTimeout(1300);
			await enter(page, 1500);
			assert.strictEqual((await lista(page)).campo, 'DOMINGÃO COM HUCK/', 'o nome igual não entrou');

			await digita(page, 'programas domingao');
			await page.waitForTimeout(1300);
			await enter(page, 1500);
			assert.strictEqual((await lista(page)).campo, 'PROGRAMAS DOMINGAO', 'o tipo no começo não foi direto');
			await page.context().close();
		});

		await check('EN4: rede lenta: o Enter espera a lista e só marca, por mais que se repita; o que a marca traz entra só depois de vista', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await page.evaluate(() => {
				window.BUSCA.ms = 3800; // mais que os 3 s de antes
			});
			await digita(page, 'domingao');
			await enter(page, 700);
			await enter(page, 700);
			await enter(page, 100);
			assert.deepStrictEqual((await lista(page)).marcadas, [], 'decidiu sem a lista');
			// no instante em que a marca aparece, um Enter dado sem ver
			await page.evaluate(() => new Promise((ok) => {
				const olha = () => {
					if (!document.querySelector('#atr-list .is-hover')) return setTimeout(olha, 5);
					document.getElementById('claq').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
					ok();
				};

				olha();
			}));
			await page.waitForTimeout(500);

			let t = await lista(page);

			assert.deepStrictEqual([t.campo, t.marcadas], ['domingao', ['DOMINGÃO COM HUCK']]);
			await page.evaluate(() => {
				window.BUSCA.ms = 0;
			});
			await enter(page, 1500);
			assert.strictEqual((await lista(page)).campo, 'DOMINGÃO COM HUCK/');

			// sem parecida, o mesmo com o tipo em realce: um Enter dado sem ver não cria nele
			await page.evaluate(() => {
				window.BUSCA.ms = 1500;
			});
			await digita(page, 'festa da lua');
			await enter(page, 0);
			await page.waitForFunction(() => document.querySelector('#atr-list .tipo-chip.is-hover'), null, { polling: 5 });
			await tecla(page, 'claq', {});
			await page.waitForTimeout(500);
			t = await lista(page);
			assert.deepStrictEqual([t.campo, t.chip], ['festa da lua', true]);

			// o texto que continua depois do Enter: o Enter era do texto de antes
			await page.evaluate(() => {
				window.BUSCA.ms = 1200;
			});
			await digita(page, 'domin');
			await enter(page, 100);
			await page.type('#claq', 'gao', { delay: 15 });
			await page.waitForTimeout(2600);
			t = await lista(page);
			assert.deepStrictEqual([t.campo, t.marcadas], ['domingao', []]);
			await page.context().close();
		});

		await check('EN5: a lista que muda entre os dois Enter: a marca segue a mesma atração ou some; o segundo nunca entra em outra', async () => {
			const NOVA = { name: 'DOMINGAO DA GENTE', path: '/Volumes/VFX/PROGRAMAS/DOMINGAO DA GENTE', out: '', display: '/Volumes/VFX/PROGRAMAS/DOMINGAO DA GENTE', film: false, isFilm: false, tipo: '', score: 9, trello: null, patterns: [] };
			const cena = async (some) => {
				const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

				await digita(page, 'domingao');
				await page.waitForTimeout(1300);
				await enter(page);
				assert.deepStrictEqual((await lista(page)).marcadas, ['DOMINGÃO COM HUCK']);
				await page.evaluate((a) => {
					window.BUSCA.muda = (ms) => [a.nova].concat(a.some ? [] : ms);
					window.SOLTA_FILMES();
				}, { nova: NOVA, some: some });
				await page.waitForTimeout(1800);
				assert.ok(await page.locator('#atr-list .combo-item', { hasText: 'DOMINGAO DA GENTE' }).count(), 'a lista não mudou');

				return page;
			};
			// uma nova por cima: a marca continua na mesma
			let page = await cena(false);

			assert.deepStrictEqual((await lista(page)).marcadas, ['DOMINGÃO COM HUCK']);
			await enter(page, 1500);
			assert.strictEqual((await lista(page)).campo, 'DOMINGÃO COM HUCK/');
			await page.context().close();

			// a marcada saiu: nada marcado, e o Enter só marca a que está lá agora
			page = await cena(true);

			let t = await lista(page);

			assert.deepStrictEqual([t.marcadas, t.aviso], [[], '']);
			await enter(page);
			t = await lista(page);
			assert.deepStrictEqual([t.campo, t.marcadas], ['domingao', ['DOMINGAO DA GENTE']]);
			await page.context().close();
		});

		await check('EN6: a tecla presa não é o segundo Enter; digitar tira a marca na hora', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await page.evaluate(() => {
				for (let i = 0; i < 6; i++) document.getElementById('claq').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: i > 0, bubbles: true, cancelable: true }));
			});
			await page.waitForTimeout(500);
			assert.deepStrictEqual([(await lista(page)).campo, (await lista(page)).marcadas], ['domingao', ['DOMINGÃO COM HUCK']]);
			// a lista ainda é a de antes, mas o texto já é outro: o Enter não entra na que estava marcada
			await page.type('#claq', 'x');
			assert.deepStrictEqual((await lista(page)).marcadas, []);
			await enter(page, 1300);

			const t = await lista(page);

			assert.deepStrictEqual([t.campo, t.chip], ['domingaox', true]);
			await page.context().close();
		});

		await check('EN7: a lista redesenhada com o mesmo texto não perde a marca das setas', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);
			await page.press('#claq', 'ArrowDown');
			await page.press('#claq', 'ArrowDown');

			const antes = (await lista(page)).marcadas;

			await page.evaluate(() => window.SOLTA_FILMES());
			await page.waitForTimeout(1500);
			assert.deepStrictEqual((await lista(page)).marcadas, antes);
			await page.context().close();
		});

		await check('EN8: na janela mínima (380 × 580), a marcada fica inteira à vista, acima do rodapé', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.setViewportSize({ width: 380, height: 580 });
			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);

			const r = await page.evaluate(() => {
				const m = document.querySelector('#atr-list .is-hover').getBoundingClientRect();

				return { topo: m.top, base: m.bottom, rodape: document.querySelector('#sc-claquete .wz-foot').getBoundingClientRect().top };
			});

			assert.ok(r.topo >= 0 && r.base <= r.rodape, JSON.stringify(r));
			await page.context().close();
		});

		await check('EN9: com o mouse num tipo, o caminho dele aparece no lugar do aviso, sem a lista pular; saindo, o aviso volta', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);

			const altura = () => page.$eval('#atr-list', (e) => e.offsetHeight);
			const antes = await altura();

			await page.locator('#atr-list .tipo-chip').first().hover();
			await page.waitForTimeout(300);
			assert.strictEqual((await lista(page)).aviso, '');
			assert.ok(/PROGRAMAS.*DOMINGAO/.test(await page.locator('#atr-list .tipo-path').innerText()));
			assert.strictEqual(await altura(), antes, 'a lista pulou');
			await page.locator('#atr-list .combo-item').first().hover();
			await page.waitForTimeout(300);
			assert.ok((await lista(page)).aviso);
			await page.context().close();
		});

		const rodape = (p) => p.locator('#proj-status').innerText();
		const busca = (p, o) => p.evaluate((x) => {
			Object.assign(window.BUSCA, x);
		}, o);
		const soAtracoes = (p, nomes) => p.evaluate((l) => {
			window.BUSCA.muda = () => l.map((x, i) => ({ name: x[0], path: x[1], display: x[1], out: '', tipo: x[2] || '', noBase: !!x[3], score: 9 - i, patterns: [] }));
		}, nomes);

		await check('EN10: a parecida que chega depois de o Enter abrir os tipos: a marca passa para ela, e o Enter seguinte entra', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await soAtracoes(page, []);
			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);
			assert.ok((await lista(page)).chip, 'sem atrações, o Enter abre os tipos');
			await page.evaluate(() => {
				window.BUSCA.muda = null;
				window.SOLTA_FILMES();
			});
			// um Enter no instante em que ela chega ainda não vale
			await page.waitForFunction(() => document.querySelector('#atr-list .is-parecida.is-hover'));
			await tecla(page, 'claq', {});
			await page.waitForTimeout(500);

			const t = await lista(page);

			assert.deepStrictEqual([t.campo, t.marcadas, !!t.aviso], ['domingao', ['DOMINGÃO COM HUCK'], true]);
			await enter(page, 1500);
			assert.strictEqual((await lista(page)).campo, 'DOMINGÃO COM HUCK/');
			await page.context().close();

			// o tipo escolhido pela seta é da pessoa: a lista nova não tira a marca dele
			const p2 = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await soAtracoes(p2, []);
			await digita(p2, 'domingao');
			await p2.waitForTimeout(1300);
			await enter(p2);
			await p2.press('#claq', 'ArrowDown');
			assert.deepStrictEqual((await lista(p2)).marcadas, ['FILME']);
			await p2.evaluate(() => {
				window.BUSCA.muda = null;
				window.SOLTA_FILMES();
			});
			await p2.waitForTimeout(1500);
			assert.deepStrictEqual((await lista(p2)).marcadas, ['FILME']);
			await p2.context().close();
		});

		await check('EN11: com a atração já escolhida, o Enter recolhe na hora, sem esperar as pastas; o o que é não cai no caminho', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await busca(page, { pastasMs: 1500 });
			await digita(page, 'domingao com huck');
			await page.waitForTimeout(1300);
			await enter(page, 400);
			await enter(page, 100);
			await page.keyboard.type('chamada', { delay: 60 });
			await page.waitForTimeout(3500);
			assert.deepStrictEqual([(await lista(page)).campo, await page.inputValue('#arq-what'), await foco2(page)], ['DOMINGÃO COM HUCK/', 'chamada', 'arq-what']);
			assert.strictEqual(await page.isDisabled('#criar-go'), false, 'as pastas chegaram e o destino não apareceu');
			await page.context().close();
		});

		await check('EN12: a tecla presa e o Enter que fecha a composição do acento não contam, em nenhum campo', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(page, 'domingao com huck');
			await page.waitForTimeout(1300);
			for (const o of [{ isComposing: true }, { keyCode: 229 }]) {
				await tecla(page, 'claq', o);
				await page.waitForTimeout(400);
				assert.strictEqual((await lista(page)).campo, 'domingao com huck', JSON.stringify(o));
			}
			// preso: entra na atração e fica nela
			await tecla(page, 'claq', {});
			for (let i = 0; i < 10; i++) {
				await tecla(page, await foco2(page), { repeat: true });
				await page.waitForTimeout(100);
			}
			assert.deepStrictEqual([(await lista(page)).campo, await foco2(page), await page.evaluate(() => window.GRAVOU)], ['DOMINGÃO COM HUCK/', 'claq', []]);

			// com a parecida marcada
			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);
			await tecla(page, 'claq', { isComposing: true, keyCode: 229 });
			await page.waitForTimeout(500);
			assert.deepStrictEqual([(await lista(page)).campo, (await lista(page)).marcadas], ['domingao', ['DOMINGÃO COM HUCK']]);
			await page.context().close();
		});

		await check('EN13: a busca que falha: o Enter não abre os tipos nem cria, o erro aparece, e o Enter de novo procura de novo', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await busca(page, { erro: true });
			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			assert.ok(/não foi possível carregar o índice/.test(await rodape(page)), await rodape(page));
			await enter(page, 900);
			await enter(page, 900);

			let t = await lista(page);

			assert.deepStrictEqual([t.campo, t.marcadas], ['domingao', []]);
			assert.ok(/não foi possível carregar o índice/.test(await rodape(page)), 'o erro sumiu');
			await busca(page, { erro: false });
			await enter(page, 1000);
			t = await lista(page);
			assert.deepStrictEqual([t.marcadas, await rodape(page)], [['DOMINGÃO COM HUCK'], '']);
			await page.context().close();
		});

		await check('EN20: a busca falha com a atração já escolhida: o Enter segue para o o que é, também com pastas digitadas', async () => {
			const procurando = (p) => p.locator('#atr-list .combo-group', { hasText: 'procurando' }).filter({ visible: true }).count();
			const segue = async (p, campo) => {
				assert.strictEqual(await procurando(p), 0, 'o "procurando" ficou na tela');
				await enter(p, 700);
				await p.keyboard.type('vt');
				assert.deepStrictEqual([(await lista(p)).campo.toUpperCase().replace(/\/$/, ''), await foco2(p), await p.inputValue('#arq-what')], [campo, 'arq-what', 'vt']);
				await p.waitForTimeout(700);
				assert.strictEqual(await p.isDisabled('#criar-go'), false, campo + ': sem destino');
				await p.fill('#arq-what', '');
			};
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			// a que já existe, e a rede cai depois
			await digita(page, 'domingao com huck');
			await page.waitForTimeout(1300);
			await busca(page, { erro: true });
			await enter(page, 1200);
			await segue(page, 'DOMINGÃO COM HUCK');
			// a pasta pela metade
			await page.click('#claq');
			await page.press('#claq', 'End');
			await page.keyboard.type('danca', { delay: 15 });
			await page.waitForTimeout(1000);
			await segue(page, 'DOMINGÃO COM HUCK/DANÇA DOS FAMOSOS');

			// a nova no tipo, sem rede desde o começo
			await digita(page, 'festa da lua');
			await page.waitForTimeout(1000);
			await page.locator('#atr-list .tipo-chip').first().click();
			await page.waitForTimeout(1200);
			assert.strictEqual(await procurando(page), 0, 'o "procurando" ficou na tela');
			await enter(page, 700);
			await page.keyboard.type('vt');
			await page.waitForTimeout(700);
			assert.deepStrictEqual([(await lista(page)).campo, await foco2(page), await page.inputValue('#arq-what')], ['FESTA DA LUA/', 'arq-what', 'vt']);
			assert.strictEqual(await page.isDisabled('#criar-go'), true, 'criaria a nova sem saber se ela já existe');
			assert.ok(/não foi possível carregar o índice/.test(await rodape(page)), 'o erro sumiu');
			// a rede volta: o Enter no campo procura de novo e o destino aparece
			await busca(page, { erro: false });
			await page.click('#claq');
			await enter(page, 1300);
			assert.deepStrictEqual([await foco2(page), await page.isDisabled('#criar-go')], ['arq-what', false]);
			await page.context().close();

			// a busca que não responde: as pastas digitadas não esperam os 15 s
			const p2 = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(p2, 'domingao com huck');
			await p2.waitForTimeout(1300);
			await enter(p2, 1200);
			await busca(p2, { nunca: true });
			await p2.keyboard.type('danca', { delay: 15 });
			await enter(p2, 8000);
			assert.deepStrictEqual([(await lista(p2)).campo, await foco2(p2)], ['DOMINGÃO COM HUCK/DANÇA DOS FAMOSOS', 'arq-what']);
			await p2.context().close();

			// as pastas é que não respondem: ao desistir, o Enter fica com o digitado, nunca com a pasta da leitura de antes
			const p3 = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(p3, 'domingao com huck');
			await p3.waitForTimeout(1300);
			await enter(p3, 1200);
			await busca(p3, { pastasMs: 60000, ms: 60000 });
			await p3.keyboard.type('danca dos famosos/zzz', { delay: 5 });
			await enter(p3, 15800);
			await enter(p3, 500);
			assert.deepStrictEqual([(await lista(p3)).campo, await foco2(p3)], ['DOMINGÃO COM HUCK/danca dos famosos/zzz', 'arq-what']);
			await p3.context().close();
		});

		await check('EN21: a nova escolhida com a busca falhando é conferida quando ela responde: a que já existe não vira outra', async () => {
			const cena = async (texto) => {
				const p = await open(browser, 'projetista.html?mock', buscaDeTeste);

				await busca(p, { erro: true });
				await digita(p, texto);
				await p.waitForTimeout(900);
				await p.locator('#atr-list .tipo-chip').first().click();
				await p.waitForTimeout(900);
				await busca(p, { erro: false, ms: 800 });

				return p;
			};
			const estado = async (p) => [await foco2(p), await p.inputValue('#arq-what'), await p.isDisabled('#criar-go')];
			const gravou = (p) => p.evaluate(() => window.GRAVOU);
			const existe = async (p, campo) => {
				assert.deepStrictEqual(await estado(p), ['arq-what', 'chamada', true]);
				await p.keyboard.press('Enter'); // não cria: abre o campo com a que existe marcada
				await tecla(p, 'claq', {}); // sem ver, não vale
				await p.waitForTimeout(500);

				const t = await lista(p);

				assert.deepStrictEqual([t.marcadas, /já existe · Enter entra nela$/.test(t.nota), await gravou(p)], [['DOMINGÃO COM HUCK'], true, []]);
				await enter(p, 2500);
				assert.strictEqual((await lista(p)).campo.replace(/\/$/, ''), campo);
				assert.deepStrictEqual([await p.inputValue('#arq-what'), await p.isDisabled('#criar-go'), await gravou(p)], ['chamada', false, []]);
				assert.ok(!(await lista(p)).parecida);
			};

			// de nome igual, pelo Enter
			let p = await cena('domingao com huck');

			await enter(p, 200);
			await p.keyboard.type('chamada', { delay: 60 });
			await p.waitForTimeout(1800);
			await existe(p, 'DOMINGÃO COM HUCK');
			await p.context().close();

			// com uma pasta digitada: ela continua
			p = await cena('domingao com huck');
			await busca(p, { erro: true, ms: 0 });
			await p.press('#claq', 'End');
			await p.keyboard.type('teste');
			await p.waitForTimeout(900);
			await busca(p, { erro: false });
			await enter(p, 200);
			await p.keyboard.type('chamada', { delay: 60 });
			await p.waitForTimeout(1800);
			await existe(p, 'DOMINGÃO COM HUCK/teste');
			await p.context().close();

			// recolhida com o Esc
			p = await cena('domingao com huck');
			await p.press('#claq', 'Escape');
			await p.click('#arq-what');
			await p.keyboard.type('chamada');
			await p.waitForTimeout(1800);
			await existe(p, 'DOMINGÃO COM HUCK');
			await p.context().close();

			// só parecida: segue nova, com o cartão
			p = await cena('domingao');
			await enter(p, 200);
			await p.keyboard.type('chamada', { delay: 60 });
			await p.waitForTimeout(1800);
			assert.deepStrictEqual(await estado(p), ['arq-what', 'chamada', false]);
			assert.strictEqual((await lista(p)).parecida, 'DOMINGAO é uma atração nova já existe DOMINGÃO COM HUCK usar a que existe');
			await p.context().close();
		});

		await check('EN22: o Criar com a busca no ar espera por ela e não cria outra igual à que existe; o PAD_090 sai quando a pessoa entra nela', async () => {
			const nova = async (ms, presa) => {
				const p = await open(browser, 'projetista.html?mock', buscaDeTeste);

				await busca(p, { erro: true });
				await digita(p, 'domingao com huck');
				await p.waitForTimeout(900);
				await p.locator('#atr-list .tipo-chip').first().click();
				await p.waitForTimeout(900);
				await busca(p, { erro: false, ms, criarMs: 900, presa });
				// tudo o que passou pelo rodapé
				await p.evaluate(() => {
					const s = document.getElementById('proj-status');

					window.RODAPE = [];
					new MutationObserver(() => window.RODAPE.push(s.textContent)).observe(s, { childList: true, characterData: true, subtree: true });
				});
				await p.press('#claq', 'Escape');
				await p.click('#arq-what');
				await p.keyboard.type('vt');

				return p;
			};

			// o Criar com a busca no ar espera por ela: ela mostra a que já existe, e nada é criado
			for (const ms of [1500, 8000]) {
				const p = await nova(ms);

				await p.waitForTimeout(500);
				await p.press('#arq-what', 'Enter');
				await p.waitForTimeout(ms + 1500);
				assert.deepStrictEqual([await p.evaluate(() => window.GRAVOU), await rodape(p)], [[], 'escolha a atração do projeto · PAD_090'], String(ms));
				await p.context().close();
			}

			// com o Criar já apertado, esperando o plano: nada é criado, com o mesmo aviso
			let p = await nova(0, true);

			await p.waitForTimeout(600);
			await p.evaluate(() => {
				document.querySelector('#claq-rules button').click(); // o ano trocado: o plano é outro
				document.getElementById('criar-go').click();
				window.SOLTA_BUSCA();
			});
			await p.waitForTimeout(900);
			assert.deepStrictEqual([await p.evaluate(() => window.GRAVOU), await rodape(p)], [[], 'escolha a atração do projeto · PAD_090']);
			await busca(p, { presa: false });
			await p.click('#claq');
			await p.waitForTimeout(600);
			await enter(p, 1500);
			assert.strictEqual((await lista(p)).campo.replace(/\/$/, ''), 'DOMINGÃO COM HUCK');
			assert.strictEqual(await rodape(p), '');
			await p.context().close();

			// antes do criar: o aviso aparece, e sai com a que existe escolhida
			p = await nova(300);
			await p.waitForTimeout(1200);
			assert.ok(/PAD_090/.test(await rodape(p)), 'sem o aviso: ' + await rodape(p));
			await p.click('#claq');
			await p.waitForTimeout(600);
			await enter(p, 1500);
			assert.strictEqual((await lista(p)).campo.replace(/\/$/, ''), 'DOMINGÃO COM HUCK');
			assert.strictEqual(await rodape(p), '');
			await p.context().close();
		});

		await check('EN23: a atração nova do card com a busca falhando também é conferida quando ela responde', async () => {
			const p = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await busca(p, { erro: true });
			await p.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recEN23', claq: 'DOMINGÃO COM HUCK VT', atr: '', card: 'cardEN23', filme: '' } }));
			await p.waitForSelector('#card-nova-name', { state: 'visible', timeout: 15000 });
			await p.fill('#card-nova-name', 'Domingão com Huck');
			await p.waitForTimeout(500);
			await p.locator('#card-nova .tipo-chip').first().click();
			await p.waitForTimeout(1200);
			assert.strictEqual((await lista(p)).campo, 'DOMINGAO COM HUCK/', 'o cenário não escolheu a nova');
			await busca(p, { erro: false });
			await p.click('#claq');
			await p.waitForTimeout(300);
			await p.press('#claq', 'Escape');
			await p.waitForTimeout(1200);
			assert.deepStrictEqual([await p.isDisabled('#criar-go'), /PAD_090/.test(await rodape(p))], [true, true], 'a nova de nome igual continuou valendo');
			await p.context().close();
		});

		await check('EN14: a busca que não responde: o Enter mostra que está procurando e, ao desistir, o erro; outra tecla cancela', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);
			const procurando = () => page.locator('#atr-list .combo-group', { hasText: 'procurando' }).count();

			await busca(page, { nunca: true });
			await digita(page, 'domingao');
			await enter(page, 800);
			assert.strictEqual(await procurando(), 1, 'nada diz que o Enter espera');
			await page.press('#claq', 'End');
			await page.waitForTimeout(200);
			assert.strictEqual(await procurando(), 0, 'outra tecla cancela a espera');
			await enter(page, 15800);
			assert.strictEqual(await procurando(), 0);
			assert.ok(/não foi possível carregar o índice/.test(await rodape(page)), await rodape(page));
			assert.deepStrictEqual((await lista(page)).marcadas, []);
			// a rede voltou: o Enter seguinte procura de novo, não fica na busca que não respondeu
			await busca(page, { nunca: false });
			await enter(page, 1500);
			assert.deepStrictEqual((await lista(page)).marcadas, ['DOMINGÃO COM HUCK']);

			// a tecla no meio da espera: a lista que chega não traz a marca
			await busca(page, { nunca: false, ms: 1200 });
			await digita(page, 'domingao');
			await enter(page, 100);
			await page.press('#claq', 'End');
			await page.waitForTimeout(2200);
			assert.deepStrictEqual((await lista(page)).marcadas, [], 'o Enter cancelado marcou');
			// o clique fora também: o campo fica recolhido
			await digita(page, 'domingao');
			await enter(page, 100);
			await page.mouse.click(430, 830);
			await page.waitForTimeout(2200);
			assert.strictEqual(await hidden(page, 'atr-list'), true, 'a lista reabriu depois do clique fora');
			await page.context().close();
		});

		await check('EN15: o Tab na rede lenta espera a lista do texto de agora, nunca completa com a de antes', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await busca(page, { ms: 4200 });
			await page.press('#claq', 'Control+A');
			await page.type('#claq', 'chef', { delay: 15 });
			await page.press('#claq', 'Tab');
			await page.waitForTimeout(3700);
			assert.strictEqual((await lista(page)).campo, 'chef', 'completou com a lista do texto de antes');
			await enter(page, 100); // o Enter no lugar do Tab: vale o Enter
			assert.strictEqual((await lista(page)).campo, 'chef');
			await page.waitForTimeout(1500);
			assert.deepStrictEqual((await lista(page)).marcadas, ['CHEF DE ALTO NÍVEL']);
			await digita(page, 'chef');
			await page.press('#claq', 'Tab');
			await page.waitForTimeout(6500);
			assert.ok(/^CHEF DE ALTO NÍVEL/.test((await lista(page)).campo), (await lista(page)).campo);
			await page.context().close();
		});

		await check('EN16: usar a que existe mantém as pastas digitadas, o ano trocado e o o que é', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);
			const nova = async (texto) => {
				await digita(page, texto);
				await page.waitForTimeout(1300);
				await page.locator('#atr-list .tipo-chip').first().click();
				await page.waitForTimeout(1300);
			};

			await nova('domingao');
			await page.click('#claq');
			await page.press('#claq', 'End');
			await page.keyboard.type('/danca dos famosos', { delay: 15 });
			await page.waitForTimeout(1300);
			await enter(page, 800);
			assert.ok((await lista(page)).parecida);
			await page.click('#parecida-usar');
			await page.waitForTimeout(1500);
			assert.deepStrictEqual([(await lista(page)).campo.toUpperCase(), await foco2(page)], ['DOMINGÃO COM HUCK/DANÇA DOS FAMOSOS', 'arq-what']);
			assert.ok(/DAN.A DOS FAMOSOS\/01 PROJETOS$/i.test(await page.$eval('#claq-path', (e) => e.title)), await page.$eval('#claq-path', (e) => e.title));

			// o tipo fixo com o ano no caminho: a volta leva o ano trocado
			await nova('mood');
			assert.ok(/MOOD MENSAL/.test((await lista(page)).parecida));
			await page.locator('#claq-rules button').first().click();
			await page.waitForTimeout(1000);
			await page.click('#parecida-usar');
			await page.waitForTimeout(1500);
			assert.ok((await page.$eval('#claq-path', (e) => e.title)).includes('/' + (new Date().getFullYear() + 1)), 'a volta perdeu o ano: ' + await page.$eval('#claq-path', (e) => e.title));

			// duas de nome igual: continua a que o aviso mostrava, sem perguntar qual
			await page.evaluate(() => {
				window.BUSCA.muda = (ms) => ms.concat(ms.map((x) => Object.assign({}, x, { path: x.path.replace('PROGRAMAS', 'SHOWS') })));
			});
			await nova('domingao');
			await page.locator('#claq-rules button').last().click();
			await page.waitForTimeout(1000);
			await page.click('#parecida-usar');
			await page.waitForTimeout(1500);
			assert.ok(/PROGRAMAS\/DOMINGAO COM HUCK\//.test(await page.$eval('#claq-path', (e) => e.title)), 'perguntou qual das duas');

			// a do índice sem tipo: o tipo escolhido leva as pastas junto
			await soAtracoes(page, [['BBB 26', '', '', true]]);
			await nova('bbb');
			await page.click('#claq');
			await page.press('#claq', 'End');
			await page.keyboard.type('/teste novo', { delay: 15 });
			await page.waitForTimeout(1300);
			await enter(page, 800);
			await page.click('#parecida-usar');
			await page.waitForTimeout(1300);
			assert.strictEqual((await lista(page)).campo, 'BBB 26');
			await enter(page, 1500);
			assert.strictEqual((await lista(page)).campo, 'BBB 26/TESTE NOVO');
			await page.context().close();
		});

		await check('EN17: a marca não passa para outra linha igual, a nota leva o tipo, e a marcada longe da vista rola até aparecer', async () => {
			const page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await soAtracoes(page, [['BBB', '/V/BBB', 'PROGRAMAS'], ['BBB', '/V/BBB', 'SHOWS']]);
			await digita(page, 'bbb');
			await page.waitForTimeout(1300);
			await enter(page);
			assert.strictEqual((await lista(page)).nota, 'PROGRAMAS · já existe · Enter entra nela');
			await page.press('#claq', 'ArrowDown');
			await page.evaluate(() => {
				const muda = window.BUSCA.muda;

				window.BUSCA.muda = () => muda().concat([{ name: 'BBB DOIS', path: '/V/DOIS', display: '/V/DOIS', out: '', tipo: '', score: 1, patterns: [] }]);
				window.SOLTA_FILMES();
			});
			await page.waitForTimeout(1500);
			assert.deepStrictEqual((await lista(page)).marcadas, [], 'a marca foi para a outra BBB');

			await page.setViewportSize({ width: 380, height: 400 });
			await digita(page, 'festa');
			await soAtracoes(page, [['FESTA UM', '/V/FESTA UM', 'PROGRAMAS']]);
			await page.waitForTimeout(1300);
			await digita(page, 'festa');
			await page.waitForTimeout(1300);
			await enter(page);

			const r = await page.evaluate(() => {
				const m = document.querySelector('#atr-list .is-hover').getBoundingClientRect();

				return { topo: m.top, base: m.bottom, rodape: document.querySelector('#sc-claquete .wz-foot').getBoundingClientRect().top };
			});

			assert.ok(r.topo >= 0 && r.base <= r.rodape, JSON.stringify(r));
			await page.context().close();
		});

		await check('EN18: recolhido sem pastas dentro, o campo não fica esperando; e o projeto novo de novo começa sem a marca de antes', async () => {
			let page = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(page, 'premio rede globo');
			await page.waitForTimeout(1300);
			await enter(page, 1300);
			assert.strictEqual(await foco2(page), 'arq-what');
			await page.click('#claq');
			await busca(page, { ms: 60000 }); // só uma busca nova demoraria
			await page.waitForTimeout(300);
			await tecla(page, 'claq', { key: 'x' });
			assert.strictEqual(await page.locator('#atr-list .combo-group', { hasText: 'procurando' }).count(), 0);
			await busca(page, { ms: 0 });
			await enter(page, 1300);
			assert.strictEqual(await foco2(page), 'arq-what', 'o Enter ficou esperando uma busca que já acabou');
			await page.context().close();

			page = await open(browser, 'projetista.html?mock=created', buscaDeTeste);
			await page.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: 'fluxo' } }));
			await page.waitForTimeout(2500);
			await digita(page, 'domingao');
			await page.waitForTimeout(1300);
			await enter(page);
			assert.ok((await lista(page)).aviso);
			await page.click('#claq-back');
			await page.waitForTimeout(1500);
			await page.fill('#ed-atracao', 'domingao');
			await page.waitForTimeout(1300);
			await page.locator('#ed-atr-list .combo-item', { hasText: 'começar projeto novo' }).click();
			await page.waitForTimeout(1500);

			const t = await lista(page);

			assert.deepStrictEqual([t.campo.toLowerCase(), t.marcadas, t.aviso], ['domingao', [], ''], 'a marca de antes voltou');
			await page.context().close();
		});

		// ---- o Enter no editor: só salva o que a pessoa viu e mexeu ----

		const outroProjeto = (p, nome) => p.evaluate((n) => {
			window.PAD_MOCK_CUR = { oQueE: 'VT', designer: 'TMOTA', output: '', editores: [], atracao: n, root: '/V/PROGRAMAS/' + n, file: '/V/PROGRAMAS/' + n + '/01 PROJETOS/' + n + ' VT.aep' };
		}, nome);
		const gravou = (p) => p.evaluate(() => window.GRAVOU);

		await check('ED1: o Enter logo na abertura não salva; depois de mexer (ou com Ctrl, ou no botão), salva', async () => {
			for (const mock of ['created', 'saved', 'outside', 'converted']) {
				const p = await open(browser, 'projetista.html?mock=' + mock, buscaDeTeste);

				await p.keyboard.press('Enter');
				await p.waitForTimeout(500);
				assert.deepStrictEqual(await gravou(p), [], mock);
				await p.press('#ed-atracao', 'End');
				await tecla(p, 'ed-atracao', { isComposing: true, keyCode: 229 });
				await p.waitForTimeout(300);
				assert.deepStrictEqual(await gravou(p), [], mock + ': a composição do acento');
				await p.keyboard.press('Enter');
				await p.waitForTimeout(700);
				assert.deepStrictEqual(await gravou(p), ['projectSave'], mock);
				await p.context().close();
			}
			// de fora do editor, o Tab até o campo e o Enter
			const peloTab = async (p) => {
				await p.evaluate(() => document.activeElement.blur());
				for (let i = 0; i < 12 && await foco2(p) !== 'ed-what'; i++) await p.keyboard.press('Tab');
				await p.keyboard.press('Enter');
			};

			for (const acao of [peloTab, (p) => p.keyboard.press('Control+Enter'), (p) => p.click('#ed-save')]) {
				const p = await open(browser, 'projetista.html?mock=created', buscaDeTeste);

				await acao(p);
				await p.waitForTimeout(700);
				assert.deepStrictEqual(await gravou(p), ['projectSave']);
				await p.context().close();
			}
		});

		await check('ED2: a busca sozinha do projeto sem os dados: o Enter não salva antes dela, e ela não cai no projeto seguinte', async () => {
			const lenta = async () => {
				const p = await open(browser, 'projetista.html?mock=saved', { fn: new Function('(' + buscaDeTeste.fn + ')(); window.BUSCA.ms = 4000; window.BUSCA.muda = () => [{ name: "A Clínica", path: "/V/A CLINICA", display: "", out: "", tipo: "", score: 1009, patterns: [] }];') });

				await p.press('#ed-atracao', 'End'); // mexeu, mas a atração ainda não apareceu

				return p;
			};
			let p = await lenta();

			await p.keyboard.press('Enter');
			await p.click('#ed-what');
			await p.keyboard.press('Enter');
			await p.waitForTimeout(300);
			assert.deepStrictEqual(await gravou(p), [], 'salvou com o nome do arquivo no lugar da atração');
			await p.waitForTimeout(4000);
			assert.strictEqual(await p.inputValue('#ed-atracao'), 'A CLÍNICA');
			await p.keyboard.press('Enter');
			await p.waitForTimeout(700);
			assert.deepStrictEqual(await gravou(p), ['projectSave']);
			await p.context().close();

			p = await lenta();
			await outroProjeto(p, 'TELA QUENTE');
			await p.waitForTimeout(5000);
			assert.strictEqual(await p.inputValue('#ed-atracao'), 'TELA QUENTE', 'a busca do projeto de antes entrou neste');
			await p.press('#ed-atracao', 'End');
			await p.keyboard.press('Enter');
			await p.waitForTimeout(700);
			assert.deepStrictEqual(await gravou(p), ['projectSave'], 'o editor ficou esperando a busca do outro');
			await p.context().close();
		});

		await check('ED3: outro projeto termina de abrir com a pessoa digitando: o foco não vai ao editor e o Enter não salva', async () => {
			// do projeto novo para o editor
			let p = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await p.click('#claq');
			await outroProjeto(p, 'TELA QUENTE');
			await p.keyboard.type('festa da lua cheia do sertao', { delay: 110 });
			await p.keyboard.press('Enter');
			await p.waitForTimeout(600);
			assert.strictEqual(await tela2(p), 'editor');
			assert.ok(!/^ed-/.test(await foco2(p)), 'o foco caiu no editor: ' + await foco2(p));
			assert.deepStrictEqual([await p.inputValue('#ed-atracao'), await gravou(p)], ['TELA QUENTE', []]);
			// o pedido da pessoa (o clique direito) com a janela no projeto novo põe o foco
			await p.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: 'fluxo' } }));
			await p.waitForTimeout(2500);
			assert.strictEqual(await tela2(p), 'claquete');
			await p.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: 'alterar' } }));
			await p.waitForTimeout(2500);
			assert.deepStrictEqual([await tela2(p), await foco2(p)], ['editor', 'ed-atracao']);

			// de um projeto para outro, com o foco já no campo
			await p.type('#ed-atracao', ' da tar', { delay: 15 });
			await outroProjeto(p, 'MAIS VOCE');
			await p.waitForFunction(() => document.getElementById('ed-atracao').value === 'MAIS VOCE');
			await p.keyboard.type('de');
			await p.keyboard.press('Enter');
			await p.waitForTimeout(600);
			assert.deepStrictEqual([await p.inputValue('#ed-atracao'), await gravou(p)], ['MAIS VOCE', []]);
			// voltando ao campo (o Tab, sem digitar) o Enter também não é do projeto de antes
			await p.evaluate(() => document.getElementById('ed-atracao').focus());
			await p.keyboard.press('Enter');
			await p.waitForTimeout(500);
			assert.deepStrictEqual(await gravou(p), []);
			await p.context().close();
		});

		await check('ED4: a janela que não fecha depois de criar: um Enter a mais não salva de novo', async () => {
			const p = await open(browser, 'projetista.html?mock', buscaDeTeste);

			await digita(p, 'domingao com huck');
			await p.waitForTimeout(1300);
			await enter(p, 800);
			await enter(p, 800);
			await p.keyboard.type('chamada');
			await p.keyboard.press('Enter');
			await p.waitForTimeout(4000);
			assert.strictEqual(await tela2(p), 'editor');
			await p.keyboard.press('Enter');
			await p.evaluate(() => document.getElementById('ed-what').focus());
			await p.keyboard.press('Enter');
			await p.waitForTimeout(700);
			assert.deepStrictEqual(await gravou(p), ['projectCreate']);
			await p.context().close();
		});

		// ---- a 2ª revisão do fluxo do Projetista ----

		await check('N1: o registro da barra: o mesmo .aep aberto de novo depois de fechado vai outra vez; salvar não repete', async () => {
			const page = await open(browser, 'bar.html?mock=created');
			const registros = () => page.evaluate(() => window.PAD_MOCK_REGISTROS || 0);
			const chave = async (k) => {
				await page.evaluate((x) => {
					window.PAD_MOCK_KEY = x;
				}, k);
				await page.waitForTimeout(2600);
			};
			const antes = await registros();

			await chave('/Volumes/VFX/A/FESTA.aep|100');
			assert.strictEqual((await registros()) - antes, 1, 'o .aep aberto não foi registrado');
			await chave('/Volumes/VFX/A/FESTA.aep|200'); // salvo de novo
			assert.strictEqual((await registros()) - antes, 1, 'salvar registrou de novo');
			await chave('novo'); // fechou o projeto
			assert.strictEqual((await registros()) - antes, 1, 'o projeto fechado registrou');
			await chave('/Volumes/VFX/A/FESTA.aep|300'); // o mesmo .aep, aberto de novo
			assert.strictEqual((await registros()) - antes, 2, 'o mesmo .aep aberto de novo não foi registrado');
			await page.context().close();
		});

		await check('N2: card sem atração: o nome trocado para uma atração que já existe no tipo entra nela (não cadastra outra)', async () => {
			const pedido = (claq, card) => page0.evaluate(async (d) => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'rec' + d.card, claq: d.claq, atr: '', card: d.card, filme: '' } });
			}, { claq: claq, card: card });
			let page0 = await abrirTipos();
			const cria = async () => {
				await page0.evaluate(() => {
					window.PAD_MOCK_CREATE = null;
				});
				await page0.click('#criar-go');
				await page0.waitForTimeout(1500);

				return page0.evaluate(() => window.PAD_MOCK_CREATE);
			};

			// o nome trocado depois do chip
			await pedido('TITA ESPECIAL 2026 VT', 'cardN2a');
			await page0.waitForTimeout(5000);
			await page0.locator('#card-nova .tipo-chip', { hasText: 'FIM DE ANO' }).first().click();
			await page0.waitForTimeout(2500);
			await page0.fill('#card-nova-name', 'festa anual');
			await page0.waitForTimeout(2500);

			let sent = await cria();

			assert.ok(sent, 'o criar não chegou ao host');
			assert.strictEqual(sent.atracaoNova, false, 'cadastrou a atração que já existe (nome trocado)');
			await page0.context().close();

			// o nome do card que já é uma atração do tipo, direto no chip
			page0 = await abrirTipos();
			await pedido('FESTA ANUAL 2026 VT', 'cardN2b');
			await page0.waitForTimeout(5000);
			await page0.locator('#card-nova .tipo-chip', { hasText: 'FIM DE ANO' }).first().click();
			await page0.waitForTimeout(2500);
			sent = await cria();
			assert.ok(sent, 'o criar não chegou ao host');
			assert.strictEqual(sent.atracaoNova, false, 'cadastrou a atração que já existe (nome do card)');
			await page0.context().close();
		});

		await check('EN19: o nome do card trocado com uma busca no ar: ninguém espera por ela; e, com o card, o aviso da parecida não aparece', async () => {
			const page = await open(browser, 'projetista.html?mock', { fn: new Function('t', '(' + buscaDeTeste.fn + ')(); localStorage.setItem("pad.mock.tiposDeProjeto", JSON.stringify(t));'), arg: TIPOS_REAIS });

			await page.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recEN19', claq: 'DOMINGAO ESPECIAL VT', atr: '', card: 'cardEN19', filme: '' } }));
			await page.waitForTimeout(5000);
			await page.locator('#card-nova .tipo-chip', { hasText: 'FIM DE ANO' }).first().click();
			await page.waitForTimeout(100);
			await busca(page, { ms: 60000 });
			await page.waitForTimeout(500); // a busca do chip saiu e não volta
			await busca(page, { ms: 0 });
			await page.fill('#card-nova-name', 'domingao');
			await page.waitForTimeout(1500);
			await page.click('#claq');
			await enter(page, 1000);
			assert.deepStrictEqual((await lista(page)).marcadas, ['FIM DE ANO'], 'o Enter ficou esperando a busca que não vale mais');

			// a lista do campo, ainda com o card: o tipo escolhido nela não oferece a volta (ela largaria o card)
			await soAtracoes(page, [['DOMINGAO DA GENTE', '/V/DOMINGAO DA GENTE', 'PROGRAMAS']]);
			await page.press('#claq', 'End');
			await page.type('#claq', ' ');
			await page.waitForTimeout(1300);
			assert.strictEqual(await page.locator('#atr-list .combo-item', { hasText: 'DOMINGAO DA GENTE' }).count(), 1);
			await page.locator('#atr-list .tipo-chip', { hasText: 'FIM DE ANO' }).first().click();
			await page.waitForTimeout(1500);
			assert.strictEqual(await page.isVisible('#card-info'), true, 'o card saiu');
			assert.strictEqual((await lista(page)).parecida, '');
			await page.context().close();
		});

		await check('N3: tipo com {atracao}, o nome igual ao tipo: não cria a atração; o texto fica e o campo espera o nome', async () => {
			const page = await comChip('fim de ano', 'FIM DE ANO');
			const t = await tela(page);

			assert.strictEqual(t.campo, 'fim de ano', 'o texto digitado sumiu ou virou atração');
			assert.ok(!/FIM DE ANO\/\d{4}\/FIM DE ANO/.test(t.pasta), 'montou a pasta da atração FIM DE ANO: ' + t.pasta);
			assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'claq', 'o foco não voltou ao campo');
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CREATE || null), null, 'chamou o criar');
			await page.context().close();
		});

		await check('N4: o campo mostra a pasta como está no disco (com acento); o nome criado segue sem acento', async () => {
			let page = await comChip('bloco da praca', 'CARNAVAL');
			let t = await tela(page);

			assert.ok(/^CARNAVAL\/BLOCO DA PRAÇA\/?$/.test(t.campo), 'o campo ficou sem o acento da pasta: ' + t.campo);
			assert.ok(t.pasta.indexOf('/BLOCO DA PRAÇA/01 PROJETOS') > 0 && !t.nova, t.pasta);
			assert.strictEqual(t.aep, 'BLOCO DA PRACA.aep', 'o .aep deve sair sem acento');
			await page.context().close();

			page = await comChip('são joão', 'CARNAVAL');
			t = await tela(page);
			assert.strictEqual(t.campo, 'CARNAVAL/SAO JOAO', 'a pasta nova deve sair sem acento');
			assert.strictEqual(t.aep, 'SAO JOAO.aep');
			await page.context().close();
		});

		await check('N5: card sem atração: o nome vazio não cria o .aep do tipo; o Enter no nome mostra as pastas (F3 e F4)', async () => {
			const page = await abrirTipos();

			await page.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recN5', claq: 'TITA ESPECIAL ' + new Date().getFullYear() + ' VT', atr: '', card: 'cardN5', filme: '' } });
			});
			await page.waitForTimeout(5000);
			await page.locator('#card-nova .tipo-chip', { hasText: 'CARNAVAL' }).first().click();
			await page.waitForTimeout(2500);
			await page.fill('#card-nova-name', '');
			await page.waitForTimeout(2000);

			let t = await tela(page);

			assert.notStrictEqual(t.aep, 'CARNAVAL.aep', 'nome vazio montou o .aep do tipo');
			assert.ok(!/CARNAVAL \d{4}\/01 PROJETOS/.test(t.pasta), 'nome vazio montou a pasta do tipo: ' + t.pasta);

			// o Enter no nome: o quadro com pastas dentro entra e mostra as pastas
			await page.fill('#card-nova-name', 'apoteose');
			await page.waitForTimeout(1500);
			await page.press('#card-nova-name', 'Enter');
			await page.waitForTimeout(2500);
			t = await tela(page);
			assert.strictEqual(t.campo, 'CARNAVAL/APOTEOSE/');
			assert.ok(t.lista && t.linhas.some((l) => /DESFILE/.test(l)), 'o Enter não mostrou as pastas do quadro: ' + t.linhas.join(' | '));
			await page.context().close();
		});

		await check('N7: Iniciar com o Alterar aberto e com edição sem salvar: não troca de tela, avisa; sem edição, abre o fluxo', async () => {
			const tela = (p) => p.evaluate(() => ['claquete', 'editor', 'dados'].find((n) => !document.getElementById('sc-' + n).hidden));
			const pedir = async (p) => {
				await p.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projetista', dados: { modo: 'fluxo' } }));
				await p.waitForTimeout(1600);
			};
			const page = await open(browser, 'projetista.html?mock=created');

			assert.strictEqual(await tela(page), 'editor');
			await page.fill('#ed-what', 'CONVIDADOS');
			await pedir(page);
			assert.strictEqual(await tela(page), 'editor', 'trocou de tela com edição sem salvar');
			assert.strictEqual(await page.$eval('#ed-what', (e) => e.value), 'CONVIDADOS', 'a edição se perdeu');
			assert.ok(/salve/i.test(await page.$eval('#proj-status', (e) => e.textContent)), 'sem o aviso para salvar');
			await page.context().close();

			const limpo = await open(browser, 'projetista.html?mock=created');

			await pedir(limpo);
			assert.strictEqual(await tela(limpo), 'claquete', 'sem edição, o Iniciar não abriu o fluxo');
			await limpo.context().close();
		});

		await check('N8: o pedido velho não vale quando a primeira leitura falha', async () => {
			const tela = (p) => p.evaluate(() => ['claquete', 'editor', 'dados'].find((n) => !document.getElementById('sc-' + n).hidden));
			const page = await open(browser, 'projetista.html?mock=created', {
				fn: () => {
					localStorage.setItem('pad.mock.pedido.projetista', JSON.stringify({ stamp: Date.now() - 3600000, dados: { modo: 'fluxo' } }));

					let host;
					let falhou = false;

					Object.defineProperty(window, 'PAD_MOCK_HOST', {
						configurable: true,
						get: () => host,
						set: (v) => {
							host = v;

							const call = v.call;

							v.call = function (name, args) {
								if (name === 'promeiroPedido' && args && args.para === 'projetista' && !falhou) {
									falhou = true;

									return Promise.reject(new Error('falha de teste'));
								}

								return call.apply(this, arguments);
							};
						}
					});
				},
				arg: null
			});

			await page.waitForTimeout(2500);
			assert.strictEqual(await tela(page), 'editor', 'o pedido de uma hora atrás abriu o fluxo');
			await page.context().close();
		});

		await check('N9: modo local: o clique no campo vazio não abre os recentes nem o "não deu para ler"', async () => {
			const page = await open(browser, 'projetista.html?mock=modolocal');

			await page.click('#claq');
			await page.waitForTimeout(800);
			assert.strictEqual(await page.$$eval('#sc-claquete .recente-row, #sc-claquete .recentes-nota', (rs) => rs.filter((r) => r.offsetParent !== null).length), 0, 'a lista dos recentes apareceu no modo local');
			assert.strictEqual(await page.evaluate(() => document.getElementById('claq-hint').textContent), '');
			await page.context().close();
		});

		await check('RC10: os projetos recentes desligados pela equipe (aba TELEMETRIA): o clique no campo vazio não abre a lista nem a nota', async () => {
			const antes = await open(browser, 'projetista.html?mock');
			// o arquivo da equipe gravado pela aba TELEMETRIA vai para a janela nova pelo script de início: depois do
			// reload, o localStorage gravado às vezes ainda não chegou à página (o RC10 falhava 1 vez em 3)
			const equipe = await antes.evaluate(async () => {
				const prods = await window.PAD_MOCK_HOST.call('configuracaoDaEquipe', {});

				await window.PAD_MOCK_HOST.call('saveConfiguracaoDaEquipe', { productions: prods.productions, projetosRecentes: { ligado: false, leitura: 'https://n8n.exemplo.com/webhook/projetos-recentes' } });

				return { arquivo: window.PAD_CONFIGURACAO.EQUIPE, texto: localStorage.getItem('pad.mock.arquivo.' + window.PAD_CONFIGURACAO.EQUIPE) };
			});

			await antes.context().close();
			assert.strictEqual(JSON.parse(equipe.texto).PROJETOS_RECENTES.ligado, false, 'a aba TELEMETRIA não gravou os recentes desligados');

			const page = await open(browser, 'projetista.html?mock', { fn: (e) => localStorage.setItem('pad.mock.arquivo.' + e.arquivo, e.texto), arg: equipe });

			// a leitura terminou (com a máquina lenta, o clique antes dela mostra o "lendo…"): desligados, ela volta false
			await page.waitForFunction(() => window.PAD_ATTRACTIONS.recentProjectsNow() !== undefined, null, { timeout: 15000 });
			assert.strictEqual(await page.evaluate(() => window.PAD_ATTRACTIONS.recentProjectsNow()), false);
			await page.click('#claq');
			await page.waitForTimeout(800);
			assert.strictEqual(await page.$$eval('#sc-claquete .recente-row, #sc-claquete .recentes-nota', (rs) => rs.filter((r) => r.offsetParent !== null).length), 0, 'a lista dos recentes apareceu desligada');
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_HOST.call('searchInfo', {}).then((i) => i.recentes + '|' + i.recentesLigado)), '|false');
			await page.context().close();
		});

		const notaDosRecentes = (p) => p.$$eval('#sc-claquete .recentes-nota', (ns) => ns.filter((n) => n.offsetParent !== null).map((n) => n.textContent).join('|'));
		const linhasDosRecentes = (p) => p.$$eval('#sc-claquete .recente-row', (rs) => rs.filter((r) => r.offsetParent !== null).length);

		// o arquivo da equipe como o da rede: sem as seções que a revisão tirou do código (os endereços só existem nele)
		const abrirComEquipe = (equipe) => open(browser, 'projetista.html?mock', {
			fn: (doc) => {
				localStorage.setItem('pad.mock.arquivo.O_PADEIRO_GLOBAL_config.json', JSON.stringify(doc));
			},
			arg: equipe
		});
		const EQUIPE_ANTIGA = {
			PRODUCTIONS: [{ name: 'DIA-A-DIA', templatesPath: '//srv-hp.exemplo.local/VFX/TEMPLATES', icon: 'tv' }],
			SEARCH: { url: 'https://n8n.exemplo.com/webhook/buscar' },
			LOG: { mode: 'webhook', webhook: 'https://n8n.exemplo.com/webhook/log_db_padeiro' }
		};

		await check('RC11: o arquivo da equipe de antes da revisão (só com SEARCH): a leitura dos recentes e os filmes saem do endereço da busca, e a lista aparece', async () => {
			const page = await abrirComEquipe(EQUIPE_ANTIGA);

			await page.waitForFunction(() => window.PAD_ATTRACTIONS.recentProjectsNow() !== undefined, null, { timeout: 15000 });
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_HOST.call('searchInfo', {}).then((i) => i.recentes + '|' + i.recentesLigado + '|' + i.films)), 'https://n8n.exemplo.com/webhook/projetos-recentes|true|https://n8n.exemplo.com/webhook/filmes-recentes');
			await page.press('#claq', 'Escape');
			await page.click('#claq');
			await page.waitForTimeout(600);
			assert.ok((await linhasDosRecentes(page)) > 0, 'a lista dos recentes ficou vazia: ' + (await notaDosRecentes(page)));
			await page.context().close();
		});

		await check('RC11b: o arquivo da equipe sem endereço nenhum do n8n (sem SEARCH nem PROJETOS_RECENTES): a nota diz que falta o endereço, nunca "nenhum projeto" nem "não deu para ler"', async () => {
			const page = await abrirComEquipe({ PRODUCTIONS: EQUIPE_ANTIGA.PRODUCTIONS, LOG: EQUIPE_ANTIGA.LOG });

			await page.waitForFunction(() => window.PAD_ATTRACTIONS.recentProjectsNow() !== undefined, null, { timeout: 15000 });
			// o host de teste responde como o host: sem a seção, a leitura e os filmes ficam sem endereço
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_HOST.call('searchInfo', {}).then((i) => i.recentes + '|' + i.recentesLigado + '|' + i.films)), '|true|');
			await page.press('#claq', 'Escape');
			await page.click('#claq');
			await page.waitForTimeout(600);
			assert.strictEqual(await linhasDosRecentes(page), 0, 'apareceram recentes sem o endereço da leitura');
			const nota = await notaDosRecentes(page);

			assert.ok(/sem o endereço/.test(nota) && !/não deu para ler/.test(nota), 'a nota não diz que falta o endereço: ' + nota);
			await page.context().close();
		});

		await check('RC12: a leitura trouxe projetos, mas nenhum está acessível aqui (volume não montado): a nota diz isso, nunca "nenhum projeto"', async () => {
			const page = await open(browser, 'projetista.html?mock', {
				fn: () => {
					window.PAD_MOCK_RECENTES_ITENS = [{ aep: '/Volumes/OUTRA MAQUINA/SHOWS/UM.aep', horas: 1 }, { aep: '/Volumes/OUTRA MAQUINA/SHOWS/DOIS.aep', horas: 2 }];
				},
				arg: null
			});

			await page.press('#claq', 'Escape');
			await page.click('#claq');
			await page.waitForTimeout(700);
			assert.strictEqual(await linhasDosRecentes(page), 0);
			assert.ok(!/nenhum projeto criado/.test(await notaDosRecentes(page)), 'a nota diz que a equipe não abriu nada: ' + (await notaDosRecentes(page)));
			assert.ok(/acessível/.test(await notaDosRecentes(page)), 'a nota não diz que os projetos não estão acessíveis: ' + (await notaDosRecentes(page)));
			await page.context().close();
		});

		await check('RC13: o PROMeiro responde sem nenhum projeto (ou filme): o n8n também é lido, e a lista vem dele', async () => {
			const page = await open(browser, 'projetista.html?mock', {
				fn: () => {
					// o PROMeiro com a chave, respondendo as listas vazias (a tabela dele sem os registros de hoje)
					let promeiro;

					Object.defineProperty(window, 'PAD_PROMEIRO', {
						configurable: true,
						get: () => promeiro,
						set: (v) => {
							v.recentProjects = async () => ({ atualizado_em: '', projetos: [] });
							v.films = async () => ({ atualizado_em: '', filmes: [] });
							promeiro = v;
						}
					});
				},
				arg: null
			});

			await page.press('#claq', 'Escape');
			await page.click('#claq');
			await page.waitForTimeout(700);
			assert.ok((await linhasDosRecentes(page)) > 0, 'o PROMeiro vazio escondeu o n8n: ' + (await notaDosRecentes(page)));
			assert.ok((await page.evaluate(() => window.PAD_ATTRACTIONS.recentFilms().then((l) => l.length))) > 0, 'o PROMeiro vazio escondeu os filmes do n8n');
			await page.context().close();
		});

		await check('N10: o clique no título do grupo dos recentes não fecha a lista', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.click('#claq');
			await page.waitForTimeout(800);
			assert.ok((await page.$$('#sc-claquete .recente-row')).length > 0, 'sem os recentes');
			await page.locator('#atr-list .combo-group').first().click();
			await page.waitForTimeout(500);
			assert.ok((await page.$$eval('#sc-claquete .recente-row', (rs) => rs.filter((r) => r.offsetParent !== null).length)) > 0, 'o clique no título fechou a lista');
			assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'claq', 'o campo perdeu o foco');
			await page.context().close();
		});

		await check('N11: os recentes: lendo, nenhum e não deu para ler; a falha não fica no cache (o próximo clique lê de novo)', async () => {
			const nota = (p) => p.$$eval('#sc-claquete .recentes-nota', (ns) => ns.filter((n) => n.offsetParent !== null).map((n) => n.textContent).join('|'));

			// lendo (a resposta demora)
			let page = await open(browser, 'projetista.html?mock', { fn: () => {
				window.PAD_MOCK_RECENTES_ESPERA = 6000;
			}, arg: null });

			await page.click('#claq');
			await page.waitForTimeout(500);
			assert.ok(/lendo/.test(await nota(page)), 'sem a nota "lendo"');
			await page.context().close();

			// nenhum
			page = await open(browser, 'projetista.html?mock=semrecentes');
			await page.click('#claq');
			await page.waitForTimeout(500);
			assert.ok(/nenhum projeto/.test(await nota(page)), 'sem a nota "nenhum"');
			await page.context().close();

			// a falha passageira: a rede volta e o clique seguinte lista (sem esperar 1 min)
			page = await open(browser, 'projetista.html?mock', { fn: () => {
				window.PAD_MOCK_RECENTES_FALHA = true;
			}, arg: null });
			await page.click('#claq');
			await page.waitForTimeout(500);
			assert.ok(/não deu para ler/.test(await nota(page)), 'sem a nota "não deu para ler"');
			await page.evaluate(() => {
				window.PAD_MOCK_RECENTES_FALHA = false;
			});
			await page.press('#claq', 'Escape');
			await page.click('#claq');
			await page.waitForTimeout(1200);
			assert.ok((await page.$$eval('#sc-claquete .recente-row', (rs) => rs.filter((r) => r.offsetParent !== null).length)) > 0, 'a falha ficou no cache: os recentes não voltaram');
			await page.context().close();
		});

		await check('RC2: o .aep que não existe não aparece na lista dos recentes; o que some no clique sai da lista', async () => {
			const base = '/Volumes/VFX/imagem/drive_l/Fileserver_3/SHOWS/X/01_PROJETOS/';
			const itens = [{ aep: base + 'APAGADO.aep', horas: 0.05 }, { aep: '/Volumes/OUTRA MAQUINA/SHOWS/NAO MONTADO.aep', horas: 0.06 }]
				.concat(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n, i) => ({ aep: base + 'MEU ' + n + '.aep', horas: 0.1 * (i + 1) })));
			const page = await open(browser, 'projetista.html?mock', {
				fn: (a) => {
					window.PAD_MOCK_RECENTES_ITENS = a.itens;
					window.PAD_MOCK_AEPS_SUMIDOS = [a.base + 'APAGADO.aep'];
				},
				arg: { itens: itens, base: base }
			});
			const nomes = (p) => p.$$eval('#sc-claquete .recente-row .combo-title', (rs) => rs.map((r) => r.textContent));

			await page.click('#claq');
			await page.waitForTimeout(700);

			const lista = await nomes(page);

			assert.ok(!lista.includes('APAGADO'), 'o .aep inexistente apareceu: ' + lista);
			assert.strictEqual(lista.filter((n) => /^MEU /.test(n)).length, 7, 'os 7 seus de hoje não apareceram: ' + lista);
			assert.ok(!lista.includes('NAO MONTADO'), 'o caminho de outra máquina apareceu: ' + lista);

			// o servidor é avisado do que provadamente sumiu (a pasta lê e o arquivo não está), uma vez; o volume que não está
			// montado aqui nunca é avisado (só esconde)
			const avisados = () => page.evaluate(() => window.PAD_MOCK_SUMIU_ENVIADOS || []);

			assert.deepStrictEqual(await avisados(), [base + 'APAGADO.aep'], 'o aviso do .aep que sumiu');
			await page.evaluate((a) => window.PAD_ATTRACTIONS.aepsExist([a]), base + 'APAGADO.aep');
			assert.strictEqual((await avisados()).length, 1, 'o mesmo .aep foi avisado de novo');

			// o arquivo some entre a leitura e o clique: a linha sai, o próximo entra e nada é aberto no After
			await page.evaluate((b) => {
				window.PAD_MOCK_AEPS_SUMIDOS.push(b + 'MEU A.aep');
			}, base);
			await page.locator('#sc-claquete .recente-row', { hasText: 'MEU A' }).first().click();
			await page.waitForTimeout(900);

			const depois = await nomes(page);

			assert.ok(!depois.includes('MEU A'), 'a linha que sumiu continuou na lista: ' + depois);
			assert.strictEqual(depois.filter((n) => /^MEU /.test(n)).length, 6, 'a lista mudou além da linha que saiu: ' + depois);
			assert.ok(!(await page.evaluate(() => window.PAD_MOCK_OPENED_FILE)), 'o .aep que sumiu foi aberto no After');
			assert.deepStrictEqual(await avisados(), [base + 'APAGADO.aep', base + 'MEU A.aep'], 'o que sumiu no clique também é avisado ao servidor');
			assert.ok(!(await page.$('.toast.error, .status.error')), 'apareceu erro');
			await page.context().close();
		});

		await check('RC5: abrir um recente fecha a janela (lista do campo vazio e grupo da busca); a abertura que falha ou o .aep que sumiu a deixam aberta', async () => {
			const base = '/Volumes/VFX/imagem/drive_l/Fileserver_3/SHOWS/X/01_PROJETOS/';
			const itens = ['A', 'B'].map((n, i) => ({ aep: base + 'MEU ' + n + '.aep', horas: 0.1 * (i + 1) }));
			const preparo = {
				fn: (a) => {
					window.PAD_MOCK_RECENTES_ITENS = a.itens;
					window.PAD_MOCK_AEPS_SUMIDOS = [];
				},
				arg: { itens: itens }
			};
			const fechou = (p) => p.evaluate(() => !!window.PAD_MOCK_CLOSED);

			// o clique no campo vazio: o .aep abre e a janela fecha
			let page = await open(browser, 'projetista.html?mock', preparo);

			await page.click('#claq');
			await page.waitForTimeout(700);
			await page.locator('#sc-claquete .recente-row', { hasText: 'MEU A' }).first().click();
			await page.waitForTimeout(1500);
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_OPENED_FILE), base + 'MEU A.aep', 'o .aep não abriu');
			assert.ok(await fechou(page), 'a janela não fechou depois de abrir o recente da lista do campo vazio');
			await page.context().close();

			// o grupo "recentes" no topo da busca
			page = await open(browser, 'projetista.html?mock', preparo);
			await page.click('#claq');
			await page.type('#claq', 'meu b', { delay: 15 });
			await page.waitForTimeout(1400);
			await page.locator('#atr-list .recente-row', { hasText: 'MEU B' }).first().click();
			await page.waitForTimeout(1500);
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_OPENED_FILE), base + 'MEU B.aep', 'o .aep da busca não abriu');
			assert.ok(await fechou(page), 'a janela não fechou depois de abrir o recente do grupo da busca');
			await page.context().close();

			// a abertura que falha (opened: false): a janela fica aberta
			page = await open(browser, 'projetista.html?mock', preparo);
			await page.evaluate(() => {
				const chamar = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async (m, a) => (m === 'projectOpenFile' ? { file: a.path, opened: false, envio: null } : chamar(m, a));
			});
			await page.click('#claq');
			await page.waitForTimeout(700);
			await page.locator('#sc-claquete .recente-row', { hasText: 'MEU A' }).first().click();
			await page.waitForTimeout(1500);
			assert.ok(!(await fechou(page)), 'a janela fechou com a abertura que falhou');
			await page.context().close();

			// o .aep que sumiu entre a leitura e o clique: nada abre e a janela fica aberta
			page = await open(browser, 'projetista.html?mock', preparo);
			await page.click('#claq');
			await page.waitForTimeout(700);
			await page.evaluate((b) => {
				window.PAD_MOCK_AEPS_SUMIDOS.push(b + 'MEU A.aep');
			}, base);
			await page.locator('#sc-claquete .recente-row', { hasText: 'MEU A' }).first().click();
			await page.waitForTimeout(1500);
			assert.ok(!(await page.evaluate(() => window.PAD_MOCK_OPENED_FILE)), 'o .aep que sumiu abriu');
			assert.ok(!(await fechou(page)), 'a janela fechou com o .aep que sumiu');
			await page.context().close();
		});

		await check('RC3: ao digitar, os recentes que batem (nome ou pasta) ficam no topo da lista, sem o apagado; sem batida, o grupo some', async () => {
			const page = await open(browser, 'projetista.html?mock');
			const linhas = (p) => p.$$eval('#atr-list .recente-row .combo-title', (rs) => rs.map((r) => r.textContent));

			await page.click('#claq');
			await page.type('#claq', 'domingao', { delay: 15 });
			await page.waitForTimeout(1400);
			assert.deepStrictEqual(await linhas(page), ['DOMINGAO COM HUCK CHAMADA'], 'o recente da pasta não ficou no topo');
			assert.ok((await page.$eval('#atr-list', (l) => l.firstElementChild.textContent)).toLowerCase().includes('recentes'), 'o grupo recentes não está no topo');
			await page.fill('#claq', '');
			await page.type('#claq', 'retro', { delay: 15 });
			await page.waitForTimeout(1400);
			assert.deepStrictEqual(await linhas(page), [], 'o .aep apagado apareceu na busca');
			await page.fill('#claq', '');
			await page.type('#claq', 'zzzxq', { delay: 15 });
			await page.waitForTimeout(1400);
			assert.deepStrictEqual(await linhas(page), [], 'o grupo apareceu sem batida');
			await page.context().close();
		});

		await check('RC6: o campo vazio: todos os abertos hoje e nos 3 dias anteriores, os seus em cima, numa caixa que rola até o rodapé; os mais antigos na busca', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.click('#claq');
			await page.waitForTimeout(900);

			const lista = await page.evaluate(async () => {
				const hoje = new Date();
				const meiaNoite = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 3).getTime();
				const recentes = (await window.PAD_MOCK_HOST.call('searchInfo', {})).recentes; // o endereço que o mock atende
				const deHoje = (await window.PAD_NODE.fetchJson(recentes)).projetos.filter((p) => Date.parse(p.quando) >= meiaNoite && p.nome !== 'RETROSPECTIVA 2');
				const caixa = document.querySelector('#atr-list .recentes-rolagem');
				const foot = document.querySelector('#sc-claquete > .wz-foot').getBoundingClientRect();

				return {
					esperados: deHoje.length,
					seus: deHoje.filter((p) => p.login === 'jmbillard').length,
					grupos: Array.from(caixa.querySelectorAll('.combo-group')).map((g) => g.textContent),
					quando: Array.from(caixa.querySelectorAll('.recente-row .film-sub')).map((s) => s.textContent),
					designers: Array.from(caixa.querySelectorAll('.recente-row .film-sub')).map((s) => s.textContent.split(' · ')[0]),
					nota: Array.from(caixa.querySelectorAll('.recentes-nota')).map((n) => n.textContent),
					rola: caixa.scrollHeight > caixa.clientHeight + 4,
					acimaDoRodape: document.querySelector('#claq-combo').getBoundingClientRect().bottom <= foot.top + 1
				};
			});

			assert.deepStrictEqual(lista.grupos, ['seus', 'da equipe'], 'os grupos');
			assert.strictEqual(lista.quando.length, lista.esperados, 'nem todos os de hoje apareceram: ' + lista.quando.length);
			assert.ok(lista.quando.some((q) => /\bhoje /.test(q)) && lista.quando.some((q) => /\bontem /.test(q)), 'faltou hoje ou ontem: ' + lista.quando);
			assert.ok(lista.quando.every((q) => /\b(hoje|ontem) |\b(dom|seg|ter|qua|qui|sex|sáb) \d\d\/\d\d /.test(q)), 'um rótulo fora do formato: ' + lista.quando);
			assert.ok(lista.designers.slice(0, lista.seus).every((d) => d === 'J M Billard'), 'os seus não estão em cima');
			assert.deepStrictEqual(lista.nota, ['os mais antigos aparecem na busca'], 'a nota dos outros dias');
			assert.ok(lista.rola, 'a caixa não rola');
			assert.ok(lista.acimaDoRodape, 'a caixa passou para baixo do rodapé');
			await page.context().close();

			// só um projeto de 5 dias atrás (fora dos 4 dias): a nota manda buscar
			const ontem = await open(browser, 'projetista.html?mock', {
				fn: () => {
					const meiaNoite = new Date(new Date().setHours(0, 0, 0, 0)).getTime();

					window.PAD_MOCK_RECENTES_ITENS = [{ aep: '/Volumes/VFX/imagem/drive_l/Fileserver_3/SHOWS/X/01_PROJETOS/DE ONTEM.aep', horas: (Date.now() - meiaNoite) / 3600000 + 4 * 24 + 2 }];
				},
				arg: null
			});

			await ontem.click('#claq');
			await ontem.waitForTimeout(900);
			assert.deepStrictEqual(await ontem.$$eval('#sc-claquete .recentes-nota', (ns) => ns.map((n) => n.textContent)), ['nenhum projeto aberto nos últimos 4 dias: digite para buscar nos últimos 7 dias']);
			assert.strictEqual((await ontem.$$('#sc-claquete .recente-row')).length, 0, 'o de 5 dias atrás apareceu no campo vazio');
			await ontem.type('#claq', 'de ontem', { delay: 15 });
			await ontem.waitForTimeout(1400);
			assert.deepStrictEqual(await ontem.$$eval('#atr-list .recente-row .combo-title', (rs) => rs.map((r) => r.textContent)), ['DE ONTEM'], 'o de 5 dias atrás não apareceu na busca');
			await ontem.context().close();
		});

		await check('RC7: a busca: todos os recentes que batem, os seus antes, numa caixa que rola; as atrações logo abaixo, à vista', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.click('#claq');
			await page.type('#claq', 'chef', { delay: 15 });
			await page.waitForTimeout(1400);

			const busca = await page.evaluate(() => {
				const caixa = document.querySelector('#atr-list .recentes-rolagem');
				const linhas = Array.from(caixa.querySelectorAll('.recente-row'));
				const atracao = Array.from(document.querySelectorAll('#atr-list .combo-item')).find((r) => r.textContent.includes('CHEF DE ALTO NÍVEL') && !r.classList.contains('recente-row'));
				const tela = document.querySelector('#sc-claquete');

				return {
					titulo: caixa.previousElementSibling.textContent,
					nomes: linhas.map((r) => r.querySelector('.combo-title').textContent),
					designers: linhas.map((r) => r.querySelector('.film-sub').textContent.split(' · ')[0]),
					rola: caixa.scrollHeight > caixa.clientHeight + 4,
					grupoDepois: Array.from(document.querySelectorAll('#atr-list .combo-group')).map((g) => g.textContent),
					atracaoAVista: !!atracao && atracao.getBoundingClientRect().bottom <= tela.getBoundingClientRect().bottom && tela.scrollTop === 0
				};
			});

			assert.strictEqual(busca.nomes.length, 16, 'nem todos os recentes que batem: ' + busca.nomes);
			assert.strictEqual(busca.titulo, 'recentes · 16');
			assert.ok(busca.nomes.every((n) => n.startsWith('CHEF DE ALTO NIVEL')), 'um recente que não bate: ' + busca.nomes);
			assert.ok(busca.nomes.some((n) => / CH \d\d-12 (SP|RJ|G5|BH)$/.test(n)), 'os de outros dias não entraram na busca');
			const seus = busca.designers.filter((d) => d === 'J M Billard').length;

			assert.ok(seus > 0 && busca.designers.slice(0, seus).every((d) => d === 'J M Billard'), 'os seus não vêm antes: ' + busca.designers);
			assert.ok(busca.rola, 'a caixa dos recentes não rola');
			assert.deepStrictEqual(busca.grupoDepois.slice(0, 2), ['recentes · 16', 'atrações'], 'sem o título das atrações depois dos recentes');
			assert.ok(busca.atracaoAVista, 'a atração ficou longe, fora da tela');
			await page.context().close();
		});
		await check('RC8: com 400 recentes, a rede confere só os que aparecem (os dos 4 dias no campo vazio, os que batem na busca)', async () => {
			const base = '/Volumes/VFX/imagem/drive_l/Fileserver_3/SHOWS/X/01_PROJETOS/';
			const itens = [];

			for (let i = 0; i < 6; i++) itens.push({ aep: base + 'HOJE ' + i + '.aep', horas: 0.02 * (i + 1) });
			for (let i = 0; i < 391; i++) itens.push({ aep: base + 'ARQUIVO ' + i + '.aep', horas: 100 + i * 0.3 });
			['A', 'B', 'C'].forEach((n, i) => itens.push({ aep: base + 'ESPECIAL ' + n + '.aep', horas: 110 + i }));

			const page = await open(browser, 'projetista.html?mock', {
				fn: (a) => {
					window.PAD_MOCK_RECENTES_ITENS = a.itens;
					window.PAD_MOCK_AEPS_SUMIDOS = [a.base + 'ESPECIAL B.aep'];
					window.PAD_MOCK_AEPS_PEDIDOS = [];
				},
				arg: { itens: itens, base: base }
			});
			const pedidos = () => page.evaluate(() => window.PAD_MOCK_AEPS_PEDIDOS.map((p) => p.split('/').pop()));

			assert.strictEqual(await page.evaluate(() => window.PAD_ATTRACTIONS.recentProjects().then((l) => l.length)), 400, 'a lista não veio inteira');
			await page.click('#claq');
			await page.waitForTimeout(800);
			assert.deepStrictEqual((await pedidos()).sort(), ['HOJE 0.aep', 'HOJE 1.aep', 'HOJE 2.aep', 'HOJE 3.aep', 'HOJE 4.aep', 'HOJE 5.aep'], 'a leitura conferiu além dos 4 dias');
			assert.strictEqual((await page.$$('#sc-claquete .recente-row')).length, 6, 'os de hoje não apareceram');

			// a busca confere só os que batem; o que se mostra fora sai da lista; digitar de novo não confere outra vez
			await page.type('#claq', 'especial', { delay: 15 });
			await page.waitForTimeout(1400);
			assert.deepStrictEqual((await pedidos()).slice(6).sort(), ['ESPECIAL A.aep', 'ESPECIAL B.aep', 'ESPECIAL C.aep'], 'a busca conferiu além dos que batem');
			assert.deepStrictEqual(await page.$$eval('#atr-list .recente-row .combo-title', (rs) => rs.map((r) => r.textContent).sort()), ['ESPECIAL A', 'ESPECIAL C'], 'o que sumiu ficou na busca');
			await page.press('#claq', 'Backspace');
			await page.type('#claq', 'l', { delay: 15 });
			await page.waitForTimeout(1200);
			assert.strictEqual((await pedidos()).length, 9, 'a mesma busca conferiu de novo antes do prazo');
			assert.ok(!(await page.$('.toast.error, .status.error')), 'apareceu erro');
			await page.context().close();
		});

		await check('RC4: com o Node do painel, só a pasta que lê e o arquivo que falta provam que sumiu; o resto só esconde', async () => {
			const page = await open(browser, 'projetista.html?mock', {
				fn: () => {
					const erro = (code) => Object.assign(new Error(code), { code: code });
					const fs = { promises: {
						stat: async (f) => {
							if (f.includes('EXISTE')) return { isFile: () => true };
							throw erro(f.includes('ACESSO') ? 'EACCES' : 'ENOENT');
						},
						readdir: async (d) => {
							if (d.includes('SEM PASTA')) throw erro('ENOENT');
							return [];
						}
					} };
					window.require = (m) => (m === 'fs' ? fs : m === 'path' ? { dirname: (f) => f.replace(/\/[^/]*$/, '') } : {});
				}
			});
			const estados = await page.evaluate(() => window.PAD_ATTRACTIONS.aepsEstado(['/v/EXISTE.aep', '/v/APAGADO.aep', '/v/SEM PASTA/APAGADO.aep', '/v/ACESSO.aep']));

			assert.deepStrictEqual(estados, { '/v/EXISTE.aep': 'existe', '/v/APAGADO.aep': 'sumiu', '/v/SEM PASTA/APAGADO.aep': 'fora', '/v/ACESSO.aep': 'fora' });
			await page.context().close();
		});

		await check('RD1: a pasta que o Node não conseguiu ler não é pasta nova, é lida de novo e não entra em laço; sem permissão, o host lê', async () => {
			for (const erro of ['ETIMEDOUT', 'EACCES', 'ENOENT']) {
				const page = await open(browser, 'projetista.html?mock', {
					fn: () => localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify({ tipos: [{ name: 'PROGRAMAS', path: '/Volumes/VFX/PROJETOS/PROGRAMAS/{atracao}', output: '/Volumes/OUT/PROGRAMAS/{atracao}', icon: 'tv' }] }))
				});

				// o disco do Node: BASTIDORES existe dentro da atração. o erro vale até window.DISCO = 'ok'
				await page.evaluate((e) => {
					window.DISCO = e;
					window.LIDAS = 0;
					window.PELO_HOST = 0;

					const host = window.PAD_MOCK_HOST.call;

					window.PAD_MOCK_HOST.call = async (m, a) => {
						if (m === 'projectFolders' && !a.names && a.list !== false) {
							window.PELO_HOST++;

							const root = String(a.path).replace(/\/+$/, '');

							return { root: root, rootName: root.split('/').pop(), exists: true, folders: /RETROSPECTIVA TESTE$/.test(root) ? [{ name: 'BASTIDORES', path: root + '/BASTIDORES' }] : [], rootFs: root, listed: true };
						}

						return host(m, a);
					};
					window.PAD_NODE.path = { join: (...a) => a.join('/'), dirname: (p) => p.replace(/\/[^/]*$/, '') };
					window.PAD_NODE.fs = { promises: {
						stat: async () => { throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' }); },
						readdir: async (p) => {
							window.LIDAS++;
							if (window.DISCO !== 'ok') throw Object.assign(new Error(window.DISCO), { code: window.DISCO });

							return /RETROSPECTIVA TESTE$/.test(p) ? [{ name: 'BASTIDORES', isDirectory: () => true, isFile: () => false }] : [];
						}
					} };
				}, erro);
				await page.click('#claq');
				await page.type('#claq', 'retrospectiva teste', { delay: 15 });
				await page.waitForTimeout(1400);
				await page.locator('#atr-list .tipo-chip', { hasText: 'PROGRAMAS' }).click();
				await page.waitForTimeout(1200);
				await page.click('#claq');
				await page.press('#claq', 'End');
				await page.type('#claq', '/bastidores', { delay: 15 });
				await page.waitForTimeout(1200);
				await page.press('#claq', 'Enter');
				await page.waitForTimeout(1500);

				const novas = () => page.$$eval('#claq-path .dest-new', (l) => l.map((b) => b.textContent));
				const lidas = await page.evaluate(() => window.LIDAS);

				await page.waitForTimeout(1000);
				assert.strictEqual(await page.evaluate(() => window.LIDAS), lidas, erro + ': a pasta é relida sem parar');
				assert.deepStrictEqual(await novas(), erro === 'ENOENT' ? ['BASTIDORES'] : [], erro);
				assert.strictEqual(await page.evaluate(() => window.PELO_HOST > 0), erro === 'EACCES', erro + ': a leitura pelo host');
				assert.strictEqual(await page.evaluate(() => document.getElementById('criar-go').disabled), false, erro + ': o botão');

				// a rede voltou: a falha não ficou guardada, e a pasta aparece na lista
				if (erro === 'ETIMEDOUT') {
					await page.evaluate(() => { window.DISCO = 'ok'; });
					await page.click('#claq');
					await page.press('#claq', 'End');
					await page.press('#claq', 'Backspace');
					await page.waitForTimeout(1200);
					assert.ok((await page.$$eval('#atr-list .combo-item', (l) => l.map((e) => e.textContent).join('|'))).includes('BASTIDORES'), 'a falha ficou guardada');
				}
				await page.context().close();
			}
		});

		await check('RD2: a pasta ainda não lida: o S.O.S. digitado vai como está (o host abre a que existe ou recusa), sem virar outra ao lado; a que existe não ganha o aviso', async () => {
			for (const erro of ['ETIMEDOUT', 'ENOENT', '']) { // '': lida, e a S.O.S. existe
				const page = await open(browser, 'projetista.html?mock', {
					fn: () => localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify({ tipos: [{ name: 'PROGRAMAS', path: '/Volumes/VFX/PROJETOS/PROGRAMAS/{atracao}', output: '/Volumes/OUT/PROGRAMAS/{atracao}', icon: 'tv' }] }))
				});

				await page.evaluate((e) => {
					const falha = async () => { throw Object.assign(new Error(e), { code: e }); };

					window.PAD_NODE.path = { join: (...a) => a.join('/'), dirname: (p) => p.replace(/\/[^/]*$/, '') };
					window.PAD_NODE.fs = { promises: { stat: falha, readdir: e ? falha : async (d) => (/TESTE$/.test(d) ? [{ name: 'S.O.S.', isDirectory: () => true, isFile: () => false }] : []) } };
				}, erro);
				await page.click('#claq');
				await page.type('#claq', 'retrospectiva teste', { delay: 15 });
				await page.waitForTimeout(1400);
				await page.locator('#atr-list .tipo-chip', { hasText: 'PROGRAMAS' }).click();
				await page.waitForTimeout(1200);

				const digita = async (texto) => {
					await page.click('#claq');
					await page.press('#claq', 'End');
					await page.type('#claq', texto, { delay: 15 });
					await page.waitForTimeout(1200);

					return page.evaluate(() => document.getElementById('claq-path').textContent);
				};

				// ENOENT: a de cima não existe, e a S.O.S. é nova: sem o ponto do fim
				assert.strictEqual(/S\.O\.S\./i.test(await digita('/s.o.s.')), erro !== 'ENOENT', erro);
				assert.strictEqual(/ficou de fora/.test(await page.$eval('#proj-status', (e) => e.textContent)), erro === 'ENOENT', erro + ': o aviso só quando algo saiu');
				assert.strictEqual(/AUX/i.test(await digita('/aux/x')), erro === 'ETIMEDOUT', erro + ': o nível do meio');
				assert.ok(!/\.\.(\/|$)/.test(await digita('/../y')), erro + ': o .. nunca entra');
				await page.context().close();
			}
		});

		await check('R12: fechar a janela no meio do pedido responde cancelado', async () => {
			const page = await open(browser, 'projetista.html?mock');

			await page.evaluate(async () => {
				await window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recR12', claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '' } });
			});
			await page.waitForTimeout(5000);

			const resposta = () => page.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedido', { para: 'projeto-feito' }).then((r) => (r && r.dados) || {}));

			assert.ok((await resposta()).termine, 'o pedido não parou aqui');
			await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
			await page.waitForTimeout(500);
			assert.strictEqual((await resposta()).cancelado, true, 'fechar a janela não cancelou o pedido');
			await page.context().close();
		});
		await check('R13: criar com o output que o host não criou: o projeto fica, o aviso também, a janela não fecha, e o pedido da janela PROMeiro recebe o criado uma vez', async () => {
			for (const aviso of ['#PAD_091 - o projeto foi salvo, mas sem output: não foi possível criar a pasta /V/OUT/X.', '']) {
				const page = await open(browser, 'projetista.html?mock');

				await page.evaluate(async (texto) => {
					const real = window.PAD_MOCK_HOST.call;

					window.FECHOU = 0;
					window.CRIOU = 0;
					window.RESPOSTAS = [];
					window.PAD_BRIDGE.closePanel = function () { window.FECHOU++; };
					window.PAD_MOCK_HOST.call = async function (method, a) {
						if (method === 'promeiroPedir' && a.para === 'projeto-feito') window.RESPOSTAS.push(a.dados);

						const res = await real.apply(this, arguments);

						if (method === 'projectCreate') {
							window.CRIOU++;
							if (texto) {
								res.warnings = [texto];
								window.PAD_MOCK_CUR.output = '';
							}
						}

						return res;
					};
					await real.call(window.PAD_MOCK_HOST, 'promeiroPedir', { para: 'projeto', dados: { producao: 'recR13', claq: 'Premio 2026 Ch Jor Esp G5', atr: 'Prêmio Rede Globo', card: '6750aa11bb22cc33dd44ee01', filme: '' } });
				}, aviso);
				await page.waitForTimeout(5000);
				await page.fill('#arq-what', 'teste r13');
				await page.waitForTimeout(600);
				await page.click('#criar-go');
				await page.waitForTimeout(12000);

				const fim = await page.evaluate(() => ({ fechou: window.FECHOU, criou: window.CRIOU, texto: document.getElementById('proj-status').textContent, editor: document.querySelector('.wz-screen:not([hidden])').id }));

				assert.strictEqual(fim.criou, 1, 'criou');
				assert.strictEqual(fim.fechou, aviso ? 0 : 1, 'fechou');
				assert.strictEqual(/sem output/.test(fim.texto) && /PAD_091/.test(fim.texto), !!aviso, fim.texto);
				assert.ok(/editor/.test(fim.editor), 'a janela não virou o editor do projeto criado: ' + fim.editor);
				await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
				await page.waitForTimeout(300);
				assert.deepStrictEqual((await page.evaluate(() => window.RESPOSTAS)).filter((r) => !r.termine).map((r) => [r.criado, r.erro, r.cancelado].map(String).join()), ['true,undefined,undefined'], 'as respostas ao pedido');
				await page.context().close();
			}
		});
		// os dados do projeto: o texto do "criado por" e as linhas do "quem salvou"
		const dadosDoProjeto = async (page) => {
			await page.click('#ed-info');
			await page.waitForTimeout(600);

			return page.evaluate(() => ({
				criado: [...document.querySelectorAll('#pd-body .pd-k')].filter((k) => k.textContent.trim() === 'criado por').map((k) => k.nextElementSibling.firstChild.textContent)[0],
				quem: [...document.querySelectorAll('#pd-body .pd-person')].map((l) => l.childNodes[1].textContent)
			}));
		};
		// o init roda no navegador: a mudança de cada caso vem em `arg`, sem variável de fora
		const projetoDosNomes = (extra) => {
			if (extra && extra.itens) window.PAD_MOCK_RECENTES_ITENS = extra.itens;
			if (extra && extra.espera) window.PAD_MOCK_RECENTES_ESPERA = extra.espera;
			window.PAD_MOCK_CUR = { oQueE: '', designer: 'JMBILLARD', criado: '2026-11-12', output: '', atracao: 'Tela Quente', root: '/Volumes/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS/NAO', file: '/Volumes/VFX/imagem/drive_l/Fileserver_1/FILMES/TITULOS/NAO/01 PROJETOS/NAO.aep', editores: [{ sigla: 'JMBILLARD', day: '2026-11-12' }, { sigla: 'TMOTA', day: '2026-11-15' }, { sigla: 'ZECA', day: '2026-11-16' }] };
		};

		await check('BA1: a atração com card seu continua em ATRAÇÕES (o índice do webhook no formato real, nomes inventados)', async () => {
			const hoje = new Date().toISOString().slice(0, 10);
			// a mesma forma do JSON da equipe (v 2: atracoes, filmes, trello), com nomes e caminhos inventados
			const indice = {
				v: 2,
				generated: new Date().toISOString(),
				atracoes: [
					{ cat: 'PROGRAMAS', name: 'Domingueira do Zeca', proj: '/Volumes/EXEMPLO/PROGRAMAS/DOMINGUEIRA DO ZECA/2026/01 PROJETOS', out: '/Volumes/EXEMPLO_OUT/PROGRAMAS/DOMINGUEIRA DO ZECA/2026', pattern: ['DOMINGUEIRA', 'DOM'] },
					{ cat: 'PROGRAMAS', name: 'Quadro da Domingueira', proj: '/Volumes/EXEMPLO/PROGRAMAS/DOMINGUEIRA DO ZECA/2026/QUADRO/01 PROJETOS', out: '/Volumes/EXEMPLO_OUT/PROGRAMAS/DOMINGUEIRA DO ZECA/2026/QUADRO', pattern: ['QUADRO'] },
					{ cat: 'ON-AIR', name: 'Horizontal', proj: '/Volumes/EXEMPLO/INSTITUCIONAL/ON AIR/01PROJETOS', out: '/Volumes/EXEMPLO_OUT/INSTITUCIONAL/HORIZONTAIS/2026', pattern: ['HORIZ', 'DOMINGO NA TV', 'SABADO NA TV'] }
				],
				filmes: [{ name: 'Efeito Dominante', year: '2019', out: '/Volumes/EXEMPLO_OUT/FILMES/TITULOS/E/EFEITO DOMINANTE' }],
				trello: [
					{ at: hoje, st: 'PRODUZINDO', atr: 'Domingueira do Zeca', des: 'Joana Moura Billard', red: 'Rita Exemplo', card: 'c0000000000000000000000a', claq: 'Domingueira(Quiz)3/1' },
					{ at: hoje, st: 'PRODUZINDO', atr: 'Domingueira do Zeca', des: 'Joana Moura Billard', red: 'Rita Exemplo', card: 'c0000000000000000000000b', claq: 'QQZ - FILME UNICO' },
					{ at: hoje, st: 'FINALIZADO', fim: true, atr: 'Domingueira do Zeca', des: 'Outra Pessoa', red: 'Rita Exemplo', card: 'c0000000000000000000000c', claq: 'DOMINGUEIRA 20/12' }
				]
			};
			// o Node do painel de mentira: o fs só lê a cópia do índice (o caminho do webhook, como no After)
			const comIndice = (texto) => {
				const fs = {
					existsSync: () => true,
					statSync: () => ({ mtimeMs: Date.now(), isFile: () => true, size: texto.length }),
					readFileSync: () => texto,
					writeFileSync: () => {},
					renameSync: () => {},
					mkdirSync: () => {},
					stat: (p, cb) => cb(new Error('sem disco')),
					readdir: (p, cb) => cb(new Error('sem disco')),
					promises: { stat: () => Promise.reject(new Error('sem disco')), access: () => Promise.reject(new Error('sem disco')) }
				};

				window.require = (nome) => {
					if (nome === 'fs') return fs;
					if (nome === 'path') return { join: (...a) => a.join('/'), dirname: (p) => p.replace(/\/[^/]*$/, ''), basename: (p) => p.split('/').pop(), sep: '/' };
					if (nome === 'os') return { homedir: () => '/Users/teste', tmpdir: () => '/tmp', hostname: () => 'MAC-TESTE', platform: () => 'darwin' };
					throw new Error('sem ' + nome);
				};
			};
			// os grupos da lista: { 'no trello': [...], 'atrações': [...], ... } com o nome de cada linha
			const grupos = (page) => page.evaluate(() => {
				const out = {};
				let atual = null;

				[...document.getElementById('atr-list').children].forEach((e) => {
					if (e.classList.contains('combo-group')) out[(atual = e.textContent.trim().toLowerCase())] = [];
					else if (atual && e.classList.contains('combo-item')) out[atual].push(e.innerText.split('\n')[0].replace(/seu$/, '').trim());
				});

				return out;
			});

			for (const termo of ['domin', 'doming', 'Domingueira', 'DOMINGUEIRA', 'zeca']) {
				const page = await open(browser, 'projetista.html?mock', { fn: comIndice, arg: JSON.stringify(indice) });

				await page.click('#claq');
				await page.type('#claq', termo, { delay: 15 });
				await page.waitForTimeout(1600);

				const g = await grupos(page);

				assert.deepStrictEqual(g['no trello'], ['DOMINGUEIRA DO ZECA', 'DOMINGUEIRA DO ZECA'], termo + ': os dois cards seus em NO TRELLO');
				assert.ok((g['atrações'] || []).includes('DOMINGUEIRA DO ZECA'), termo + ': a atração com card seu sumiu de ATRAÇÕES: ' + JSON.stringify(g));
				// a key DOMINGO NA TV do HORIZONTAL casa com o começo de "domingo"
				if (/^doming?$/.test(termo)) assert.ok(g['atrações'].includes('HORIZONTAL'), termo + ': o HORIZONTAL (pela key) sumiu');
				else assert.ok(!(g['atrações'] || []).includes('HORIZONTAL'), termo + ': o HORIZONTAL não casa');
				await page.context().close();
			}
		});

		await check('ND1: os dados do projeto mostram o nome do designer (o do projeto e o do mapa), em caixa alta; sem cadastro, o login', async () => {
			const page = await open(browser, 'projetista.html?mock=created', { fn: projetoDosNomes, arg: {} });
			const d = await dadosDoProjeto(page);

			assert.strictEqual(d.criado, 'J M BILLARD');
			assert.deepStrictEqual(d.quem, ['ZECA', 'TÂNIA MOTA', 'J M BILLARD']);
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CUR.designer), 'JMBILLARD', 'o metadado do projeto mudou');
			await page.context().close();
		});

		await check('ND2: a resposta sem o mapa (o n8n): o nome de cada projeto vale; quem não aparece fica pelo login', async () => {
			const page = await open(browser, 'projetista.html?mock=created', { fn: projetoDosNomes, arg: { itens: [{ aep: '/Volumes/VFX/X/01_PROJETOS/A.aep', horas: 1 }] } });
			const d = await dadosDoProjeto(page);

			assert.strictEqual(d.criado, 'J M BILLARD');
			assert.deepStrictEqual(d.quem, ['ZECA', 'TMOTA', 'J M BILLARD']);
			await page.context().close();
		});

		await check('ND3: sem rede (os recentes não leram): o login, como antes', async () => {
			const page = await open(browser, 'projetista.html?mock=created&mock=recentesfora', { fn: projetoDosNomes, arg: {} });
			const d = await dadosDoProjeto(page);

			assert.strictEqual(d.criado, 'JMBILLARD');
			assert.deepStrictEqual(d.quem, ['ZECA', 'TMOTA', 'JMBILLARD']);
			await page.context().close();
		});

		await check('ND4: o nome que chega depois de abrir a tela entra sozinho na tela aberta', async () => {
			const page = await open(browser, 'projetista.html?mock=created', { fn: projetoDosNomes, arg: { espera: 2500 } });
			const d = await dadosDoProjeto(page);

			assert.strictEqual(d.criado, 'JMBILLARD', 'o nome apareceu antes da leitura');
			await page.waitForTimeout(3500);
			assert.strictEqual(await page.evaluate(() => [...document.querySelectorAll('#pd-body .pd-person')].map((l) => l.childNodes[1].textContent).join('|')), 'ZECA|TÂNIA MOTA|J M BILLARD');
			await page.context().close();
		});

		await check('U7: o Criar projeto e o Salvar do editor mostram o atalho Ctrl+Enter', async () => {
			let page = await open(browser, 'projetista.html?mock');

			assert.strictEqual(await page.getAttribute('#criar-go', 'title'), 'Ctrl+Enter');
			await page.context().close();
			page = await open(browser, 'projetista.html?mock=created');
			assert.strictEqual(await page.getAttribute('#ed-save', 'title'), 'Ctrl+Enter');
			await page.context().close();
		});

		await check('PAD_090: o aviso "escolha a atração do projeto" sai quando a atração é escolhida (semente 9516)', async () => {
			const page = await open(browser, 'projetista.html?mock');
			const estado = () => page.evaluate(() => ({ st: document.getElementById('proj-status').textContent, desligado: document.getElementById('criar-go').disabled }));

			// a pasta do projeto lida pelo disco e a leitura dos planos sem a lista (como a rede do estúdio)
			await page.evaluate(() => {
				const host = PAD_MOCK_HOST.call;

				PAD_MOCK_HOST.call = async (m, a) => {
					const r = await host(m, a);

					if (m !== 'projectPlan' || a.list) return r;

					return Object.assign(r, { listed: false, projectsFs: (a.path || '') + '/01_PROJETOS', existing: [] });
				};
				PAD_NODE.path = { join: (...a) => a.join('/') };

				const FS = { promises: { readdir: () => Promise.resolve([{ name: 'Outro Vt.aep', isFile: () => true, isDirectory: () => false }]), stat: async () => ({ mtimeMs: Date.now() }) } };

				Object.defineProperty(PAD_NODE, 'fs', { configurable: true, get: () => (/attractions\.js/.test(new Error().stack) ? null : FS) });
			});
			await page.click('#claq');
			await page.keyboard.type('domingao com huck');
			if (await page.isVisible('#arq-what')) {
				await page.click('#arq-what');
				await page.keyboard.type('vt');
			}
			await page.waitForTimeout(400);
			await page.keyboard.press('Escape');
			await page.waitForTimeout(150);
			await page.keyboard.press('Enter'); // o Enter no "o que é" ainda sem atração escolhida: pede a atração
			await page.waitForTimeout(150);
			assert.ok(/PAD_090/.test((await estado()).st), 'o aviso não apareceu: o caso não chegou ao estado do achado');
			await page.keyboard.press('Enter');
			await page.waitForTimeout(30);
			await page.keyboard.press('Escape'); // a atração é escolhida
			await page.waitForTimeout(800);

			const fim = await estado();

			assert.strictEqual(fim.desligado, false, 'a atração não foi escolhida');
			assert.ok(!/PAD_090/.test(fim.st), 'o aviso ficou no rodapé com a atração escolhida: ' + fim.st);
			await page.context().close();
		});

		await check('PAD_090 (editor): o aviso "escolha a atração" sai quando a atração é digitada ou escolhida', async () => {
			const page = await open(browser, 'projetista.html?mock=created');
			const aviso = () => page.evaluate(() => document.getElementById('proj-status').textContent);

			await page.fill('#ed-atracao', '');
			await page.click('#ed-save');
			await page.waitForFunction(() => /PAD_090/.test(document.getElementById('proj-status').textContent));
			await page.fill('#ed-atracao', 'domingao');
			await page.waitForTimeout(300);
			assert.ok(!/PAD_090/.test(await aviso()), 'digitada: o aviso ficou: ' + (await aviso()));
			await page.fill('#ed-atracao', '');
			await page.click('#ed-save');
			await page.waitForFunction(() => /PAD_090/.test(document.getElementById('proj-status').textContent));
			await page.fill('#ed-atracao', 'domingao com');
			await page.waitForSelector('#ed-atr-list .combo-item');
			await page.locator('#ed-atr-list .combo-item').first().click();
			await page.waitForTimeout(300);
			assert.ok(!/PAD_090/.test(await aviso()), 'escolhida na lista: o aviso ficou: ' + (await aviso()));
			await page.context().close();
		});

		await check('NW1: o nome que o Windows não aceita não entra no caminho, e o aviso diz; a recusa do host sai com o plano bom', async () => {
			const page = await festaAnual(browser, new Date().getFullYear());
			const tela = () => page.evaluate(() => [document.getElementById('claq-path').textContent, document.getElementById('proj-status').textContent]);

			await page.click('#claq');
			await page.press('#claq', 'End');
			await page.type('#claq', '/nul', { delay: 15 });
			await page.waitForTimeout(900);
			assert.ok(!/NUL/.test((await tela())[0]) && /o Windows reserva/.test((await tela())[1]), (await tela()).join(' | '));

			await page.type('#claq', 'o x.', { delay: 15 });
			await page.waitForTimeout(900);
			assert.ok(/NULO X(?!\.)/.test((await tela())[0]) && /nem ponto no fim/.test((await tela())[1]), (await tela()).join(' | '));
			await page.press('#claq', 'Backspace');
			await page.waitForTimeout(900);
			assert.strictEqual((await tela())[1], '');

			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = function (method, a) {
					if (method === 'projectPlan' && /RUIM/.test(a.path)) return Promise.reject(new Error('#PAD_193 - projeto: a pasta "CON" não pode ser criada.'));

					return real.apply(this, arguments);
				};
			});
			await page.type('#claq', ' ruim', { delay: 15 });
			await page.waitForTimeout(1200);
			assert.ok(/a pasta "CON"/.test((await tela())[1]), 'sem a recusa: ' + (await tela()).join(' | '));
			for (let i = 0; i < 5; i++) await page.press('#claq', 'Backspace');
			await page.waitForTimeout(1200);
			assert.strictEqual((await tela())[1], '', 'a recusa ficou');
			await page.context().close();
		});

		// as linhas da lista de um campo
		const linhaDe = (page, lista, nome) => page.locator(lista + ' .combo-item', { hasText: nome }).first();
		const noCampo = async (texto) => {
			const page = await open(browser, 'projetista.html?mock');

			await page.click('#claq');
			await page.type('#claq', texto, { delay: 15 });
			await page.waitForTimeout(1200);

			return page;
		};

		await check('CD1: o clique duplo numa pasta da lista entra nela uma vez (com e sem pastas dentro; a nova pasta)', async () => {
			// 120 ms: a lista de antes ainda na tela; 400 ms: já a lista de dentro da pasta
			for (const pausa of [120, 400]) {
				for (const [texto, linha, campo] of [
					['domingao com huck/', 'DANÇA DOS FAMOSOS', 'domingao com huck/DANÇA DOS FAMOSOS/'],
					['domingao com huck/', 'VIDEOSHOW', 'domingao com huck/VIDEOSHOW'],
					['domingao com huck/zzz', 'nova pasta', 'domingao com huck/ZZZ']
				]) {
					const page = await noCampo(texto);

					await doisCliques(page, linhaDe(page, '#atr-list', linha), pausa);
					assert.strictEqual(await page.inputValue('#claq'), campo, linha + ', ' + pausa + ' ms');
					await page.context().close();
				}
			}
		});

		await check('CD2: a rede lenta: clicar de novo (sem ser duplo) na lista de antes não repete a pasta; em outra linha, troca', async () => {
			for (const outra of ['DANÇA DOS FAMOSOS', 'VIDEOSHOW']) {
				const page = await noCampo('domingao com huck/');

				// a leitura das pastas de dentro demora: a lista de antes fica na tela
				await page.evaluate(() => {
					const real = window.PAD_MOCK_HOST.call;

					window.PAD_MOCK_HOST.call = async function (method) {
						if (method === 'projectFolders') await new Promise((r) => setTimeout(r, 1500));

						return real.apply(this, arguments);
					};
				});
				await linhaDe(page, '#atr-list', 'DANÇA DOS FAMOSOS').click();
				await page.waitForTimeout(700);
				await linhaDe(page, '#atr-list', outra).click();
				await page.waitForTimeout(200);
				assert.strictEqual(await page.inputValue('#claq'), 'domingao com huck/' + outra + '/');
				await page.context().close();
			}
		});

		await check('CD3: o clique duplo no output e no editor também entra uma vez na pasta', async () => {
			for (const pausa of [40, 400]) {
				let page = await noCampo('domingao com huck');

				await page.press('#claq', 'Enter');
				await page.waitForTimeout(500);
				await page.press('#claq', 'Enter');
				await page.waitForTimeout(900);
				await page.keyboard.press('Escape');
				await page.waitForTimeout(500);
				await page.click('#out-card');
				await page.waitForTimeout(900);
				await doisCliques(page, linhaDe(page, '#out-list', 'DANÇA DOS FAMOSOS'), pausa);
				assert.strictEqual(await page.inputValue('#out-in'), 'DANÇA DOS FAMOSOS/', 'output, ' + pausa + ' ms');
				await page.context().close();

				page = await open(browser, 'projetista.html?mock=created');
				await page.fill('#ed-atracao', 'domingao com huck/');
				await page.waitForTimeout(1200);
				await doisCliques(page, linhaDe(page, '#ed-atr-list', 'DANÇA DOS FAMOSOS'), pausa);
				assert.strictEqual(await page.inputValue('#ed-atracao'), 'domingao com huck/DANÇA DOS FAMOSOS/', 'editor, ' + pausa + ' ms');
				await page.context().close();
			}
		});

		await check('CD4: um clique por nível, rápido, continua descendo; a pasta com o mesmo nome dentro (A/A) continua valendo', async () => {
			let page = await noCampo('domingao com huck/');

			await linhaDe(page, '#atr-list', 'DANÇA DOS FAMOSOS').click();
			await linhaDe(page, '#atr-list', 'SEMIFINAL').click(); // assim que aparece
			await page.waitForTimeout(1200);
			assert.strictEqual(await page.inputValue('#claq'), 'domingao com huck/DANÇA DOS FAMOSOS/SEMIFINAL');
			await page.context().close();

			page = await noCampo('domingao com huck/videoshow/videoshow');
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(900);
			assert.ok(/\/VIDEOSHOW\/VIDEOSHOW\/01 PROJETOS/.test(await page.textContent('#claq-path')), await page.textContent('#claq-path'));
			await page.context().close();
		});

		// troca o texto do campo de uma vez (colar por cima)
		const colar = (page, campo, texto) => page.evaluate(([s, t]) => {
			const i = document.querySelector(s);

			i.focus();
			i.value = t;
			i.dispatchEvent(new Event('input', { bubbles: true }));
		}, [campo, texto]);
		// a leitura das pastas demora: a lista de antes ficaria na tela
		const redeLenta = (page, ms) => page.evaluate((espera) => {
			const real = window.PAD_MOCK_HOST.call;

			window.PAD_MOCK_HOST.call = async function (method) {
				if (method === 'projectFolders') await new Promise((r) => setTimeout(r, espera));

				return real.apply(this, arguments);
			};
		}, ms);
		// clica na linha, se ela ainda estiver na lista (o elemento de agora, sem esperar)
		const clicaSeHouver = (page, lista, nome) => page.evaluate(([l, n]) => {
			const it = Array.from(document.querySelectorAll(l + ' .combo-item')).find((e) => e.textContent.indexOf(n) >= 0);

			if (it) it.click();
		}, [lista, nome]);
		const noOutput = async (texto) => {
			const page = await noCampo('domingao com huck');

			await page.press('#claq', 'Enter');
			await page.waitForTimeout(500);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(900);
			await page.keyboard.press('Escape');
			await page.waitForTimeout(500);
			await page.fill('#arq-what', 'servico');
			await page.click('#out-card');
			await page.waitForTimeout(900);
			if (texto) {
				await colar(page, '#out-in', texto);
				await page.waitForTimeout(900);
			}

			return page;
		};
		const noEditor = async (texto) => {
			const page = await open(browser, 'projetista.html?mock=created');

			await page.fill('#ed-atracao', texto);
			await page.waitForTimeout(1300);

			return page;
		};

		await check('LM1: o Enter vale para a última linha usada, setas ou mouse, e só ela fica realçada; o mouse parado ou a lista que rola não marcam', async () => {
			const realcadas = (page, lista) => page.evaluate((l) => {
				const fundo = (e) => getComputedStyle(e).backgroundColor;
				const linhas = Array.from(document.querySelectorAll(l + ' .combo-item:not(.is-on)')).filter((e) => e.offsetParent);

				return linhas.filter((e) => fundo(e) !== 'rgba(0, 0, 0, 0)').map((e) => e.querySelector('.combo-title').textContent);
			}, lista);
			const nome = (page, lista, i) => page.evaluate(([l, n]) => Array.from(document.querySelectorAll(l + ' .combo-item:not(.is-on)')).filter((e) => e.offsetParent)[n].querySelector('.combo-title').textContent, [lista, i]);
			const sobre = async (page, lista, i) => {
				const r = await page.locator(lista + ' .combo-item:not(.is-on)').nth(i).boundingBox();

				await page.mouse.move(r.x + 30, r.y + r.height / 2 - 3);
				await page.mouse.move(r.x + 34, r.y + r.height / 2);
				await page.waitForTimeout(250);
			};

			for (const [abre, campo, lista] of [
				[() => noCampo('domingao com huck/DANÇA DOS FAMOSOS/'), '#claq', '#atr-list'],
				[() => noOutput('DANÇA DOS FAMOSOS/'), '#out-in', '#out-list'],
				[() => noEditor('domingao com huck/DANÇA DOS FAMOSOS/'), '#ed-atracao', '#ed-atr-list']
			]) {
				const page = await abre();
				const antes = await page.inputValue(campo);

				// o mouse parado em cima, e a seta: a da seta
				await page.focus(campo);
				await sobre(page, lista, 1);
				assert.strictEqual(await page.evaluate((l) => document.querySelectorAll(l + ' .is-hover').length, lista), 0, campo + ': o mouse sozinho marcou');
				await page.press(campo, 'ArrowDown');
				await page.waitForTimeout(250);
				assert.deepStrictEqual(await realcadas(page, lista), [await nome(page, lista, 0)], campo + ': a seta');
				// um mousemove sem movimento (a lista rolou por baixo): nada muda
				await page.evaluate((l) => Array.from(document.querySelectorAll(l + ' .combo-item:not(.is-on)'))[1].dispatchEvent(new MouseEvent('mousemove', { bubbles: true })), lista);
				assert.deepStrictEqual(await realcadas(page, lista), [await nome(page, lista, 0)], campo + ': sem movimento');
				// o mouse anda: a dele, também depois de sair da lista
				await sobre(page, lista, 1);
				assert.deepStrictEqual(await realcadas(page, lista), [await nome(page, lista, 1)], campo + ': o mouse');
				await page.mouse.move(2, 2);
				await page.waitForTimeout(250);
				assert.deepStrictEqual(await realcadas(page, lista), [await nome(page, lista, 1)], campo + ': o mouse saiu');

				const escolhida = await nome(page, lista, 1);

				await page.press(campo, 'Enter');
				await page.waitForTimeout(1200);

				const depois = await page.inputValue(campo);

				assert.ok(depois !== antes && (escolhida === 'nova pasta' || depois.includes(escolhida)), campo + ': ' + escolhida + ' → ' + depois);
				await page.context().close();
			}

			// só o mouse por cima, sem setas: o Enter continua o do texto digitado
			const page = await noCampo('domingao');

			await sobre(page, '#atr-list', 2);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(600);
			assert.ok(await page.evaluate(() => /DOMING/.test(document.querySelector('#atr-list .is-hover').textContent)), 'o Enter não foi o do texto');
			assert.strictEqual((await realcadas(page, '#atr-list')).length, 1, 'a que o Enter marcou e a do mouse parado');
			await page.context().close();
		});

		await check('CD5: outra atração colada por cima, ou outra pasta de output: nenhuma pasta da de antes entra', async () => {
			for (const [abre, campo, lista] of [[noCampo, '#claq', '#atr-list'], [noEditor, '#ed-atracao', '#ed-atr-list']]) {
				const page = await abre('domingao com huck/DANÇA DOS FAMOSOS/');

				await redeLenta(page, 1500);
				assert.ok(await linhaDe(page, lista, 'SEMIFINAL').count(), 'a cena não abriu: ' + campo);
				await colar(page, campo, 'video show/');
				await clicaSeHouver(page, lista, 'SEMIFINAL');
				assert.strictEqual(await page.inputValue(campo), 'video show/', campo);
				if (campo === '#ed-atracao') {
					await page.keyboard.press('Tab');
					assert.strictEqual(await page.inputValue(campo), 'video show/', campo + ' (Tab)');
				}
				await page.context().close();
			}

			for (const [linha, campo] of [['SEMANA 1', ''], ['pasta com o o que', 'SERVICO/']]) {
				const page = await noOutput('DANÇA DOS FAMOSOS/');

				await redeLenta(page, 3000);
				await page.evaluate(() => { PAD_BRIDGE.pickFolder = () => '/Volumes/OUT/OUTRA'; });
				await linhaDe(page, '#out-list', 'outra pasta').click();
				await page.waitForTimeout(400);
				await page.click('#out-card');
				await clicaSeHouver(page, '#out-list', linha);
				assert.strictEqual(await page.inputValue('#out-in'), campo, 'output: ' + linha);
				await page.waitForTimeout(4500);
				assert.ok(!/DANÇA/.test(await page.textContent('#out-card')), await page.textContent('#out-card'));
				await page.context().close();
			}
		});

		await check('CD6: o Tab no output e no editor espera a lista do texto de agora: nada do digitado se perde', async () => {
			for (const espera of [0, 1000]) {
				let page = await noOutput();

				await redeLenta(page, espera);
				await page.type('#out-in', 'XPTO/');
				await page.keyboard.press('Tab');
				await page.waitForTimeout(espera + 1500);
				assert.strictEqual(await page.inputValue('#out-in'), 'XPTO/', 'output, a pasta nova');
				await colar(page, '#out-in', 'DANÇA DOS FAMOSOS/');
				await page.keyboard.press('Tab');
				await page.waitForTimeout(espera + 1500);
				assert.strictEqual(await page.inputValue('#out-in'), 'DANÇA DOS FAMOSOS/SEMANA 1/', 'output, completa com a pasta de dentro');
				await page.context().close();

				page = await noEditor('domingao com huck/');
				await redeLenta(page, espera);
				await page.focus('#ed-atracao');
				await page.press('#ed-atracao', 'End');
				await page.type('#ed-atracao', 'XPTO/');
				await page.keyboard.press('Tab');
				await page.waitForTimeout(espera + 1800);
				assert.strictEqual(await page.inputValue('#ed-atracao'), 'domingao com huck/XPTO/', 'editor, a pasta nova');
				await colar(page, '#ed-atracao', 'domingao com huck/DANÇA DOS FAMOSOS/');
				await page.keyboard.press('Tab');
				await page.waitForTimeout(espera + 1800);
				assert.strictEqual(await page.inputValue('#ed-atracao'), 'domingao com huck/DANÇA DOS FAMOSOS/ESTREIA/', 'editor, completa');
				await page.context().close();
			}
		});

		await check('CD7: digitando dentro da mesma atração, a lista não pisca (nenhum "procurando…" no meio)', async () => {
			for (const [abre, campo, lista] of [[noCampo, '#claq', '#atr-list'], [noEditor, '#ed-atracao', '#ed-atr-list']]) {
				const page = await abre('domingao com huck/');

				await redeLenta(page, 400);
				await page.evaluate((l) => {
					const node = document.querySelector(l);

					window.PISCOU = false;
					new MutationObserver(() => { if (/procurando/.test(node.textContent)) window.PISCOU = true; }).observe(node, { childList: true, subtree: true });
				}, lista);
				await page.focus(campo);
				await page.press(campo, 'End');
				await page.type(campo, 'dança dos famosos/semi', { delay: 60 });
				await page.waitForTimeout(1800);
				assert.strictEqual(await page.evaluate(() => window.PISCOU), false, campo);
				assert.ok(await linhaDe(page, lista, 'SEMIFINAL').count(), 'sem a pasta de dentro');
				await page.context().close();
			}
		});

		// o Criar e o Salvar com a leitura do texto de agora ainda no ar
		const criado = (page) => page.evaluate(() => {
			const c = window.PAD_MOCK_CREATE;

			return c ? { path: c.path, quadro: c.quadro, output: c.output, vezes: window.VEZES } : null;
		});
		const salvo = (page) => page.evaluate(() => {
			const a = window.PAD_MOCK_SAVE;

			return a ? { atracao: a.atracao, quadro: a.quadro, root: a.root, output: a.output, vezes: window.VEZES } : null;
		});
		// conta as gravações e zera as da cena
		const contaGravacoes = (page) => page.evaluate(() => {
			const real = window.PAD_MOCK_HOST.call;

			window.VEZES = 0;
			window.PAD_MOCK_CREATE = null;
			window.PAD_MOCK_SAVE = null;
			window.PAD_MOCK_HOST.call = async function (method) {
				if (/^project(Create|Save|OpenFile)$/.test(method)) window.VEZES++;

				return real.apply(this, arguments);
			};
		});
		const avisoDoRodape = (page) => page.textContent('#proj-status');
		// o clique de verdade no botão, mesmo ocupado (nada de esperar ele voltar)
		const clica = (page, botao) => page.click(botao, { force: true, noWaitAfter: true, timeout: 2000 });
		const noQuadro = async () => {
			const page = await noCampo('domingao com huck/DANÇA DOS FAMOSOS');

			await page.press('#claq', 'Enter');
			await page.waitForTimeout(1600);
			await page.fill('#arq-what', 'teste');
			await page.waitForTimeout(300);
			await contaGravacoes(page);

			return page;
		};
		const noQuadroDoEditor = async () => {
			const page = await noEditor('domingao com huck/DANÇA DOS FAMOSOS');

			await page.press('#ed-atracao', 'Enter');
			await page.waitForTimeout(900);
			await contaGravacoes(page);

			return page;
		};

		await check('CS1: colar outro projeto e Criar logo (clique ou Ctrl+Enter): cria no do texto de agora, uma vez só', async () => {
			for (const espera of [0, 1500]) {
				for (const [texto, pasta] of [['premio rede globo/ABC', /PREMIO REDE GLOBO\/\d+\/ABC$/], ['domingao com huck/VIDEOSHOW', /DOMINGAO COM HUCK\/\d+\/VIDEOSHOW$/]]) {
					// (no teclado: o Enter recolhe sem esperar as pastas, e o Ctrl+Enter vem logo atrás)
					for (const tecla of /VIDEOSHOW/.test(texto) ? [false, true] : [false]) {
						const page = await noQuadro();
						const cena = [texto, espera, tecla ? 'Ctrl+Enter' : 'clique'].join(' · ');

						await redeLenta(page, espera);
						await colar(page, '#claq', tecla ? texto + '/' : texto);
						if (tecla) {
							await page.press('#claq', 'Enter');
							assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'arq-what', cena);
							await page.keyboard.press('Control+Enter');
							await page.keyboard.press('Control+Enter');
						} else {
							await clica(page, '#criar-go');
							assert.strictEqual(await page.textContent('#criar-go'), 'Criando…', cena);
							assert.ok(await page.isDisabled('#criar-go'), cena + ': o botão aceita outro clique');
							await clica(page, '#criar-go').catch(() => { });
						}
						await page.waitForTimeout(espera * 2 + 1500);

						const c = await criado(page);

						assert.ok(c, cena + ': não criou · ' + await avisoDoRodape(page));
						assert.ok(pasta.test(c.path) && pasta.test(c.output), cena + ': ' + c.path + ' · ' + c.output);
						assert.strictEqual(c.vezes, 1, cena);
						await page.context().close();
					}
				}
			}
		});

		await check('CS2: Criar logo depois de colar uma atração que a busca não acha: nada é criado, e o aviso pede a atração', async () => {
			for (const texto of ['video show/ABC', 'video show/']) {
				const page = await noQuadro();

				await colar(page, '#claq', texto);
				await clica(page, '#criar-go');
				await page.waitForTimeout(1800);
				assert.strictEqual(await criado(page), null, texto);
				assert.ok(/PAD_090/.test(await avisoDoRodape(page)), await avisoDoRodape(page));
				assert.strictEqual(await page.textContent('#criar-go'), 'Criar projeto');
				await page.context().close();
			}
		});

		await check('CS3: o texto trocado na espera é o que vale; outra tela (ou o campo limpo) cancela', async () => {
			let page = await noQuadro();

			await redeLenta(page, 1200);
			await colar(page, '#claq', 'domingao com huck/VIDEOSHOW');
			await clica(page, '#criar-go');
			await page.waitForTimeout(300);
			await colar(page, '#claq', 'premio rede globo/ABC');
			await page.waitForTimeout(5000);
			assert.ok(/PREMIO REDE GLOBO\/\d+\/ABC$/.test((await criado(page)).path));
			assert.strictEqual((await criado(page)).vezes, 1);
			await page.context().close();

			page = await noQuadro();
			await redeLenta(page, 2500);
			await colar(page, '#claq', 'premio rede globo/ABC');
			await clica(page, '#criar-go');
			await page.waitForTimeout(200);
			// outro projeto, salvo, aberto no After: a janela vai para o editor dele
			await page.evaluate(() => { window.PAD_MOCK_CUR = { oQueE: '', designer: 'JMBILLARD', editores: [], atracao: 'Festa Anual', root: '/Volumes/X/FESTA ANUAL', output: '', file: '/Volumes/X/FESTA ANUAL/01 PROJETOS/FESTA ANUAL.aep' }; });
			await page.waitForTimeout(5500);
			assert.ok(await page.isVisible('#sc-editor'), 'a cena não trocou de projeto');
			assert.strictEqual(await criado(page), null, 'criou depois de trocar de projeto');
			await page.context().close();
		});

		await check('CS4: a leitura que falha ou nunca volta: nada é gravado, o aviso aparece e o botão volta; a pasta nova continua podendo', async () => {
			for (const [abre, campo, botao, gravou, nome] of [[noQuadro, '#claq', '#criar-go', criado, 'Criar projeto'], [noQuadroDoEditor, '#ed-atracao', '#ed-save', salvo, 'Salvar']]) {
				for (const modo of ['falha', 'nunca']) {
					const page = await abre();

					await page.evaluate((m) => {
						const real = window.PAD_MOCK_HOST.call;

						window.QUEBRADA = true;
						window.PAD_MOCK_HOST.call = async function (method) {
							if (method === 'projectFolders' && window.QUEBRADA) {
								if (m === 'nunca') return new Promise(() => { });
								throw new Error('EIO: i/o error');
							}

							return real.apply(this, arguments);
						};
					}, modo);
					await colar(page, campo, 'premio rede globo/ABC');
					await clica(page, botao);
					await page.waitForTimeout(modo === 'nunca' ? 16500 : 2500);
					assert.strictEqual(await gravou(page), null, campo + ' · ' + modo);
					assert.ok(/a pasta não respondeu: nada foi (criado|salvo)\. tente de novo · PAD_194/.test(await avisoDoRodape(page)), await avisoDoRodape(page));
					assert.strictEqual(await page.textContent(botao), nome);
					assert.ok(!await page.isDisabled(botao), 'o botão não voltou: ' + campo + ' · ' + modo);

					// a rede voltou: o clique lê de novo, e a pasta que não existe é criada
					await page.evaluate(() => { window.QUEBRADA = false; });
					await clica(page, botao);
					await page.waitForTimeout(2500);

					const g = await gravou(page);

					assert.ok(g && /PREMIO REDE GLOBO\/\d+\/ABC$/.test(g.path || g.root), campo + ' · ' + modo + ': ' + JSON.stringify(g) + ' · ' + await avisoDoRodape(page));
					assert.strictEqual(g.vezes, 1);
					await page.context().close();
				}
			}
		});

		await check('CS11: um nome de pasta que não vale (CON) no campo, no editor ou no output: Criar e Salvar não gravam na de cima, e o aviso dele aparece', async () => {
			const recusado = /o Windows reserva CON/;

			for (const [abre, campo, botao, gravou] of [[noQuadro, '#claq', '#criar-go', criado], [noQuadroDoEditor, '#ed-atracao', '#ed-save', salvo]]) {
				// logo depois de digitar (também no meio do caminho); com a leitura já feita; e recolhido com o Enter
				for (const [texto, modo] of [['CON', 'logo'], ['CON/ABC', 'logo'], ['CON', 'lido'], ['NUL', 'enter'], ['?*', 'enter']]) {
					const page = await abre();
					const cena = campo + ' · ' + texto + ' · ' + modo;

					await redeLenta(page, 300);
					await colar(page, campo, 'domingao com huck/' + texto);
					if (modo === 'enter') await page.press(campo, 'Enter');
					if (modo !== 'logo') await page.waitForTimeout(1800);
					await clica(page, botao);
					await page.waitForTimeout(2500);
					assert.strictEqual(await gravou(page), null, cena + ': ' + JSON.stringify(await gravou(page)));
					assert.ok(recusado.test(await avisoDoRodape(page)), cena + ': ' + await avisoDoRodape(page));
					assert.ok(!await page.isDisabled(botao), cena + ': o botão não voltou');

					// trocado por um nome que vale: grava, e nele
					await colar(page, campo, 'domingao com huck/ABC');
					await clica(page, botao);
					await page.waitForTimeout(2500);

					const g = await gravou(page);

					assert.ok(g && /\/ABC$/.test(g.path || g.root), cena + ': ' + JSON.stringify(g));
					await page.context().close();
				}
			}

			for (const modo of ['logo', 'enter']) {
				const page = await noOutput();

				await contaGravacoes(page);
				await page.type('#out-in', 'NUL');
				if (modo === 'enter') {
					await page.press('#out-in', 'Enter');
					await page.waitForTimeout(900);
				}
				await clica(page, '#criar-go');
				await page.waitForTimeout(1500);
				assert.strictEqual(await criado(page), null, 'output · ' + modo);
				assert.ok(recusado.test(await avisoDoRodape(page)), 'output: ' + await avisoDoRodape(page));
				assert.ok(await page.isVisible('#out-in'), 'o campo do output não apareceu');
				await page.context().close();
			}
		});

		await check('SE1: editor: outra atração só digitada não salva: o campo pede a escolha na lista; escolhida, salva na pasta dela', async () => {
			const aberta = (page) => page.isVisible('#ed-atr-list');

			for (const [texto, enter] of [['domingao com huck', false], ['domingao com huck', true], ['ZZZ QWE', false]]) {
				const page = await noEditor(texto);

				await contaGravacoes(page);
				if (enter) {
					await page.press('#ed-atracao', 'Enter'); // fica com o digitado e fecha a lista
					await page.waitForTimeout(400);
					await page.press('#ed-atracao', 'Enter');
				} else await clica(page, '#ed-save');
				await page.waitForTimeout(1500);
				assert.strictEqual(await salvo(page), null, texto + ' gravou');
				assert.ok(/escolha a atração do projeto/.test(await avisoDoRodape(page)), texto + ' ' + enter + ': o aviso é "' + await avisoDoRodape(page) + '"');
				assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'ed-atracao');
				assert.ok(await aberta(page), 'a lista não abriu');

				// a escolha: a do índice (o Tab) ou, sem ela, o chip do tipo da atração nova
				if (/ZZZ/.test(texto)) await page.locator('#ed-atr-list .tipo-chip', { hasText: 'PROGRAMAS' }).first().click();
				else await page.press('#ed-atracao', 'Tab');
				await page.waitForTimeout(1500);
				await clica(page, '#ed-save');
				await page.waitForTimeout(1500);

				const foi = await salvo(page);

				assert.ok(foi && foi.vezes === 1 && foi.root.toUpperCase().includes(texto.toUpperCase()), texto + ': ' + JSON.stringify(foi));
				await page.context().close();
			}
		});

		await check('SE3: editor: atração nova só digitada, com a pasta do projeto escolhida à mão, salva nessa pasta; sem ela, pede a escolha', async () => {
			const page = await open(browser, 'projetista.html?mock=created');

			await page.evaluate(() => {
				PAD_BRIDGE.closePanel = () => {};
				PAD_BRIDGE.pickFolder = () => '/Volumes/MAO/NOVA';
			});
			await page.fill('#ed-atracao', 'ATRACAO NOVA');
			await page.waitForTimeout(1200);
			await page.evaluate(() => document.getElementById('ed-save').click());
			await page.waitForTimeout(1200);
			assert.ok(/PAD_090/.test(await avisoDoRodape(page)) && !(await page.evaluate(() => window.PAD_MOCK_SAVE)), await avisoDoRodape(page));
			await page.evaluate(() => document.getElementById('ed-root').click());
			await page.waitForTimeout(300);
			await page.evaluate(() => document.getElementById('ed-save').click());
			await page.waitForTimeout(1800);
			assert.deepStrictEqual(await page.evaluate(() => window.PAD_MOCK_SAVE && [window.PAD_MOCK_SAVE.atracao, window.PAD_MOCK_SAVE.root]), ['ATRACAO NOVA', '/Volumes/MAO/NOVA']);
			await page.context().close();
		});

		await check('SE2: editor: a atração do projeto não mexida, ou digitada de novo, salva direto; depois de escolher outra, a pasta seria a dela', async () => {
			const page = await open(browser, 'projetista.html?mock=created');
			const [campo, root] = await page.evaluate(() => [document.getElementById('ed-atracao').value, document.getElementById('ed-root').value.replace(/\u200E/g, '')]);
			const atracao = campo.split('/')[0];

			await contaGravacoes(page);
			await page.fill('#ed-atracao', 'domingao com huck');
			await page.waitForTimeout(1200);
			await page.fill('#ed-atracao', atracao.toLowerCase());
			await clica(page, '#ed-save');
			await page.waitForTimeout(1500);
			assert.ok((await salvo(page)) && root.includes((await salvo(page)).root.split('/').slice(-2).join('/')), root + ' ' + JSON.stringify(await salvo(page)));
			await page.context().close();

			const outra = await noEditor('domingao com huck');

			await contaGravacoes(outra);
			await outra.press('#ed-atracao', 'Tab');
			await outra.waitForTimeout(1500);
			await outra.fill('#ed-atracao', atracao);
			await clica(outra, '#ed-save');
			await outra.waitForTimeout(1500);
			assert.strictEqual(await salvo(outra), null);
			await outra.context().close();
		});

		await check('CS15: o Esc com o Enter ou o Tab à espera das pastas: o digitado fica como está (output e editor)', async () => {
			for (const tecla of ['Enter', 'Tab']) {
				for (const [abre, campo, texto] of [[() => noOutput(), '#out-in', 'DANÇA DOS FAMOSOS/SEM'], [() => noEditor('domingao com huck/'), '#ed-atracao', 'domingao com huck/DANÇA DOS FAMOSOS/sem']]) {
					const page = await abre();

					await redeLenta(page, 1200);
					await colar(page, campo, texto);
					await page.press(campo, tecla);
					await page.waitForTimeout(100);
					await page.press(campo, 'Escape');
					await page.waitForTimeout(4000);
					assert.strictEqual(await page.inputValue(campo), texto, campo + ' ' + tecla);
					await page.context().close();
				}
			}
		});

		await check('CS14: "..", "." ou só "?*" (o nome que some inteiro) também não gravam na pasta de cima; só espaços ou a barra continuam sem subpasta', async () => {
			const recusado = /o que não vale ficou de fora/;

			for (const [abre, campo, botao, gravou] of [[noQuadro, '#claq', '#criar-go', criado], [noQuadroDoEditor, '#ed-atracao', '#ed-save', salvo]]) {
				for (const [texto, modo] of [['..', 'logo'], ['.', 'enter'], ['ABC/..', 'enter']]) {
					const page = await abre();

					await colar(page, campo, 'domingao com huck/' + texto);
					if (modo === 'enter') await page.press(campo, 'Enter');
					if (modo === 'enter') await page.waitForTimeout(1500);
					await clica(page, botao);
					await page.waitForTimeout(2000);
					assert.strictEqual(await gravou(page), null, campo + ' · ' + texto + ': ' + JSON.stringify(await gravou(page)));
					assert.ok(recusado.test(await avisoDoRodape(page)), campo + ' · ' + texto + ': ' + await avisoDoRodape(page));
					await page.context().close();
				}
			}

			// lido: antes, uma subpasta que vale já foi lida, e o texto novo só acrescenta o nome ruim
			for (const [texto, modo] of [['..', 'logo'], ['.', 'enter'], ['?*', 'espera'], ['ABC/..', 'lido']]) {
				const page = await noOutput();

				await contaGravacoes(page);
				if (modo === 'lido') {
					await colar(page, '#out-in', 'ABC');
					await page.waitForTimeout(900);
				}
				await colar(page, '#out-in', texto);
				if (modo === 'enter') await page.press('#out-in', 'Enter');
				if (modo === 'enter' || modo === 'espera') {
					await page.waitForTimeout(900);
					assert.ok(recusado.test(await avisoDoRodape(page)), 'output, ao digitar · ' + texto + ': ' + await avisoDoRodape(page));
				}
				await clica(page, '#criar-go');
				await page.waitForTimeout(1500);
				assert.strictEqual(await criado(page), null, 'output · ' + texto + ': ' + JSON.stringify(await criado(page)));
				assert.ok(recusado.test(await avisoDoRodape(page)), 'output · ' + texto + ': ' + await avisoDoRodape(page));
				await page.context().close();
			}

			for (const texto of ['  ', '/', ' / ']) {
				const page = await noOutput();

				await contaGravacoes(page);
				await colar(page, '#out-in', texto);
				await clica(page, '#criar-go');
				await page.waitForTimeout(1800);

				const g = await criado(page);

				assert.ok(g && /\/DOMINGAO COM HUCK(\/\d+)?$/.test(g.output), 'sem subpasta · "' + texto + '": ' + JSON.stringify(g) + ' · ' + await avisoDoRodape(page));
				await page.context().close();
			}
		});

		await check('CS13: o aviso do nome de pasta é do campo que tem o nome: abrir o output não o apaga, e ele sai com o nome corrigido', async () => {
			const recusado = /o que não vale ficou de fora/;
			const page = await noQuadro();

			await colar(page, '#claq', 'domingao com huck/S.O.S*');
			await page.waitForTimeout(1300);
			assert.ok(recusado.test(await avisoDoRodape(page)));
			await page.press('#claq', 'Escape');
			await page.click('#out-card');
			await page.waitForTimeout(900);
			assert.ok(recusado.test(await avisoDoRodape(page)), 'o output apagou o aviso do campo do projeto');
			// os dois ruins, um corrigido: o do outro fica
			await colar(page, '#out-in', 'A?B');
			await page.waitForTimeout(900);
			await colar(page, '#claq', 'domingao com huck/SOS');
			await page.waitForTimeout(1300);
			assert.ok(recusado.test(await avisoDoRodape(page)), 'o do output saiu junto');
			await page.click('#out-card', { force: true }).catch(() => { });
			await colar(page, '#out-in', 'AB');
			await page.waitForTimeout(1300);
			assert.strictEqual(await avisoDoRodape(page), '', 'ficou sem nenhum nome ruim');
			await page.context().close();
		});

		await check('CS12: o aviso da pasta que não deu para ler sai quando ela é lida, sem levar outro aviso', async () => {
			for (const [abre, campo] of [[noQuadro, '#claq'], [noQuadroDoEditor, '#ed-atracao'], [noOutput, '#out-in']]) {
				const page = await abre();

				await page.evaluate(() => {
					const real = window.PAD_MOCK_HOST.call;

					window.QUEBRADA = true;
					window.PAD_MOCK_HOST.call = async function (method) {
						if (method === 'projectFolders' && window.QUEBRADA) throw new Error('EIO: i/o error');

						return real.apply(this, arguments);
					};
				});
				const base = campo === '#out-in' ? 'VIDEOSHOW/' : 'premio rede globo/';

				if (campo === '#out-in') await page.evaluate(() => { document.getElementById('out-in').value = ''; });
				await colar(page, campo, base + 'a');
				await page.waitForTimeout(1500);
				assert.ok(/EIO.*PAD_099/.test(await avisoDoRodape(page)), campo + ', sem o aviso: ' + await avisoDoRodape(page));
				await page.evaluate(() => { window.QUEBRADA = false; });
				await colar(page, campo, base + 'ab');
				await page.waitForTimeout(1500);
				assert.strictEqual(await avisoDoRodape(page), '', campo + ', o aviso ficou');

				// outro aviso que entrou no lugar dele fica
				await page.evaluate(() => { window.QUEBRADA = true; });
				await colar(page, campo, campo === '#out-in' ? 'SEM LER/b' : 'chef de alto nivel/b');
				await page.waitForTimeout(1500);
				await page.evaluate(() => {
					window.QUEBRADA = false;
					document.getElementById('proj-status').textContent = 'outra coisa';
				});
				await colar(page, campo, campo === '#out-in' ? 'SEM LER/bc' : 'chef de alto nivel/bc');
				await page.waitForTimeout(1500);
				assert.strictEqual(await avisoDoRodape(page), 'outra coisa', campo);
				await page.context().close();
			}
		});

		await check('CS5: a espera acha o .aep deste nome na pasta: não cria, e ele fica marcado (Abrir projeto)', async () => {
			const page = await noQuadro();

			await redeLenta(page, 800);
			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method, args) {
					const res = await real.apply(this, arguments);

					if (method === 'projectPlan' && /VIDEOSHOW$/.test(args.path)) res.existing = [{ name: 'VIDEOSHOW TESTE', ext: 'aep', sub: '', modified: Date.now() }];

					return res;
				};
			});
			await colar(page, '#claq', 'domingao com huck/VIDEOSHOW');
			await clica(page, '#criar-go');
			await page.waitForTimeout(3500);
			assert.strictEqual(await criado(page), null);
			assert.strictEqual(await page.evaluate(() => window.VEZES), 0, 'criou ou abriu sozinho');
			assert.strictEqual(await page.textContent('#criar-go'), 'Abrir projeto');

			// o Abrir de um texto de antes também não abre: a marca era da outra pasta
			await colar(page, '#claq', 'premio rede globo/ABC');
			await clica(page, '#criar-go');
			await page.waitForTimeout(3500);
			assert.strictEqual(await page.evaluate(() => window.VEZES), 0, 'abriu o do projeto de antes');
			assert.strictEqual(await page.textContent('#criar-go'), 'Criar projeto');
			await page.context().close();
		});

		await check('CS6: a subpasta do output digitada e Criar logo: ela vai; trocado o projeto depois, ela segue para o output dele', async () => {
			for (const espera of [0, 1500]) {
				const page = await noOutput();

				await contaGravacoes(page);
				await redeLenta(page, espera);
				await page.type('#out-in', 'DANÇA DOS FAMOSOS/');
				await clica(page, '#criar-go');
				await page.waitForTimeout(espera * 2 + 1200);
				assert.ok(/DOMINGAO COM HUCK\/\d+\/DANÇA DOS FAMOSOS$/.test((await criado(page)).output), (await criado(page)).output);
				await page.context().close();
			}

			const page = await noOutput('SERVICO');

			await contaGravacoes(page);
			await colar(page, '#claq', 'domingao com huck/VIDEOSHOW');
			await page.waitForTimeout(1200);
			await page.press('#claq', 'Enter');
			await page.waitForTimeout(1200);
			await clica(page, '#criar-go');
			await page.waitForTimeout(1500);
			assert.ok(/\/VIDEOSHOW\/SERVICO$/.test((await criado(page)).output), (await criado(page)).output);
			await page.context().close();
		});

		await check('EN24: o Enter que completa uma pasta: digitar, colar ou o Esc antes da resposta o cancela; sem nada, ele vale', async () => {
			for (const mexe of ['', 'digita', 'cola', 'esc']) {
				const page = await noQuadro();

				await colar(page, '#claq', 'domingao com huck/dan');
				await page.waitForTimeout(1500);
				await redeLenta(page, 1200);
				await page.press('#claq', 'End');
				await page.press('#claq', 'Enter');
				await page.waitForTimeout(300);

				const completo = await page.inputValue('#claq');

				assert.ok(/DANÇA DOS FAMOSOS$/i.test(completo), completo);
				if (mexe === 'digita') await page.type('#claq', '/x');
				if (mexe === 'cola') await colar(page, '#claq', 'domingao com huck/pro');
				if (mexe === 'esc') await page.press('#claq', 'Escape');
				await page.waitForTimeout(4500);

				const foco = await page.evaluate(() => document.activeElement.id);

				if (mexe) assert.notStrictEqual(foco, 'arq-what', mexe + ': o Enter valeu depois');
				else assert.strictEqual(foco, 'arq-what');
				if (mexe === 'digita') assert.strictEqual(await page.inputValue('#claq'), completo + '/x');
				if (mexe === 'cola') assert.strictEqual(await page.inputValue('#claq'), 'domingao com huck/pro');
				await page.context().close();
			}
		});

		await check('CS7: o Tab e logo o Enter: completa, e o Enter vale depois (output, editor e campo do projeto)', async () => {
			for (const espera of [0, 1000]) {
				let page = await noOutput();

				await redeLenta(page, espera);
				await page.type('#out-in', 'DANÇA DOS FAMOSOS/');
				await page.keyboard.press('Tab');
				await page.keyboard.press('Enter');
				await page.waitForTimeout(espera * 3 + 1200);
				assert.strictEqual(await page.inputValue('#out-in'), 'DANÇA DOS FAMOSOS/SEMANA 1');
				assert.ok(await page.isHidden('#out-list'), 'a lista do output ficou aberta');
				await page.context().close();

				page = await noEditor('domingao com huck/');
				await contaGravacoes(page);
				await redeLenta(page, espera);
				await page.focus('#ed-atracao');
				await page.press('#ed-atracao', 'End');
				await page.type('#ed-atracao', 'dan');
				await page.keyboard.press('Tab');
				await page.keyboard.press('Enter');
				await page.waitForTimeout(espera * 3 + 2200);
				assert.strictEqual(await page.inputValue('#ed-atracao'), 'DOMINGÃO COM HUCK/DANÇA DOS FAMOSOS');
				assert.ok(await page.isHidden('#ed-atr-list'), 'a lista do editor ficou aberta');
				assert.strictEqual(await salvo(page), null, 'o Enter da lista salvou');
				await page.context().close();

				page = await noCampo('domingao com huck/');
				await redeLenta(page, espera);
				await page.type('#claq', 'dan');
				await page.keyboard.press('Tab');
				await page.keyboard.press('Enter');
				await page.waitForTimeout(espera * 3 + 2200);
				assert.ok(/DANÇA DOS FAMOSOS$/i.test(await page.inputValue('#claq')), await page.inputValue('#claq'));
				assert.ok(await page.isHidden('#atr-list'), 'a lista do projeto ficou aberta');
				await page.context().close();
			}
		});

		await check('CS8: editor: colar outro projeto e Salvar logo: a pasta e o output dele, uma vez só; sem a atração na busca, nada', async () => {
			for (const espera of [0, 1500]) {
				let page = await noQuadroDoEditor();

				await redeLenta(page, espera);
				await colar(page, '#ed-atracao', 'premio rede globo/ABC');
				await clica(page, '#ed-save');
				await clica(page, '#ed-save').catch(() => { });
				await page.waitForTimeout(espera * 2 + 1500);

				const a = await salvo(page);

				assert.ok(a && /PREMIO REDE GLOBO\/\d+\/ABC$/.test(a.root) && /PREMIO REDE GLOBO\/\d+\/ABC$/.test(a.output), JSON.stringify(a));
				assert.strictEqual(a.quadro, 'ABC');
				assert.strictEqual(a.vezes, 1);
				await page.context().close();

				page = await noQuadroDoEditor();
				await redeLenta(page, espera);
				await colar(page, '#ed-atracao', 'video show/ABC');
				await clica(page, '#ed-save');
				await page.waitForTimeout(espera * 2 + 1500);
				assert.strictEqual(await salvo(page), null);
				assert.ok(/PAD_090/.test(await avisoDoRodape(page)), await avisoDoRodape(page));
				assert.strictEqual(await page.textContent('#ed-save'), 'Salvar');
				await page.context().close();
			}
		});

		await check('CS8b: editor: a pasta de output que o host não criou: o aviso fica no rodapé e a janela não fecha; sem aviso, fecha', async () => {
			for (const aviso of ['#PAD_091 - o projeto foi salvo, mas sem output: não foi possível criar a pasta /V/OUT/X.', '']) {
				const page = await noQuadroDoEditor();

				await page.evaluate((texto) => {
					const real = window.PAD_MOCK_HOST.call;

					window.FECHOU = 0;
					window.PAD_BRIDGE.closePanel = function () { window.FECHOU++; };
					window.PAD_MOCK_HOST.call = async function (method) {
						const res = await real.apply(this, arguments);

						if (method === 'projectSave') {
							delete res.moved; // salvo no mesmo arquivo: é quando a janela fecha
							if (texto) res.warnings = [texto];
						}

						return res;
					};
				}, aviso);
				await clica(page, '#ed-save');
				await page.waitForTimeout(4500);

				const texto = await avisoDoRodape(page);

				assert.strictEqual(await page.evaluate(() => window.FECHOU), aviso ? 0 : 1, 'fechou');
				assert.strictEqual(/sem output/.test(texto) && /PAD_091/.test(texto), !!aviso, texto);
				await page.context().close();
			}
		});

		await check('CS9: editor: o Salvar que demora, com outro clique no meio, grava uma vez; outro projeto aberto na espera cancela', async () => {
			let page = await noQuadroDoEditor();

			await page.evaluate(() => {
				const real = window.PAD_MOCK_HOST.call;

				window.PAD_MOCK_HOST.call = async function (method) {
					if (method === 'projectSave') await new Promise((r) => setTimeout(r, 800));

					return real.apply(this, arguments);
				};
			});
			await page.evaluate(() => { document.getElementById('ed-save').click(); });
			await page.waitForTimeout(100);
			await page.focus('#ed-what');
			await page.keyboard.press('Control+Enter');
			await page.waitForTimeout(2200);
			assert.strictEqual((await salvo(page)).vezes, 1);
			await page.context().close();

			page = await noQuadroDoEditor();
			await redeLenta(page, 2500);
			await colar(page, '#ed-atracao', 'premio rede globo/ABC');
			await clica(page, '#ed-save');
			await page.evaluate(() => { window.PAD_MOCK_CUR = { oQueE: '', designer: 'JMBILLARD', editores: [], atracao: 'Festa Anual', root: '/Volumes/X/FESTA ANUAL', output: '', file: '/Volumes/X/FESTA ANUAL/01 PROJETOS/FESTA ANUAL.aep' }; });
			await page.waitForTimeout(5500);
			assert.strictEqual(await salvo(page), null, 'salvou no projeto que abriu depois');
			await page.context().close();
		});

		await check('CS10: vários cliques seguidos numa pasta (6, a 200 ms) entram num nível só; depois de uma pausa, vale de novo', async () => {
			for (const [abre, campo, lista, passo] of [[noCampo, '#claq', '#atr-list', 200], [noEditor, '#ed-atracao', '#ed-atr-list', 200], [noCampo, '#claq', '#atr-list', 400]]) {
				const page = await abre('domingao com huck/');
				const caixa = await linhaDe(page, lista, 'DANÇA DOS FAMOSOS').boundingBox();

				await page.mouse.move(caixa.x + 60, caixa.y + caixa.height / 2);
				for (let i = 1; i <= 6; i++) {
					await page.mouse.down({ clickCount: Math.min(i, 3) });
					await page.mouse.up({ clickCount: Math.min(i, 3) });
					await page.waitForTimeout(passo);
				}
				assert.ok(/^DOMING[ÃA]O COM HUCK\/DANÇA DOS FAMOSOS\/$/i.test(await page.inputValue(campo)), campo + ' · ' + passo + ': ' + await page.inputValue(campo));
				await page.waitForTimeout(900);
				await linhaDe(page, lista, 'SEMIFINAL').click();
				assert.ok(/SEMIFINAL\/$/.test(await page.inputValue(campo)), await page.inputValue(campo));
				await page.context().close();
			}
		});

		// a virada do ano: o caso fixa o próprio relógio (dia) e a pasta da atração no índice
		const comORelogio = async (dia, atracao, tipos) => {
			const page = await open(browser, 'projetista.html?mock', {
				fn: (a) => {
					const Real = Date;
					const agora = Real.now.bind(Real);
					const ms = new Real(a.dia + 'T12:00:00').getTime() - agora();

					Real.now = () => agora() + ms;
					window.Date = new Proxy(Real, { construct: (alvo, args) => Reflect.construct(alvo, args.length ? args : [agora() + ms]) });
					localStorage.setItem('pad.mock.tiposDeProjeto', JSON.stringify({ tipos: a.tipos }));
					window.OUTRAS = [];

					let host;

					Object.defineProperty(window, 'PAD_MOCK_HOST', { configurable: true, get: () => host, set: (v) => {
						const call = v.call;

						v.call = async function (method, args) {
							const r = await call.apply(this, arguments);

							if (method === 'projectLookup') r.matches = window.OUTRAS.concat(a.atracao).map((m) => Object.assign({ display: m.path, tipo: '', score: 9, patterns: [] }, m));

							return r;
						};
						host = v;
					} });
				},
				arg: { dia: dia, atracao: atracao, tipos: tipos || [{ name: 'SHOWS', path: '/Volumes/VFX/SHOWS/{atracao}', output: '/Volumes/OUT/SHOWS/{atracao}', icon: 'tv' }] }
			});

			await escolheAtracao(page, atracao.name);

			return page;
		};
		const escolheAtracao = async (page, nome) => {
			await page.click('#claq');
			await page.fill('#claq', nome);
			await page.waitForTimeout(1300);
			await page.locator('#atr-list .combo-item').first().click();
			await page.waitForTimeout(1300);
			await page.keyboard.press('Escape'); // recolhe a lista das pastas
			await page.waitForTimeout(900);
		};
		const chipEPastas = (page) => page.evaluate(() => {
			const limpo = (id) => document.getElementById(id).textContent.replace(/\u200E/g, '');
			const chips = document.getElementById('claq-rules');

			return {
				chip: chips.hidden ? '' : chips.textContent + (chips.querySelector('.is-on') ? ' *' : ''),
				pasta: document.getElementById('claq-path').title.replace(/^[^:]*: /, '').replace(/ · .*$/, '').replace(/\/01.PROJETOS\/?$/, ''),
				output: limpo('out-card-path')
			};
		});
		const trocaOAno = async (page) => {
			await page.locator('#claq-rules button').first().click();
			await page.waitForTimeout(1200);
		};
		const BBB = { name: 'BBB', path: '/Volumes/VFX/SHOWS/BBB/BBB 2026', out: '/Volumes/OUT/SHOWS/BBB/2026' };

		await check('AN1: em janeiro, a pasta do ano passado fica como está, e o chip leva a pasta e o output para este ano (e volta)', async () => {
			// com o tipo sem {ano} e sem tipo nenhum que sirva
			for (const atracao of [BBB, Object.assign({}, BBB, { path: '/Volumes/VFX/SOLTAS/BBB/BBB 2026' })]) {
				const page = await comORelogio('2027-01-01', atracao);
				const antes = { chip: '2026· ano passado', pasta: atracao.path, output: atracao.out };
				const depois = { chip: '2027· trocado *', pasta: atracao.path.replace('2026', '2027'), output: atracao.out.replace('2026', '2027') };

				assert.deepStrictEqual(await chipEPastas(page), antes);
				await trocaOAno(page);
				assert.deepStrictEqual(await chipEPastas(page), depois);
				await trocaOAno(page);
				assert.deepStrictEqual(await chipEPastas(page), antes);

				// o ano trocado continua com uma pasta digitada depois da barra, e o clique não a perde
				await trocaOAno(page);
				await page.click('#claq');
				await page.fill('#claq', 'BBB/FINAL');
				await page.waitForTimeout(1500);
				await page.press('#claq', 'Escape');
				await page.waitForTimeout(900);
				assert.deepStrictEqual(await chipEPastas(page), { chip: depois.chip, pasta: depois.pasta + '/FINAL', output: depois.output + '/FINAL' });
				await trocaOAno(page);
				assert.deepStrictEqual(await chipEPastas(page), { chip: antes.chip, pasta: antes.pasta + '/FINAL', output: antes.output + '/FINAL' });

				// a troca é só desta atração: outra com a pasta do ano passado continua na dela
				await trocaOAno(page);
				await page.evaluate(() => { window.OUTRAS = [{ name: 'CALDEIRAO', path: '/Volumes/VFX/SHOWS/CALDEIRAO/2026', out: '/Volumes/OUT/SHOWS/CALDEIRAO/2026' }]; });
				await escolheAtracao(page, 'CALDEIRAO');
				assert.deepStrictEqual(await chipEPastas(page), { chip: '2026· ano passado', pasta: '/Volumes/VFX/SHOWS/CALDEIRAO/2026', output: '/Volumes/OUT/SHOWS/CALDEIRAO/2026' });
				await page.context().close();
			}
		});

		await check('AN2: dezembro continua igual, e só o ano passado conta (o mais velho, o número que não é ano)', async () => {
			let page = await comORelogio('2026-12-15', BBB);

			assert.deepStrictEqual(await chipEPastas(page), { chip: '2026· este ano', pasta: BBB.path, output: BBB.out });
			await trocaOAno(page);
			assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· trocado *', pasta: BBB.path.replace('2026', '2027'), output: BBB.out.replace('2026', '2027') });
			await page.context().close();

			// sem chip, na pasta como está
			for (const pasta of ['/Volumes/VFX/SHOWS/BBB/BBB 2023', '/Volumes/VFX/SHOWS/BBB/PASTA 1080', '/Volumes/VFX/SHOWS/BBB/12026', '/Volumes/VFX/SHOWS/BBB/20260101']) {
				page = await comORelogio('2027-01-01', { name: 'BBB', path: pasta, out: '/Volumes/OUT/SHOWS/BBB' });
				assert.deepStrictEqual(await chipEPastas(page), { chip: '', pasta: pasta, output: '/Volumes/OUT/SHOWS/BBB' });
				await page.context().close();
			}

			// o ano no meio do nome e o curto ao lado dele
			page = await comORelogio('2027-01-01', { name: 'FOLIA', path: '/Volumes/VFX/SHOWS/FOLIA 2026 RJ/FOLIA 26', out: '' });
			assert.strictEqual((await chipEPastas(page)).pasta, '/Volumes/VFX/SHOWS/FOLIA 2026 RJ/FOLIA 26');
			await trocaOAno(page);
			assert.strictEqual((await chipEPastas(page)).pasta, '/Volumes/VFX/SHOWS/FOLIA 2027 RJ/FOLIA 27');
			await page.context().close();

			// o tipo com {ano}: vem sozinha para este ano, como sempre
			page = await comORelogio('2027-01-01', { name: 'BBB', path: '/Volumes/VFX/SHOWS/BBB/2026', out: '/Volumes/OUT/SHOWS/BBB/2026' }, [{ name: 'SHOWS', path: '/Volumes/VFX/SHOWS/{atracao}/{ano}', output: '/Volumes/OUT/SHOWS/{atracao}/{ano}', icon: 'tv' }]);
			assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· este ano', pasta: '/Volumes/VFX/SHOWS/BBB/2027', output: '/Volumes/OUT/SHOWS/BBB/2027' });
			await page.context().close();
		});

		await check('AN3: o card com o ano novo na claquete, em janeiro: a pasta do ano passado fica até o clique no chip', async () => {
			const page = await comORelogio('2027-01-01', BBB);

			await page.evaluate(() => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recAN3', claq: 'BBB 2027 VT', atr: 'BBB', card: 'cardAN3', filme: '' } }));
			await page.evaluate(() => window.dispatchEvent(new Event('focus')));
			await page.waitForTimeout(4000);
			assert.ok(/BBB 2027 VT/.test(await page.$eval('#card-info', (e) => e.textContent)), 'o pedido não entrou');
			assert.deepStrictEqual(await chipEPastas(page), { chip: '2026· ano passado', pasta: BBB.path, output: BBB.out });
			await trocaOAno(page);
			assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· trocado *', pasta: BBB.path.replace('2026', '2027'), output: BBB.out.replace('2026', '2027') });
			await page.context().close();
		});

		// outro projeto aberto no After, com os dados do padeiro: a janela passa para o editor dele
		const abreProjeto = async (page, root, output, quadro) => {
			await page.evaluate((a) => {
				PAD_BRIDGE.closePanel = () => {};
				window.PAD_MOCK_CUR = { oQueE: 'VT', designer: 'JMBILLARD', atracao: 'BBB', quadro: a.quadro || '', output: a.output, root: a.root, file: a.root + '/01 PROJETOS/BBB VT.aep' };
				window.dispatchEvent(new Event('focus'));
			}, { root, output, quadro });
			await page.waitForTimeout(3000);
			assert.strictEqual(await tela2(page), 'editor');
		};
		// escreve no campo da atração do editor e salva → [a pasta, o output] que foram ao host
		const salvaNoEditor = async (page, texto) => {
			await page.fill('#ed-atracao', texto);
			await page.waitForTimeout(1500);
			await page.evaluate(() => document.getElementById('ed-save').click());
			await page.waitForTimeout(1800);

			return page.evaluate(() => [window.PAD_MOCK_SAVE.root, window.PAD_MOCK_SAVE.output]);
		};
		const pedeBBB = async (page, pasta) => {
			await page.evaluate((p) => window.PAD_MOCK_HOST.call('promeiroPedir', { para: 'projeto', dados: { producao: 'recAN', claq: 'BBB VT', atr: 'BBB', card: 'cardAN', filme: '', pasta: p } }), pasta || '');
			await page.evaluate(() => window.dispatchEvent(new Event('focus')));
			await page.waitForTimeout(4500);
		};
		const BBB27 = [BBB.path.replace('2026', '2027'), BBB.out.replace('2026', '2027')];

		await check('AN4: o ano trocado no projeto novo (não criado) não passa para o editor de um projeto salvo', async () => {
			// em janeiro (a pasta do ano passado) e em dezembro (o ano do projeto)
			for (const dia of ['2027-01-05', '2026-12-15']) {
				const page = await comORelogio(dia, BBB);

				await trocaOAno(page);
				assert.strictEqual((await chipEPastas(page)).pasta, BBB27[0], dia);
				await abreProjeto(page, BBB.path, BBB.out);
				assert.deepStrictEqual(await salvaNoEditor(page, 'BBB/CASA'), [BBB.path + '/CASA', BBB.out + '/CASA'], dia);
				await page.context().close();
			}
		});

		await check('AN5: o pedido da janela PROMeiro e outro projeto novo começam sem o ano trocado', async () => {
			for (const dia of ['2027-01-05', '2026-12-15']) {
				let page = await comORelogio(dia, BBB);

				await page.evaluate(() => { window.PAD_MOCK_EXISTING = [{ name: 'BBB VT' }]; });
				await trocaOAno(page);
				await pedeBBB(page);
				assert.ok((await page.evaluate(() => window.PAD_MOCK_OPENED_FILE || '')).startsWith(BBB.path + '/'), dia + ': não abriu o .aep do card: ' + await page.evaluate(() => window.PAD_MOCK_OPENED_FILE));
				await page.context().close();

				// criado com o ano trocado; o projeto novo seguinte, na mesma janela
				page = await comORelogio(dia, BBB);
				await trocaOAno(page);
				await page.evaluate(() => { PAD_BRIDGE.closePanel = () => {}; });
				await page.click('#criar-go');
				await page.waitForTimeout(3500);
				assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_CREATE.path), BBB27[0]);
				await page.fill('#ed-atracao', 'zzz qwe');
				await page.waitForTimeout(1300);
				await page.locator('#ed-atr-list .combo-item', { hasText: 'começar projeto novo' }).click();
				await page.waitForTimeout(900);
				await escolheAtracao(page, 'BBB');
				assert.strictEqual((await chipEPastas(page)).pasta, BBB.path, dia);
				await page.context().close();
			}
		});

		await check('AN6: a pasta manda no ano do chip: com outro ano nela, o output do ano passado não põe o chip', async () => {
			const casos = [
				['2027-01-05', '/BBB 2025', '/2026', ''],
				['2026-12-15', '/BBB 2025', '/2026', '2025· ano passado'],
				['2026-12-15', '/BBB 2024', '/2026', ''],
				['2027-01-05', '', '/2026', '2026· ano passado']
			];

			for (const [dia, pasta, output, chip] of casos) {
				const atracao = { name: 'BBB', path: '/Volumes/VFX/SHOWS/BBB' + pasta, out: '/Volumes/OUT/SHOWS/BBB' + output };
				const page = await comORelogio(dia, atracao);

				assert.deepStrictEqual(await chipEPastas(page), { chip: chip, pasta: atracao.path, output: atracao.out }, dia + pasta);
				await page.context().close();
			}
		});

		await check('AN7: a pasta do pedido da janela PROMeiro, já no ano novo: o chip não diz o ano da pasta do índice', async () => {
			const page = await comORelogio('2027-01-05', BBB);

			await pedeBBB(page, BBB27[0]);

			const visto = await chipEPastas(page);

			assert.deepStrictEqual([visto.pasta, visto.chip], [BBB27[0], '']);
			await page.context().close();
		});

		await check('AN8: no editor, a mesma atração com a pasta gravada noutro ano que não o do índice fica no ano dela', async () => {
			const page = await comORelogio('2027-01-05', BBB);

			await abreProjeto(page, BBB27[0], BBB27[1]);
			assert.deepStrictEqual(await salvaNoEditor(page, 'BBB/CASA'), [BBB27[0] + '/CASA', BBB27[1] + '/CASA']);

			// já com um quadro gravado: outro quadro, e a atração escolhida de novo na lista
			assert.deepStrictEqual(await salvaNoEditor(page, 'BBB/PROVA'), [BBB27[0] + '/PROVA', BBB27[1] + '/PROVA']);
			await page.fill('#ed-atracao', 'BBB');
			await page.waitForTimeout(1500);
			await page.locator('#ed-atr-list .combo-item').first().click();
			await page.waitForTimeout(1500);
			await page.evaluate(() => document.getElementById('ed-save').click());
			await page.waitForTimeout(1800);
			assert.strictEqual(await page.evaluate(() => window.PAD_MOCK_SAVE.root), BBB27[0]);

			// a pasta gravada que não é a do índice noutro ano (fora da pasta da atração) segue a do índice, como sempre
			await abreProjeto(page, '/Volumes/VFX/OUTRA/BBB 2027', '');
			assert.strictEqual((await salvaNoEditor(page, 'BBB/CASA'))[0], BBB.path + '/CASA');
			await page.context().close();
		});

		await check('AN9: o ano do volume ou das pastas de cima não é o da atração: o output dela tem o chip e vai para o ano novo', async () => {
			const out = '/Volumes/OUT/SHOWS/BBB/2026';
			const out27 = '/Volumes/OUT/SHOWS/BBB/2027';
			const casos = [
				['2026-12-15', '/Volumes/VFX/ON AIR 2021/BBB', '2026· este ano', '/Volumes/VFX/ON AIR 2021/BBB'],
				['2027-01-05', '/Volumes/VFX/ON AIR 2021/BBB', '2026· ano passado', '/Volumes/VFX/ON AIR 2021/BBB'],
				['2027-01-05', '/Volumes/VFX 2027/SHOWS/BBB', '2026· ano passado', '/Volumes/VFX 2027/SHOWS/BBB'],
				['2027-01-05', '/Volumes/VFX/ON AIR 2021/BBB/BBB 2026', '2026· ano passado', '/Volumes/VFX/ON AIR 2021/BBB/BBB 2027'],
				['2027-01-05', '/Volumes/VFX/SHOWS/2026/BBB', '2026· ano passado', '/Volumes/VFX/SHOWS/2027/BBB']
			];

			for (const [dia, pasta, chip, pasta27] of casos) {
				const page = await comORelogio(dia, { name: 'BBB', path: pasta, out: out });

				assert.deepStrictEqual(await chipEPastas(page), { chip: chip, pasta: pasta, output: out }, dia + pasta);
				await trocaOAno(page);
				assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· trocado *', pasta: pasta27, output: out27 }, dia + pasta + ' trocado');
				await page.context().close();
			}

			// a pasta da atração com outro ano continua mandando, também com outro nome e com o ano na pasta de cima dela
			for (const pasta of ['/Volumes/VFX/ON AIR 2026/BBB/BBB 2025', '/Volumes/VFX/SHOWS/BIG BROTHER 2025', '/Volumes/VFX/SHOWS/2025/BBB']) {
				const page = await comORelogio('2027-01-05', { name: 'BBB', path: pasta, out: out });

				assert.deepStrictEqual(await chipEPastas(page), { chip: '', pasta: pasta, output: out }, pasta);
				await page.context().close();
			}
		});

		await check('AN10: no editor, a atração em duas pastas de ano no índice e o projeto noutra: as três na lista, cada uma escolhida vale', async () => {
			const pasta = (ano) => BBB.path.replace('2026', ano);
			const output = (ano) => BBB.out.replace('2026', ano);
			const page = await comORelogio('2027-01-05', BBB);

			await page.evaluate((b) => { window.OUTRAS = [b]; }, { name: 'BBB', path: pasta('2027'), out: output('2027') });
			for (const ano of ['2025', '2026', '2027']) {
				await abreProjeto(page, pasta('2025'), output('2025'));
				await page.fill('#ed-atracao', 'BBB');
				await page.waitForTimeout(1500);

				const linhas = await page.$$eval('#ed-atr-list .combo-item', (its) => its.map((e) => (e.title || e.getAttribute('data-tip') || '').slice(-4)).filter(Boolean));

				assert.deepStrictEqual(linhas, ['2025', '2027', '2026']);
				await page.locator('#ed-atr-list .combo-item').nth(linhas.indexOf(ano)).click();
				await page.waitForTimeout(1500);
				await page.evaluate(() => document.getElementById('ed-save').click());
				await page.waitForTimeout(1800);
				assert.deepStrictEqual(await page.evaluate(() => [window.PAD_MOCK_SAVE.root, window.PAD_MOCK_SAVE.output]), [pasta(ano), output(ano)], ano);
			}
			await page.context().close();
		});

		await check('AN12: a atração repetida na lista leva o ano da pasta ao lado do tipo (projeto novo e editor); a que não repete, não', async () => {
			const page = await comORelogio('2027-01-05', BBB);
			const nome = 'SHOW DA VIRADA COM UM NOME MUITO COMPRIDO MESMO QUE NAO CABE';
			const notas = (lista) => page.$$eval(lista + ' .combo-item', (its) => its.map((e) => {
				const ano = e.querySelector('.combo-meta-ano');
				const meta = e.querySelector('.combo-meta');

				return ano ? meta.textContent.replace(/\u00a0/g, ' ') + (ano.getBoundingClientRect().right <= meta.getBoundingClientRect().right + 1 && ano.scrollWidth <= ano.clientWidth ? '' : ' cortado') : '';
			}).filter(Boolean));

			await page.evaluate((n) => {
				window.OUTRAS = [
					{ name: 'BBB', path: '/Volumes/VFX/SHOWS/BBB/BBB 2027', out: '' },
					{ name: 'BBB CASA', path: '/Volumes/VFX/SHOWS/BBB CASA 2027', out: '' },
					{ name: n, path: '/Volumes/VFX/SHOWS/' + n + ' 2025', out: '' },
					{ name: n, path: '/Volumes/VFX/SHOWS/' + n + ' 2026', out: '' }
				];
			}, nome);
			await page.fill('#claq', 'BBB');
			await page.waitForTimeout(1300);
			assert.deepStrictEqual(await notas('#atr-list'), ['SHOWS · 2027', 'SHOWS · 2025', 'SHOWS · 2026']);
			await abreProjeto(page, '/Volumes/VFX/OUTRA/BBB', '');
			await page.fill('#ed-atracao', 'BBB');
			await page.waitForTimeout(1500);
			assert.deepStrictEqual(await notas('#ed-atr-list'), ['SHOWS · 2027', 'SHOWS · 2025', 'SHOWS · 2026']);
			await page.context().close();
		});

		await check('AN13: no editor, a mesma atração noutro ano: o output padrão vai junto, com a subpasta; o especial e o escolhido à mão ficam', async () => {
			const pasta = (ano) => BBB.path.replace('2026', ano);
			const out = (ano) => BBB.out.replace('2026', ano);
			const page = await comORelogio('2027-01-05', BBB);
			// escolhe o BBB do ano na lista do editor (e, com texto, as pastas abaixo) e devolve o output na tela
			const escolhe = async (ano, resto) => {
				await page.fill('#ed-atracao', 'BBB');
				await page.waitForTimeout(1300);
				await page.locator('#ed-atr-list .combo-item[title$="' + ano + '"], #ed-atr-list .combo-item[data-tip$="' + ano + '"]').first().click();
				await page.waitForTimeout(1300);
				if (resto) {
					await page.fill('#ed-atracao', 'BBB/' + resto);
					await page.waitForTimeout(1300);
					await page.press('#ed-atracao', 'Enter');
				} else await page.locator('#ed-atr-list .combo-item.is-on').click({ timeout: 500 }).catch(() => {});
				await page.waitForTimeout(700);

				return page.evaluate(() => document.getElementById('ed-output').title);
			};
			const casos = [
				// [o output gravado, o quadro gravado, o que se escolhe abaixo, o output em 2027]
				[out('2026'), '', '', out('2027')],
				[out('2026') + '/PROMO', '', '', out('2027') + '/PROMO'],
				[out('2026') + '/PROVA/PROMO', 'PROVA', 'CASA', out('2027') + '/CASA/PROMO'],
				['/Volumes/ESPECIAL/ENTREGA', '', '', '/Volumes/ESPECIAL/ENTREGA'],
				['/Volumes/ESPECIAL/ENTREGA', '', 'CASA', '/Volumes/ESPECIAL/ENTREGA'],
				['/Volumes/ESPECIAL/BBB/2026', '', '', '/Volumes/ESPECIAL/BBB/2026']
			];

			// o índice sem o ano no output do ano gravado (ou em nenhum): o ano não é uma subpasta a mais
			for (const out27 of [out('2027'), '/Volumes/OUT/SHOWS/BBB']) {
				await page.evaluate((b) => { window.OUTRAS = b; }, [{ name: 'BBB', path: pasta('2025'), out: '/Volumes/OUT/SHOWS/BBB' }, { name: 'BBB', path: pasta('2027'), out: out27 }]);
				for (const resto of ['', '/PROMO']) {
					await abreProjeto(page, '/Volumes/VFX/OUTRO', '');
					await abreProjeto(page, pasta('2025'), out('2025') + resto);
					assert.strictEqual(await escolhe('2027', ''), out('2027') + resto, 'índice sem o ano: ' + out27 + resto);
				}
			}

			// com e sem output no índice para a de 2027 (sem ele, o do tipo)
			for (const out27 of [out('2027'), '']) {
				await page.evaluate((b) => { window.OUTRAS = [b]; }, { name: 'BBB', path: pasta('2027'), out: out27 });
				for (const [gravado, quadro, abaixo, esperado] of out27 ? casos : casos.slice(0, 2)) {
					const nota = gravado + ' ' + out27;

					await abreProjeto(page, '/Volumes/VFX/OUTRO', ''); // outro arquivo no meio: o editor relê o projeto
					await abreProjeto(page, pasta('2026') + (quadro ? '/' + quadro : ''), gravado, quadro);
					assert.strictEqual(await escolhe('2027', abaixo), out27 ? esperado : esperado.replace(out('2027'), '/Volumes/OUT/SHOWS/BBB 2027'), nota);
					assert.strictEqual(await escolhe('2026', quadro), gravado, nota + ': de volta ao gravado');
				}
			}

			// o escolhido à mão aqui fica
			await abreProjeto(page, '/Volumes/VFX/OUTRO', '');
			await abreProjeto(page, pasta('2026'), out('2026'));
			await page.evaluate(() => { PAD_BRIDGE.pickFolder = () => '/Volumes/MAO'; });
			await page.click('#ed-output');
			assert.strictEqual(await escolhe('2027', ''), '/Volumes/MAO');
			await page.evaluate(() => document.getElementById('ed-save').click());
			await page.waitForTimeout(1800);
			assert.deepStrictEqual(await page.evaluate(() => [window.PAD_MOCK_SAVE.root, window.PAD_MOCK_SAVE.output]), [pasta('2027'), '/Volumes/MAO']);
			await page.context().close();
		});

		await check('AN11: o chip troca o ano só da pasta da atração para baixo: o volume e as pastas de cima ficam', async () => {
			const vfx = '/Volumes/ON AIR 2026/SHOWS 2026/';
			const out = '/Volumes/OUT 2026/SHOWS 2026/';

			for (const [dia, nota] of [['2026-12-15', 'este ano'], ['2027-01-05', 'ano passado']]) {
				let page = await comORelogio(dia, { name: 'BBB', path: vfx + 'BBB/BBB 2026', out: out + 'BBB/2026' });
				const antes = { chip: '2026· ' + nota, pasta: vfx + 'BBB/BBB 2026', output: out + 'BBB/2026' };

				assert.deepStrictEqual(await chipEPastas(page), antes, dia);
				await trocaOAno(page);
				assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· trocado *', pasta: vfx + 'BBB/BBB 2027', output: out + 'BBB/2027' }, dia);

				// no editor, o projeto salvo já no ano novo: outra pasta nele fica nos mesmos volumes
				await abreProjeto(page, vfx + 'BBB/BBB 2027', out + 'BBB/2027');
				assert.deepStrictEqual(await salvaNoEditor(page, 'BBB/CASA'), [vfx + 'BBB/BBB 2027/CASA', out + 'BBB/2027/CASA'], dia);
				await page.context().close();

				// o ano só no volume e nas pastas de cima: o chip não mudaria nada, e não aparece
				page = await comORelogio(dia, { name: 'BBB', path: vfx + 'BBB', out: out + 'BBB' });
				assert.deepStrictEqual(await chipEPastas(page), { chip: '', pasta: vfx + 'BBB', output: out + 'BBB' }, dia);
				await page.context().close();
			}

			// a pasta com outro nome vai junto do output; a da atração é a última com o nome dela por inteiro
			for (const [atracao, pasta, output, chip, pasta27, output27] of [
				['BIG BROTHER', '/Volumes/VFX/SHOWS/BBB 2026/CASA', '/Volumes/OUT/SHOWS/2026', '2026· ano passado', '/Volumes/VFX/SHOWS/BBB 2027/CASA', '/Volumes/OUT/SHOWS/2027'],
				['BIG BROTHER', '/Volumes/VFX/SHOWS/BBB 2026/CASA', '/Volumes/OUT/SHOWS/2027', '2026· ano passado', '/Volumes/VFX/SHOWS/BBB 2027/CASA', '/Volumes/OUT/SHOWS/2027'],
				['BIG BROTHER', '/Volumes/ACERVO2026/ON AIR 2026/BIG BROTHER 2026', '/Volumes/OUT/2026/BIG BROTHER', '2026· ano passado', '/Volumes/ACERVO2026/ON AIR 2026/BIG BROTHER 2027', '/Volumes/OUT/2027/BIG BROTHER'],
				['CASA', '/Volumes/VFX/CASA DE ARTE 2027/SHOWS/CASA/2026', '/Volumes/OUT/CASA/2026', '2026· ano passado', '/Volumes/VFX/CASA DE ARTE 2027/SHOWS/CASA/2027', '/Volumes/OUT/CASA/2027'],
				['CASA', '/Volumes/VFX/CASA 2026/CENAS/CASA', '/Volumes/OUT/CASA/2026', '2026· ano passado', '/Volumes/VFX/CASA 2027/CENAS/CASA', '/Volumes/OUT/CASA/2027']
			]) {
				const page = await comORelogio('2027-01-05', { name: atracao, path: pasta, out: output });

				assert.deepStrictEqual(await chipEPastas(page), { chip: chip, pasta: pasta, output: output }, pasta);
				await trocaOAno(page);
				assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· trocado *', pasta: pasta27, output: output27 }, pasta + ' trocado');
				await page.context().close();
			}

			// o tipo com {ano}: vem sozinha para este ano, do primeiro token do caminho do tipo para baixo
			for (const [path, output] of [['{atracao}/{ano}', '{atracao}/{ano}'], ['ESPECIAIS {ano}/{atracao}', 'ESPECIAIS {ano}/{atracao}']]) {
				const em = (raiz, padrao, ano) => raiz + padrao.replace('{ano}', ano).replace('{atracao}', 'BBB');
				const page = await comORelogio('2027-01-05', { name: 'BBB', path: em(vfx, path, '2026'), out: em(out, output, '2026') }, [{ name: 'SHOWS', path: vfx + path, output: out + output, icon: 'tv' }]);

				assert.deepStrictEqual(await chipEPastas(page), { chip: '2027· este ano', pasta: em(vfx, path, '2027'), output: em(out, output, '2027') });
				await page.context().close();
			}
		});
	} finally {
		await browser.close();
	}

	console.log('\nO PROJETISTA: ' + passed + ' casos passaram.');
	if (failed.length) {
		console.log(failed.length + ' falharam:\n  ' + failed.join('\n  '));
		process.exit(1);
	}
})().catch((err) => {
	console.error('✗ ' + (err && err.message ? err.message : err));
	process.exit(1);
});
