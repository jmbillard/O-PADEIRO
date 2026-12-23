/*

---------------------------------------------------------------
> REGRA — a tabela de seções da configuração
---------------------------------------------------------------

Cada seção da configuração é uma linha da tabela (TABELA, abaixo), que diz:
  - onde ela mora: 'equipe' (a configuração da equipe, na rede) ou 'computador' (a deste computador), o arquivo e a
    chave dentro dele;
  - o padrão (padrao): o valor quando não há nada guardado, ou quando o guardado não se aproveita;
  - a limpeza (limpar): valida e normaliza o valor vindo do painel; lança Error com a mensagem (#PAD_…) quando ele não
    serve. Na leitura, um valor que não passa na limpeza perde só o que não serve (o campo volta ao padrão, o item
    da lista sai), com um aviso (#PAD_151) pelo adaptador; lerLimpo, quando existe, é a limpeza mais tolerante usada
    só na leitura;
  - os códigos de erro (codigos) que a limpeza dela lança, para o painel achar a seção (e a aba) de um erro do host
    (secaoDoErro); o #PAD_098 é do host (host/configuracao.jsx), que confere as produções deste computador com as da equipe;
  - os nomes antigos: as chaves antigas da seção (antigos) e os campos antigos de dentro dela (camposAntigos:
    { novo: [antigos] }), lidos quando o nome novo não existe; e os arquivos antigos do arquivo da seção
    (ARQUIVOS_ANTIGOS, abaixo: os arquivos de antes de cada arquivo deste computador, com as mesmas chaves), lidos
    enquanto o arquivo novo não existe. A gravação seguinte grava só o nome novo; o arquivo antigo fica no lugar
    (apagá-lo fica para depois do beta).

Ler uma seção devolve sempre o valor limpo e completo; gravar grava só o nome novo e não mexe nas outras seções. O
formato guardado de cada arquivo não muda: o da equipe guarda também o que a tabela não conhece; um deste computador é
regravado inteiro a cada gravação, com todas as seções dele limpas e só elas (gravar, abaixo).

O módulo não acessa disco: recebe um adaptador que lê e grava um documento (um objeto) pelo nome do arquivo:
  { ler: function (arquivo) → objeto ou null (pode lançar), gravar: function (arquivo, objeto),
    avisar: function (texto) (opcional: o arquivo que não se lê, #PAD_150, e o valor que não serve, #PAD_151) }
A configuração da equipe fica num arquivo na rede (EQUIPE); a deste computador, em arquivos da pasta de dados do
usuário (COMPUTADOR, PERSONALIZADO, LINKS_DESTE_COMPUTADOR e
PROMEIRO_DESTE_COMPUTADOR).
O host tem o adaptador com os arquivos (host/configuracao.jsx), o host de teste o do localStorage (client/js/mock-host.js)
e o teste em Node um em memória. O JSON fica com o adaptador.

Regra compartilhada (ADR 0005): ES3, sem After e sem DOM. O host carrega por #include (a variável global PAD_CONFIGURACAO), o
painel por <script> (window.PAD_CONFIGURACAO) e o teste em Node por require: node extension/scripts/test-regras.js.

Para trocar o nome de uma chave guardada (ou de um campo dela): o nome novo na linha da seção e o antigo em antigos
(ou em camposAntigos).

As seções só da rede (soDaRede na linha): o padrão delas é vazio, porque os endereços e os servidores da equipe não
ficam no código (o repositório é público). Sem a seção no arquivo da equipe, o que depende dela não funciona: é a
seção "não configurada", que é outra coisa que a seção desligada (gravada vazia, ou com ligado: false).
  naoConfiguradas(adaptador) → os nomes das seções só da rede que o arquivo da equipe não tem (nem com o nome
    antigo, nem pela reserva), na ordem da tabela; sem o arquivo, ou ilegível, todas. A seção gravada, mesmo vazia,
    está configurada
A reserva (reserva na linha): o valor de uma seção que o arquivo não tem, achado no resto do arquivo. Os webhooks
d'O PROJETISTA (WEBHOOK_DO_PROJETO, PROJETOS_RECENTES, WEBHOOKS_DO_PROJETISTA) saem do endereço da busca (SEARCH) do
arquivo antigo, no mesmo n8n: assim o arquivo da equipe de antes da revisão continua mandando e lendo os projetos.

*/

(function (root) {
	// as regras que esta usa, pedidas ao carregar (o host e as páginas carregam as duas antes desta)
	var TEXTO = root.PAD_TEXTO || (typeof module === 'object' && module && module.require ? module.require('./texto.js') : null);
	var TOKENS = root.PAD_TOKENS_DO_CAMINHO || (typeof module === 'object' && module && module.require ? module.require('./tokens-do-caminho.js') : null);

	if (!TEXTO || !TOKENS) throw new Error('#PAD_099 - erro inesperado: falta a regra do texto ou a dos tokens do caminho (regras/texto.js, regras/tokens-do-caminho.js).');

	var EQUIPE = 'O_PADEIRO_GLOBAL_config.json';

	// ---------------------------------------------------------------------------------------------------------
	// ajudantes (ES3: sem trim, indexOf de array, Object.keys, Array.isArray…)
	// ---------------------------------------------------------------------------------------------------------

	var trim = TEXTO.trim;

	// o endereço de um webhook (a busca, o registro de uso, o webhook do projeto): http(s), sem espaços, aspas nem os
	// símbolos do terminal (o endereço também vai para a linha de comando do curl, o plano B do host)
	var URL_DO_WEBHOOK = /^https?:\/\/[^\s"'`$\\;&|<>]+$/i;

		function isArray(value) {
		return Object.prototype.toString.call(value) === '[object Array]';
	}

	function indexOf(list, value) {
		for (var i = 0; i < list.length; i++) {
			if (list[i] == value) return i;
		}

		return -1;
	}

	// cópia funda de dados (objetos, listas e valores simples), sem JSON
	function copiar(value) {
		var out, k, i;

		if (value == null || typeof value != 'object') return value;

		if (isArray(value)) {
			out = [];

			for (i = 0; i < value.length; i++) out.push(copiar(value[i]));

			return out;
		}

		out = {};

		for (k in value) {
			if (value.hasOwnProperty(k)) out[k] = copiar(value[k]);
		}

		return out;
	}

	// lista ou texto separado por vírgulas → os itens, sem espaços nas pontas e sem os vazios
	function listaDeVirgulas(value) {
		var list = isArray(value) ? value : String(value == null ? '' : value).split(',');
		var out = [];

		for (var i = 0; i < list.length; i++) {
			var item = trim(list[i]);

			if (item != '') out.push(item);
		}

		return out;
	}

	// tira os acentos e os símbolos (regras/texto.js)
	var semEspeciais = TEXTO.semEspeciais;

	// um termo em maiúsculas, sem acentos e com espaços simples
	function termo(value) {
		return trim(semEspeciais(trim(value).toUpperCase()).replace(/\s+/g, ' '));
	}

	// ---------------------------------------------------------------------------------------------------------
	// produções ('PRODUCTIONS'): [{ name, icon, templatesPath }], na ordem do editor
	// ---------------------------------------------------------------------------------------------------------

	function limparProducoes(list) {
		if (!isArray(list) || list.length == 0) throw new Error('#PAD_051 - a lista de produções não pode ficar vazia.');

		var seen = {};
		var clean = [];

		for (var i = 0; i < list.length; i++) {
			var row = list[i] || {};
			var name = trim(row.name);
			var path = trim(row.templatesPath);

			if (name == '') throw new Error('#PAD_052 - preencha o nome de todas as produções.');
			if (path == '') throw new Error('#PAD_053 - "' + name + '": preencha a pasta de templates.');
			if (seen[name.toUpperCase()]) throw new Error('#PAD_054 - "' + name + '": já existe uma produção com esse nome.');

			seen[name.toUpperCase()] = true;
			clean.push({ name: name, icon: row.icon ? String(row.icon) : '', templatesPath: path });
		}

		return clean;
	}

	// na leitura, uma produção quebrada não derruba a lista: fica de fora (sem nome, sem pasta ou com o nome repetido)
	function lerProducoes(list) {
		var seen = {};
		var clean = [];

		if (!isArray(list)) return [];

		for (var i = 0; i < list.length; i++) {
			var row = list[i] || {};
			var name = trim(row.name);
			var path = trim(row.templatesPath);

			if (name == '' || path == '' || seen[name.toUpperCase()]) continue;

			seen[name.toUpperCase()] = true;
			clean.push({ name: name, icon: row.icon ? String(row.icon) : '', templatesPath: path });
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// mapa de drives ('DRIVES'): { drives: [{ letter, path }], shares: [{ share, server }], defaultServer }
	//   drives        → letra do Windows ↔ caminho de rede (//servidor/share/...)
	//   shares        → volumes sem letra (share → servidor), para converter /Volumes/SHARE em //servidor/SHARE
	//   defaultServer → o servidor usado quando o share não está em nenhum dos dois
	// ---------------------------------------------------------------------------------------------------------

	// o padrão é vazio: os servidores e caminhos da rede da equipe ficam só na configuração da equipe (DRIVES), nunca
	// no código. sem a seção, o padeiro não converte entre letra, rede e /Volumes (regras/caminhos.js)
	var PADRAO_DRIVES = { drives: [], shares: [], defaultServer: '' };

	function limparDrives(d) {
		d = d || {};

		var clean = { drives: [], shares: [], defaultServer: trim(d.defaultServer).replace(/^[\\\/]+|[\\\/]+$/g, '') };
		var drives = isArray(d.drives) ? d.drives : [];
		var shares = isArray(d.shares) ? d.shares : [];
		var seen = {};
		var i;

		for (i = 0; i < drives.length; i++) {
			var letter = trim((drives[i] || {}).letter).replace(/:$/, '').toUpperCase();
			var path = trim((drives[i] || {}).path).replace(/\\/g, '/').replace(/\/+$/, '');

			if (!/^[A-Z]$/.test(letter)) throw new Error('#PAD_079 - drives: a letra do drive ' + (i + 1) + ' precisa ser uma letra de A a Z.');
			if (seen[letter]) throw new Error('#PAD_079 - drives: a letra ' + letter + ': aparece mais de uma vez.');
			if (!/^\/\/[^\/\s]+\/[^\/]+/.test(path)) throw new Error('#PAD_080 - drives: o caminho de ' + letter + ': precisa ser de rede (//servidor/share/...).');

			seen[letter] = true;
			clean.drives.push({ letter: letter, path: path });
		}

		seen = {};

		for (i = 0; i < shares.length; i++) {
			var share = trim((shares[i] || {}).share).replace(/^[\\\/]+|[\\\/]+$/g, '');
			var server = trim((shares[i] || {}).server).replace(/^[\\\/]+|[\\\/]+$/g, '');

			if (share == '' || /[\\\/]/.test(share)) throw new Error('#PAD_081 - drives: o volume ' + (i + 1) + ' precisa de um nome, sem barras.');
			if (server == '' || /[\\\/\s]/.test(server)) throw new Error('#PAD_081 - drives: "' + share + '" precisa do servidor (só o nome, sem barras).');
			if (seen[share.toLowerCase()]) throw new Error('#PAD_081 - drives: o volume "' + share + '" aparece mais de uma vez.');

			seen[share.toLowerCase()] = true;
			clean.shares.push({ share: share, server: server });
		}

		if (/[\\\/\s]/.test(clean.defaultServer)) throw new Error('#PAD_081 - drives: o servidor padrão é só o nome, sem barras.');

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// regra do renomear ('RENAME'): { formatos: [{ prefix, etiqueta, terms }], fixed: [{ match, name }], removeSpecial,
	// textCase, separator }
	//   formatos → na ordem em que são procurados (vale o primeiro encontrado): o prefixo do formato, a etiqueta da
	//              comp e os termos que reconhecem o formato no nome
	//   fixed → os nomes fixos: a comp que contém 'match' (no nome ou na etiqueta) passa a se chamar 'name'
	// os nomes antigos (#46): 'types' (camposAntigos, na tabela) e o 'comment' de cada formato (CAMPOS_ANTIGOS_DO_FORMATO)
	//   removeSpecial tira acentos e símbolos; textCase: upperCase, lowerCase, titleCase ou keep; separator: ' - '
	// ---------------------------------------------------------------------------------------------------------

	var PADRAO_RENOMEAR = {
		formatos: [
			{ prefix: 'RDP', etiqueta: 'RODAPE', terms: ['RODAPE', 'RDP'] },
			{ prefix: 'CRT', etiqueta: 'CARTAO', terms: ['CARTAO', 'CARTOES', 'CRT'] },
			{ prefix: 'LETT', etiqueta: 'LETTERING', terms: ['LETTERING', 'LETT', 'LET'] },
			{ prefix: 'CONFRONTO', etiqueta: 'CONFRONTO', terms: ['CONFRONTO'] },
			{ prefix: 'TARJA', etiqueta: 'TARJA', terms: ['TARJA', 'TRJ', 'TAR'] },
			{ prefix: 'PASSAGEM', etiqueta: 'PASSAGEM', terms: ['PASSAGEM', 'TRANSICAO', 'TRANSICOES', 'LAPADA'] },
			{ prefix: 'ASSINA', etiqueta: 'ASSINATURA', terms: ['ASSINATURA', 'ASSINA', 'ASS'] },
			{ prefix: 'FOTO', etiqueta: 'FOTO', terms: ['FOTO', 'IMG', 'IMAGEM', 'IMAGENS'] },
			{ prefix: 'REF', etiqueta: 'REFERENCIA', terms: ['REFERENCIA', 'PREVIEW', 'REF', 'PREV'] }
		],
		fixed: [{ match: 'LOGO GLOBO', name: 'LOGO GLOBO' }],
		removeSpecial: true,
		textCase: 'upperCase',
		separator: ' - '
	};

	// o campo antigo de dentro de cada formato, lido quando o novo não existe (a gravação grava só o novo)
	var CAMPOS_ANTIGOS_DO_FORMATO = { etiqueta: 'comment' };

	function campoDoFormato(t, campo) {
		return t[campo] != null ? t[campo] : t[CAMPOS_ANTIGOS_DO_FORMATO[campo]];
	}

	function limparRenomear(r) {
		r = r || {};

		var clean = {
			formatos: [],
			fixed: [],
			removeSpecial: r.removeSpecial !== false,
			textCase: /^(upperCase|lowerCase|titleCase|keep)$/.test(r.textCase) ? r.textCase : 'upperCase',
			separator: r.separator == null ? ' - ' : String(r.separator)
		};
		var formatos = isArray(r.formatos) ? r.formatos : [];
		var fixed = isArray(r.fixed) ? r.fixed : [];
		var seen = {};
		var i;

		// os espaços contam (' - '); vai para nomes de comp e de arquivo
		if (clean.separator == '' || clean.separator.length > 5 || /[\\\/:*?"<>|]/.test(clean.separator)) {
			throw new Error('#PAD_082 - renomear: o separador precisa ter de 1 a 5 caracteres, sem \\ / : * ? " < > |.');
		}

		for (i = 0; i < formatos.length; i++) {
			var t = formatos[i] || {};
			var prefix = termo(t.prefix);
			var etiqueta = termo(campoDoFormato(t, 'etiqueta'));
			var list = isArray(t.terms) ? t.terms : String(t.terms == null ? '' : t.terms).split(',');
			var terms = [];

			for (var j = 0; j < list.length; j++) {
				var term = termo(list[j]);

				if (term != '') terms.push(term);
			}

			if (prefix == '') throw new Error('#PAD_082 - renomear: o formato ' + (i + 1) + ' precisa de um prefixo.');
			if (etiqueta == '') throw new Error('#PAD_082 - renomear: "' + prefix + '" precisa de uma etiqueta.');
			if (!terms.length) throw new Error('#PAD_082 - renomear: "' + prefix + '" precisa de ao menos um termo.');
			if (seen[prefix]) throw new Error('#PAD_082 - renomear: o prefixo "' + prefix + '" aparece mais de uma vez.');

			seen[prefix] = true;
			clean.formatos.push({ prefix: prefix, etiqueta: etiqueta, terms: terms });
		}

		for (i = 0; i < fixed.length; i++) {
			var match = termo((fixed[i] || {}).match);
			var name = termo((fixed[i] || {}).name);

			if (match == '' || name == '') throw new Error('#PAD_083 - renomear: o nome fixo ' + (i + 1) + ' precisa do termo e do nome.');

			clean.fixed.push({ match: match, name: name });
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// organizar ('ORGANIZE'): { folders: [{ name, parent, contents }], renderComments, editComments, autoComment,
	// dataExtensions, commentSubfolders, fileTags, version } (a forma de PAD_ORGANIZE, lib/functions/project lib.js)
	// ---------------------------------------------------------------------------------------------------------

	var ORGANIZAR_CONTEUDOS = ['render', 'editaveis', 'precomps', 'videos', 'imagens', 'sequencias', 'audio', 'solidos', 'dados', 'missing'];

	var PADRAO_ORGANIZAR = {
		folders: [
			{ name: '01 COMPS', parent: '', contents: ['render'] },
			{ name: '02 PRECOMPS', parent: '', contents: ['precomps'] },
			{ name: '03 ARQUIVOS', parent: '', contents: [] },
			{ name: 'VIDEOS', parent: '03 ARQUIVOS', contents: ['videos'] },
			{ name: 'IMAGENS', parent: '03 ARQUIVOS', contents: ['imagens', 'sequencias'] },
			{ name: 'AUDIO', parent: '03 ARQUIVOS', contents: ['audio'] },
			{ name: 'SOLIDOS', parent: '03 ARQUIVOS', contents: ['solidos'] },
			{ name: 'DADOS', parent: '03 ARQUIVOS', contents: ['dados'] },
			{ name: 'MISSING', parent: '', contents: ['missing'] }
		],
		renderComments: ['EXPORT', 'LOGO GLOBO', 'TEMPLATE'],
		editComments: ['EDIT'],
		autoComment: 'EXPORTAR',
		dataExtensions: ['.csv', '.json', '.jsx', '.mgjson', '.tsv', '.txt'],
		commentSubfolders: true,
		fileTags: ['FUNDO', 'LOGO', 'FOTO', 'TRILHA', 'LOC']
	};

	function etiquetaLimpa(value) {
		return semEspeciais(trim(value).toUpperCase()).replace(/\s+/g, ' ');
	}

	function limparOrganizar(o) {
		o = o || {};

		var clean = { folders: [], renderComments: [], editComments: [], autoComment: '', dataExtensions: [], commentSubfolders: o.commentSubfolders !== false, fileTags: [], version: 2 };
		var folders = isArray(o.folders) ? o.folders : [];
		var names = {};
		var contents = {};
		var i;

		for (i = 0; i < folders.length; i++) {
			var row = folders[i] || {};
			var name = trim(row.name).replace(/\s+/g, ' ');
			// 'contents' (lista) ou 'content' (um conteúdo só, como nas primeiras versões)
			var list = isArray(row.contents) ? row.contents : (trim(row.content) ? [trim(row.content)] : []);
			var kept = [];

			if (name == '') throw new Error('#PAD_084 - organizar: a pasta ' + (i + 1) + ' precisa de um nome.');
			if (names[name.toUpperCase()]) throw new Error('#PAD_084 - organizar: a pasta "' + name + '" aparece mais de uma vez.');

			for (var t = 0; t < list.length; t++) {
				var content = trim(list[t]);

				if (content == '') continue;
				if (indexOf(ORGANIZAR_CONTEUDOS, content) < 0) throw new Error('#PAD_084 - organizar: tipo desconhecido em "' + name + '".');
				if (contents[content]) throw new Error('#PAD_084 - organizar: "' + name + '" e "' + contents[content] + '" recebem o mesmo tipo.');

				contents[content] = name;
				kept.push(content);
			}

			names[name.toUpperCase()] = true;
			clean.folders.push({ name: name, parent: trim(row.parent), contents: kept });
		}

		// pasta pai: precisa existir e não pode formar ciclo
		for (i = 0; i < clean.folders.length; i++) {
			var f = clean.folders[i];
			var seen = {};
			var cur = f;

			if (f.parent != '' && !names[f.parent.toUpperCase()]) throw new Error('#PAD_084 - organizar: a pasta pai de "' + f.name + '" não existe.');

			for (var c = 0; c < clean.folders.length; c++) {
				if (clean.folders[c].name.toUpperCase() == f.parent.toUpperCase()) f.parent = clean.folders[c].name; // grafia da pasta
			}

			while (cur && cur.parent != '') {
				if (seen[cur.name.toUpperCase()]) throw new Error('#PAD_084 - organizar: "' + f.name + '" está dentro dela mesma.');

				seen[cur.name.toUpperCase()] = true;

				var next = null;

				for (var k = 0; k < clean.folders.length; k++) {
					if (clean.folders[k].name.toUpperCase() == cur.parent.toUpperCase()) next = clean.folders[k];
				}

				cur = next;
			}
		}

		var comments = listaDeVirgulas(o.renderComments);

		for (i = 0; i < comments.length; i++) clean.renderComments.push(etiquetaLimpa(comments[i]));

		if (!clean.renderComments.length) throw new Error('#PAD_085 - organizar: informe ao menos uma etiqueta de render.');

		var edits = o.editComments == null ? ['EDIT'] : listaDeVirgulas(o.editComments); // configurações antigas: o padrão

		for (i = 0; i < edits.length; i++) clean.editComments.push(etiquetaLimpa(edits[i]));

		clean.autoComment = etiquetaLimpa(o.autoComment);

		var matches = false;

		for (i = 0; i < clean.renderComments.length; i++) {
			if (clean.autoComment.indexOf(clean.renderComments[i]) >= 0) matches = true;
		}

		if (clean.autoComment == '' || !matches) throw new Error('#PAD_085 - organizar: a etiqueta automática precisa conter uma das etiquetas de render.');

		var exts = listaDeVirgulas(o.dataExtensions);

		for (i = 0; i < exts.length; i++) clean.dataExtensions.push('.' + exts[i].replace(/^\*?\.+/, '').toLowerCase());

		// as etiquetas dos arquivos (janela de etiquetas); configurações antigas: as do padrão
		var tags = o.fileTags == null ? PADRAO_ORGANIZAR.fileTags : listaDeVirgulas(o.fileTags);

		for (i = 0; i < tags.length; i++) {
			var tag = etiquetaLimpa(tags[i]);

			if (indexOf(clean.fileTags, tag) < 0) clean.fileTags.push(tag);
		}

		return clean;
	}

	// configurações de antes do conteúdo 'sequencias' (sem 'version'): as sequências de imagens iam com os vídeos;
	// agora vão para a pasta das imagens (como no padrão). depois de salva pela configuração, vale o que estiver lá
	function organizarDepoisDeLer(clean, raw) {
		if (raw.version >= 2) return clean;

		for (var i = 0; i < clean.folders.length; i++) {
			if (indexOf(clean.folders[i].contents, 'sequencias') >= 0) return clean;
		}

		for (i = 0; i < clean.folders.length; i++) {
			if (indexOf(clean.folders[i].contents, 'imagens') >= 0) {
				clean.folders[i].contents.push('sequencias');
				break;
			}
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// busca de caminhos ('SEARCH'): { url, caminhosFixos: [{ name, path }] }
	//   url           → o webhook da busca (workflow PROMO - BUSCAR): devolve o índice da busca pronto
	//   caminhosFixos → os caminhos fixos, que aparecem sempre na busca (Mac /Volumes/... ou rede //servidor/share/...)
	// sem 'url' nem os caminhos fixos (o formato de antes do índice da equipe): o padrão
	// ---------------------------------------------------------------------------------------------------------

	// o padrão é vazio (o endereço do n8n e os caminhos da rede ficam só na configuração da equipe): sem a seção, a
	// busca da equipe avisa que não tem endereço (#PAD_058) e o índice local continua
	var PADRAO_BUSCA = { url: '', caminhosFixos: [] };

	function limparBusca(o) {
		o = o || {};

		var list = o.caminhosFixos;

		if (o.url == null && list == null) return copiar(PADRAO_BUSCA);

		var clean = { url: trim(o.url), caminhosFixos: [] };
		var seen = {};

		list = isArray(list) ? list : [];

		// o endereço também vai para a linha de comando do curl (plano B): sem espaços, aspas nem símbolos do terminal.
		// vazio: sem a busca da equipe
		if (clean.url && !URL_DO_WEBHOOK.test(clean.url)) {
			throw new Error('#PAD_086 - busca: endereço do webhook inválido (comece com http:// ou https://, sem espaços nem aspas).');
		}

		for (var i = 0; i < list.length; i++) {
			var name = trim((list[i] || {}).name).replace(/\s+/g, ' ');
			var path = trim((list[i] || {}).path).replace(/\\/g, '/').replace(/\/+$/, '');

			if (name == '' && path == '') continue;
			if (name == '' || path == '') throw new Error('#PAD_086 - busca: o caminho fixo ' + (i + 1) + ' precisa de um nome e de um caminho.');
			if (seen[name.toUpperCase()]) throw new Error('#PAD_086 - busca: o caminho fixo "' + name + '" aparece mais de uma vez.');

			seen[name.toUpperCase()] = true;
			clean.caminhosFixos.push({ name: name, path: path });
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// links da barra ('LINKS'): [{ name, url, icon }], na ordem da barra. 'icon' é um PNG 24 x 24 (literal de string
	// binária, como o das produções); vazio = o favicon do site. A mesma forma dos links pessoais.
	// ---------------------------------------------------------------------------------------------------------

	var PADRAO_LINKS = [];

	function limparLinks(list) {
		var clean = [];

		list = isArray(list) ? list : [];

		for (var i = 0; i < list.length; i++) {
			var row = list[i] || {};
			var name = trim(row.name).replace(/\s+/g, ' ');
			var url = trim(row.url);

			if (name == '') throw new Error('#PAD_087 - links: o link ' + (i + 1) + ' precisa de um nome.');
			if (!/^https?:\/\/\S+$/i.test(url)) throw new Error('#PAD_087 - links: "' + name + '" precisa de um endereço (http:// ou https://, sem espaços).');

			clean.push({ name: name, url: url, icon: row.icon ? String(row.icon) : '' });
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// a barra ('BAR'): { items: [...], hidden: [...] } (aba LAYOUT)
	//   items  → a ordem da barra, plana; 'divider' separa os grupos. as gavetas (templates, projeto e organizar),
	//            cada uma com as de dentro juntas, na ordem de dentro; as soltas (as que faltarem entram no fim)
	//   hidden → as escondidas: as ferramentas, 'gaveta:<chave>' (a gaveta inteira) e 'links' (o bloco de links)
	// a mesma regra do painel (client/js/util.js: barLayout)
	// ---------------------------------------------------------------------------------------------------------

	var BARRA_GAVETAS = { templates: ['preencher', 'duplicar', 'criar-template'], projeto: ['projeto', 'fontes', 'coletar', 'render'], organizar: ['renomear', 'organizar', 'arquivos'] };
	var BARRA_SOLTAS = ['importar', 'pastas', 'copiar-output', 'buscar', 'logo-globo'];
	var BARRA_PADRAO = ['preencher', 'duplicar', 'criar-template', 'divider', 'projeto', 'fontes', 'coletar', 'render', 'divider', 'renomear', 'organizar', 'arquivos', 'divider', 'pastas', 'copiar-output', 'buscar', 'importar', 'logo-globo'];
	// a ferramenta nova que falta numa barra guardada entra logo depois desta (se ela está na barra), não no fim
	var BARRA_NOVA_DEPOIS_DE = { 'copiar-output': 'pastas' };

	function gavetaDe(key) {
		for (var g in BARRA_GAVETAS) {
			if (BARRA_GAVETAS.hasOwnProperty(g) && indexOf(BARRA_GAVETAS[g], key) >= 0) return g;
		}

		return '';
	}

	// o formato de antes (com 'templates' e as gavetas montadas pela primeira ferramenta) vira o de agora: cada gaveta
	// no lugar da primeira ferramenta dela, com a ordem de dentro padrão
	function limparBarra(o) {
		var list = o && isArray(o.items) && o.items.length ? o.items : BARRA_PADRAO;
		var old = false;
		var items = [];
		var hidden = [];
		var seen = {};
		var i, g, m;

		for (i = 0; i < list.length; i++) {
			if (trim(list[i]).toLowerCase() == 'templates') old = true;
		}

		for (i = 0; i < list.length; i++) {
			var key = trim(list[i]).toLowerCase();

			if (key == 'divider') {
				if (items.length && items[items.length - 1] != 'divider') items.push(key); // sem separador no começo nem dois seguidos
				continue;
			}

			var group = key == 'templates' ? 'templates' : gavetaDe(key);

			if (group) {
				if (seen['gaveta:' + group]) continue;
				seen['gaveta:' + group] = true;

				// as de dentro: na ordem da lista (as que faltam, no fim da gaveta); no formato de antes, a padrão
				var mine = [];

				for (m = 0; !old && m < list.length; m++) {
					var k2 = trim(list[m]).toLowerCase();

					if (indexOf(BARRA_GAVETAS[group], k2) >= 0 && indexOf(mine, k2) < 0) mine.push(k2);
				}
				for (m = 0; m < BARRA_GAVETAS[group].length; m++) {
					if (indexOf(mine, BARRA_GAVETAS[group][m]) < 0) mine.push(BARRA_GAVETAS[group][m]);
				}
				for (m = 0; m < mine.length; m++) {
					if (!seen[mine[m]]) {
						seen[mine[m]] = true;
						items.push(mine[m]);
					}
				}
				continue;
			}

			if (indexOf(BARRA_SOLTAS, key) >= 0 && !seen[key]) {
				seen[key] = true;
				items.push(key);
			}
		}

		// gaveta ou ferramenta nova (ou esquecida): no fim
		for (g in BARRA_GAVETAS) {
			if (BARRA_GAVETAS.hasOwnProperty(g) && !seen['gaveta:' + g]) {
				for (m = 0; m < BARRA_GAVETAS[g].length; m++) items.push(BARRA_GAVETAS[g][m]);
			}
		}
		for (i = 0; i < BARRA_SOLTAS.length; i++) {
			if (seen[BARRA_SOLTAS[i]]) continue;

			var vizinha = BARRA_NOVA_DEPOIS_DE.hasOwnProperty(BARRA_SOLTAS[i]) ? indexOf(items, BARRA_NOVA_DEPOIS_DE[BARRA_SOLTAS[i]]) : -1;

			if (vizinha >= 0) items.splice(vizinha + 1, 0, BARRA_SOLTAS[i]);
			else items.push(BARRA_SOLTAS[i]);
		}

		while (items.length && items[items.length - 1] == 'divider') items.pop();

		var h = o && isArray(o.hidden) ? o.hidden : [];

		for (i = 0; i < h.length; i++) {
			var hk = trim(h[i]).toLowerCase();

			if (hk == 'templates') hk = 'gaveta:templates';

			var ok = hk == 'links' || indexOf(items, hk) >= 0 || (hk.indexOf('gaveta:') == 0 && BARRA_GAVETAS.hasOwnProperty(hk.substring(7)));

			if (ok && indexOf(hidden, hk) < 0) hidden.push(hk);
		}

		return { items: items, hidden: hidden };
	}

	// ---------------------------------------------------------------------------------------------------------
	// registro de uso da equipe ('REGISTRO_DE_USO'; antes 'LOG'): { mode, webhook }
	//   mode → webhook (envia a linha para o webhook), csv (na pasta de templates da produção usada), csvEquipe (ao
	//          lado da configuração da equipe; antes 'csvGlobal', ainda lido) ou off
	// ---------------------------------------------------------------------------------------------------------

	// o endereço padrão é vazio (o webhook fica só na configuração da equipe): sem a seção, nada é enviado. gravar o modo
	// webhook pede o endereço
	var PADRAO_REGISTRO = { mode: 'webhook', webhook: '' };

	function limparRegistro(o) {
		var clean = copiar(PADRAO_REGISTRO);

		if (!o) return clean;

		if (o.mode == 'csvGlobal') o.mode = 'csvEquipe'; // o nome antigo
		clean.mode = /^(csv|csvEquipe|off)$/.test(o.mode) ? o.mode : 'webhook';
		clean.webhook = trim(o.webhook);

		// sem aspas, espaços e símbolos do terminal: o endereço vai para a linha de comando do curl
		if (clean.mode == 'webhook' && !URL_DO_WEBHOOK.test(clean.webhook)) {
			throw new Error('#PAD_078 - registro de uso: endereço do webhook inválido (comece com http:// ou https://, sem espaços nem aspas).');
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// aparência ('APPEARANCE', da equipe e desta pessoa): o tema de todas as janelas (client/js/theme.js)
	//   mode → light, dark ou auto; background → gradient ou solid; accent, gradientStart, gradientEnd → #rrggbb;
	//   font → inter, system, helvetica, segoe, roboto, georgia ou mono; logo → PNG no lugar do pãozinho ('' = ele)
	// ---------------------------------------------------------------------------------------------------------

	var PADRAO_APARENCIA = { mode: 'light', background: 'gradient', accent: '#5184f8', gradientStart: '#67b7ff', gradientEnd: '#5649e9', font: 'inter', logo: '' };

	function limparAparencia(o) {
		o = o || {};

		var clean = {
			mode: /^(light|dark|auto)$/.test(o.mode) ? o.mode : PADRAO_APARENCIA.mode,
			background: o.background == 'solid' ? 'solid' : 'gradient',
			accent: trim(o.accent).toLowerCase(),
			gradientStart: trim(o.gradientStart).toLowerCase(),
			gradientEnd: trim(o.gradientEnd).toLowerCase(),
			font: /^(inter|system|helvetica|segoe|roboto|georgia|mono)$/.test(o.font) ? o.font : PADRAO_APARENCIA.font,
			logo: o.logo ? String(o.logo) : ''
		};
		var names = { accent: 'cor de destaque', gradientStart: 'início do degradê', gradientEnd: 'fim do degradê' };

		for (var key in names) {
			if (names.hasOwnProperty(key) && !/^#[0-9a-f]{6}$/.test(clean[key])) throw new Error('#PAD_088 - aparência: ' + names[key] + ' inválida (use #rrggbb).');
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// coletar ('COLETAR'; a chave antiga, em antigos na tabela): { folders: [{ name, parent, contents }] }, a árvore dentro da pasta do projeto
	//   tipos: projeto (a pasta do .aep), videos, sequencias, imagens, audio, dados, fontes, saidas e externos (esses
	//   dois não são coletados: dizem para onde a migração leva cada coisa). 'projectFolders' e 'saveAfter' (antigos)
	//   são ignorados
	// ---------------------------------------------------------------------------------------------------------

	var COLETAR_CONTEUDOS = ['projeto', 'videos', 'sequencias', 'imagens', 'audio', 'dados', 'fontes', 'saidas', 'externos'];

	// o .aep em 01, os arquivos em 02 (por tipo), as saídas em 03 (com os previews), as referências em 04 e, em 05, o
	// que não é do projeto (os arquivos externos)
	var PADRAO_COLETAR = {
		folders: [
			{ name: '01_PROJETOS', parent: '', contents: ['projeto'] },
			{ name: '02_ARQUIVOS', parent: '', contents: [] },
			{ name: 'FONTS', parent: '02_ARQUIVOS', contents: ['fontes'] },
			{ name: 'IMAGENS', parent: '02_ARQUIVOS', contents: ['imagens', 'sequencias'] },
			{ name: 'VIDEOS', parent: '02_ARQUIVOS', contents: ['videos'] },
			{ name: 'AUDIOS', parent: '02_ARQUIVOS', contents: ['audio'] },
			{ name: 'DADOS', parent: '02_ARQUIVOS', contents: ['dados'] },
			{ name: '03_SAIDA', parent: '', contents: ['saidas'] },
			{ name: 'PREVIEWS', parent: '03_SAIDA', contents: [] },
			{ name: '04_REFS', parent: '', contents: [] },
			{ name: '05_EXTERNOS', parent: '', contents: ['externos'] }
		]
	};

	function limparColetar(o) {
		var clean = { folders: [] };
		var folders = o && isArray(o.folders) ? o.folders : [];
		var names = {};
		var owner = {};
		var i;

		for (i = 0; i < folders.length; i++) {
			var row = folders[i] || {};
			var name = trim(row.name).replace(/\s+/g, ' ');
			var list = isArray(row.contents) ? row.contents : [];
			var kept = [];

			if (name == '') throw new Error('#PAD_094 - coletar: a pasta ' + (i + 1) + ' precisa de um nome.');
			if (/[\\\/:*?"<>|]/.test(name)) throw new Error('#PAD_094 - coletar: "' + name + '" não pode ter \\ / : * ? " < > |.');
			if (names[name.toUpperCase()]) throw new Error('#PAD_094 - coletar: a pasta "' + name + '" aparece mais de uma vez.');

			for (var t = 0; t < list.length; t++) {
				var content = trim(list[t]);

				if (content == '') continue;
				if (indexOf(COLETAR_CONTEUDOS, content) < 0) throw new Error('#PAD_094 - coletar: tipo desconhecido em "' + name + '".');
				if (owner[content]) throw new Error('#PAD_094 - coletar: "' + name + '" e "' + owner[content] + '" recebem o mesmo tipo.');

				owner[content] = name;
				kept.push(content);
			}

			names[name.toUpperCase()] = true;
			clean.folders.push({ name: name, parent: trim(row.parent), contents: kept });
		}

		for (i = 0; i < clean.folders.length; i++) {
			var f = clean.folders[i];

			if (f.parent != '' && !names[f.parent.toUpperCase()]) throw new Error('#PAD_094 - coletar: a pasta pai de "' + f.name + '" não existe.');

			// grafia da pasta pai e ciclos
			var seen = {};
			var cur = f;

			while (cur && cur.parent != '') {
				if (seen[cur.name.toUpperCase()]) throw new Error('#PAD_094 - coletar: "' + f.name + '" está dentro dela mesma.');

				seen[cur.name.toUpperCase()] = true;

				var next = null;

				for (var k = 0; k < clean.folders.length; k++) {
					if (clean.folders[k].name.toUpperCase() == cur.parent.toUpperCase()) next = clean.folders[k];
				}

				if (cur == f && next) f.parent = next.name;
				cur = next;
			}
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// banco de fontes ('FONTS'): { bank, copyToBank, copyToProject }. bank '' = a pasta BANCO DE FONTES ao lado da pasta
	// 'extension' na rede (o host sabe qual é); copyToBank false: as fontes dos projetos abertos não são copiadas para o
	// banco; copyToProject false: não são copiadas para a pasta de fontes do projeto. 'upload' (o nome antigo, um só
	// switch para os dois destinos): lido quando o novo não existe; a gravação seguinte grava só os novos
	// ---------------------------------------------------------------------------------------------------------

	// um caminho digitado: barras normais, sem barra no fim
	function caminho(value) {
		return trim(value).replace(/\\/g, '/').replace(/(.)\/+$/, '$1');
	}

	function limparBancoDeFontes(o) {
		o = o || {};

		return {
			bank: caminho(o.bank || ''),
			copyToBank: (o.copyToBank != null ? o.copyToBank : o.upload) !== false,
			copyToProject: (o.copyToProject != null ? o.copyToProject : o.upload) !== false
		};
	}

	// ---------------------------------------------------------------------------------------------------------
	// tipos de projeto ('TIPOS_DE_PROJETO', antes 'PROJECT'; aba TIPOS DE PROJETO): { tipos: [{ name, path, output,
	// file, icon, categoria }] }, a lista "dentro de" da atração nova (host/project.jsx). 'categories': o nome antigo de
	// 'tipos' (camposAntigos, na tabela; #46)
	//   path   → a pasta do projeto, com os tokens do caminho (regras/tokens-do-caminho.js); sem {atracao}, o tipo é a
	//            atração
	//   output → a pasta de output proposta no projeto novo (opcional, com tokens); file → o nome do .aep (opcional,
	//            com tokens); icon → um ícone do seletor (client/js/util.js)
	//   categoria → a categoria da atração nova no banco das atrações (FIM DE ANO → INSTITUCIONAL), que vai no envio
	//            do projeto (opcional; sem ela, a chave não é gravada). O padeiro não confere se ela existe no banco:
	//            quem recebe o envio grava só a que estiver entre as opções de lá
	// sem a seção (ou no formato antigo, com raiz e retrancas): sem tipos
	// ---------------------------------------------------------------------------------------------------------

	// o token do caminho, também com o nome antigo
	function ehToken(nome) {
		var t = TOKENS;

		return indexOf(t.TOKENS, nome) >= 0 || t.ANTIGOS.hasOwnProperty(nome);
	}

	// um caminho de output sem espaços a mais: dois ou mais espaços seguidos viram um, e somem os espaços em volta das
	// barras e nas pontas ("ARTE RJ /SHOWS  2026 " → "ARTE RJ/SHOWS 2026"). Vale em todo caminho de output (o host usa
	// a mesma: padCleanSpaces). Um token vazio ou um nome digitado com espaço sobrando criaria uma pasta quase igual à
	// certa, que ninguém acha depois
	function semEspacosAMais(path) {
		return String(path == null ? '' : path).replace(/[ \t\u00A0]{2,}/g, ' ').replace(/ *([\\\/]) */g, '$1').replace(/^ +| +$/g, '');
	}

	// o nome comparável de um tipo: o nome do .aep (sem acentos nem símbolos)
	function chaveDoTipo(name) {
		return TOKENS.nomeDoAep(name);
	}

	function limparTiposDeProjeto(o) {
		var clean = { tipos: [] };
		var list = o && isArray(o.tipos) ? o.tipos : [];
		var seen = {};

		for (var i = 0; i < list.length; i++) {
			var c = list[i] || {};
			var name = trim(c.name).replace(/\s+/g, ' ').toUpperCase();
			var path = caminho(c.path);
			var output = semEspacosAMais(caminho(c.output));
			// o nome do .aep do tipo (opcional, com tokens): MOOD MENSAL → {proximo_mes} NA GLOBO
			var fileName = trim(c.file).replace(/[\\\/:*?"<>|]+/g, ' ');
			var icon = String(c.icon == null ? '' : c.icon).replace(/[^a-z0-9-]/g, '');
			var categoria = trim(c.categoria).replace(/\s+/g, ' ').toUpperCase();
			var tipo;
			var key = chaveDoTipo(name);
			var re = /\{([^}]*)\}/g;
			var m;

			if (!key) throw new Error('#PAD_089 - tipos de projeto: preencha o nome do tipo de projeto ' + (i + 1) + '.');
			if (seen[key]) throw new Error('#PAD_089 - tipos de projeto: o tipo ' + name + ' aparece mais de uma vez.');
			if (path == '') throw new Error('#PAD_089 - tipos de projeto: o tipo ' + name + ' precisa de um caminho.');

			// {o_que_e} (o que se digita na janela de projeto, depois da atração): só no output e no nome do arquivo. A
			// pasta do projeto é decidida antes de o "o que é" existir
			if (path.indexOf('{o_que_e}') >= 0) throw new Error('#PAD_089 - tipos de projeto: o tipo ' + name + ' usa {o_que_e} na pasta do PROJETO. ele só vale no OUTPUT e no ARQUIVO.');

			while ((m = re.exec(path + ' ' + output + ' ' + fileName)) != null) {
				if (!ehToken(m[1])) throw new Error('#PAD_089 - tipos de projeto: {' + m[1] + '} não é um token do caminho (use {atracao}, {ano}, {mes}, {mes_extenso}, {proximo_mes}, {proximo_mes_num}, {ano_proximo_mes}, {tipo}, {letra}, {o_que_e}, {ano_producao} ou {designer}).');
			}

			seen[key] = true;
			tipo = { name: name, path: path, output: output, file: fileName, icon: icon };
			if (categoria) tipo.categoria = categoria;
			clean.tipos.push(tipo);
		}

		return clean;
	}

	// a categoria do tipo de projeto chamado nome (comparado como o nome do .aep: sem acentos, símbolos nem caixa),
	// na seção dos tipos de projeto já lida; '' quando o tipo não existe ou não tem categoria
	function categoriaDoTipo(secaoDosTipos, nome) {
		var list = secaoDosTipos && isArray(secaoDosTipos.tipos) ? secaoDosTipos.tipos : [];
		var key = chaveDoTipo(nome);

		if (!key) return '';

		for (var i = 0; i < list.length; i++) {
			if (list[i] && chaveDoTipo(list[i].name) == key) return trim(list[i].categoria);
		}

		return '';
	}

	// ---------------------------------------------------------------------------------------------------------
	// a reserva dos webhooks d'O PROJETISTA no arquivo da equipe antigo: o arquivo que não tem WEBHOOK_DO_PROJETO,
	// PROJETOS_RECENTES ou WEBHOOKS_DO_PROJETISTA (os de antes da revisão só têm o SEARCH) acha esses endereços ao
	// lado de outro do mesmo n8n que ele tem, pelo nome do caminho: .../buscar dá .../projeto, .../projetos-recentes,
	// .../projetos-recentes-sumiu e .../filmes-recentes. Sem nenhum endereço com esses nomes, sem reserva (null)
	// ---------------------------------------------------------------------------------------------------------

	var CAMINHO_DOS_WEBHOOKS = {
		projeto: 'projeto',
		recentes: 'projetos-recentes',
		sumiu: 'projetos-recentes-sumiu',
		filmes: 'filmes-recentes',
		busca: 'buscar'
	};

	function baseDosWebhooks(doc) {
		if (!doc || typeof doc != 'object') return '';

		var guardado = function (chave, campo) {
			return doc[chave] && typeof doc[chave] == 'object' ? trim(doc[chave][campo]) : '';
		};
		var conhecidos = [
			[guardado('WEBHOOK_DO_PROJETO', 'url'), CAMINHO_DOS_WEBHOOKS.projeto],
			[guardado('PROJETOS_RECENTES', 'leitura'), CAMINHO_DOS_WEBHOOKS.recentes],
			[guardado('WEBHOOKS_DO_PROJETISTA', 'filmes'), CAMINHO_DOS_WEBHOOKS.filmes],
			[guardado('WEBHOOKS_DO_PROJETISTA', 'sumiu'), CAMINHO_DOS_WEBHOOKS.sumiu],
			[guardado('SEARCH', 'url'), CAMINHO_DOS_WEBHOOKS.busca]
		];

		for (var i = 0; i < conhecidos.length; i++) {
			var url = conhecidos[i][0];
			var fim = '/' + conhecidos[i][1];

			if (URL_DO_WEBHOOK.test(url) && url.length > fim.length && url.slice(-fim.length) == fim) return url.slice(0, url.length - fim.length + 1);
		}

		return '';
	}

	function reservaDoWebhook(campos) {
		return function (doc) {
			var base = baseDosWebhooks(doc);
			var out = {};

			if (!base) return null;

			for (var k in campos) {
				if (campos.hasOwnProperty(k)) out[k] = campos[k] === true ? true : base + CAMINHO_DOS_WEBHOOKS[campos[k]];
			}

			return out;
		};
	}

	// ---------------------------------------------------------------------------------------------------------
	// o webhook do projeto ('WEBHOOK_DO_PROJETO'; aba TELEMETRIA): { url }, o webhook do n8n que recebe o registro de
	// cada .aep da rede criado ou aberto (os projetos recentes) e o cadastro da atração nova (regras/webhook-do-projeto.js;
	// docs/webhook-projeto.md)
	//   url → o padrão é vazio (o workflow da equipe fica só na configuração da equipe); vazia: nada é
	//         enviado. a validação é a da URL do registro de uso: o
	//         endereço também vai para a linha de comando do curl (o plano B do host, sem o Node do painel)
	// ---------------------------------------------------------------------------------------------------------

	function limparWebhookDoProjeto(o) {
		var url = trim(o && o.url);

		if (url && !URL_DO_WEBHOOK.test(url)) {
			throw new Error('#PAD_129 - webhook do projeto: endereço inválido (comece com http:// ou https://, sem espaços nem aspas; vazio: nada é enviado).');
		}

		return { url: url };
	}

	// ---------------------------------------------------------------------------------------------------------
	// os projetos recentes ('PROJETOS_RECENTES'; aba TELEMETRIA): { ligado, leitura }
	//   ligado  → false: nenhum .aep vai ao registro (o aberto e o criado sem cadastro) e O PROJETISTA não mostra a
	//             lista; o cadastro da atração nova e o card do Alterar continuam pelo webhook do projeto
	//   leitura → o webhook de onde O PROJETISTA lê a lista (sem a chave do Padeiro); vazio: a lista não aparece. a
	//             validação é a do webhook do projeto
	// ---------------------------------------------------------------------------------------------------------

	// a leitura padrão é vazia (o webhook fica só na configuração da equipe): sem ela, a lista não aparece
	var PADRAO_PROJETOS_RECENTES = { ligado: true, leitura: '' };

	function limparProjetosRecentes(o) {
		o = o && typeof o == 'object' ? o : {};

		var leitura = o.leitura === undefined ? PADRAO_PROJETOS_RECENTES.leitura : trim(o.leitura);

		if (leitura && !URL_DO_WEBHOOK.test(leitura)) {
			throw new Error('#PAD_147 - projetos recentes: endereço da leitura inválido (comece com http:// ou https://, sem espaços nem aspas; vazio: a lista não aparece).');
		}

		return { ligado: o.ligado !== false, leitura: leitura };
	}

	// ---------------------------------------------------------------------------------------------------------
	// os webhooks d'O PROJETISTA ('WEBHOOKS_DO_PROJETISTA'; só no arquivo da equipe, sem aba no painel): { filmes, sumiu }
	//   filmes → o webhook dos filmes criados na base nos últimos dias (docs/webhook-filmes.md); vazio: sem a lista
	//   sumiu  → o webhook que apaga os registros do .aep que sumiu do disco (docs/webhook-projeto.md); vazio: não avisa
	// o padrão é vazio: os endereços do n8n ficam só na configuração da equipe. a validação é a do webhook do projeto
	// ---------------------------------------------------------------------------------------------------------

	function limparWebhooksDoProjetista(o) {
		o = o && typeof o == 'object' ? o : {};

		var clean = { filmes: trim(o.filmes), sumiu: trim(o.sumiu) };

		if ((clean.filmes && !URL_DO_WEBHOOK.test(clean.filmes)) || (clean.sumiu && !URL_DO_WEBHOOK.test(clean.sumiu))) {
			throw new Error('#PAD_148 - webhooks d\'O PROJETISTA: endereço inválido (comece com http:// ou https://, sem espaços nem aspas; vazio: desligado).');
		}

		return clean;
	}

	// ---------------------------------------------------------------------------------------------------------
	// o servidor pela pasta ('SERVIDOR_POR_PASTA'; só no arquivo da equipe, sem aba no painel): [{ pasta, servidor }]
	//   no Mac, ao montar um compartilhamento: o caminho que tem a pasta (uma pasta inteira, sem diferença de
	//   maiúsculas) monta do servidor dela, antes do mapa de drives. vale a primeira da lista que bate. ex.: um mesmo
	//   compartilhamento em dois servidores, e uma pasta dele que só existe no segundo
	// o padrão é vazio (os servidores ficam só na configuração da equipe): sem a seção, vale o mapa de drives
	// ---------------------------------------------------------------------------------------------------------

	function limparServidorPorPasta(list) {
		var clean = [];

		list = isArray(list) ? list : [];

		for (var i = 0; i < list.length; i++) {
			var pasta = trim((list[i] || {}).pasta).replace(/^[\\\/]+|[\\\/]+$/g, '');
			var servidor = trim((list[i] || {}).servidor).replace(/^[\\\/]+|[\\\/]+$/g, '');

			if (pasta == '' && servidor == '') continue;
			if (pasta == '' || /[\\\/]/.test(pasta)) throw new Error('#PAD_149 - servidor pela pasta: a pasta ' + (i + 1) + ' precisa de um nome, sem barras.');
			if (servidor == '' || /[\\\/\s]/.test(servidor)) throw new Error('#PAD_149 - servidor pela pasta: "' + pasta + '" precisa do servidor (só o nome, sem barras).');

			clean.push({ pasta: pasta, servidor: servidor });
		}

		return clean;
	}

	// o servidor de um caminho do Mac (/Volumes/SHARE/…) pela lista do servidor pela pasta: '' quando nenhuma bate
	function servidorPelaPasta(lista, path) {
		var pastas = String(path || '').replace(/\\/g, '/').toLowerCase().split('/');

		lista = isArray(lista) ? lista : [];

		for (var i = 0; i < lista.length; i++) {
			var alvo = String((lista[i] || {}).pasta || '').toLowerCase();

			if (!alvo) continue;

			for (var j = 0; j < pastas.length; j++) {
				if (pastas[j] == alvo) return String(lista[i].servidor || '');
			}
		}

		return '';
	}

	// ---------------------------------------------------------------------------------------------------------
	// o PROMeiro ('PROMEIRO', aba BUSCAR; jmbillard/TEXTAO#140): { url }
	//   url → o endereço do PROMeiro, só a raiz (o painel acrescenta /api/padeiro/…), sem a barra no fim. vazio (o
	//         padrão): nada fala com o PROMeiro e o NO TRELLO, o aviso e o resto seguem pelo n8n
	// ---------------------------------------------------------------------------------------------------------

	var URL_DO_PROMEIRO = /^https?:\/\/[^\s"'`$\;&|<>?#]+$/i;

	function limparPromeiro(o) {
		var url = trim(o && o.url).replace(/\/+$/, '');

		if (url && !URL_DO_PROMEIRO.test(url)) {
			throw new Error('#PAD_124 - promeiro: endereço do PROMeiro inválido (comece com http:// ou https://, sem espaços, aspas, ? nem #; vazio: nada fala com o PROMeiro).');
		}

		return { url: url };
	}

	// ---------------------------------------------------------------------------------------------------------
	// a chave do Padeiro deste computador no PROMeiro ('computador_promeiro.json', na pasta de dados; antes
	// 'promeiro.json', sem a chave CHAVE: o host lê o antigo, host/promeiro.jsx). { url, chave, estado, designer,
	// conferido }; sem chave, a seção sai do arquivo (padrão null)
	//   url       → o endereço do PROMeiro em que a chave foi pedida (outro endereço na configuração: a chave não vale)
	//   chave     → a chave do Padeiro (às claras só aqui; o PROMeiro guarda só o hash)
	//   estado    → o último estado lido do PROMeiro: pendente, ligada ou revogada
	//   designer  → o nome do designer ligado à chave (quando ligada)
	//   conferido → quando o estado foi lido (ISO)
	// ---------------------------------------------------------------------------------------------------------

	function limparChaveDoPromeiro(o) {
		o = o && typeof o == 'object' ? o : {};

		var chave = trim(o.chave);

		if (!chave) return null;

		return {
			url: trim(o.url).replace(/\/+$/, ''),
			chave: chave.substring(0, 200),
			estado: /^(pendente|ligada|revogada)$/.test(trim(o.estado)) ? trim(o.estado) : '',
			designer: trim(o.designer).substring(0, 120),
			conferido: trim(o.conferido).substring(0, 40)
		};
	}

	// ---------------------------------------------------------------------------------------------------------
	// deste computador ('computador_config.json', antes 'machine_config.json', na pasta de dados do usuário)
	//   designer    → a sigla do designer (antes 'user') ({designer} nos caminhos dos tipos de projeto, antes {usuario}); vazia: a do login
	//   projects    → a pasta dos projetos neste computador (a atração nova vai para ela quando a do tipo não
	//                 pode ser acessada: rede fora ou modo local)
	//   outputs     → o output local (vale quando o output do template não pode ser acessado)
	//   render      → os presets de render { final, preview }
	//   productions → as produções deste computador [{ name, path }] (configuração > templates)
	//   localMode   → o modo local ligado à mão
	//   registroDeUso → o registro de uso ligado neste computador, antes 'log' (ligado: segue o da equipe)
	//   search      → o índice local { mode: webhook | local, folders, foldersOnly, daily }
	//   lists       → a lista de templates { recents (0 a 30), newDays (0 a 90) }
	//   fontsUpload → as fontes deste computador vão para o banco; fontsCheck → a barra confere as fontes sozinha
	// ---------------------------------------------------------------------------------------------------------

	var COMPUTADOR = 'computador_config.json';
	var PERSONALIZADO = 'computador_personalizado.json'; // a aparência e a barra deste computador: só as personalizadas
	var LINKS_DESTE_COMPUTADOR = 'computador_links.json';
	var PROMEIRO_DESTE_COMPUTADOR = 'computador_promeiro.json'; // a chave do Padeiro no PROMeiro
	// os arquivos de antes de cada arquivo deste computador (arquivo novo → [antigos], na ordem de leitura), lidos
	// enquanto o novo não existe; a gravação seguinte grava o novo e deixa o antigo no lugar (apagar fica para depois
	// do beta). Os nomes de antes do #45 e, da sigla, o project_user.json, ainda mais antigo (só com 'user')
	var ARQUIVOS_ANTIGOS = {};

	ARQUIVOS_ANTIGOS[COMPUTADOR] = ['machine_config.json', 'project_user.json'];
	ARQUIVOS_ANTIGOS[PERSONALIZADO] = ['personal_config.json'];
	ARQUIVOS_ANTIGOS[LINKS_DESTE_COMPUTADOR] = ['personal_links.json'];

	// o designer: letras, números, ponto, hífen e sublinhado, em maiúsculas (a mesma limpeza vale para o login). só os
	// acentos saem (regras/texto.js: semAcento); o semEspeciais trocaria o ponto e o sublinhado por espaço (ANA.T → ANAT)
	function limparSigla(value) {
		return TEXTO.semAcento(value).replace(/[^A-Za-z0-9._-]/g, '').substring(0, 24).toUpperCase();
	}

	// uma pasta deste computador: barras normais, sem barra no fim e sem o -1 a -5 de um volume montado de novo
	function limparPasta(value) {
		return caminho(value).replace(/^(\/Volumes\/[^\/]+?)-[1-5](?=\/|$)/i, '$1');
	}

	function limparPresetsDeRender(o) {
		o = o || {};

		return { 'final': trim(o['final'] || ''), preview: trim(o.preview || '') };
	}

	// sem nome, sem pasta ou com o nome repetido: fica de fora
	function limparProducoesDesteComputador(list) {
		var out = [];
		var seen = {};

		list = isArray(list) ? list : [];

		for (var i = 0; i < list.length; i++) {
			var row = list[i] || {};
			var name = trim(row.name).replace(/\s+/g, ' ');
			var path = limparPasta(row.path);

			if (!name || !path || seen[name.toUpperCase()]) continue;

			seen[name.toUpperCase()] = true;
			out.push({ name: name, path: path });
		}

		return out;
	}

	function limparIndiceLocal(o) {
		o = o && typeof o == 'object' ? o : {};

		var folders = [];
		var list = isArray(o.folders) ? o.folders : [];

		for (var i = 0; i < list.length; i++) {
			var path = limparPasta(list[i]);

			if (path) folders.push(path);
		}

		return { mode: o.mode == 'local' ? 'local' : 'webhook', folders: folders, foldersOnly: o.foldersOnly !== false, daily: o.daily !== false };
	}

	function numero(v, def, max) {
		var n = parseInt(v, 10);

		if (isNaN(n)) return def;
		if (n < 0) return 0;

		return n > max ? max : n;
	}

	function limparListaDosTemplates(o) {
		o = o && typeof o == 'object' ? o : {};

		return { recents: numero(o.recents, 5, 30), newDays: numero(o.newDays, 15, 90) };
	}

	function ligado(v) {
		return v !== false;
	}

	function vazio() {
		return null;
	}

	// ---------------------------------------------------------------------------------------------------------
	// a cópia do índice da busca (na pasta temp deste computador). Não é uma seção: é o índice inteiro, grande,
	// gravado e lido também pelo Node do painel (client/js/search-index.js) direto do disco, sem chave nem limpeza.
	// Fica aqui só o nome dela e o de antes, lido enquanto não há a de agora (paraLer).
	// ---------------------------------------------------------------------------------------------------------

	var COPIA_DA_BUSCA = { arquivo: 'busca_copia.json', arquivosAntigos: ['busca_v2.json'] };

	// o arquivo para ler: o de agora ou, sem ele, o primeiro antigo que existir (existe: function (nome) → bool)
	function paraLer(arquivo, existe) {
		if (existe(arquivo.arquivo)) return arquivo.arquivo;

		for (var i = 0; arquivo.arquivosAntigos && i < arquivo.arquivosAntigos.length; i++) {
			if (existe(arquivo.arquivosAntigos[i])) return arquivo.arquivosAntigos[i];
		}

		return arquivo.arquivo;
	}

	// ---------------------------------------------------------------------------------------------------------
	// a configuração da equipe vinda do painel (saveConfiguracaoDaEquipe): o campo do painel → a seção da tabela
	// ---------------------------------------------------------------------------------------------------------

	var CAMPOS_DO_PAINEL = {
		productions: 'producoes', drives: 'mapaDeDrives', rename: 'regraDoRenomear', organize: 'organizar', search: 'buscaDeCaminhos', links: 'links',
		bar: 'barra', registroDeUso: 'registroDeUso', appearance: 'aparencia', coletar: 'coletar', fonts: 'bancoDeFontes', tiposDeProjeto: 'tiposDeProjeto',
		webhookDoProjeto: 'webhookDoProjeto', projetosRecentes: 'projetosRecentes', promeiro: 'promeiro'
	};

	// { campo do painel: valor } → { seção: valor }, só com os campos que vieram (sem as produções: a lista vazia, que
	// a limpeza recusa)
	function secoesDoPainel(a) {
		var out = { producoes: (a && a.productions) || [] };

		for (var campo in CAMPOS_DO_PAINEL) {
			if (CAMPOS_DO_PAINEL.hasOwnProperty(campo) && campo != 'productions' && a && a[campo] !== undefined) out[CAMPOS_DO_PAINEL[campo]] = a[campo];
		}

		return out;
	}

	// ---------------------------------------------------------------------------------------------------------
	// a tabela
	// ---------------------------------------------------------------------------------------------------------

	var TABELA = [
		{ nome: 'producoes', codigos: ['#PAD_051', '#PAD_052', '#PAD_053', '#PAD_054'], onde: 'equipe', arquivo: EQUIPE, chave: 'PRODUCTIONS', padrao: function () { return []; }, limpar: limparProducoes, lerLimpo: lerProducoes },
		{ nome: 'mapaDeDrives', soDaRede: true, codigos: ['#PAD_079', '#PAD_080', '#PAD_081'], onde: 'equipe', arquivo: EQUIPE, chave: 'DRIVES', padrao: function () { return PADRAO_DRIVES; }, limpar: limparDrives },
		{ nome: 'regraDoRenomear', codigos: ['#PAD_082', '#PAD_083'], onde: 'equipe', arquivo: EQUIPE, chave: 'RENAME', camposAntigos: { formatos: ['types'] }, padrao: function () { return PADRAO_RENOMEAR; }, limpar: limparRenomear },
		{ nome: 'organizar', codigos: ['#PAD_084', '#PAD_085'], onde: 'equipe', arquivo: EQUIPE, chave: 'ORGANIZE', padrao: function () { return PADRAO_ORGANIZAR; }, limpar: limparOrganizar, depoisDeLer: organizarDepoisDeLer },
		{ nome: 'buscaDeCaminhos', soDaRede: true, codigos: ['#PAD_086'], onde: 'equipe', arquivo: EQUIPE, chave: 'SEARCH', camposAntigos: { caminhosFixos: ['servidor'] }, padrao: function () { return PADRAO_BUSCA; }, limpar: limparBusca },
		{ nome: 'links', codigos: ['#PAD_087'], onde: 'equipe', arquivo: EQUIPE, chave: 'LINKS', padrao: function () { return PADRAO_LINKS; }, limpar: limparLinks },
		{ nome: 'barra', onde: 'equipe', arquivo: EQUIPE, chave: 'BAR', padrao: function () { return limparBarra({}); }, limpar: limparBarra },
		{ nome: 'registroDeUso', soDaRede: true, codigos: ['#PAD_078'], onde: 'equipe', arquivo: EQUIPE, chave: 'REGISTRO_DE_USO', antigos: ['LOG'], padrao: function () { return PADRAO_REGISTRO; }, limpar: limparRegistro },
		{ nome: 'aparencia', codigos: ['#PAD_088'], onde: 'equipe', arquivo: EQUIPE, chave: 'APPEARANCE', padrao: function () { return PADRAO_APARENCIA; }, limpar: limparAparencia },
		// antigos: a chave com o nome antigo (o termo evitado pelo glossário), lida por compatibilidade
		{ nome: 'coletar', codigos: ['#PAD_094'], onde: 'equipe', arquivo: EQUIPE, chave: 'COLETAR', antigos: ['COLLECT'], padrao: function () { return PADRAO_COLETAR; }, limpar: limparColetar },
		{ nome: 'bancoDeFontes', onde: 'equipe', arquivo: EQUIPE, chave: 'FONTS', padrao: function () { return { bank: '', copyToBank: true, copyToProject: true }; }, limpar: limparBancoDeFontes },
		{ nome: 'tiposDeProjeto', codigos: ['#PAD_089'], onde: 'equipe', arquivo: EQUIPE, chave: 'TIPOS_DE_PROJETO', antigos: ['PROJECT'], camposAntigos: { tipos: ['categories'] }, padrao: function () { return { tipos: [] }; }, limpar: limparTiposDeProjeto },
		{ nome: 'webhookDoProjeto', soDaRede: true, codigos: ['#PAD_129'], onde: 'equipe', arquivo: EQUIPE, chave: 'WEBHOOK_DO_PROJETO', reserva: reservaDoWebhook({ url: 'projeto' }), padrao: function () { return { url: '' }; }, limpar: limparWebhookDoProjeto },
		{ nome: 'projetosRecentes', soDaRede: true, codigos: ['#PAD_147'], onde: 'equipe', arquivo: EQUIPE, chave: 'PROJETOS_RECENTES', reserva: reservaDoWebhook({ ligado: true, leitura: 'recentes' }), padrao: function () { return { ligado: PADRAO_PROJETOS_RECENTES.ligado, leitura: PADRAO_PROJETOS_RECENTES.leitura }; }, limpar: limparProjetosRecentes },
		{ nome: 'promeiro', codigos: ['#PAD_124'], onde: 'equipe', arquivo: EQUIPE, chave: 'PROMEIRO', padrao: function () { return { url: '' }; }, limpar: limparPromeiro },
		{ nome: 'webhooksDoProjetista', soDaRede: true, codigos: ['#PAD_148'], onde: 'equipe', arquivo: EQUIPE, chave: 'WEBHOOKS_DO_PROJETISTA', reserva: reservaDoWebhook({ filmes: 'filmes', sumiu: 'sumiu' }), padrao: function () { return { filmes: '', sumiu: '' }; }, limpar: limparWebhooksDoProjetista },
		{ nome: 'servidorPorPasta', soDaRede: true, codigos: ['#PAD_149'], onde: 'equipe', arquivo: EQUIPE, chave: 'SERVIDOR_POR_PASTA', padrao: function () { return []; }, limpar: limparServidorPorPasta },

		// deste computador
		{ nome: 'sigla', onde: 'computador', arquivo: COMPUTADOR, chave: 'designer', antigos: ['user'], padrao: function () { return ''; }, limpar: limparSigla },
		{ nome: 'modoLocal', onde: 'computador', arquivo: COMPUTADOR, chave: 'localMode', antigos: ['homeOffice'], padrao: function () { return false; }, limpar: function (v) { return v === true; } },
		{ nome: 'registroDeUsoLigado', onde: 'computador', arquivo: COMPUTADOR, chave: 'registroDeUso', antigos: ['log'], padrao: function () { return true; }, limpar: ligado },
		{ nome: 'pastaDosProjetos', onde: 'computador', arquivo: COMPUTADOR, chave: 'projects', padrao: function () { return ''; }, limpar: limparPasta },
		{ nome: 'outputLocal', onde: 'computador', arquivo: COMPUTADOR, chave: 'outputs', padrao: function () { return ''; }, limpar: limparPasta },
		{ nome: 'presetsDeRender', onde: 'computador', arquivo: COMPUTADOR, chave: 'render', padrao: function () { return limparPresetsDeRender({}); }, limpar: limparPresetsDeRender },
		// sem a lista (padrão null), o host monta as produções deste computador das pastas de antes ('templates'), que
		// dependem das produções da equipe (host/configuracao.jsx: padProducoesDesteComputador)
		{ nome: 'producoesDesteComputador', codigos: ['#PAD_098'], onde: 'computador', arquivo: COMPUTADOR, chave: 'productions', padrao: vazio, limpar: limparProducoesDesteComputador },
		{ nome: 'indiceLocal', onde: 'computador', arquivo: COMPUTADOR, chave: 'search', padrao: function () { return limparIndiceLocal({}); }, limpar: limparIndiceLocal },
		{ nome: 'listaDosTemplates', onde: 'computador', arquivo: COMPUTADOR, chave: 'lists', padrao: function () { return limparListaDosTemplates({}); }, limpar: limparListaDosTemplates },
		{ nome: 'fontesNoBanco', onde: 'computador', arquivo: COMPUTADOR, chave: 'fontsUpload', padrao: function () { return true; }, limpar: ligado },
		{ nome: 'fontesConferir', onde: 'computador', arquivo: COMPUTADOR, chave: 'fontsCheck', padrao: function () { return true; }, limpar: ligado },
		{ nome: 'linksDesteComputador', codigos: ['#PAD_087'], onde: 'computador', arquivo: LINKS_DESTE_COMPUTADOR, chave: 'LINKS', padrao: function () { return []; }, limpar: limparLinks },
		// sem a personalizada (padrão null): vale a da equipe
		{ nome: 'aparenciaDesteComputador', codigos: ['#PAD_088'], onde: 'computador', arquivo: PERSONALIZADO, chave: 'APPEARANCE', padrao: vazio, limpar: limparAparencia },
		{ nome: 'barraDesteComputador', onde: 'computador', arquivo: PERSONALIZADO, chave: 'BAR', padrao: vazio, limpar: limparBarra },
		// sem a chave (padrão null): o painel pede uma ao PROMeiro (js/promeiro.js)
		{ nome: 'chaveDoPromeiro', onde: 'computador', arquivo: PROMEIRO_DESTE_COMPUTADOR, chave: 'CHAVE', padrao: vazio, limpar: limparChaveDoPromeiro }
	];

	// os arquivos antigos de cada seção: os do arquivo dela, no mapa por arquivo (ARQUIVOS_ANTIGOS, acima)
	for (var t = 0; t < TABELA.length; t++) {
		if (ARQUIVOS_ANTIGOS.hasOwnProperty(TABELA[t].arquivo)) TABELA[t].arquivosAntigos = ARQUIVOS_ANTIGOS[TABELA[t].arquivo];
	}

	// ---------------------------------------------------------------------------------------------------------
	// ler e gravar pela tabela
	// ---------------------------------------------------------------------------------------------------------

	function criar(tabela) {
		function secao(nome) {
			for (var i = 0; i < tabela.length; i++) {
				if (tabela[i].nome == nome) return tabela[i];
			}

			throw new Error('#PAD_099 - configuração: seção desconhecida: ' + nome);
		}

		// a seção de um erro (#PAD_…): a primeira com o código, de preferência do lado pedido ('equipe' ou
		// 'computador'); null quando nenhuma seção lança o código
		function secaoDoErro(mensagem, onde) {
			var m = /#PAD_\d+/.exec(String(mensagem == null ? '' : mensagem));
			var outra = null;

			if (!m) return null;

			for (var i = 0; i < tabela.length; i++) {
				if (!tabela[i].codigos || indexOf(tabela[i].codigos, m[0]) < 0) continue;
				if (!onde || tabela[i].onde == onde) return tabela[i].nome;
				if (!outra) outra = tabela[i].nome;
			}

			return outra;
		}

		function padrao(nome) {
			return copiar(secao(nome).padrao());
		}

		function limpar(nome, valor) {
			return secao(nome).limpar(copiar(valor));
		}

		// o valor guardado da seção num documento: a chave nova ou, sem ela, a primeira antiga que existir; os campos
		// antigos de dentro viram os novos (só quando o novo não existe). Sem nenhuma, a reserva da seção (os webhooks
		// d'O PROJETISTA achados ao lado do SEARCH do arquivo antigo), quando ela tem
		function bruto(s, doc) {
			var valor = null;
			var i, novo, k;

			if (!doc || typeof doc != 'object') return null;

			if (doc[s.chave] != null) valor = doc[s.chave];

			for (i = 0; valor == null && s.antigos && i < s.antigos.length; i++) {
				if (doc[s.antigos[i]] != null) valor = doc[s.antigos[i]];
			}

			if (valor == null && s.reserva) return s.reserva(doc);

			if (valor == null || !s.camposAntigos || typeof valor != 'object' || isArray(valor)) return valor;

			valor = copiar(valor);

			for (novo in s.camposAntigos) {
				if (!s.camposAntigos.hasOwnProperty(novo)) continue;

				for (i = 0; i < s.camposAntigos[novo].length; i++) {
					k = s.camposAntigos[novo][i];

					if (valor[novo] == null && valor[k] != null) valor[novo] = valor[k];

					delete valor[k];
				}
			}

			return valor;
		}

		// lê uma seção: sempre o valor limpo e completo (sem nada, ou com um valor que não se aproveita: o padrão).
		// Sem o arquivo da seção (ou ilegível), procura nos arquivos antigos dele (arquivosAntigos), na mesma chave, um
		// depois do outro. Com o arquivo novo, os antigos não são mais lidos: ele foi gravado inteiro, com o que se
		// aproveitou deles, e uma seção que saiu dele (null: de volta ao padrão) não volta do antigo.
		// O arquivo que existe e não se lê (a rede fora, o JSON quebrado: o adaptador lança) e o valor que não se
		// aproveita não ficam calados: o aviso vai ao adaptador (avisar, quando ele tem)
		function ler(adaptador, nome) {
			var s = secao(nome);
			var arquivos = [s.arquivo].concat(s.arquivosAntigos || []);
			var doc;

			for (var i = 0; i < arquivos.length; i++) {
				try {
					doc = adaptador.ler(arquivos[i]);
				} catch (err) {
					doc = null;
					avisar(adaptador, '#PAD_150 - configuração: ' + arquivos[i] + ' não pôde ser lido (' + mensagemDe(err) + '): o que está nele fica com o padrão.');
				}

				if (bruto(s, doc) != null) return lerDe(doc, nome, adaptador);
				if (i == 0 && doc && typeof doc == 'object') break;
			}

			return padrao(nome);
		}

		function naoConfiguradas(adaptador) {
			var doc = null;
			var out = [];

			try {
				doc = adaptador.ler(EQUIPE);
			} catch (err) {
				doc = null;
			}

			for (var i = 0; i < tabela.length; i++) {
				if (tabela[i].soDaRede && bruto(tabela[i], doc) == null) out.push(tabela[i].nome);
			}

			return out;
		}

		// a mesma leitura, de um documento já lido. O valor que não passa na limpeza perde só o que não serve (o campo
		// do objeto, o item da lista: aproveitar, abaixo), com o aviso a quem lê (adaptador.avisar, opcional)
		function lerDe(doc, nome, adaptador) {
			var s = secao(nome);
			var valor = bruto(s, doc);
			var limparLido = function (v) {
				var limpo = (s.lerLimpo || s.limpar)(copiar(v));

				return s.depoisDeLer ? s.depoisDeLer(limpo, v) : limpo;
			};

			if (valor == null) return padrao(nome);

			try {
				return limparLido(valor);
			} catch (err) {
				var r = aproveitar(valor, padrao(nome), limparLido);

				avisar(adaptador, '#PAD_151 - configuração: ' + nome + ' (' + s.chave + ') tem um valor que não serve (' + mensagemDe(err) + '): ' +
					(r.fora.length ? 'fica o padrão em ' + r.fora.join(', ') + '.' : 'fica o padrão da seção.'));

				return r.limpo;
			}
		}

		// O valor que não passou na limpeza, sem o que não serve: num objeto, cada campo é provado sozinho sobre o padrão
		// (o que falha fica com o padrão); numa lista, cada item sozinho (o que falha sai). Sem nada que se aproveite, ou
		// quando a soma dos bons ainda falha, o padrão inteiro. → { limpo, fora: [os campos ou itens que saíram] }
		function aproveitar(valor, base, limparLido) {
			var bons, fora = [], tentativa, k, i;

			if (isArray(valor)) {
				bons = [];

				for (i = 0; i < valor.length; i++) {
					try {
						limparLido([valor[i]]);
						bons.push(valor[i]);
					} catch (err) {
						fora.push('o item ' + (i + 1));
					}
				}
			} else if (valor && typeof valor == 'object') {
				bons = base && typeof base == 'object' && !isArray(base) ? copiar(base) : {};

				for (k in valor) {
					if (!valor.hasOwnProperty(k)) continue;

					tentativa = copiar(bons);
					tentativa[k] = valor[k];

					try {
						limparLido(tentativa);
						bons[k] = valor[k];
					} catch (err) {
						fora.push(k);
					}
				}
			}

			if (bons == null || !fora.length) return { limpo: copiar(base), fora: [] };

			try {
				return { limpo: limparLido(bons), fora: fora };
			} catch (err) {
				return { limpo: copiar(base), fora: [] };
			}
		}

		function avisar(adaptador, texto) {
			if (adaptador && typeof adaptador.avisar == 'function') adaptador.avisar(texto);
		}

		function mensagemDe(err) {
			return trim(err && err.message ? err.message : err);
		}

		// um documento novo com as seções de 'valores' ({ nome: valor }) limpas, cada uma só com o nome novo; as
		// outras chaves ficam como estão. Lança Error (a mensagem da limpeza) sem mudar nada.
		function aplicar(doc, valores) {
			var out = {};
			var limpos = {};
			var nome, k, i, s;

			for (nome in valores) {
				if (valores.hasOwnProperty(nome) && valores[nome] != null) limpos[nome] = limpar(nome, valores[nome]);
			}

			if (doc && typeof doc == 'object') {
				for (k in doc) {
					if (doc.hasOwnProperty(k)) out[k] = doc[k];
				}
			}

			for (nome in limpos) {
				if (!limpos.hasOwnProperty(nome)) continue;

				s = secao(nome);
				out[s.chave] = limpos[nome];

				for (i = 0; s.antigos && i < s.antigos.length; i++) delete out[s.antigos[i]];
			}

			return out;
		}

		// o documento da equipe para exportar: só as seções da equipe que o arquivo tem (sem as da reserva), limpas e com o
		// nome de agora, no formato do arquivo da equipe. O que a tabela não conhece (uma chave de fora, um campo a mais
		// dentro de uma seção) não sai: pode ser um segredo.
		// → { doc, fora: [as chaves que ficaram de fora], tirados: [os itens que a limpeza tirou: 'LINKS, item 2 (NOME)'] }
		function paraExportar(doc) {
			var out = {};
			var fora = [];
			var tirados = [];
			var conhecidas = [];
			var chaves, i, j, k;

			if (!doc || typeof doc != 'object' || isArray(doc)) throw new Error('#PAD_188 - a configuração da equipe não pôde ser lida agora: nada foi exportado.');

			for (i = 0; i < tabela.length; i++) {
				if (tabela[i].onde != 'equipe') continue;

				chaves = [tabela[i].chave].concat(tabela[i].antigos || []);
				conhecidas = conhecidas.concat(chaves);

				for (j = 0; j < chaves.length; j++) {
					if (doc[chaves[j]] == null) continue;

					out[tabela[i].chave] = lerDe(doc, tabela[i].nome);
					tirados = tirados.concat(tiradosDe(tabela[i], doc));
					break;
				}
			}

			for (k in doc) {
				if (doc.hasOwnProperty(k) && indexOf(conhecidas, k) < 0) fora.push(k);
			}

			return { doc: out, fora: fora, tirados: tirados };
		}

		// o que a leitura tira de uma seção: o item da lista que não serve, ou o campo que fica com o padrão
		function tiradosDe(s, doc) {
			var valor = bruto(s, doc);
			var bons = [];
			var out = [];
			var i, item, nome;

			if (!isArray(valor)) {
				lerDe(doc, s.nome, { avisar: function (texto) {
					out.push(s.chave + ' (' + trim(texto).replace(/^#PAD_151 - configuração: [^(]*\([^)]*\) /, '').replace(/#PAD_\w+ - /g, '').replace(/\.$/, '') + ')');
				} });

				return out;
			}

			for (i = 0; i < valor.length; i++) {
				try {
					s.limpar(copiar(bons.concat([valor[i]])));
					bons.push(valor[i]);
				} catch (err) {
					item = valor[i] || {};
					nome = trim(item.name || item.pasta || '');
					out.push(s.chave + ', item ' + (i + 1) + (nome ? ' (' + nome + ')' : ''));
				}
			}

			return out;
		}

		// o documento inteiro de um arquivo deste computador: todas as seções da tabela que moram nele, cada uma com o
		// valor enviado (já limpo) ou, sem ele, o lido (limpo e completo, com os nomes antigos já lidos). As sem valor
		// (padrão null e nada guardado, ou enviadas null) ficam de fora; as chaves que a tabela não conhece saem.
		function inteiro(adaptador, arquivo, limpos) {
			var out = {};
			var i, s, valor;

			for (i = 0; i < tabela.length; i++) {
				s = tabela[i];

				if (s.arquivo != arquivo) continue;

				valor = limpos.hasOwnProperty(s.nome) ? limpos[s.nome] : ler(adaptador, s.nome);

				if (valor != null) out[s.chave] = valor;
			}

			return out;
		}

		// grava as seções de 'valores' ({ nome: valor }), um documento por arquivo. Limpa todas antes de gravar a
		// primeira: um valor que não serve lança Error e nada é gravado. Devolve { nome: valor limpo }.
		//   - da equipe: só as enviadas mudam; as outras seções e as chaves de fora da tabela ficam como estão;
		//   - deste computador: o arquivo é gravado inteiro (inteiro, acima), com as enviadas e as outras seções dele
		//     como estão guardadas; null numa seção deste computador a tira do arquivo (volta ao padrão).
		// Os arquivos antigos ficam no lugar: o novo, gravado, passa a valer sozinho (ler, acima). Apagar os antigos
		// fica para depois do beta, quando ninguém mais voltar a uma versão que só conhece os nomes antigos.
		function gravar(adaptador, valores) {
			var porArquivo = {};
			var limpos = {};
			var nome, arquivo, doc, s;

			for (nome in valores) {
				if (!valores.hasOwnProperty(nome) || valores[nome] === undefined) continue;

				s = secao(nome);

				if (valores[nome] === null) {
					if (s.onde != 'computador') continue;

					limpos[nome] = null;
				} else {
					limpos[nome] = limpar(nome, valores[nome]);
				}

				if (!porArquivo[s.arquivo]) porArquivo[s.arquivo] = { computador: s.onde == 'computador', limpos: {} };
				porArquivo[s.arquivo].limpos[nome] = limpos[nome];
			}

			for (arquivo in porArquivo) {
				if (!porArquivo.hasOwnProperty(arquivo)) continue;

				if (porArquivo[arquivo].computador) {
					doc = inteiro(adaptador, arquivo, porArquivo[arquivo].limpos);
				} else {
					try {
						doc = aplicar(adaptador.ler(arquivo), porArquivo[arquivo].limpos);
					} catch (err) {
						doc = aplicar(null, porArquivo[arquivo].limpos); // ilegível: começa de novo (como antes)
					}
				}

				adaptador.gravar(arquivo, doc);
			}

			return limpos;
		}

		return {
			secao: secao, secaoDoErro: secaoDoErro, padrao: padrao, limpar: limpar, ler: ler, lerDe: lerDe, naoConfiguradas: naoConfiguradas, aplicar: aplicar, paraExportar: paraExportar, gravar: gravar, criar: criar, paraLer: paraLer,
			secoesDoPainel: secoesDoPainel, CAMPOS_DO_PAINEL: CAMPOS_DO_PAINEL, caminho: caminho, semEspacosAMais: semEspacosAMais, categoriaDoTipo: categoriaDoTipo,
			EQUIPE: EQUIPE, COMPUTADOR: COMPUTADOR, PERSONALIZADO: PERSONALIZADO, LINKS_DESTE_COMPUTADOR: LINKS_DESTE_COMPUTADOR, PROMEIRO_DESTE_COMPUTADOR: PROMEIRO_DESTE_COMPUTADOR, COPIA_DA_BUSCA: COPIA_DA_BUSCA
		};
	}

	var api = criar(TABELA);

	api.servidorPelaPasta = servidorPelaPasta;

	// a variável global sempre (o painel do After tem window e também module, com o Node ligado); o module.exports no Node
	root.PAD_CONFIGURACAO = api;

	if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : this);
