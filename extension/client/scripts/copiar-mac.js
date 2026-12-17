// O PADEIRO: o botao Copiar output (O CONTINUISTA), no macOS. Poe na area de transferencia SO o texto (UTF-8: os
// dados e os caminhos do Mac e do Windows; o clique esquerdo) ou SO a imagem (PNG e TIFF; o clique direito): com os
// dois juntos, o app de chat escolhia o texto e a imagem nao aparecia.
// O painel copia este arquivo para a pasta temporaria e chama (child_process.execFile, sem shell):
//   osascript -l JavaScript copiar-mac.js texto <txt>
//   osascript -l JavaScript copiar-mac.js imagem <png>
// O osascript entrega ao run(argv) os argumentos depois do script, como uma lista de strings (man osascript; JXA
// Cookbook, "Shell and CLI Interactions"). Mesmo assim, cada item passa por ObjC.unwrap e String().
// O painel de antes (aberto antes da atualizacao, sem recarregar) chama com <png> <txt>, sem o modo: o modo sai entao
// da extensao do arquivo (.txt: texto; .png: imagem); com os dois, vai a imagem e o texto juntos, como antes.
// JXA: um metodo do Objective-C sem argumentos e chamado como propriedade (pb.clearContents).
ObjC.import('AppKit');

function comoTexto(x) {
	try {
		var u = ObjC.unwrap(x);

		if (u !== undefined && u !== null) x = u;
	} catch (err) {}

	return String(x);
}

function extensao(caminho) {
	var m = /\.([^.\/]+)$/.exec(caminho);

	return m ? m[1].toLowerCase() : '';
}

// o que recebeu, para o aviso: quantos e quais
function recebidos(args) {
	var out = [];

	for (var i = 0; i < args.length; i++) out.push('"' + args[i] + '"');

	return args.length + ' argumento' + (args.length == 1 ? '' : 's') + (out.length ? ': ' + out.join(', ') : '');
}

// { txt, png }: o que copiar
function pedido(args) {
	var p = { txt: '', png: '' };
	var arquivos = args;
	var i;

	if (args.length && (args[0].toLowerCase() == 'texto' || args[0].toLowerCase() == 'imagem')) {
		if (args.length < 2) return null;
		if (args[0].toLowerCase() == 'texto') p.txt = args[1];
		else p.png = args[1];

		return p;
	}

	// sem o modo (o painel de antes): pela extensao
	for (i = 0; i < arquivos.length; i++) {
		if (extensao(arquivos[i]) == 'txt') p.txt = arquivos[i];
		else if (extensao(arquivos[i]) == 'png') p.png = arquivos[i];
	}

	return p.txt || p.png ? p : null;
}

function run(argv) {
	var args = [];
	var lista = argv || [];

	for (var i = 0; i < lista.length; i++) args.push(comoTexto(lista[i]));

	var p = pedido(args);

	if (!p) throw new Error('uso: copiar-mac.js texto <txt> | imagem <png> (recebeu ' + recebidos(args) + ')');

	var txt = null;
	var png = null;
	var img = null;

	if (p.txt) {
		txt = $.NSString.stringWithContentsOfFileEncodingError(p.txt, $.NSUTF8StringEncoding, null);
		if (!txt || txt.isNil()) throw new Error('o texto nao foi lido: ' + p.txt);
	}
	if (p.png) {
		png = $.NSData.dataWithContentsOfFile(p.png);
		if (!png || png.isNil()) throw new Error('a imagem nao foi lida: ' + p.png);
		img = $.NSImage.alloc.initWithData(png);
	}

	var pb = $.NSPasteboard.generalPasteboard;

	pb.clearContents;
	if (png) {
		pb.setDataForType(png, $.NSPasteboardTypePNG);
		// o TIFF tambem: os apps mais antigos so leem a imagem por ele
		if (img && !img.isNil()) pb.setDataForType(img.TIFFRepresentation, $.NSPasteboardTypeTIFF);
	}
	if (txt) pb.setStringForType(txt, $.NSPasteboardTypeString);

	return 'ok';
}
