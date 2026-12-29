# Documentos de domínio

Como as skills de engenharia leem a documentação de domínio deste repositório ao explorar o código.

## Antes de explorar, leia

- **`GLOSSARY.md`** na raiz do repositório: o glossário do O PADEIRO.
- **`docs/adr/`**: as ADRs que tocam a área em que você vai mexer.
- **`docs/agents/mapa-do-codigo.md`**: as janelas, os fluxos, as fronteiras de Mac e Windows e as checagens. Mudou a
  estrutura, atualize o mapa no mesmo commit.

Se algum desses arquivos não existir, **siga em frente em silêncio**. Não aponte a ausência nem sugira criá-los de
antemão. A skill `/domain-modeling` (pelo `/grill-with-docs` e pelo `/improve-codebase-architecture`) cria quando
termos ou decisões forem de fato resolvidos.

## Estrutura

Contexto único (este repositório):

```
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-card-so-aponta-a-atracao.md
│   ├── 0002-mes-do-card-vale-mais-que-hoje.md
│   ├── 0003-pastas-lidas-pelo-node-do-painel.md
│   ├── 0004-projeto-do-filme-na-pasta-do-filme.md
│   └── 0005-regras-em-es3-compartilhado.md
└── extension/ (client/, host/, regras/, scripts/)
```

## Use o vocabulário do glossário

Quando o que você escreve nomeia um conceito do domínio (título de issue, proposta de refatoração, hipótese, nome de
teste), use o termo como está no `GLOSSARY.md`. Não troque por sinônimos que o glossário manda evitar.

Se o conceito não está no glossário, é um sinal: ou você está inventando uma linguagem que o projeto não usa
(repense) ou há uma lacuna de verdade (anote para o `/domain-modeling`).

## Aponte conflitos com ADRs

Se o que você produz contradiz uma ADR, diga isso explicitamente em vez de passar por cima em silêncio:

> _Contradiz a ADR-0001 (o card só aponta a atração), mas vale reabrir porque…_
