# Redesign "Cupom + Uma mão": design

Data: 2026-12-02
Status: aprovado (o usuário escolheu a direção E no canvas de design e pediu para aplicar)

## Intenção

Deixar o app mais moderno e intuitivo, e continuar simples e direto. O visual é o de um **cupom fiscal**: papel branco com borda serrilhada, linhas pontilhadas até a quantidade, itens em letra de impressora e um carimbo azul. A estrutura é a de **uso com uma mão**: o que se toca fica na metade de baixo da tela, com linhas largas e sem cartões, e o item se marca deslizando.

Mockups aprovados (fonte da verdade visual): `docs/superpowers/specs/2026-12-02-redesign-mockups/cupom-mao-inicio.dc.html` e `cupom-mao-lista.dc.html`. Canvas: https://claude.ai/artifact/HQrsqoZ2zPSo4FzzMSWGgd (linha E).

## Objetivos

1. Novo sistema visual em todo o app: tokens de cor e tipografia, superfície de "cupom", botões, campos, folhas e toasts.
2. Início no layout uma mão: uma frase no topo, as listas num único cupom ancorado embaixo e a adição rápida no rodapé, com sugestões e destino.
3. Lista no layout uma mão: os itens num cupom que sobe de baixo, **deslizar para a direita marca** (o toque continua marcando), o filtro "Falta N | No carrinho N" e o rodapé com adicionar, WhatsApp e "Fechar compra".
4. Outras telas (Nova lista, Modelos, Editor, Histórico, Config) recebem os mesmos tokens e componentes, sem mudar o layout.
5. Funciona offline como hoje (fontes empacotadas no build), com tema claro e escuro.

## Não-objetivos

- Mudar regras de negócio, dados ou backup.
- Mudar o texto do WhatsApp (os emojis do texto exportado continuam).

## Anti-objetivos

- Perder acessibilidade: o deslizar é atalho, o toque e o teclado continuam funcionando, e os alvos de toque têm pelo menos 44px.
- Depender de rede para carregar fontes.
- Parecer um "cupom de mentira" ilegível: o contraste mínimo de 4.5:1 continua valendo.

## Decisões

**Tipografia:** IBM Plex Mono (itens, metadados, campos) e IBM Plex Sans Condensed 500/700 (títulos e botões principais). Ficam **empacotadas** via `@fontsource/ibm-plex-mono` e `@fontsource/ibm-plex-sans-condensed`, importadas em `styles.scss`, para o service worker fazer o cache.

**Cores (claro):**

| Token | Valor |
|---|---|
| `--bg` | #E4E6EA |
| `--paper` | #FFFFFF |
| `--ink` | #23262B |
| `--muted` | #5F646B |
| `--rule` | #C3C7CD |
| `--accent` | #1F4FD1 (carimbo) |
| `--accent-tint` | #EAF0FF |
| `--accent-fg` | #FFFFFF |

**Cores (escuro):** papel #1E2125 sobre fundo #131518, tinta #E6E8EB, muted #A3A8B0, rule #3A3F46, accent #8EA8FF com accent-fg #0E1A3D, accent-tint #1C2747. Os pares precisam passar 4.5:1. Escolha do construtor dentro dessas famílias.

**Forma:** raios pequenos (4–6px). Botões secundários têm borda de 2px na cor da tinta, e o primário é preenchido com o accent. O cupom tem borda serrilhada em cima e embaixo, por máscara CSS com círculo de 6px a cada 16px.

**Texto dos itens:** em caixa alta por CSS (`text-transform: uppercase`), mantendo o dado original. Formato da linha: `[ ] NOME …pontilhado… QTD`. Marcado: `[x]` em accent, nome riscado e cor muted.

**Ícones:** sem emojis na interface (os ícones de tipo e de seção saem). Onde for preciso, usar SVG inline com traço. Tipo e seção aparecem como texto pequeno em muted ("MERCADO", "HORTIFRÚTI").

**Copy:**
- "Concluir compra" passa a ser **"Fechar compra"**, e o toast passa a ser **"Compra fechada"**. A nota do histórico também usa "Compra fechada".
- Placeholder da adição rápida: "lembrei de algo…". Na lista: "adicionar item…".
- O resto da copy atual continua.

**Início:**
- Frase de topo: "Faltam N itens na <lista ativa mais recente>". Com 1 item: "Falta 1 item na …". Sem listas ativas: "Nenhuma lista aberta". Lista ativa com tudo marcado: "Tudo no carrinho em <lista>".
- Acima dela, a data em muted (ex.: "TER 01/12/2026").
- As listas ativas ficam num cupom: nome, pontilhado, `n/total`, tipo e data em muted, e barra de progresso fina em accent.
- Abaixo do cupom: links Nova lista · Modelos · Histórico · Config.
- Painel de adição rápida no rodapé:
  - até 3 chips "+ NOME" com as sugestões da lista de destino (`store.suggestionsFor`); sem sugestões, sem chips;
  - campo e botão + (regras atuais de autocomplete, destino e dedupe);
  - a linha "destino: <lista> ▾" troca o destino.
- O banner de backup e os banners do topo continuam.

**Lista:**
- Topo: metadado ("MERCADO · 3 DE 12 NO CARRINHO") e título.
- Cupom ancorado embaixo, rolando dentro de si quando passar da altura, agrupado por seção.
- Filtro segmentado: "Falta N" (padrão) e "No carrinho N". "No carrinho" mostra os itens marcados.
- **Deslizar:**
  - Arrastar o item para a direita revela um fundo `--accent-tint` com o carimbo "NO CARRINHO".
  - Soltar depois de 35% da largura alterna o item; antes disso, ele volta.
  - Usa Pointer Events, sem biblioteca. Deve ignorar rolagem vertical (só ativa quando o deslocamento horizontal é maior que o vertical e passa de 10px).
  - Respeita `prefers-reduced-motion`.
  - Na aba "No carrinho", deslizar desmarca.
  - O toque no item continua alternando (R6), e o ✎ continua editando.
  - Uma dica "deslize o item → para carimbar" aparece enquanto a lista não tiver nenhum item marcado.
- Rodapé:
  - botão + abre um painel de adição acima do rodapé (QuickAddBar sem destino) e foca o campo;
  - botão de WhatsApp (a folha atual com "Incluir itens marcados");
  - "Fechar compra" em accent, com o fluxo atual (sugestões, pergunta dos não marcados, fechar).
- "O que estou esquecendo?" vai para o menu ⋯, junto com Renomear, Salvar como modelo e Apagar.
- Lista concluída: fica somente leitura, com "Repetir", no mesmo visual.

**Outras telas:** usam os novos tokens e componentes. Títulos em Sans Condensed, campos com borda de 2px e chips de tipo com raio pequeno. Os cartões viram o papel de cupom onde fizer sentido: as linhas de Modelos e Histórico, as seções de Config.

## Deixado para o construtor

- Estrutura dos estilos compartilhados (ex.: `src/styles/_receipt.scss` ou classes globais).
- Detalhes de animação.
- Os valores exatos do tema escuro, respeitando o contraste.
- Como extrair o gesto: diretiva `appSwipeToggle` ou lógica no `ItemRow`.
