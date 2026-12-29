"""
Gera os AAFs de exemplo do test-importar-aaf.js (nomes, servidores e pastas inventados), já compactados (.aaf.gz).

O teste lê os que estão no repositório e não precisa de Python. Só para refazer ou acrescentar um:
  pip install pyaaf2 && python3 extension/scripts/aaf/gerar.py
"""

import gzip
import os
import tempfile

import aaf2
from aaf2.auid import AUID

AQUI = os.path.dirname(os.path.abspath(__file__))
MARCA_DE_TEMPO = AUID("9d2ea890-0968-11d3-8a38-0050040ef7d2")  # VideoSpeedControl
EFEITO = AUID("2e0a119d-e6f7-4bee-b5dc-6dd42988687e")  # VideoScale
DISSOLVE = AUID("0c3bea40-fc05-11d2-8a29-0050040ef7d2")


def gravar(nome, montar, setor=4096):
    pasta = tempfile.mkdtemp()
    caminho = os.path.join(pasta, nome)
    with aaf2.open(caminho, "w", sector_size=setor) as f:
        montar(f)
    with open(caminho, "rb") as origem, open(os.path.join(AQUI, nome + ".gz"), "wb") as destino:
        with gzip.GzipFile(filename="", mode="wb", fileobj=destino, mtime=0) as z:
            z.write(origem.read())


def operacao(f, auid, nome, tempo=False, tipo="picture"):
    op = f.create.OperationDef(auid, nome)
    f.dictionary.register_def(op)
    op.media_kind = tipo
    op["IsTimeWarp"].value = tempo
    op["NumberInputs"].value = 1
    op["OperationCategory"].value = "OperationCategory_Effect"
    op["Bypass"].value = 0
    return op


def midia(f, nome, url, tipo="picture", taxa=25, tamanho=(1920, 1080), duracao=5000, fita=None, faixas=1, aspecto="16/9"):
    """MasterMob -> SourceMob (com o Locator) -> a fita, se houver: (o mob da fita, a entrada nela)"""
    fonte = f.create.SourceMob(nome + ".fonte")
    if tipo == "picture":
        d = f.create.CDCIDescriptor()
        d["ComponentWidth"].value = 8
        d["HorizontalSubsampling"].value = 2
        d["ImageAspectRatio"].value = aspecto
        d["VideoLineMap"].value = [42, 0]
        d["FrameLayout"].value = "FullFrame"
        d["StoredWidth"].value, d["StoredHeight"].value = tamanho
    else:
        d = f.create.PCMDescriptor()
        d["Channels"].value = faixas
        d["BlockAlign"].value = 2
        d["QuantizationBits"].value = 16
        d["AudioSamplingRate"].value = 48000
        d["AverageBPS"].value = 96000
    d["SampleRate"].value = taxa
    d["Length"].value = duracao
    if url:
        l = f.create.NetworkLocator()
        l["URLString"].value = url
        d["Locator"].append(l)
    fonte.descriptor = d
    mestre = f.create.MasterMob(nome)
    for n in range(1, faixas + 1):
        s = fonte.create_empty_slot(taxa, tipo, slot_id=n)
        s.segment.length = duracao
        if fita:
            s.segment.mob_id, s.segment.slot_id, s.segment.start = fita[0].mob_id, 1, fita[1]
        m = mestre.create_timeline_slot(taxa, slot_id=n)
        c = f.create.SourceClip(0, duracao, fonte.mob_id, n, tipo)
        m.segment = c
    f.content.mobs.append(fonte)
    f.content.mobs.append(mestre)
    return mestre


def clipe(f, mob, entrada, duracao, tipo="picture", faixa=1):
    return f.create.SourceClip(entrada, duracao, mob.mob_id, faixa, tipo)


def sequencia(f, partes, duracao, tipo="picture"):
    s = f.create.Sequence(tipo, duracao)
    s.components.value = partes
    return s


def transicao(f, duracao, corte, op):
    t = f.create.Transition("picture", duracao)
    t["CutPoint"].value = corte
    t["OperationGroup"].value = f.create.OperationGroup(op, duracao)
    return t


def composicao(f, nome, topo=True):
    c = f.create.CompositionMob(nome)
    if topo:
        c.usage = "Usage_TopLevel"
    f.content.mobs.append(c)
    return c


def timecode(f, comp, taxa, fps, inicio, drop=False):
    s = comp.create_timeline_slot(taxa)
    s.segment = f.create.Timecode(fps, drop, 5000)
    s.segment.start = inicio


def premiere(f):
    """Do jeito do Premiere: as faixas de vídeo num slot só (NestedScope), o som numa faixa por canal"""
    taxa = "30000/1001"
    a = midia(f, "TOMADA #1 & A.mxf", "file://?/UNC/servidor.exemplo/VFX/PASTA%20UM/TOMADA%20%231%20&%20A.mxf", taxa=taxa)
    b = midia(f, "TOMADA 2.mov", "file:///C%3a/MATERIAL/TOMADA%202.mov", taxa=taxa)
    c = midia(f, "SEM CAMINHO", "", taxa=taxa)
    som = midia(f, "TRILHA.wav", "file:///Volumes/VFX/SOM/TRILHA.wav", "sound", 48000, duracao=48000 * 60, faixas=2)
    op = operacao(f, DISSOLVE, "Dissolve")
    comp = composicao(f, "SEQUÊNCIA DE EXEMPLO")
    v = comp.create_timeline_slot(taxa)
    escopo = f.create.NestedScope("picture", 140)
    escopo["Slots"].value = [
        sequencia(f, [
            f.create.Filler("picture", 10), clipe(f, a, 100, 50), transicao(f, 10, 4, op),
            clipe(f, b, 20, 60), clipe(f, a, 300, 30)
        ], 140),
        sequencia(f, [f.create.Filler("picture", 40), clipe(f, c, 0, 20), f.create.Filler("picture", 80)], 140),
    ]
    v.segment = escopo
    for canal in (1, 2):
        s = comp.create_timeline_slot(taxa)
        s.segment = sequencia(f, [clipe(f, som, 30, 140, "sound", canal)], 140, "sound")
    timecode(f, comp, taxa, 30, 107892, True)


def avid(f):
    """Do jeito do Avid: um slot por faixa, fora de ordem, a fita no fim da cadeia, efeitos, uma sequência dentro da outra"""
    taxa = "24000/1001"
    fita = f.create.SourceMob("FITA 01")
    fita.create_tape_slots("FITA 01", taxa, 24, media_kind="picture")
    f.content.mobs.append(fita)
    a = midia(f, "CENA 1", "file:///D:/Avid%20MediaFiles/MXF/1/cena1.mxf", taxa=taxa, tamanho=(1280, 720), fita=(fita, 864000))
    b = midia(f, "CENA 2", "file:////srv/AVID/cena%E7%E3o.mxf", taxa="60000/1001")
    dentro = midia(f, "EMBUTIDA", "", taxa=taxa)
    f.content.essencedata.append(essencia(f, dentro))
    som = midia(f, "FALA", "file://localhost/Volumes/AVID/fala.wav", "sound", 48000, duracao=480000)
    escala = operacao(f, EFEITO, "Escala")
    tempo = operacao(f, MARCA_DE_TEMPO, "Velocidade", True)

    interna = composicao(f, "INTERNA", False)
    s = interna.create_timeline_slot(taxa)
    s.segment = sequencia(f, [clipe(f, a, 10, 20), clipe(f, b, 50, 20)], 40)

    comp = composicao(f, "CENA MONTADA")
    v2 = comp.create_timeline_slot(taxa)
    v2["PhysicalTrackNumber"].value = 2
    gerador = f.create.OperationGroup(escala, 24)
    efeito = f.create.OperationGroup(escala, 30)
    efeito.segments.append(clipe(f, dentro, 5, 30))
    v2.segment = sequencia(f, [gerador, efeito, f.create.Filler("picture", 46)], 100)

    v1 = comp.create_timeline_slot(taxa)
    v1["PhysicalTrackNumber"].value = 1
    lento = f.create.OperationGroup(tempo, 40)
    lento.segments.append(clipe(f, a, 200, 20))
    escolha = f.create.Selector("picture", 30)
    escolha["Selected"].value = clipe(f, a, 400, 30)
    v1.segment = sequencia(f, [lento, escolha, clipe(f, interna, 10, 30)], 100)

    a1 = comp.create_timeline_slot(48000)
    a1.segment = sequencia(f, [f.create.Filler("sound", 48048), clipe(f, som, 96096, 96096, "sound")], 144144, "sound")
    timecode(f, comp, taxa, 24, 86400)


def essencia(f, mestre):
    e = f.create.EssenceData()
    e.mob_id = mestre.slots[0].segment.mob_id
    e.open("w").write(b"x" * 5000)
    return e


def som_e_foto(f):
    """A 60 (o Premiere arredonda o 59,94), com o som e a imagem do mesmo arquivo"""
    a = midia(f, "ENTREVISTA.mov", "file:///Volumes/VFX/ENTREVISTA.mov", taxa=60, tamanho=(3840, 2160), duracao=36000)
    s = midia(f, "ENTREVISTA.mov", "file:///Volumes/VFX/ENTREVISTA.mov", "sound", 48000, duracao=48000 * 600)
    comp = composicao(f, "SESSENTA")
    v = comp.create_timeline_slot(60)
    v.segment = clipe(f, a, 6000, 600)
    x = comp.create_timeline_slot(60)
    x.segment = clipe(f, s, 6000, 600, "sound")


def em_circulo(f):
    c = composicao(f, "EM CÍRCULO")
    d = composicao(f, "OUTRA", False)
    for um, outro in ((c, d), (d, c)):
        s = um.create_timeline_slot(25)
        s.segment = clipe(f, outro, 0, 10)


def so_midia(f):
    midia(f, "SOLTA.mov", "file:///Volumes/VFX/SOLTA.mov")


def com_fita(f):
    """A fita com um Locator (o original), e a entrada nela somada ao timecode: 20 h"""
    taxa = "24000/1001"
    fita = f.create.SourceMob("FITA")
    fita.create_tape_slots("FITA", taxa, 24, media_kind="picture")
    l = f.create.NetworkLocator()
    l["URLString"].value = "file:///Volumes/VFX/original.mov"
    fita.descriptor["Locator"].append(l)
    f.content.mobs.append(fita)
    a = midia(f, "A", "file:///Volumes/VFX/a.mxf", taxa=taxa, fita=(fita, 864000 * 2))
    s = composicao(f, "FITA").create_timeline_slot(taxa)
    s.segment = clipe(f, a, 100, 50)


def acento(f):
    a = midia(f, "ACENTO", "file:///Volumes/VFX/SEQUE%CC%82NCIA/ac%CC%A7a%CC%83o.mov")
    s = composicao(f, "ACENTO").create_timeline_slot(25)
    s.segment = clipe(f, a, 0, 50)


def anamorfico(f):
    s = composicao(f, "ANAMORFICO").create_timeline_slot(25)
    partes = []
    for w, h, aspecto, n in ((1440, 1080, "16/9", 60), (720, 486, "4/3", 10), (720, 576, "16/9", 10), (4096, 2160, "16/9", 10), (1080, 1920, "16/9", 10), (1280, 720, "16/9", 10)):
        nome = "%dx%d" % (w, h)
        partes.append(clipe(f, midia(f, nome, "file:///Volumes/VFX/%s.mxf" % nome, tamanho=(w, h), aspecto=aspecto), 0, n))
    s.segment = sequencia(f, partes, 110)


def so_som(f):
    a = midia(f, "S", "file:///Volumes/VFX/s.wav", "sound", 48000, duracao=480000)
    for nome in ("COM TIMECODE", "SEM TIMECODE"):
        c = composicao(f, nome)
        s = c.create_timeline_slot(48000)
        s.segment = clipe(f, a, 0, 96000, "sound")
        if nome == "COM TIMECODE":
            timecode(f, c, 25, 25, 90000)


def circulo_no_meio(f):
    a = midia(f, "A", "file:///Volumes/VFX/a.mov")
    c = composicao(f, "QUASE BOA")
    s = c.create_timeline_slot(25)
    s.segment = sequencia(f, [clipe(f, a, 0, 10), clipe(f, c, 0, 10), clipe(f, a, 50, 10)], 30)


if __name__ == "__main__":
    gravar("fita.aaf", com_fita)
    gravar("acento.aaf", acento)
    gravar("anamorfico.aaf", anamorfico)
    gravar("so-som.aaf", so_som)
    gravar("circulo-no-meio.aaf", circulo_no_meio)
    gravar("premiere.aaf", premiere, 512)
    gravar("avid.aaf", avid)
    gravar("sessenta.aaf", som_e_foto)
    gravar("em-circulo.aaf", em_circulo)
    gravar("so-midia.aaf", so_midia)
