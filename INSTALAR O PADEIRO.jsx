/*

---------------------------------------------------------------
> 🥖 O PADEIRO — instalador
---------------------------------------------------------------

No After Effects: File > Scripts > Run Script File... e escolha este arquivo, direto da pasta do padeiro
na rede. Funciona no macOS e no Windows (rodando dentro do After Effects, o macOS não bloqueia).

O código do padeiro continua na rede: a máquina recebe só um carregador (o manifest e uma página por
painel que abre a página de verdade, na pasta 'extension' da rede). Para atualizar o padeiro, basta trocar
os arquivos na rede e reabrir a janela; o instalador só precisa rodar de novo quando o manifest mudar
(uma janela nova, por exemplo).

Passo a passo (como o instalador do script antigo):
  1. boas-vindas;
  2. checagem: versão do After Effects, acesso à rede / escrita de arquivos (com atalho para as
     preferências), pasta 'extension' e lista de produções compartilhada;
  3. ação: instalar / atualizar ou remover;
  4. andamento e conclusão.

Instalar / atualizar:
  1. grava o carregador na pasta de extensões CEP do usuário;
  2. liga o PlayerDebugMode (extensões sem assinatura só carregam com ele);
  3. grava onde está a configuração da equipe (O_PADEIRO_GLOBAL_config.json, ao lado deste arquivo; se
     só houver o arquivo antigo, O_PADEIRO_config.json, ele é copiado com o nome novo);
  4. remove a versão antiga (o script 'O PADEIRO.jsx' das pastas ScriptUI Panels);
  5. tira as janelas com os ids antigos (OLD_IDS): a instalação nova só registra os ids do manifest da rede, as
     outras cópias do padeiro saem na faxina, e o cache do CEP de cada id antigo (o que a janela guardava no
     computador) é apagado. assim nenhuma janela antiga sobra no menu, e as novas abrem no tamanho padrão.

*/

(function () {
	var EXT_ID = 'com.jmbillard.opadeiro.panel';
	var IS_MAC = $.os.indexOf('Win') < 0;
	var WIDTH = 340;

	var here = new File($.fileName).parent;
	var src = new Folder(here.fsName + '/extension');
	// a configuração da equipe: o nome novo (O_PADEIRO_GLOBAL_config.json) separa do arquivo das versões antigas, que continuam com o seu
	var sharedList = new File(here.fsName + '/O_PADEIRO_GLOBAL_config.json');
	var oldList = new File(here.fsName + '/O_PADEIRO_config.json');
	var userData = Folder.userData.fsName; // macOS: ~/Library/Application Support | Windows: %APPDATA%
	var dest = new Folder(userData + '/Adobe/CEP/extensions/' + EXT_ID);
	var prefsFolder = new Folder(userData + '/O PADEIRO script');
	// os ids antigos das janelas, só para a faxina (o manifest não tem mais nenhum deles): a janela de projeto
	// (hoje com.jmbillard.opadeiro.projetista), o criador de templates (hoje ...confeiteiro) e a janela do coletar
	// (hoje ...catador)
	var OLD_IDS = ['com.jmbillard.opadeiro.project', 'com.jmbillard.opadeiro.maker', 'com.jmbillard.opadeiro.collect']; // ids antigos

	// banner (PNG 360 x 84) no mesmo visual da extensão
	var BANNER = '\x89PNG\x0D\x0A\x1A\x0A\x00\x00\x00\x0DIHDR\x00\x00\x01h\x00\x00\x00T\x08\x03\x00\x00\x00\x98\xF4]\x85\x00\x00\x01\x80PLTE\xFF\xFF\xFF\xFE\xFF\xFF\xFE\xFE\xFF\xE6\xEE\xFF\xEE\xC3\x89\xC0\xD4\xFF\x8C\xBB\xFF\xC8\xB0\x9En\xB4\xFFj\xB3\xFFi\xB1\xFFh\xAF\xFFg\xAE\xFFg\xAD\xFFf\xAC\xFF\xB3\xA3\xA6f\xAA\xFFe\xAA\xFEd\xA8\xFEd\xA7\xFEc\xA7\xFDb\xA5\xFEb\xA4\xFEa\xA3\xFCa\xA2\xFD`\xA1\xFD`\xA0\xFD_\x9F\xFF^\x9D\xFF^\x9E\xFAl\x97\xE9]\x9B\xFF]\x9C\xFC]\x99\xFE\\\x9A\xFD\\\x99\xFE[\x98\xFF[\x99\xFA[\x97\xFFZ\x97\xF9Z\x96\xFDY\x95\xFDY\x94\xFDX\x93\xFFX\x92\xFFX\x93\xF0X\x90\xFFW\x91\xFFW\x90\xFFV\x92\xEDV\x8F\xFEV\x8E\xFDU\x8D\xFFU\x8C\xFFT\x8C\xFFT\x8B\xFFS\x8C\xE5T\x8A\xFFS\x8A\xFFS\x89\xFFS\x88\xFFR\x88\xFFR\x87\xFFQ\x86\xFFQ\x85\xFFP\x85\xFFR\x8A\xE2\xACm2t^\x84ZU\xE9ZR\xE8YZ\xEBYX\xEAYW\xEAYU\xE9X_\xEEX]\xEDX\\\xECX[\xECXZ\xEBXY\xEBWc\xF0Wa\xEFW`\xEEW_\xEEW^\xEDW]\xEDTp\xF6Tn\xF5Tm\xF5Tl\xF4Tk\xF4Uj\xF3Ui\xF3Uh\xF2Ug\xF2Th\xF2Vf\xF1Ve\xF1Vd\xF0Vc\xF0Va\xEFP\x84\xFFP\x83\xFFO\x82\xFFO\x81\xFFP\x7F\xFEO\x80\xFEP~\xFDP}\xFDP|\xFCO}\xFDQ{\xFCQz\xFBQy\xFBPz\xFBQx\xFARw\xFARv\xF9Ru\xF9Rt\xF8Qu\xF9Ss\xF8Sr\xF7Sq\xF7Sp\xF6So\xF6Sn\xF5(\x1E{\x11\x00\x00\x18\xF2IDATx\xDA\xCD\x9D\x89S\x14\xC9\xD6\xC5\x19\xEAUE\xBB@4 \x08\x0D\xC8\x8E\xCF\x00\x1B4X\x86}\x11\xD1\x91y8\xA2\x8C;\x8E\x1B \xA0\x0F\xB7qf\x14\xE7_\x7F\xF7\xDE\xBC\x99\x95\x99\x95U\x95\x85N|_v\xE8\xD3\xA6\xD5\x98\xF3~\x9C\xBA\'\xF3\xD6\xAD\x9A\x12\xAF\x13\xF8\xD2\xD6\xC9\x13\'O\x9E\xC2\x17\xAC\xD3\xA7N\x9F\xAE;]WW\x0F\xAFr}\xB9\xDC\x00\xAF\xC6\x06z5656\xD1j\x86\xD5\xD2\xDCB\xAB\x15V\x1B\xACv^\x1D\xF8\x82\xD5\x85/X}\xF0\xEA\xEF\x83\x17\xACAZ\x17\x06/\\\x18\xBA0Dkxhxxdx\xA4::2:zy\xF42\xAC1|\x8D\x8D\x8FM\x8CO\x8EONNONO\xCDL\xCD\xCD\xC0kv~na\x1E^\x0B\x8B\x0B\xDB\x8B\xDB\x8B;\xDB;\xDB\xBB;\xBB;\xAFv_\xED\xEC\xBF\x82\xD7\xDE\xFE\xDE\xC1\xDE\xC1\xC1\xEB\x83\xD7\xAF\xDF\xBC~\xF3\xE6\xFD\x9B\xF7\x87\xEF\x0F\xDF\xBE}\xF7\xF6\xDD\xBB\x0F\xEF>|\xF8\xF8\xE1\xE3\xC7\xDFa}\x82\xF5\x07\xAC\xBF`}\xFE\xFC\xE5\xF3\x97/G_\x8E\xEE~\x85\xD7\xDFw\xFF\xBE\x07\xAF\xFB\x0F\xEE?x\xF0\xF0\xC1\xC3\x87\x8F\x1E>~\xF4\xF8\xD1o\x8F\xB7\x1E?\xD9z\xB2\xF5\xF4\xC9\xD3\'\xCF\x9E>{\xF6\xFC\xD9\xF3[/\x9E\xBF\xB8\xF5\x12_\x1B/7no\xDC^\xBBs\xFB\xCE\xDA&\xBC~\xFD\xF9\xD7\x9F\xFF\x03\xAB\xA6\xA4)m\x08-\xD6)Z\xA7Ah\\\xA0t\x19W\x03\xADF\\MM\x9A\xD0\xB1\xCE\xAD\x9A\xCE\xED\xACs\x07\xEB\xDC\xD5\x87K\xD7\x19\x94\x865\xC4k\x18\xD6\x08\xACQX\x97/\xB3\xD2\xA0\xF3\xF8\xF8\xE4\xC4\xE4\xE4\xD4\xE4\xF4\xF4\xCC\xF4\x0C\xEA<7?7\xCF:/.n\xC3\x02\xA5wq\xBD\x82\x85*\xEF\xEF\xED\x81\xCE\xA04\xAC7\xB0\xDE\x1F\x82\xCC 4\xAC\x0F\xB0>~$\xA1M\x9DAiXGGB\xE9{\xF7\xEE\xDF\xBB\xAF\xE9\xFC\xE8\xD1cX[\x8F\xB7\xB6\x9E\xC0z\x0A\xEB\x19\xAC\xE7\xB0^\xC0zyk\x03t\xDE\xD8\xB8}\xFB\xF6\x1DX\x9B\xA04\xE8\xAC\x0B\xED\xE0Y\x11\x0D<\x9F\xB2yn\xB0yn\xD2x\x06\xA5\xDB@\xE8\xF66\x8D\xE7v\x93g\xD2\x19\x94\x1E\xD4\x89\xD6u\xAE\x8EVI\xE7Q\x9B\xE7)\xE2y\x86y\x96:/\x01\xCF\xDB\xCC3\xE8\xBC\xF3\x8Ay\xD6\x89>\x14D\xBF}\xAF\xF3\x0CB\xFF\x09J\xFF\x01J\xFF\x05J\x7F\xB6\x89\xB6x~\xC4<\x83\xCE\xA04\x10\xFD\x94\x896y\xBE\xADx\xDE\x04\x9EA\xE8u\x9Dh\x07\xD0\xEC\x1C\x0C4(]\xAF\xF1\xDC\x90\x02\xB4\xCB9t\x9E\x05\xD0\xC4s\x7F\x0A\xCF\xD5\xAA\xCD3(=\x0EJ\xC3\x9A\x9A\x02\xA2a\xCD\xC1\x9A\x87\xB5\x00kqqI\x10-\x80VD\x9B<\x1F\x1E:\x81\x96D3\xD0\xCC\xF3\xD1\xD7\xAF\xC83\x10\x0D\xEB\x01\xAC\x87\xB0\x1E=b\xA2\xB7\xB6\xA4\xCE\xCFXg\xE2\x19i&\x9E\x05\xD0k\x9B\x9B?\xFF,\x80^w\x12-x\xD6\x88\x06\x87\xAE\x17:\xD7\x0B\x9E\x05\xD1ML4\xF0\xDC\xD4\xC2D\x03\xCF-\xC0sk\xBBI\xB4\xC5s_\x92g\xB7C+\xA2\'\x90\xE8\x09vh\xD4y\x16\x88f\x9D\x97Xg\xC1\xF3\xAE\x93g\xD0\x99\x1C\xFA=;4\xF0\xFC\x01x\xFE\x08<\xFF\x9E\xCA3\x11\xCD\xCE\xC1:\xFFf\xEA\xACx\xB6\x88^\xBB#x\xDE\x04\x9E\x7F^\xD7\x88\xB6x>\x11;\xB4v%\xACg\xE7PD\x1BW\xC2\x14\x9E\xDBm\x9E5\xA2\x1D\x0EM@\x8FT5\xA0\x89\xE71\xE0y\x82\x80\x9E\x9E"\xA0g\x05\xD0\x16\xCF;\x8A\xE7}\xE4Y\'\xFA\x10\x88~\xAB_\x09?\xBA\xAE\x84\x1A\xD1w\xEF\x82\xCA:\xD0&\xCF\x09\x87&\x957\xA4s\x10\xCF\xBFJ\x9E\xD7\x05\xD1\'\x0C\xA2]<K\x87n(\xEC\xD0\xED\xB9\x0E\x0D<\x0F\x0E1\xD1i<\x1B\x15\xC7\xB4\xDB\xA1w]\x0EM:\'y\x8E\x1D\xFAS\xC2\xA1\x9D<+\x87~\x9Ct\xE8\xE7\xCF\x9D<\xEB\x0E\xBD\xBE\xEE"\xFA\xA4\xDB\xA1\xEB\x8B8t{\x92h\x1F\x9E\xF9J\xE8th\x02z\xDA\xED\xD0K\xEC\x1C\x0C4\xF2\xEC\xEF\xD0\xA4s\x82g\xBC\x12\xA6:t*\xCF\xCA\xA1\x81g\xCD\xA1\xD7o\xD6\xD8\x0E}\xD2\xA88XgI\xB4\xC1s\x9A\xCEm\x195tj\xC5\xA1\x1Cz\x04\x89\x1E\x19\x1D\xB9\xAC\xD5\xD0P\xD9\x8D\x01\xCF\xE3\xC0\xF3$\xF0<\x8D54\xF0L54Uv\xF0R<\xEF\xBA\x1D\x9Ax>L\xD59\xC5\xA1\xEF\xDF\x03\x9E\xEF\x03\xCF\x0F\x1E\xC55\xB4]q\xDC\x8A\x1D\x9At^SDS\x0D\x8D<\xDFd\xA2\xAD\xDAN\xE3Y\x01\xCD\x15G\xB9`\xC5\xA1j\x8E.\xA3\xE2\xC8\xBE\x12\x8E\xC4YE84(=aT\x1C\xB3:\xCF\x8B\x8E\x8AcO\x12\xAD\x80\x8EkhG\xC5\xA1\x11\x0D:\x0B\x9Ee\x0D\xED\xAC8\x14\xD1\x02\xE8[PslH\xA0\x93<\x0B\xA2\xF3+\x8Eo\xAC\xA1\xCDLx\x8C\x8A\xA3\x98C\xBB2\xE1\xA1+\x13J\x87\xFE\x83\x89\x96:{:4\xF0\xFC\x94*\x8E\xDC\x1AZ\x12}\xA2\x94Vq\xA4:\xB4\x1E\x0A\x9B\xCDP\xD8f\x00\xDDa8t\x97\x8FC\x8F\xF8:\xB4\xCA\x84KV\xC5\xB1\xE7\xE5\xD0\x0Ctz&\xB4\x1D\x9At\xCE\xAC8\xB4\x1AzSfB\xE2\xF9\xE6\xCD\x1Aw&\x14Ds&<\xCD<\xA7\xD5\xD0Ex\xCE&Z\\\x09\xADL\x0854g\x15\xD0Yf\xC2\xD9\xE2\x99\xF0-\xD5\x1C\x1FD\x0D\xED\x99\x09\xA5\xCE\xDE\x99p\xC3\xCD\xF3\xCDk5\xF6\x1E\x87$\xFA\x943\x13jD\x1F+\x13v\xE5\x01\xED\x93\x09g\xDD\x99p\xC7\xCA\x84\xBAsxeB\x06\xFA\xEE\x11e\xC2\xBF\xF32\xA1\xD4\xF9\xB9\xC8\x84/\xADL\xF8\xAB\xEE\xD0\xD7l\xA2sk\xE8\x86\xE3;\xF4w\xC9\x84\x96C/I\x87N8Gz&\xD4\x1D\x1Ax\xFE\x94\x9B\x09u\x87\xF6\xCC\x84\x92h\xCC\x84\xC8\xF3/H\xF4\x09_\x876x.\x90\x09\x0B\xD5\xD0\xA6C\x8F\xB1sX\x99\xD0QqX<\xA79\xB4_&T5t\xA1L\xB8\xE1\xCE\x84\xC8\xF3\xB5_j\xD23\xA1\xD4\x99v9\xEA\xBE1\x13vh\x15GZ&\xA4\x1Az\xD4\xAA\xA1\'|+\x8E]\xAB\x866vG\xF33\xE1\x17\x91\x09\xBF0\xCFws3\xE13\x99\x09\xAD\x1A\xFA\x0E\xF1\xBCf:\xB4M\xB4;\x13\xD6\x99<\x7Fk&\xCC\xDC\x1De\x9E\xF5\x1A\xDA\xAE8L\xA2\xADL\xF8j\x9Fkh\x83\xE7\xF7\x0E\x87\xFE\xE4\xBE\x12zdB\x0B\xE8\xBCL\x085\xC7/\xD7\xAE\xD5$\x1D\xFA\x94\xDB\xA1Y\xE1\xC6\xC63\x8Dg\xCE4\xEBD+\x9E[\xB3y.\xE2\xD0\x97\x0D\x87VD\xCBL8/2\xE1\x02W\x1C\xDB\x99\x99\xD0\xAE\xA1I\xE7?s2aL4g\xC2\xC7\xD9\x99\xD0rh>W\x91<\x03\xD1\'23\xA1ph\xADv\x06\x9Di5\x9F\x01\x94\xFD2\xA1\xB1\x0B\x9D\xE5\xD0Uvh\x8B\xE7\xF1b\x990QCs&|\x97\x9B\x09\xA5CS&\xBCo\xEE\x8Ef8\xB4\x96\x09o\x8B\x0A\xDA\xCC\x847QiSh\xEB\\E\xF0\\\xAF\xD7\x1Ag\x9A\xF0\xD5\xDC\xD4,\xCF\x08\x0B\xD6\xD0Y\xE7W#|\xAE\xE2:\'\x9C2\xCE\x09\xF3jh\xE0y\x0Fx>\x00\x9E_K\x9ES\xCFU\x1CY%\xEF\\\x853\xE13\xBFL\x98A\xB4VqH\x9De\xED\xCC<7\xAB8\xD8\x9A\x06t\xFA\xB9JZ\xC5Q\x1D\xC9\xA8\xA1\xA7\x9D\x99\x90t\xDE\xB1\xAE\x84\xBE\x99P\x07Z\xE9\xFC55\x13&\xAF\x84\xF69\xA1\xAC\xA1\xE59\xA1\x00\x1Ak\x8Ek\xD7k2\x1D\x1A\xAE\x82\x0D\xF5\xB2\xD6`\x91\xC95t\x8E[\x8F\xB5\x0B\x9D\xED\xD0c\xD2\xA1\xBF1\x13J\x87\xE6L\xE8wN(\x1D\xDA#\x13\xDA\x0E\x9D\xC6\xF3u\x83\xE8\x93\xDA\xC97\xF2\x8C\xD53\xF3\x0CW@\xE9\xCE\xCC\xF3\xD9\xB3\x84\xB18\xF2\xF68Wq;\xB4\x05\xB4v\xAC\xE2\xE1\xD0i\xE7\x84{\xFA~\x7Fv&\xB4\x9D\xE3kf\xC5\xE1ph\x8FL\x88\x0E\xAD\x11\x9D\xCC\x84\xF5\xC27@\xE93\xC65\xF0,\x88|\x96~n\xA5\x13B!u\x9B\x83\xE8\xAE\x8E\x96(\x0A\xA3\xA8\xAC\xD5\xD0\xC0s$W9\xE6Y\xBC!3a\x85?\xD02\xAE2a)\x8AW\x09\x94.\x97\xCA\xE5\xEA\xE2v\x93|\xAFI]\x09\x81\xE8\xC5V|\xAB\xE7u~&\xFC\xE3s\\C{dB]g\xAFL\xB8.x\xD6\x89\xB6j\xE8zN\x83\xA2\xAAS\xAEA\x1A\xD3j\x15?\x83\xBE\xE4\x1A\x96\xCE\x04tkX[C+(\xEB<\x075\xBCj\xC3\x88\x95n\x12o\x94\x98\xE8H}"\x08\xC7E&T\x7F\x08\xFF\xBA\x85\x85\x1E\xFA\xF8\xF6v\x18\xBF\x19\xEDs\x0D}\x10\xA9\x7FV\xAB\xA1\x9D\xBB\xA3\xEEs\xC2{\xE9%\xF4\x93\xFCL\x085\x079\x87\xE0\xF9&\xF1|\xDD&:\xCE\x84\x92g\xAA5h\x9DU\xAB\x8Dt\x06\x81\xF1\xD7\xE8\x18\xF0\xA3\x92t\xE8R,Nm\xA49\xB4\xA6Ym$\x88f\xBDB\xAE9"]\xD5\x0AU\x1C\xA6\xD0\x8B,\xF4N\xA8\xBD\x1D.\x12\xCF\xB3\xA1\xF6\xD7S\'\xC7\xDB\xDCsB\xC7\xB9J\xF69\xA1]CgV\x1C@\xB4v14x\x96\xFB\xCFd\xCF\xA6\xCABj\\D\xB3\xF8%\xAC\x8A\xED\xD0e]\x1BV\x9A\xFC\xD9x\xBFD\x06\xCDo\x05\xEC\xD0\xBA\xD05\xB5et\xE8\\\xA2Qirh\xF3-\x0F\x87&\x9D\xF3\xCF\x09\xB7L\xA0\x91\xE7\x17\xB7\xACL\xB8f\xD5\xD0\xA2\xE2\x00\x9D\x7F\xAAI\xE7Y\xEC\xF2c\x0E<\xABt\xEE\x94\xAB\xAD\xB3\xB3\xD2Y\x91\x1AW*\xF4\xC3\xAC8H\x9A\x00,\x9A\xFE\xCBk+\xAA\xE2\xC0/\xC0\xDB\x11} \xC4=\x8E2~\x00\xBF\xDF#QCG\xE4+\xB0\xC4\xDFQ\x85L(\xFF\x10y\xB4"z7$\xD3\x80\x7F\x03\xFFtm\x15}\x83M\x89\xDF:\xE7\xE80\xF8S\xE9\xEC\xE6\xF9o3\x13\xEA\xBDvO}{\xEDb\x9D\x7FA\x9D\x15\xD1F&\xE4\x1E;*\x9Ec\x9E;\xCF-\xAF\xD0Z>\x17\x8B\x8D\xFA\xA2\xC8\xED\xED\xF8C\xAF\xA1\xE9?8h\xC2\x92\x83\x94\x0EU\xC5A\x9Aa\xC9\x81\xBF\xA8\x1D\x04\xA2\xF1\x03$j\x18\x13]\x8B\xBDv\x83\xF4G\xA3\x19At\xA8\xB2\x0A\x0B\xBDC\xD6\x11`\xC5A\xFF\\\xB4\xB7W\xAD%\xBB\xC1\x1A\x9A\xAC:\xCC-\xA1\xB5\x1A\xFA\xEF\xB4^;W\xC5qK\xD4\xD0\xE6\xB1\xCA\xA6\xAE3\xD4\xD0\xD7Hg7\xD1\xA7O\x89\x13\xEFFi\x1B\xA43\x89|\x85\x16\x89\xCDd\xB3\xD2\xED\xA8r\xC5\xC8\x84(\xC1\x0F\x11\xD5\xD0]\xA8R`\x12\x8D\xA5\x1D\x89S\x82\x0A\x9A\xDE\x09\xD9;\xC6\x98h\x91\x09\xE9\x8FB\x0DM\x1F\x893\xA1A4\xD6\xD0S$\xF4\xFE\x9E\x10\xFC\x0D\x9D\xAB\xE0\x17k\xA7\xDE\xF98\xF4\xDD#g\xEFhZ\x0D]$\x13\x92s\xFCT\xE3\xC8\x84u\xD27Pga\x1B\xE7\xA4\xC8r\xAD\xAC\x9C\xEB\x8C\xB5n\xD3t\x96\x99\x90\x14\xE2\x1A\x9AD\xAF\xC8\x0AZ\x08=\xC4BG\xC3\xC3e\xFA\xDF\x12\xFDL\x99\x90\x84\x16\xBBv\xF4\xCB*\x0B\x1D\xD7\xD06\xD1\xFB\xAD\x82\xE8\x03\x12wQd\xC2s\xF4\x9E\xCB\xA1\x19h{\x17:\xBD\xD7\xCE\x9D\x09\x93\xBDvZ\x0D-3!\xF2\xCCB\x9B5t=8t\xB9\x8E\xFC\x99i\xEEd\x99\xFF\xC5\x8B\xA5\x1E\x90JwV\x84ot\xE8\xBD\xA3\xF4}\xCB\x99P\xA0+3!i\x86\x99\x90D\xE9\x10\xCEQ[\x1D\xA5?1\xA6\x13\x0D\x8B\xFEO(\xCF\x18\x17\xC3\xCA"\x13\xBD\xC3D\x83\xCE\xF4\xF5\xE8\x80.\x85\x01\x9F\xAB\x1C\x90\xED\xABsB\xD9k\x97\x9D\x09-\x9D}{\xED6\xAD^;\x83gE\xB4~\xAERw\x9Az\x195\x9D\xCF\xAD\xE8*\xC7Z\xAF\\\x1Ap(-3!\x0BMYE\xC0j\x10=4(.\x86\x01\xD7\x1C\xC1\xE8(iD\xC9[\x10\x8D:O\xF6\x08\x93\x9E\xD5\x85n]b\xA2w\x89\xE8\xDA \x10_\x0D \x13\xD2_\xFE\x86{\xED\xE87~\xE7*\x90\x09\xBF\x16\xEA\xB5{\x99\xDDk\x17gBE\xB4\x95\x09\x89\xE7\xB2\xAD\xB3\xD2W\x97Z\xD9\x07*-YN\x12\xAD\x84\xE6s\x15\xB3\xBC\x1B\x1Ei\xFA\x81JhQ\xD4E\x8Ah\xB1\x0B]\xA57\xE7,\xA2\xB7u\xA2\xE3:\x10\xB27\x13-2!\x09\x9D\xE6\xD0\x9C\x09\xFD;9\x9E\xEA\xE7*y\xBDv1\xD1\xC0\xF3\xF5\x1BD\xB4\x91\x09i\xC7.M\xE7\x7F]\xB1\x94^\x96\xF6\xD1\xDDQ\x11\xDE\xACv\xED\xE8?\x92\xB3\xB7\x90P\xEEq\x18\x81eX8G\x0D\x96mT\x9C\xE0\x1E\x87\xB0\x0E\xDAMb\xEB\x98#\xEAC\xB1\x06\x97\xD8:vu\xA1\x83\x0A\xEEq\x90\xD0r\xD7\x8E\xFEb\xE5\xD0\xA4\xF3\xA7\xC2\xBDv[^\xBDv\xDA>4\xE9|\xD3\xE0\x19\x88\xB6{\xED\xA8\xE2\x90\x17B]g\xFA\xF9\x0A\xFF\xAC\x94\xBE80\x80ZwwvW\xBA\x85\xC2r\x1F\x9A\x94\xE1];\xFA\x06o\x97\xBBvJ\xE8 ,\xE19a`\xC4\x93\xEA\xD8\xE5q&\x1A{\xED\xC4\xC5p\x8E/\x86jwT\'\x1A\xAC\x83\xBE}h\xD7N\xF8\xBD8\'\x8CX\xE8\xDC\xF3\xAB\xF4^\xBB\xFCs\x15:\'\x945\xB4\xB3\xE2\x00\xA5\x99h3\x13\xD6!\xD0X@\x8B\xEB\xE0\x15%\xAB%\xB7P\xFA<+\xDD\xDD]\xE1#o\xEE\xB5\x13\x9C\xD2\x16G\x0B\xD5\xB6jwTf\x8F\x8A\xD8\x1D%\xE7\x88W$\x89\xA6\xDDQ\x8A\xDE\xC1\xDC,\x11\x1D\xC6\xE7\x84:\xD1\xC1\xAB}\x92\xB7\x157\xED\xC8\xA5Bq\xAEBu\xFAa^&\xD4{\xED\xBC2\xA1\xDEkw;\xAD\xD7N\xD5\xD0?\x11\xD17j\x1C\x0EM\xE7\x83\x02h\xAA7t\xD7\xA0\x9F\xAF\xC4\xEF\xAD\xAC\x9C\x07\xA9\xBB\xBBQiM\xE7\xAE\x8E\xAE\x12\xA9[\x02\xA2\xB9"P\xBB\xD0\xE2b\xA8v\xA1\x8D\xC8L\xDE\xC1D\x03\xCF\x15\x0E,s\xB31\xD1K1\xD1,\xF4\xBE\x88)!\xEEB\xD3\xD5P\xECq\x88\x9C\x94\xB2\x9B\xE4\xD7\xC9!kh\xED\xFE\xAB\x9C];&:\xCE\xDE\xC4\xF3\x8D\xAB5V\'G\xBD\xE1\xD0\x9D\xE7V\xB4\xEB`RhT\xFA\x122=\x80Bww\xC4K\xE6\xC1Z\x95\xA3{\xD4.\xB4\x12Z\x9C|\x0Beh\xD1/\x87\x05\xD1?\x04\xAA\x98\xC0\xFB\xAFt\x8F\x8E\xB6\xB7\x07u\xA1\xF7\xF6\xC5\x06G\x19w\xA1#\xE3\x9F\xAD\xED!\xE7\xF0\xE8\xE40k\xE8\xCCLH\xE7\x84/\x1D\x07\x85\xD69\xA1r\xE8\x1B\x16\xD1\xA7\xB1\x86\x16:7\x90\xCE\x1A\xD0\x96I\x1BH\x13\xD3\xA44\x9E\xA8\xC8s\x95V\xB3\xBA\x88w\xFBc\xA2\x87\x87\xE3\x9A\x033\xA1\xE0wl\xC2\xDCT\xAA\xE0\xB9\x8A\xB1\xA9\xB4\xBD\xC3D\xBFb\xA2\xF7\x85\xC5\xD09\xA1\xF1\x1D\x12\xE5\x9E\xAB\x1C\xD9\xBDv\x852\xE1F~&\x04\x9D\xAF\x12\xD1\x1A\xD0\xA79\x13\xF2\x95\xB0\xB3s\xC5\xAC2\xF0g\xB3\xF8\xC0\xEB!\x0A-\x94\xEEB\x94\xD5\xB9\x8A\xB1M:\x98\x14Z\x1C\xAB\x842\x10\xC2\x12\x06;>nn\x93\xD29\xA1)t\x82h\x8E\xDEx\xAEbl\x93\xA6eB\xB3\x84\xCE\xEA\xB5K\x9C_\xB9\xCF\x09]5\xB4*9@\xE9\x1A\xF3\\%vh\xD2y\xD9\x14Z\xCB+\xF1\x9B+\xCB \xF4y\xA54\x08\xAC:9\xDA\xC5\xB7/|#7\xE9\xE7\x84,4\x9F\x13\x8A\x9D%>\xF9\x16\xBF\x89\x89\xAE\x0D#>\xF96\x85\xDE\x15B\xEF(\xA2\xF7\xF6\x18i\xCC*\x11U!\xF0\x87\xCF\xE95\xB4\xF7\xFDW\x86s<\xF1\xEE\xB5\xE3L\xE8\xA88t\xA2\x13\x0E\x9D\x00:eYH\xD3\xD2z\x93\xE8\x04\xAAX\xAF\x1D\xDF\x7F5\xC5\xBDv\xB3\xC7\xE9\xB5\xAB\xE2?{\xF8\xD6\xB7\x93\x83\x1C\x9A\x81~X\xEC\xFE\xAB;\xB9\x99\x90t\x06\xA2\xF5^;q\x9F\x0A8\xC7Yrh_\xA1\x85\xD2\xBDLt\xAF\xDD\xDD\x8F\xE7\x84\xBE\xBDv\xFE\xDD\xFD\xBBt\xCF\xF7\xB1z\xED>\'{\xED\xEE\x15\xEF\xB53x^K\xCF\x84L\xB4\xD1kg9\xF4%?\xA1\x7F\x14J\x83\xCE\xBD\xDD]j\x19\xBDvy\xF7_\x8Dj@\xA7\xF7\xDA\xC9V\xBB\x9Dd\xAF\xDDAf\xAF\x9Dsw4;\x13\xA6\xDE\xAE\x02J\xA7\xF6\xDA\xAD\xC7\xBDv\xFA\x95\xF0\xC6\x8D\xAB(\xB46\xC3\xC0r\x8Ee?\xA1\x97AgR\x1A\x98\xEE\xEAa\xA2\x8Bvr\xB8\xBB\xA1\xB5\xFB\xAF\x92\x9D\x1C>\xBDv\xE9:;\x1D\x9A3a\xDA9a\xBACgdBr\x0E":\xEE\xB5SD\x8BS\xAB\xE5|\x9DQ\xE9e$\xFA\xFC@\xEF@\xAFAt\xE6\x0C\x83a\xEE\xB5\x1B\xFD\xBE\xBDv|\xFF\x95\x7F\'\x87g&\xB4\x1Cz#\xAB\xE2\xB0k\xE8\x1B\xA8\xF3\xD5\x1A\xBD3\xA9^\x00\xDD(jh/\x8BV&\x0DD\xF7\xA2\xD0\xBD\xF0\xCA\xEF\xB5\x1B\xF6\xEF\xB5\x9Bs\xF7\xDAY39\xF6\xFEk\xF1\x9C\xE8\xB5s\xE9\xAC\xCEU\xEE\xA7\x9E\xAB<-\xDAk\xA7\xCE\x09\xB5+\xA1$:\x06\xBA^\xB7\xE8N\xEBT%m\x81\xD0|9\xEC\xED\xEE\xED\xE9\x12J\xF7}\xDB\xFDWS4\x93c\xC6\x9E\xC9\xE1\xD1k\xF7\xDE\xECMr\x00\xFD9\xB3\xD7.cwT\x9D\x13\xBE\xD43a\xA2\xD7N\xD7Y*\xAD\x13]GB7\xCA\xF4\xDD\xD9y\xB1\x90\xD0\x02\xE9^ \xBA\xD7\xFB\x0EY\xD3\xA1\xE9.\x8AI\xEE\xB5;\xDEL\x0EI\xF4\xBB"\x9D\x1C\x05\xEE\xBFz\xC1<\xBF\xF4\xC9\x84\x9AC#\xD1Zw\xBFr\x8Eo\x10\xBA\x07\xB56z\xED\xBC\xEE\xBF\xFA\x96^;\xD2\xF9u\xE1^\xBB#\x91\xBE\xFD{\xED^\x14\xE9\xB5\x8B3!\xF2,\x89\x9639\xEA\x1Bt\xA2\x0Bxt,t\x1F\xFE\x00\x9EKa\x09x\x0E\xC3r\xFF`\x18\xA2\xCC-Q\x18\xB5\x80\xC6\xADbc\xA8\x15x.\xC1W\xB0\x86\xEE\x09#YqDaH\x15\xC70m\x1E\x09\xA2\xE1cQ\x15grD\xF8\xDE\xB8\x9C\xC9\xA1\xF5\xDA\xE5\xDC\x7F\xF5g\xB2\xD7.3\x13\xFE\x96\xD0\xD9+\x13\xEA\xBDv\x16\xCFW-\xA2\xA1\xE6hlTE\xC7\xC5\xE3\x08\x8DJ\xD3yl\x80\xBDIa\x00"\x93\xD0\xE5 \x04\x9DZ\x87\x86*a\x18\x04\xF0+\xA8\xA1\xA3 \xA0\x8E\x99\x9E \x92\x99\x10\xBE\xD8\x83\xBDv\x83\x01~,B\xA0\xE1S\xF0\xD7\xA0\xD2\x11\xBE\x19f\xCC\xE4\x90D\'\x9C#=\x13Z\xE7\x84\xD6\xB1\x8A\xCFL\x0E\xB3\xD7.\x99\x09\xAF^\x95D\xAB\xAE\xF3\x06&\xFA\xEC\x99\xE3\x0B-\x89F\xA1\x91\xE8 \x12B\xC3\xEF/\x94\xA3\xB2\xE8\xB4\x0B)\x13V\x91Zth\x10\x9A+\x8E\xD6\x00>\x87\x0E=\x08"W\xC3\xA0:7\x0F\xDA\x0F.\xC0\xBB\xE0\xD0Q\xB0\xBB\x1D\x05\xD5\xB4\x1A\xDA\xF3\xFE+\xDD\xA1\xDD\xF7_\xFD\x96\xD3k\x97\x7FNh\x13\xBD\x8AD\xC7\xF7_aWcc\\t\x14\xA8:\xCE\xEBDS&\x04i\xC0\x9FQ\xCA\x0E\x14\xFAB\x0B~\xDBw\x08\x83\x0EC\xCA\x84\xA5 \x02~c\xA2\xC1\xA1\xA3\x00\x80\xC7L\x08B\xCF\xCCEAy~\xBE\x12D\xE0\xD0a\xB8\xB4\x04"oW\xC2`\xDC\xDA\xE5\xC8\xBD\xFFJ\'\xDA#\x13\xEA\x0Eme\xC2D\'\x87}\xAErM\xCF\x84\xA2\x86\x16k\xB5F\x9F\xE6c\x11M\xC9\xD0C\xE7e\x83\xE8\xBE\xBE\x98h\x10\xBA\x0Cj\x86Xq\xB4\xE0\xB7}OL\xF4\xC8h\x18t\xC0\xA7.\xEBD\x83\xCA\xA05\x13=S\x0AJs\x0B\xF0\x17@e\x17\x86D4\xAC\x88x\xDE\xF1\xCB\x84\xBA\xCE\x7Fe\xF6\xDA=L\xF6\xDA=\xC9\xEC\xB5\xBB\xE3\xBA\xFF\xEA\xA6\x93g"Z\xBF\xA1\xB0,\x89f\xA1/r\xB3\x9DXWV\xDC\x8BuVB\xF7R\xB9!\x89\x1EDc\x05\xA2\xCB\xD1\x85!x\x8F\xB2\x0A\x12=\x02\xCE\x81\xBA\x85\x92h\x9Ck\xD7\x1A\x90\x94PC\x83\xD0\xB3@t\xCF\xFC|\x15\x88^\x9C\x0AC(8\x80pp\x93\xCCL\x98SB\xBB2\xA1>\x9D*\xEF\\E\xD4\xD0\xDA\xB1Jj\xAF\x9D\xE2\x19\x7F\xAC\x12\xD1\xF1\xFD\x84\x0D|*+\xAD\x03\x14\xBCx\x09\xD6\x8F\xB4\x96\xCD%\xDE\x84\xAF^d\xA1\xCF\xEBD\xC7Bw\xE0\x05\xF1\xC2\x05\xF8=\x18ED\x99\x10\x88\x86\x0A\xBA\x04\x97\xC7\x12P=\x06B\x87\xA5R\x19*;\xF8P\x09j\x8C\x19$:,\xC1\xB7\x02\xD6\xD0!v\x86\x06\xA5E\x14z\x17>j\xD7\xD0|\xFFUjw\xFF\x9F\xAE\xDD\xA4\x949\x8D.\x87\xA6Lx\xAB@\xAF\x1D\xE9l\xF2\xBCJ\xD6\xA1\xEE\'\x14\xF7\xB9\xA9\xAA#V\x9A\xA5\xFE\xD1\x14\xD9\xD6y@\xE8\xDC\x17\x13M\xD7A@\x1A*\xE8A\xAC5"QB\x87a\x95\x9C\xA3\xE9\xF2e\xF4\x8E\xB1\x1EB\x1B2!\xD5v\xE0\x1D3 4~|\x1Ck\xE8\x1E$?\xC2\x99\x1CQ\xB0\xB3\x0B\x94\xD3\x95p\xCF{j\x92s\x84AV\xAF]\xFA\x9C\xC6\x8C\xB9v\xC4\xF3M\xBD\x93C\xAB9VW\x05\xD1r&\x87\xD4\x99\x846\x98VR\xEBK|\xE1b\xEC\x1C\xA04T\x1A^\xD3|\xD4\x0C\x03\xF7L\x8E\xAC\xB9v\xAFr\xE7\xDAi\xBDv\xBF\x17\xEF\xB5+\x94\x097\xF3+\x0E\xD2\x19\x84\xD6\xE7\xDA\xC9\xCEs\x85\xF4@\xAC\xB4%\xF6\xA5Xf\xD6\x99\x9D\xA3?7\x13\x9A7\x14&frL\x1Ds&\x87\x9Ck\x97\x9D\x09\xE3A\x8DtNx\xAFx&\xDC(\x98\x09Yh\xE3\x8Eo\xBEo\x93{g\x94\xD2\xB1\xD4\xD6\xBA\xA8tf\xE7\xF8w_\x7Fo\xFFqgr\xF8\xCE0\xD8)6\x93\xE3S\x9C\x09?\x17\xEF\xB5\xF3\xEE\xE4XO\xAF8\x98hm&\x87\xF2\x0E\x85t\xA7\xD0\xF2\xA2\x8F\xCE\x86s\xF8\xCF\xB5\x1B\xCB\x98k\xB7\x90<W\xC9\xCE\x84\x92h\x8FLh\xD7\xD0^\x99\xD0>WI\xCD\x84?)\x9EIg :\x9E\xE6\xC3D\x1B\xDE!\x99V\xEB\x12\xBE\xA4\xC6Jf\xD6\xB9\xB7\xBFO\xBD2v\xEDF\x13s\xED&p\xAE\xDD\x04\xCF\xB5\x9B\xE1s\x15\xD7\x14\xB0\x9DD&4\xCE\x09s\xCF\xAF\xECL\xA8\xF7\xDA=\xCA\xEF\xB5\xD3\xE7\xDA\xFD\xBA\xE6\x97\x09\x99hs&G\x83\x9C_\xA0\xDF\x19t\xFE\xFC\xC5\xD4%e\x1E\xE0\x9A\xA3\xBF/\xD79\xAA\xAEs\x95q\xDF\x99\x1C\xFA\\\xBB\x03s\xAE\x9DG&\xF4\x9B\xC9\xE1\xEA\xB5{\x99\xD7k\xA72\xE1u+\x13\xAEJ\xA2\xF5\xA9I4]F\xDE\xB9\xA9\x94\x1E@1\xD3eV:\xFF;\x97g\x8FY\xE7\xD3s\x19s\xED\xBCgr|\xC8\xD09\xC7\xA1\xAD\xFB\xAF\x9E\xE7\xD6\xD0\x9C\xBD\xB3\x1C:&Z\x8E\xB5\x93#\x0C\x9A\x9B\x0D\xA5a\x09M\x95\xB8\xDAb\x99\xD9\xA1\xFB\x0BOM\x1Ag\x87\xA6Y\xE73<\xEB\xBC\xD8L\x0E\xDD\xA1}\xEE\xBF2jh\xD2\xD9{j\x12\x95\x1C\xCEs\xC2_\xD2jh\x12Z\x9Bk\'f&\xF1\xAC\x08\xBC\x13\xB9M\xBB\xB1p\x80\xD4\x06\xBD\x07\xA4\xBC\x16\xCE\xA4\xB3\xE49\xF3J\xF8\xDDf\x9D\xFF\x97grhs\xED\xF23\xE1\x91\xFF\xAC\xF3\xA239\xECs\xC2\x1B\xB1\xCE@\xB49\xEB\x9C\xA6r\xA8{\xDE\xDAt\xA9\x99l\xD6\x9B\x15\x8Ee\xEE\x154[@\x17\x9A\xC9\x91;\xEB\xDC8\'\xDC\xF3\xCD\x84\xD6\xB1\xCA\xDD\xF4Y\xE7[\xC5{\xED\xB4\x99\x1CF\xAF\x9D\xC93\x11]o\xCC\xB5\xA3\xABa\x93t\xE9\xB6\xB3\x9Dmx\xE3\xA6\xC1\xB5\xA6w,\xB3\xE4\xF9;\xCD\xB532\xA1\xFFL\x0EI\xB4\xD7\xFDW\xBAC\xA7\xEB\xEC\x9Eu\xBE\xE6\x93\x09c\x87VD\xC7\xB3\xCE\xA5\xCE\xCD\xC2\xA5q\x0AG\xA7\xB5\xB0\xC9\x0E\x1B\x934\x95%\xCF>\x0E=j9\xB4=\xA7q\xD6\'\x13\xDA\x0E\xED\x91\x09\x8Ds\x95{\x9E\x99\xF0\xD8\xBDvWM\xA0\x81h\xC1s\x9D\x9A\xD3\x88ut\x13\xCD\xA6:#\xE7D\xB4U:+\xB6\xD2\xD8\xFFE/\xDE\xED\xEF\xA7L\xD8\x9F\xD5k7\xCC5\xF4q3\xE1N\xBC\x9B\xB4o\xCC\x94\xF7\xC8\x84\xFE\xBDvO\x9C\xF7_\xE5\xF6\xDA]\xB7z\xEDL\x9EI\xE8\xC4\x9CF0h17\xF0,R\x8DL\xD3=\xF5\xB0P\xEFn\xD6\x99\xB5\xC6^\x0E<U\xF1\xE3\xD9\xD1k7af\xC2Y\xAE\xA1\x17\xB2z\xED\xF62z\xED\x12\xE7W\x7F}k\xAF]F&T:\x1B<\xC7\xFB\xD0\x9A\xD0\x96C\xE3\x0B\xAB;\x9Eg\'\x86\x9F\xB4\xB1\xD6J\xE7\x0E\xA9s7*\xDD\xD3\xD7\x03\xFArZ)\xD4\xC9AD\xE3\xACs\xAE8\xA6M\x9E\x17\x8B\xF5\xDA\xB9uNuh\xCE\x84\x05fr\xDCf\x9E7\xBD2\xA1\x8B\xE8x2\xB4\xCC\x864\xA1J>%\x88\xA7\xC9\xB71\xD7\xED\x15I4\xB6$a\'G_\x9F\xDC\x89\xB6\x9F\xCBtA\x9FX<\x9C>\xA7\xF1\x18\xBDvr\xAC\x9Dw\xAF]\x81Lh\xDD!\x9ByNH\xE7*\x89^;\x93g&:9\xEB\x9C<\x1A\xDC\x83\xE732\xD1\xED\xF0\xB2\xE7\xD9Q\x0F\x98\xB8\x18~\xB7\xE7_y\xF4\xDAegBg\xAF\xDDQ\xEE\xB9\xCA\x93\xEC^\xBB5w&L\xAB\xA1W\x0D\xA5k\xEC\xE7\x05\xC9\xC1\xA3\xFA\x90F\x09\xB3s\x9E]\xAF\xD4\xF9\x18\xBDv\xF1\xF3\xAF\xA6\xDC\xCF\xBFZ\xF4z\xFEU\xCA\xF0~\xF7L\x8ED&L\xBF\x12\xE6=\xFF\xCAqN\xE8\xAC\xA1\x99\xE8\xD4\xD9\xFD\xCDr\xE2\xA8d:99\xB0\xB7\xCB\xB7\xD7\x8E\x89\xFE\x87\x9E\x7F\xF5\xEE\x1Fz\xFE\xD5\x8B"39\x1C\xE7*\x06\xD1\x09\x876\'\xE9\xB6\xCA\x87\xB9)\xA8\x8D\xA9\xD0\xFF\x17\xCF\xBF\xDA\xF3~\xFE\x95v\xAE\xE2\xF7\xFC+c\xBF?\x7F&\xC7\xBAG&\x94D\xFF\x7Fz\xFE\xD5L\xD6\xF3\xAF\xFC\xCEU~O\xF6\xDA\xE5fB\xB3\xD7\xCE\xFF\xF9WY\xBDv\xAB6\xD1\xD9\xCF\xBFjN\x9B\xA4\xDB^\xE4\xF9WC\xFC\xFC\xAB\x11\xFF\xE7_-x=\xFFJ\xD6\x1C\xD9O\x82\xFC\xC7\x9E\x7F\xE5\xCA\x847\x12\x99\x90\x85\xFEg\x9E\x7F5\x98\xBC\xFF*\xFB\xE9*E\x1C\xFA\xE0x\xBDv\x85\x9E\x7F\x15\xD7\xD0\x1B\xBE\xBDvi\x99P\x11}\x8C\'\x14~\xEB\xF3\xAF|f\x9D\x8B\xE7_i\x0E\xBD_\xF4\x09\x85\xF1Sl|\x9F\x7F\x95\x98\xD3x+g\xD6\xB9\xE3\x9C\xD0\xE9\xD0\xAB\xAB\xFF\x03\xA4OKh.\xE5s\xA8\x00\x00\x00\x00IEND\xAEB`\x82';

	/* ---------------------------------------------------------------
	   checagens
	   --------------------------------------------------------------- */

	// "Allow Scripts to Write Files and Access Network": sem ela o instalador não grava nada
	function canWriteFiles() {
		try {
			return app.preferences.getPrefAsLong('Main Pref Section', 'Pref_SCRIPTING_FILE_NETWORK_SECURITY') == 1;
		} catch (err) {
			return true; // versões que não expõem a preferência: tenta assim mesmo
		}
	}

	function aeVersionOk() {
		return parseInt(app.version, 10) >= 22; // After Effects 2022
	}

	function extensionOk() {
		return new File(src.fsName + '/CSXS/manifest.xml').exists && new File(src.fsName + '/loader/stub.html').exists;
	}

	// a pasta do padeiro: a que tem a pasta "extension" (e a configuração da equipe). vem da pasta do instalador ou,
	// se o After não consegue ler essa pasta, da que a pessoa escolher (o link "escolher a pasta extension")
	function setHome(folder) {
		here = folder;
		src = new Folder(here.fsName + '/extension');
		sharedList = new File(here.fsName + '/O_PADEIRO_GLOBAL_config.json');
		oldList = new File(here.fsName + '/O_PADEIRO_config.json');
	}

	// por que a pasta "extension" não foi achada: o After não consegue LER a pasta do instalador (no macOS, a
	// proteção de Documentos, Mesa e Downloads: o script abre, mas os vizinhos dele não aparecem), a pasta não está
	// lá, ou está incompleta
	function extensionHelp() {
		var items = null;
		var names = [];
		var found = false;

		try {
			items = here.getFiles();
		} catch (err) { }

		if (!items || !items.length) {
			return 'o After não consegue ler a pasta do instalador (' + here.fsName + ').' + (IS_MAC ? ' no macOS, libere em Ajustes do Sistema > Privacidade e Segurança > Arquivos e Pastas > After Effects, ou tire a pasta de Documentos / Mesa / Downloads.' : '') + ' ou use o link abaixo para escolher a pasta "extension".';
		}

		for (var i = 0; i < items.length; i++) {
			var name = decodeURI(items[i].name);

			if (name == 'extension') found = true;
			if (names.length < 6) names.push(name);
		}

		if (!found) return 'não há uma pasta "extension" em ' + here.fsName + ' (achei: ' + names.join(', ') + '). use o link abaixo para escolher a pasta "extension".';
		if (!new File(src.fsName + '/CSXS/manifest.xml').exists) return 'a pasta "extension" está incompleta: falta CSXS/manifest.xml (a cópia terminou? no macOS, o After pode não ter permissão para ler dentro dela).';

		return 'a pasta "extension" está incompleta: falta loader/stub.html.';
	}

	function padeiroVersion() {
		try {
			var m = readText(new File(src.fsName + '/host/index.jsx')).match(/PADX_VERSION\s*=\s*'([^']+)'/);

			return m ? m[1] : '';
		} catch (err) {
			return '';
		}
	}

	/* ---------------------------------------------------------------
	   arquivos
	   --------------------------------------------------------------- */

	function quote(path) {
		return '"' + String(path).replace(/"/g, '\\"') + '"';
	}

	function readText(file) {
		file.encoding = 'UTF-8';
		file.open('r');

		var text = file.read();

		file.close();

		return text || '';
	}

	// literal de string JavaScript (o ExtendScript antigo não tem JSON)
	function jsString(str) {
		return '"' + String(str).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
	}

	function writeText(file, text) {
		file.encoding = 'UTF-8';
		file.open('w');
		file.write(text);
		file.close();
	}

	// o que está no arquivo é o texto? sem os acentos, o BOM e as quebras de linha, que mudam na leitura
	function sameText(file, text) {
		var clean = function (t) {
			return String(t).replace(/[^\x20-\x7e]/g, '');
		};

		return file.exists && clean(readText(file)) === clean(text);
	}

	function createFolder(folder) {
		if (folder.exists) return;
		if (folder.parent) createFolder(folder.parent);
		folder.create();
	}

	// Windows: remoção pelo próprio ExtendScript
	function removeFolder(folder) {
		var items = folder.getFiles();

		for (var i = 0; i < items.length; i++) {
			if (items[i] instanceof Folder) removeFolder(items[i]);
			else items[i].remove();
		}

		folder.remove();
	}

	// Apaga uma pasta de extensão. num link (a instalação de desenvolvimento, uma junção do Windows), apaga só o link,
	// nunca o que ele aponta (a pasta da rede, o repositório)
	function removeExtensionFolder(folder) {
		if (IS_MAC) {
			// 'rm' sem barra no fim apaga só o link
			system.callSystem('rm -rf ' + quote(folder.fsName));
			return;
		}

		if (!folder.exists) return;

		// 'rmdir' sem /s: apaga a junção ou o link; numa pasta de verdade (com arquivos) não faz nada
		system.callSystem('cmd /c rmdir ' + quote(folder.fsName));
		if (!new Folder(folder.fsName).exists) return;

		// o After vê o link como um apelido: se ainda for um, não segue para dentro dele
		if (folder.alias) return;

		removeFolder(folder);
	}

	function removeExtension() {
		removeExtensionFolder(dest);
	}

	// Outras cópias do padeiro nas pastas de extensões (as primeiras versões beta, uma pasta copiada à mão, um link de
	// teste, a pasta de extensões do sistema): cada uma registra as janelas dela de novo, e as antigas aparecem
	// duplicadas no menu Window > Extensions. reconhece pelo manifest (o id com.jmbillard.opadeiro), nunca pelo
	// nome da pasta; a instalação de agora (dest), a pasta da rede (src) e um clone do repositório (com .git) ficam.
	// → { removed, failed: [caminhos] }
	function removeStrayCopies() {
		var roots = [userData + '/Adobe/CEP/extensions'];
		var out = { removed: 0, failed: [] };
		var keep = String(dest.fsName).toLowerCase();
		var home = String(src.fsName).toLowerCase();

		if (IS_MAC) roots.push('/Library/Application Support/Adobe/CEP/extensions');
		else if (Folder.commonFiles) roots.push(Folder.commonFiles.fsName + '/Adobe/CEP/extensions');

		for (var r = 0; r < roots.length; r++) {
			var root = new Folder(roots[r]);
			var items = root.exists ? root.getFiles() : [];

			for (var i = 0; i < items.length; i++) {
				if (!(items[i] instanceof Folder)) continue;

				var path = String(items[i].fsName);
				var low = path.toLowerCase();

				if (low == keep || home.indexOf(low + (IS_MAC ? '/' : '\\')) == 0 || home == low) continue;

				// um clone do repositório (a pasta de quem desenvolve o padeiro): o .git é pasta, ou arquivo numa worktree
				if (new Folder(path + '/.git').exists || new File(path + '/.git').exists) continue;

				var manifest = new File(path + '/CSXS/manifest.xml');

				if (!manifest.exists || !/com\.jmbillard\.opadeiro/.test(readText(manifest))) continue;

				removeExtensionFolder(items[i]);

				if (new Folder(path).exists) out.failed.push(path);
				else out.removed++;
			}
		}

		return out;
	}

	// Os ids antigos (OLD_IDS) que um manifest ainda registra: o da instalação de antes, lido antes de gravar a nova
	function oldIdsIn(manifest) {
		var found = [];

		if (!manifest.exists) return found;

		var xml = readText(manifest);

		for (var i = 0; i < OLD_IDS.length; i++) {
			if (xml.indexOf('"' + OLD_IDS[i] + '"') >= 0) found.push(OLD_IDS[i]);
		}

		return found;
	}

	// O cache do CEP de cada janela com id antigo (uma pasta por versão do After, terminada no id: o que a janela
	// guardava neste computador). sem o id no manifest ninguém mais usa: sai junto com a janela. → quantas saíram
	function removeOldCache() {
		var root = new Folder(IS_MAC ? '~/Library/Caches/CSXS/cep_cache' : Folder.temp.fsName + '/cep_cache');
		var items = root.exists ? root.getFiles() : [];
		var removed = 0;

		for (var i = 0; i < items.length; i++) {
			if (!(items[i] instanceof Folder)) continue;

			var name = String(decodeURI(items[i].name)).toLowerCase();

			for (var k = 0; k < OLD_IDS.length; k++) {
				var id = OLD_IDS[k].toLowerCase();

				// o id no fim do nome (AEFT_24.0.0_<id>), nunca um id novo que só comece igual
				if (name.length < id.length || name.slice(name.length - id.length) != id) continue;

				try {
					removeFolder(items[i]);
				} catch (err) { }

				if (!new Folder(items[i].fsName).exists) removed++;
				break;
			}
		}

		return removed;
	}

	// Grava os arquivos ([{ path, text }]) na pasta e confere cada um. → o caminho do que não ficou inteiro, ou ''
	function writeExtension(folder, files) {
		for (var i = 0; i < files.length; i++) {
			var file = new File(folder.fsName + files[i].path);

			createFolder(file.parent);
			writeText(file, files[i].text);
			if (!sameText(new File(file.fsName), files[i].text)) return file.fsName;
		}

		return '';
	}

	// As janelas que um manifest registra: as linhas do <MainPath> e o nome da página de cada uma
	function mainPaths(xml) {
		return xml.match(/<MainPath>\.\/client\/[^<]+<\/MainPath>/g) || [];
	}

	function pageOf(mainPath) {
		return mainPath.replace(/^<MainPath>\.\/client\//, '').replace(/<\/MainPath>$/, '');
	}

	// O texto de uma instalação inteira (o manifest e todas as páginas dele, cada uma até o fim e da mesma versão), ou ''.
	// as páginas de uma versão só mudam no nome da página: outra diferença é de uma gravação que parou no meio
	function wholeCopy(folder) {
		var manifest = new File(folder.fsName + '/CSXS/manifest.xml');
		var xml = manifest.exists ? readText(manifest) : '';
		var pages = mainPaths(xml);
		var version = '';

		if (!pages.length || !/<\/ExtensionManifest>\s*$/.test(xml)) return '';

		for (var i = 0; i < pages.length; i++) {
			var file = new File(folder.fsName + '/client/' + pageOf(pages[i]));
			var html = file.exists ? readText(file).split(jsString(pageOf(pages[i]))).join('') : '';

			if (!/<\/html>\s*$/i.test(html)) return '';
			if (i > 0 && html !== version) return '';
			version = html;
		}

		return xml + version;
	}

	// O carregador: o manifest da rede e, para cada janela, uma página que abre a página de verdade na rede. a instalação
	// de antes só sai depois que a nova está inteira na pasta de passagem, ao lado. a pasta de passagem que ficou de uma
	// instalação que parou no meio pode ser a única inteira: ela volta para o lugar ou, se não der, só sai depois que a nova
	// entrar (a passagem desta vez leva o outro nome). → [os erros]
	function installExtension() {
		var stage = new Folder(dest.fsName + '.nova'); // a passagem desta vez
		var spare = new Folder(dest.fsName + '.nova2'); // a que ficou de outra vez
		var before = wholeCopy(dest);
		var kept = new File(dest.fsName + '/CSXS/manifest.xml').exists;

		if (!before && stage.exists && (!spare.exists || wholeCopy(stage))) {
			stage = spare;
			spare = new Folder(dest.fsName + '.nova');
		}
		if (!new Folder(dest.fsName).exists && spare.exists && new Folder(spare.fsName).rename(EXT_ID)) {
			before = wholeCopy(dest);
			kept = before != '';
		}
		// a instalação de agora está inteira: a que sobrou só repete as janelas no menu
		if (before) {
			removeExtensionFolder(stage);
			removeExtensionFolder(spare);
		}

		kept = kept ? ' a instalação de antes continua como estava.' : '';

		var manifest = new File(src.fsName + '/CSXS/manifest.xml');
		var stub = new File(src.fsName + '/loader/stub.html');

		if (!manifest.exists || !stub.exists) return ['arquivos da extensão não encontrados em ' + src.fsName];

		var xml = readText(manifest);
		var template = readText(stub);
		var pages = mainPaths(xml);

		// a rede pode cair entre o 'existe' e a leitura: o texto vem vazio ou cortado
		if (!pages.length || !/<\/ExtensionManifest>\s*$/.test(xml)) return ['não foi possível ler ' + manifest.fsName + ' inteiro (a rede caiu?). tente de novo.' + kept];
		if (!/__PADEIRO_ROOT__/.test(template) || !/__PADEIRO_PAGE__/.test(template) || !/<\/html>\s*$/i.test(template)) return ['não foi possível ler ' + stub.fsName + ' inteiro (a rede caiu?). tente de novo.' + kept];

		var debug = new File(src.fsName + '/.debug');
		var debugText = debug.exists ? readText(debug) : '';
		var files = [];

		if (debugText) files.push({ path: '/.debug', text: debugText });

		for (var i = 0; i < pages.length; i++) {
			var page = pageOf(pages[i]);
			var html = template
				.replace(/__PADEIRO_ROOT__/g, function () {
					return jsString(src.fsName);
				})
				.replace(/__PADEIRO_PAGE__/g, function () {
					return jsString(page);
				});

			files.push({ path: '/client/' + page, text: html });
		}

		files.push({ path: '/CSXS/manifest.xml', text: xml }); // por último: sem ele, o After não vê a pasta

		removeExtensionFolder(stage);

		var failed = writeExtension(stage, files);

		if (failed) {
			removeExtensionFolder(stage);

			return ['não foi possível gravar ' + failed + ' (disco cheio ou sem permissão?).' + kept];
		}

		removeExtension();

		var left = new Folder(dest.fsName);

		// o link que não saiu: gravar nele mexeria na pasta que ele aponta
		if (left.exists && left.alias) {
			removeExtensionFolder(stage);

			return ['não foi possível tirar o link ' + dest.fsName + ' (apague à mão e instale de novo).' + kept];
		}

		// a pasta de antes não saiu inteira (em uso, no Windows) ou a nova não trocou de nome: grava direto
		if (left.exists || !new Folder(stage.fsName).rename(EXT_ID)) {
			failed = writeExtension(dest, files);

			if (failed) {
				var intact = before != '' && wholeCopy(dest) === before;

				// a de antes ficou inteira: a de passagem sai, para as janelas não aparecerem duas vezes. senão, a de passagem
				// é a inteira e fica: o After também a lê
				removeExtensionFolder(intact ? stage : spare);

				return ['não foi possível gravar ' + failed + ' (em uso ou sem permissão?). feche o After Effects, abra e instale de novo.' + (intact ? kept : '')];
			}
			removeExtensionFolder(stage);
		}
		removeExtensionFolder(spare);

		return [];
	}

	function enableDebugMode() {
		for (var v = 9; v <= 13; v++) {
			if (IS_MAC) system.callSystem('defaults write com.adobe.CSXS.' + v + ' PlayerDebugMode 1');
			else system.callSystem('reg add "HKCU\\Software\\Adobe\\CSXS.' + v + '" /v PlayerDebugMode /t REG_SZ /d 1 /f');
		}
	}

	function saveSharedListPath() {
		// no meio de uma gravação (alguém está salvando, ou caiu no meio), a lista fica um instante com outro nome; e a
		// cópia da versão anterior (.bak) diz que o novo já existiu
		var side = function (mark) {
			return new File(sharedList.fsName.replace(/\.json$/, '.' + mark + '.json')).exists;
		};
		var swaps = sharedList.parent.getFiles('*.troca-*');
		var saving = false;

		for (var i = 0; swaps && i < swaps.length; i++) {
			if (/^O_PADEIRO_GLOBAL_config\.troca-\d+-\d+\.json$/i.test(swaps[i].name)) saving = true;
		}

		// só o arquivo antigo: copia com o nome novo (o antigo fica para as versões antigas)
		if (!sharedList.exists && !saving && !side('bak') && oldList.exists) oldList.copy(sharedList.fsName);
		if (!sharedList.exists && !saving) return false;

		if (!prefsFolder.exists) prefsFolder.create();

		writeText(new File(prefsFolder.fsName + '/shared_config.txt'), sharedList.fsName);

		return true;
	}

	// a versão antiga instalava 'O PADEIRO.jsx' nas preferências de cada versão do After Effects
	function removeOldScript() {
		var aeFolder = new Folder((IS_MAC ? userData.replace(/Application Support$/, 'Preferences') : userData) + '/Adobe/After Effects');
		var removed = 0;

		if (!aeFolder.exists) return 0;

		var versions = aeFolder.getFiles();

		for (var i = 0; i < versions.length; i++) {
			if (!(versions[i] instanceof Folder)) continue;

			var old = new File(versions[i].fsName + '/Scripts/ScriptUI Panels/O PADEIRO.jsx');

			if (old.exists && old.remove()) removed++;
		}

		return removed;
	}

	/* ---------------------------------------------------------------
	   interface (passo a passo)
	   --------------------------------------------------------------- */

	var COLOR_OK = [0.36, 0.82, 0.55];
	var COLOR_BAD = [0.96, 0.42, 0.42];
	var COLOR_WARN = [0.98, 0.76, 0.33];
	var COLOR_LINK = [0.35, 0.68, 1];
	var COLOR_LINK_HOVER = [0.62, 0.55, 1];
	var STATE_COLORS = { ok: COLOR_OK, bad: COLOR_BAD, warn: COLOR_WARN };

	function setColor(ctrl, rgb) {
		ctrl.graphics.foregroundColor = ctrl.graphics.newPen(ctrl.graphics.PenType.SOLID_COLOR, rgb, 1);
	}

	function text(parent, value, height) {
		var t = parent.add('statictext', undefined, value, { multiline: true });

		t.preferredSize = [WIDTH, height || -1];

		return t;
	}

	// texto que funciona como link (cor e destaque no hover)
	function link(parent, value, onClick) {
		var t = parent.add('statictext', undefined, value);

		t.preferredSize.width = WIDTH;
		setColor(t, COLOR_LINK);
		t.addEventListener('mouseover', function () {
			setColor(t, COLOR_LINK_HOVER);
		});
		t.addEventListener('mouseout', function () {
			setColor(t, COLOR_LINK);
		});
		t.addEventListener('mousedown', onClick);

		return t;
	}

	var version = padeiroVersion();
	var win = new Window('window', 'O PADEIRO' + (version ? ' v' + version : '') + ' · instalador', undefined, { closeButton: false });

	win.orientation = 'column';
	win.alignChildren = ['center', 'top'];
	win.spacing = 14;
	win.margins = [0, 0, 0, 14];

	try {
		win.add('image', undefined, BANNER);
	} catch (err) {
		win.add('statictext', undefined, 'O PADEIRO');
	}

	var pages = win.add('group');

	pages.orientation = 'stack';
	pages.alignment = ['fill', 'top'];
	pages.alignChildren = ['fill', 'top']; // páginas de alturas diferentes começam no topo
	pages.margins = [14, 0, 14, 0];

	function page() {
		var g = pages.add('group');

		g.orientation = 'column';
		g.alignChildren = ['left', 'top'];
		g.spacing = 10;
		g.visible = false;

		return g;
	}

	// 0 · boas-vindas
	var p0 = page();

	text(
		p0,
		'olá! vamos instalar O PADEIRO no After Effects.\n\n' +
			'uma vez instalado ele será atualizado automaticamente, basta fechar e abrir a janela. ' +
			'o instalador só precisa rodar de novo quando a equipe avisar.',
		92
	);

	// 1 · checagem
	var p1 = page();

	text(p1, 'conferindo o que o padeiro precisa:', 18);

	var checks = [
		{ label: 'After Effects 2022 ou mais novo', test: aeVersionOk, required: true, help: 'o padeiro precisa do After Effects 2022 (22.0) ou mais novo.' },
		{ label: 'acesso à rede e escrita de arquivos', test: canWriteFiles, required: true, help: 'habilite "Allow Scripts to Write Files and Access Network" nas preferências de scripts e expressões.' },
		{ label: 'pasta "extension" ao lado do instalador', test: extensionOk, required: true, help: extensionHelp },
		{ label: 'lista de produções compartilhada', test: function () { return sharedList.exists || oldList.exists; }, required: false, help: 'não achei o O_PADEIRO_GLOBAL_config.json ao lado do instalador: sem ele não há lista de produções.' }
	];

	for (var c = 0; c < checks.length; c++) {
		var row = p1.add('group');

		row.orientation = 'row';
		row.alignChildren = ['left', 'center'];
		row.spacing = 8;
		// uma bolinha por estado, coloridas antes de abrir a janela (no macOS, trocar a cor depois não redesenha)
		var dots = row.add('group');

		dots.orientation = 'stack';
		checks[c].dots = {};

		for (var state in STATE_COLORS) {
			checks[c].dots[state] = dots.add('statictext', undefined, '●');
			setColor(checks[c].dots[state], STATE_COLORS[state]);
			checks[c].dots[state].visible = false;
		}

		checks[c].text = row.add('statictext', undefined, checks[c].label);
		checks[c].text.preferredSize.width = WIDTH - 24;
	}

	var helpText = text(p1, '', 104);
	var prefsLink = link(p1, '› abrir preferências de scripts e expressões', function () {
		app.executeCommand(3131); // Preferences > Scripting & Expressions
		runChecks();
	});
	var recheckLink = link(p1, '› verificar de novo', function () {
		runChecks();
	});
	// a pasta "extension" escolhida à mão (a que tem CSXS e loader dentro, com qualquer nome). quem escolher a pasta
	// de cima, a do padeiro, também acerta: vale a "extension" de dentro dela
	var homeLink = link(p1, '› escolher a pasta "extension"', function () {
		var picked = Folder.selectDialog('A pasta "extension" do padeiro');

		if (!picked) return;

		if (new File(picked.fsName + '/CSXS/manifest.xml').exists) {
			setHome(picked.parent);
			src = picked; // a pasta escolhida é a própria extensão, com o nome que tiver
		} else {
			setHome(picked);
		}
		srcText.text = 'origem: ' + src.fsName;
		srcText.helpTip = src.fsName;
		runChecks();
	});

	// 2 · ação
	var p2 = page();
	var installed = dest.exists;

	text(p2, installed ? 'O PADEIRO já está instalado neste computador. o que você quer fazer?' : 'tudo pronto! o que você quer fazer?', 34);

	var radios = p2.add('group');

	radios.orientation = 'row';
	radios.spacing = 24;

	var installRdo = radios.add('radiobutton', undefined, installed ? 'atualizar' : 'instalar');
	var removeRdo = radios.add('radiobutton', undefined, 'remover');

	installRdo.value = true;
	removeRdo.enabled = installed;
	installRdo.helpTip = 'instala o carregador do padeiro neste computador (o código fica na rede).';
	removeRdo.helpTip = 'remove o padeiro deste computador.';

	var srcText = p2.add('statictext', undefined, 'origem: ' + src.fsName, { truncate: 'middle' });

	srcText.preferredSize.width = WIDTH;
	srcText.helpTip = src.fsName;

	// 3 · andamento e conclusão
	var p3 = page();
	// alto o bastante para o texto mais comprido (a nota do macOS, quebrada em linhas, e as notas da instalação): com a
	// altura justa, o ScriptUI corta a linha em vez de quebrar
	var resultText = text(p3, '', 230);

	var progressLab = win.add('statictext', undefined, '');
	var progressBar = win.add('progressbar', undefined, 0, 100);

	progressLab.preferredSize = [WIDTH, 18];
	progressBar.preferredSize = [WIDTH, 4];

	var buttons = win.add('group');

	buttons.orientation = 'stack';
	buttons.alignment = ['fill', 'top'];
	buttons.margins = [14, 0, 14, 0];

	var leftBtns = buttons.add('group');
	var rightBtns = buttons.add('group');

	leftBtns.alignment = 'left';
	rightBtns.alignment = 'right';

	var cancelBtn = leftBtns.add('button', undefined, 'cancelar');
	var backBtn = rightBtns.add('button', undefined, 'anterior');
	var nextBtn = rightBtns.add('button', undefined, 'começar');

	/* ---------------------------------------------------------------
	   lógica das páginas
	   --------------------------------------------------------------- */

	var current = 0;
	var allPages = [p0, p1, p2, p3];

	function runChecks() {
		var ok = true;
		var help = [];

		for (var i = 0; i < checks.length; i++) {
			var pass = checks[i].test();

			// sem ternário encadeado: o ExtendScript avalia 'a ? b : c ? d : e' como '(a ? b : c) ? d : e'
			var state = 'ok';

			if (!pass) state = checks[i].required ? 'bad' : 'warn';

			for (var d in checks[i].dots) checks[i].dots[d].visible = d === state;

			// a ajuda pode ser um texto ou uma função (o motivo, conferido na hora)
			if (!pass) help.push(typeof checks[i].help == 'function' ? checks[i].help() : checks[i].help);
			if (!pass && checks[i].required) ok = false;
		}

		helpText.text = help.length ? help.join('\n') : 'tudo certo!';
		prefsLink.visible = !canWriteFiles();
		homeLink.visible = !extensionOk();
		nextBtn.enabled = ok;

		return ok;
	}

	function showPage(n) {
		for (var i = 0; i < allPages.length; i++) {
			allPages[i].visible = i === n;
		}

		current = n;
		backBtn.visible = n === 1 || n === 2;
		cancelBtn.visible = n < 3;
		progressLab.visible = progressBar.visible = n === 3;
		nextBtn.enabled = true;
		nextBtn.text = 'próximo';

		if (n === 0) nextBtn.text = 'começar';
		if (n === 2) nextBtn.text = removeRdo.value ? 'remover' : installRdo.text;
		if (n === 3) nextBtn.text = 'concluir';

		if (n === 1) runChecks();

		win.layout.layout(true);
	}

	function step(label, value) {
		progressLab.text = label;
		progressBar.value = value;
		win.update();
	}

	function doInstall() {
		var notes = [];

		step('gravando o carregador…', 15);

		var hadOldIds = oldIdsIn(new File(dest.fsName + '/CSXS/manifest.xml')).length > 0;
		var errors = installExtension();

		if (errors.length) {
			step('não foi possível instalar', 100);
			resultText.text = 'não foi possível instalar o padeiro:\n\n' + errors.slice(0, 3).join('\n');
			return;
		}

		step('liberando extensões sem assinatura…', 45);
		enableDebugMode();

		step('ligando a lista de produções…', 70);

		if (!saveSharedListPath()) notes.push('atenção: sem a lista de produções compartilhada ao lado do instalador.');

		step('removendo a versão antiga…', 90);

		if (removeOldScript()) notes.push('a versão antiga (script) foi removida.');

		var stray = removeStrayCopies();

		if (stray.removed) notes.push(stray.removed + (stray.removed == 1 ? ' cópia antiga do padeiro foi removida' : ' cópias antigas do padeiro foram removidas') + ' (as janelas duplicadas somem ao reiniciar o After).');
		if (stray.failed.length) notes.push('não consegui apagar (apague à mão, com permissão de administrador):\n' + stray.failed.join('\n'));

		removeOldCache();

		if (hadOldIds) notes.push('as janelas de projeto e de criar template mudaram de nome: agora são O PROJETISTA e O CONFEITEIRO (Window > Extensions). na primeira vez, cada janela abre no tamanho padrão.');

		step('pronto!', 100);
		resultText.text =
			'O PADEIRO ' + (installed ? 'atualizado' : 'instalado') + '!\n\n' +
			'reinicie o After Effects e abra a barra em:\nWindow > Extensions > O PADEIRO' +
			(IS_MAC ? '\n\nse não aparecer, reinicie o computador (no macOS a liberação das extensões às vezes só vale depois disso).' : '') +
			(notes.length ? '\n\n' + notes.join('\n') : '');
	}

	function doRemove() {
		step('removendo…', 50);
		removeExtension();

		var stray = removeStrayCopies();

		removeOldCache();
		step('pronto!', 100);
		resultText.text = 'O PADEIRO foi removido deste computador.\n\nreinicie o After Effects.' +
			(stray.failed.length ? '\n\nnão consegui apagar (apague à mão, com permissão de administrador):\n' + stray.failed.join('\n') : '');
	}

	cancelBtn.onClick = function () {
		win.close();
	};

	backBtn.onClick = function () {
		showPage(current - 1);
	};

	nextBtn.onClick = function () {
		if (current === 3) return win.close();

		if (current === 2) {
			showPage(3);

			if (removeRdo.value) doRemove();
			else doInstall();

			return;
		}

		showPage(current + 1);
	};

	installRdo.onClick = removeRdo.onClick = function () {
		nextBtn.text = removeRdo.value ? 'remover' : installRdo.text;
	};

	// tudo certo (os testes passam, inclusive a lista compartilhada): direto para instalar / atualizar.
	// 'anterior' ainda volta para a conferência e as boas-vindas
	var allOk = true;

	for (var t = 0; t < checks.length; t++) {
		if (!checks[t].test()) allOk = false;
	}

	showPage(allOk ? 2 : 0);
	win.center();
	win.show();
})();
