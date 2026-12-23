/* eslint-disable no-undef */
/*

---------------------------------------------------------------
> dados do padeiro: o que o padeiro guarda no projeto aberto (metadados XMP)
---------------------------------------------------------------

Os dados do padeiro ficam num grupo próprio do XMP do projeto (padeiro:), todos texto:
  atracao    → a atração (LÁ NA MINHA TERRA)                       janela de projeto
  quadro     → as pastas abaixo da atração (DANÇA DOS FAMOSOS/FINAL), opcional: o .aep é o último nível + o que é
  oQueE      → o que é (SERVIÇO): o .aep é a atração (ou o último nível) + o que é    janela de projeto
  designer   → quem fez (JBILLARD)                                   projeto; o template grava se faltar
  pasta      → a raiz da estrutura (01 PROJETOS, 02 ARQUIVOS…)      janela de projeto
  output     → a pasta de output                                     projeto; o template grava se faltar
  producao   → (não é mais gravado: só nos arquivos de antes) a produção do último template preenchido
  templates  → (não é mais gravado: só nos arquivos de antes) os templates usados, um por linha: nome <tab> pasta
  criado     → a data em que os dados foram gravados a primeira vez  o primeiro que gravar
  editores   → quem salvou o projeto, um por linha: sigla <tab> o último dia (AAAA-MM-DD)   a cada salvamento
  salvo      → quem salvou por último: sigla <tab> o dia                                  a cada salvamento
  versao     → a versão destes campos (para migrar no futuro)        todos
Também ficam dc:title (o nome do .aep), dc:creator (o designer) e dc:date (criado), que aparecem nas
informações do arquivo. Projeto de antes (sem padeiro:versao): os campos antigos (dc:coverage, dc:relation,
dc:publisher, dc:source, dc:identifier) são lidos aqui e, na próxima gravação, passam para os novos.

*/

var PAD_NS = 'https://github.com/jmbillard/O-PADEIRO/ns/1.0/';

var PAD_META_VERSION = '1';

var PAD_META_FIELDS = ['atracao', 'quadro', 'oQueE', 'designer', 'pasta', 'output', 'producao', 'templates', 'criado', 'editores', 'salvo'];

var PAD_META_LEGACY = ['identifier', 'coverage', 'relation', 'publisher', 'source'];

var padNsReady = false;

function padXmpMeta() {
	if (!padNsReady) {
		try {
			XMPMeta.registerNamespace(PAD_NS, 'padeiro');
		} catch (err) { }
		padNsReady = true;
	}

	return new XMPMeta(app.project.xmpPacket);
}

function padXmpProp(meta, ns, field) {
	try {
		if (meta.doesPropertyExist(ns, field)) {
			var prop = meta.getProperty(ns, field);

			if (prop && prop.value != null && String(prop.value) != '') return String(prop.value);
		}

		// dc:title / dc:creator gravados como lista
		if (meta.doesPropertyExist(ns, field + '[1]')) return String(meta.getProperty(ns, field + '[1]').value);
	} catch (err) { }

	return '';
}

// um campo do Dublin Core (dc:title…)
function padXmpGet(field) {
	try {
		return padXmpProp(padXmpMeta(), XMPConst.NS_DC, field);
	} catch (err) {
		return '';
	}
}

// Os dados do padeiro no projeto aberto → { atracao, oQueE, designer, pasta, output, producao, templates, criado, versao }
function padMetaRead() {
	var out = {};
	var meta;

	try {
		meta = padXmpMeta();
	} catch (err) {
		return { atracao: '', quadro: '', oQueE: '', designer: '', pasta: '', output: '', producao: '', templates: '', criado: '', versao: '' };
	}

	for (var i = 0; i < PAD_META_FIELDS.length; i++) out[PAD_META_FIELDS[i]] = padXmpProp(meta, PAD_NS, PAD_META_FIELDS[i]);
	out.versao = padXmpProp(meta, PAD_NS, 'versao');

	if (!out.versao) {
		var dc = function (f) {
			return padXmpProp(meta, XMPConst.NS_DC, f);
		};
		var claq = PAD_TOKENS_DO_CAMINHO.nomeDoAep(dc('identifier'));
		var atr = PAD_TOKENS_DO_CAMINHO.nomeDoAep(dc('coverage'));

		out.atracao = dc('coverage');
		out.designer = dc('creator');
		out.pasta = dc('relation');
		out.output = dc('publisher');
		out.criado = dc('date');
		out.oQueE = atr && claq.indexOf(atr + ' ') == 0 ? claq.slice(atr.length + 1) : '';
		out.templates = dc('source') ? padTemplatesText([{ name: '', path: dc('source') }]) : '';
	}

	return out;
}

// Grava os campos passados ('' apaga), junto com os que já estavam (num projeto de antes, os antigos passam para os
// novos e saem). title: o nome do .aep (dc:title), opcional.
function padMetaWrite(fields, title) {
	var cur = padMetaRead();
	var meta = padXmpMeta();
	var dc = XMPConst.NS_DC;
	var i;

	for (var k in fields) if (fields.hasOwnProperty(k) && fields[k] != null) cur[k] = String(fields[k]);
	if (cur.output) cur.output = PAD_CONFIGURACAO.semEspacosAMais(cur.output);

	// toda gravação é de quem está usando: entra nos editores e no salvo por último
	var touch = padEditorsTouch(cur);

	cur.editores = touch.editores;
	cur.salvo = touch.salvo;

	for (i = 0; i < PAD_META_FIELDS.length; i++) {
		var f = PAD_META_FIELDS[i];

		meta.deleteProperty(PAD_NS, f);
		if (cur[f]) meta.setProperty(PAD_NS, f, cur[f]);
	}
	meta.deleteProperty(PAD_NS, 'versao');
	meta.setProperty(PAD_NS, 'versao', PAD_META_VERSION);
	for (i = 0; i < PAD_META_LEGACY.length; i++) meta.deleteProperty(dc, PAD_META_LEGACY[i]);

	// as cópias que aparecem nas informações do arquivo
	if (cur.designer) {
		meta.deleteProperty(dc, 'creator');
		meta.setProperty(dc, 'creator', cur.designer);
	}
	if (cur.criado) {
		meta.deleteProperty(dc, 'date');
		meta.setProperty(dc, 'date', cur.criado);
	}
	if (title) {
		meta.deleteProperty(dc, 'title');
		meta.setProperty(dc, 'title', String(title));
	}

	app.project.xmpPacket = meta.serialize();
}

// os editores de um projeto: [{ sigla, day, time }], do texto 'sigla <tab> dia <tab> hora' por linha (a hora é
// opcional: HH:MM do último salvamento de quem já não é o último; a do último vem da data do arquivo)
function padEditorsList(text) {
	var out = [];
	var lines = String(text || '').split('\n');

	for (var i = 0; i < lines.length; i++) {
		var parts = lines[i].split('\t');

		if (parts[0]) out.push({ sigla: parts[0], day: parts[1] || '', time: parts[2] || '' });
	}

	return out;
}

// o dia (AAAA-MM-DD) e a hora (HH:MM) de uma data em ms
function padDayTime(ms) {
	var d = new Date(ms);
	var two = function (n) {
		return (n < 10 ? '0' : '') + n;
	};

	return { day: d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()), time: two(d.getHours()) + ':' + two(d.getMinutes()) };
}

// os editores e o salvo por último com quem está usando, hoje → { editores, salvo, changed }
function padEditorsTouch(cur) {
	var sigla = padSigla();
	var today = padToday();
	var list = padEditorsList(cur.editores);
	var before = padEditorsList(cur.salvo)[0] || null; // quem era o último, antes de agora
	var lines = [];
	var i;

	if (!sigla) return { editores: cur.editores || '', salvo: cur.salvo || '', changed: false };

	// outra pessoa era a última: a hora do último salvamento dela é a data que o arquivo tinha antes deste
	// salvamento (a barra guarda em PAD_SAVE_SEEN). fica na linha dela, sem gravar nada a mais depois
	var stamp = null;

	try {
		var file = app.project.file;

		if (before && before.sigla != sigla && file && PAD_SAVE_SEEN.path == file.fsName && PAD_SAVE_SEEN.time) stamp = padDayTime(PAD_SAVE_SEEN.time);
	} catch (err) { }

	// quem salva vai para o fim da lista: a ordem das linhas é a ordem em que cada um salvou por último (duas
	// pessoas no mesmo dia: a de baixo salvou depois)
	for (i = 0; i < list.length; i++) {
		if (list[i].sigla == sigla) continue;

		var time = list[i].time;

		if (stamp && list[i].sigla == before.sigla && list[i].day == stamp.day) time = stamp.time;
		lines.push(list[i].sigla + '\t' + list[i].day + (time ? '\t' + time : ''));
	}
	lines.push(sigla + '\t' + today); // a hora de quem é o último vem da data do arquivo

	var editores = lines.join('\n');
	var salvo = sigla + '\t' + today;

	return { editores: editores, salvo: salvo, changed: editores != (cur.editores || '') || salvo != (cur.salvo || '') };
}

// anota quem está usando nos dados do projeto (só num projeto com os dados do padeiro, e só se mudar)
function padEditorsNote() {
	try {
		var cur = padMetaRead();

		if (!cur.atracao || !padEditorsTouch(cur).changed) return false;

		padMetaWrite({});

		return true;
	} catch (err) {
		return false;
	}
}

// o último salvamento visto pela barra: { path, time }
var PAD_SAVE_SEEN = { path: '', time: 0 };

// padeiro:templates: uma linha por template, nome <tab> pasta
function padTemplatesList(text) {
	var out = [];
	var lines = String(text || '').split('\n');

	for (var i = 0; i < lines.length; i++) {
		var parts = lines[i].split('\t');
		var path = parts.length > 1 ? parts[1] : parts[0];

		if (path) out.push({ name: parts.length > 1 ? parts[0] : '', path: path });
	}

	return out;
}

function padTemplatesText(list) {
	var lines = [];

	for (var i = 0; i < list.length; i++) lines.push(String(list[i].name || '').replace(/[\t\n]/g, ' ') + '\t' + list[i].path);

	return lines.join('\n');
}

// Preenchimento e importação de templates: info: { name, path, producao, output }
function padRegisterTemplateUse(info) {
	// o arquivo que sai de um preenchimento não é um projeto: o template e a produção não são mais gravados nele (vão
	// para o registro de uso / webhook). fica só a pasta de output do template, se ainda não houver uma: é para ela
	// que o Render e o Pastas da barra apontam
	try {
		if (info.output && !padMetaRead().output) padMetaWrite({ output: padDisplayPath(padPath(info.output)) });
	} catch (err) { }
}

function padToday() {
	var d = new Date();
	var m = d.getMonth() + 1;
	var day = d.getDate();

	return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}
