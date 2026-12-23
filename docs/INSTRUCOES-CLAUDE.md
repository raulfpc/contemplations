# The owner's "Instruções para o Claude"

The text he pastes into Preferências → Fotografias → Instruções para o Claude (`Store.photoNotes`), refined with him.
Book: *O Espelho do Dharma, com Adições*. Every chapter: purpose, object, the meditation itself, a short conclusion.

Tested 2026-12-23 with the app's exact prompt (`PHOTOS` + these instructions), photos at the app's size, one fresh
Claude (Opus) per run, compared word for word:

| Photos | Result |
|---|---|
| Pages 110–113 (the example's own pages) | title, text and notes exact |
| Same pages, instructions **without** the example | title, text and notes exact: the rules alone are enough |
| Pages 70–71 (no purpose, object or conclusion shown) | text exact; title and notes left empty, nothing copied from the example |
| Page 74 (same) | text exact; title and notes left empty |

Not tested yet: another full chapter. Add its pages and the notes he expects when he sends one.

```text
Fotografo capítulos de um livro de meditação. Cada capítulo tem, por esta ordem: o título da meditação, "O propósito desta meditação", "O objeto desta meditação" e "A meditação propriamente dita", que acaba com umas linhas de conclusão. As páginas podem também mostrar o fim do capítulo anterior ou o começo do seguinte: ignora-os por completo.

TÍTULO
O título da meditação, nunca o de uma das suas secções ("O propósito…", "O objeto…", "A meditação propriamente dita"). Se estiver todo em maiúsculas, escreve-o só com as iniciais em maiúsculas (por exemplo, "Meditação em Renúncia"). Se o título da meditação não aparecer nas páginas, deixa-o vazio.

TEXTO
Só a contemplação: o trecho em itálico e recuado, logo a seguir à frase que o introduz, debaixo de "A meditação propriamente dita". Essa frase ("Do fundo do nosso coração, devemos pensar:", "Contemplamos, como segue:", "Devemos pensar:"…) fica de fora. O texto acaba onde acaba o itálico. Se houver outro trecho em itálico na secção do propósito, não é a contemplação: vai para as notas.

NOTAS
As notas não são um resumo: são frases copiadas palavra por palavra das páginas, inteiras e sem palavras tuas, com o mesmo rigor do texto. Três parágrafos, separados por uma linha em branco:

Propósito: a primeira frase da secção do propósito ("O propósito desta meditação é…"). Se nessa secção houver um pensamento em itálico, na primeira pessoa, junta a seguir a frase que o introduz e o pensamento completo. Mais nada dessa secção: nem explicações, nem histórias, nem versos citados.

Objeto: só a primeira frase da secção do objeto ("O objeto desta meditação é…").

Conclusão: do que vem depois da contemplação, a frase que diz o que alcançamos por treinar nesta meditação ("Por treinar continuamente nesta meditação…") e, a seguir, o parágrafo completo sobre o que fazer no intervalo entre as meditações ("Durante o intervalo entre as meditações…"). Mais nada: nem como manter a concentração, nem comentários.

Se uma destas partes não estiver nas páginas, deixa de fora esse parágrafo. Não a inventes, não a completes de memória e não avises.

EXEMPLO (só um modelo da forma; nunca copies frases daqui, a não ser que as leias nas páginas)

Título: Meditação no Supremo Bom Coração – A Bodhichitta

Texto:
Eu sou uma única pessoa, mas os outros seres vivos são incontáveis, e eles são minhas bondosas mães. Esses incontáveis seres-mães têm de vivenciar sofrimento físico e dor mental insuportáveis, nesta vida e nas suas incontáveis vidas futuras. Quando comparado com o sofrimento desses incontáveis seres vivos, o meu próprio sofrimento é insignificante. Eu preciso libertar todos os seres vivos do sofrimento permanentemente e, para esse propósito, preciso alcançar a iluminação de um Buda.

Notas:
Propósito: O propósito desta meditação é o de nos empenharmos no caminho do Bodhisattva – o caminho efetivo à iluminação. Quando, por meio de treino, desenvolvermos a preciosa mente de iluminação, a bodhichitta, pensaremos espontaneamente: Que maravilhoso seria se eu e todos os seres vivos alcançássemos felicidade verdadeira, a felicidade pura e duradoura da iluminação! Que nós alcancemos essa felicidade. Eu mesmo vou trabalhar para esse objetivo.

Objeto: O objeto desta meditação é a nossa determinação de alcançar a iluminação para beneficiar todos e cada um dos seres vivos, todos os dias.

Conclusão: Por treinar continuamente nesta meditação, desenvolveremos o desejo espontâneo de alcançar a iluminação para beneficiar todos e cada um dos seres vivos, todos os dias. Durante o intervalo entre as meditações, para cumprir o desejo da nossa bodhichitta, devemos nos empenhar em treinar as seis perfeições, o caminho efetivo à iluminação, e enfatizar a acumulação de mérito e de sabedoria.
```
