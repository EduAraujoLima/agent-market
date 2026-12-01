# Lista de Mercado — Design

Data: 2026-12-01
Status: aprovado (2026-12-01)

## 1. Intenção e o porquê

App pessoal de listas de compras, usado por **uma única pessoa** num iPhone.

O problema real:
- O usuário **esquece itens** e acaba **voltando ao mercado várias vezes**.
- Está **indo morar sozinho pela primeira vez**: ainda não sabe bem o que uma casa precisa.
- Hoje **não organiza nada**. O app compete com "não fazer nada", então precisa ser mais
  rápido e mais fácil do que lembrar de cabeça.

**Sucesso:** ir ao mercado uma vez e voltar com tudo.

## 2. Objetivos

1. **Captura instantânea**: anotar um item no momento em que percebe que acabou, em
   poucos toques, com autocompletar a partir do histórico.
2. **Vários tipos de lista**, por **tipo** (mercado, farmácia, feira/hortifrúti,
   casa/utilidades…) e por **ocasião** (semana, mês, churrasco, primeira compra…).
3. **Uso fluido no mercado**: itens agrupados por seção, marcar/desmarcar com um toque,
   progresso visível.
4. **Anti-esquecimento**: sugerir itens que o usuário costuma comprar e que não estão
   na lista.
5. **Ajuda para a primeira casa**: modelos prontos e editáveis.
6. **Exportar para WhatsApp** (texto formatado) e **backup/restauração** (arquivo).
7. **PWA instalável no iOS**, funcionando 100% offline, com atualização automática.

## 3. Não-objetivos (primeira versão)

- Contas, login, multiusuário, compartilhamento em tempo real.
- Sincronização entre aparelhos.
- Mapa, mercados próximos, fontes de dados locais (Vila Leopoldina). Ideia futura.
- Preços, orçamento, comparação de preços.
- Controle de estoque/despensa com quantidades em casa.
- Notificações push.

## 4. Anti-objetivos (seria fracasso mesmo funcionando)

- Adicionar um item exigir mais que ~3 toques ou formulários com vários campos obrigatórios.
- Depender de internet dentro do mercado.
- Perder os dados do usuário silenciosamente.
- Interface carregada, cheia de opções, que pareça "app de produtividade".

## 5. Restrições

- **Plataforma:** PWA em **Angular** (escolha do usuário), instalada na tela de início
  do **iOS/Safari**.
- **Hospedagem:** **Cloudflare Pages** (gratuito). O usuário pensou primeiro no Railway,
  mas trocou porque o Railway não tem plano gratuito (~US$ 5/mês) e o app é só estático.
- **Idioma:** interface em português do Brasil.
- **iOS:** sem Web Push confiável, sem Background Sync; o Safari pode apagar dados de
  sites não instalados que ficam sem uso. Instalado na tela de início, o risco cai,
  mas o backup continua necessário.
- Custo de infraestrutura próximo de zero.

## 6. Abordagens consideradas

| | Abordagem | Trade-off |
|---|---|---|
| **A** | Tudo local (IndexedDB); hospedagem só serve estáticos; backup manual via arquivo | Mais simples, 100% offline, custo ~zero. Backup depende do usuário. |
| B | Backend no Railway (Node + Postgres) com sincronização contínua | Backup automático, mas exige identidade, banco sempre ligado e lógica de sync offline. Complexidade desproporcional para um usuário. |
| C | A agora + backup em nuvem opcional depois (blob guardado por código secreto) | Mantém a simplicidade de A e permite evoluir. |

**Escolhida pelo usuário: A, com a porta aberta para C.** Na prática, a camada de dados
fica isolada atrás de um repositório/serviço, e o formato de exportação é versionado e
completo (o mesmo arquivo pode, no futuro, ser enviado a um endpoint de backup).

## 7. Decisões do "como" já tomadas

- Angular PWA + service worker, instalável no iOS.
- Dados apenas no aparelho (IndexedDB).
- Deploy na Cloudflare Pages como site estático.
- Exportação para WhatsApp pela folha de compartilhamento do sistema (Web Share API),
  com fallback para copiar o texto.
- Backup = arquivo JSON exportado/importado pelo usuário.

## 8. Comportamento do produto

### 8.1 Conceitos

- **Lista**: nome, tipo, ocasião/data opcional, estado (ativa, concluída), itens.
- **Tipo de lista**: define ícone, cor e as seções sugeridas. Tipos iniciais: Mercado,
  Farmácia, Feira/Hortifrúti, Casa/Utilidades, Outro. *(Chamada minha.)*
- **Item da lista**: nome, quantidade opcional (texto livre: "2", "1 kg"), observação
  opcional, seção, marcado/não marcado.
- **Catálogo pessoal**: todo nome de item já usado é lembrado com a seção, o tipo de lista
  preferido, as **contagens de compra por tipo de lista** e a última data. Alimenta o
  autocompletar, o roteamento da adição rápida e as sugestões. As contagens ficam no próprio
  catálogo (não recalculadas do histórico), então apagar o histórico não zera o que o app
  aprendeu. *(Chamada minha.)*
- **Seções**: hortifrúti, padaria, açougue/peixaria, frios e laticínios, mercearia,
  bebidas, congelados, limpeza, higiene, pet, outros. *(Chamada minha.)* A seção de um
  item novo é inferida por um dicionário embutido de itens comuns, senão vai para
  "outros". O usuário pode trocar, e o catálogo lembra a escolha.
- **Dicionário embutido**: cada entrada tem nome, seção, **tipo de lista padrão**
  (ex.: dipirona → Farmácia; sabonete → Mercado) e uma marca de **básico** (itens que
  quase toda casa precisa). *(Chamada minha.)*
- **Modelo**: uma lista-modelo reutilizável, com um tipo de lista. Criar uma lista a partir de um modelo copia
  os itens.

### 8.2 Telas

```
Minhas listas
─────────────────────────────
🛒 Mercado
   Compra da semana      3/12
   Churrasco · sáb 12/12 0/9
💊 Farmácia
   Reposição             0/3
─────────────────────────────
📋 Modelos   🕘 Histórico
[ + Lembrei de algo...  → Semana ]
```

1. **Início (Minhas listas)**: listas ativas agrupadas por tipo, com progresso.
   Acesso a Modelos, Histórico e Configurações/Backup. Barra de **adição rápida**.
2. **Lista**: itens agrupados por seção; marcados descem para uma área "no carrinho"
   (ou ficam riscados). Barra de adicionar com autocompletar. Ações: compartilhar no
   WhatsApp, concluir compra, salvar como modelo, renomear, apagar.
3. **Nova lista**: nome, tipo, ocasião/data opcional; "começar vazia" ou "a partir de um
   modelo/lista anterior".
4. **Modelos**: lista de modelos, editáveis. Vêm de fábrica: "Primeira compra da casa"
   (despensa básica, limpeza, banheiro, utensílios) e "Reposição da semana".
5. **Histórico**: listas concluídas; ação "repetir" cria uma nova lista com os mesmos
   itens desmarcados.
6. **Configurações/Backup**: exportar backup, importar backup, data do último backup,
   gerenciar catálogo (renomear/apagar itens e mudar a seção).

### 8.3 Adição rápida (prioridade máxima)

- Na tela inicial, um campo sempre visível: "Lembrei de algo…".
- O destino padrão é **a lista ativa mais recente do tipo que combina com o item**
  (ex.: "dipirona" → Farmácia, se existir uma lista ativa desse tipo), senão a lista
  ativa mais recentemente usada. O tipo do item vem, nesta ordem: do tipo de lista onde o
  usuário colocou esse item da última vez (catálogo), depois do tipo padrão do dicionário,
  e por fim de nenhum (vai para a lista mais recente). Se o usuário troca o destino, o
  catálogo aprende. *(Chamada minha.)* O destino aparece ao lado ("→ Semana") e é trocável com
  um toque.
- Se não houver nenhuma lista ativa, cria "Compras" (tipo Mercado) automaticamente.
- Digitar → sugestões do catálogo → toque ou Enter adiciona. O campo continua focado
  para adicionar vários itens seguidos.
- Adicionar um item que já está na lista não duplica: o app destaca o item existente.

### 8.4 Anti-esquecimento

- Ao tocar em "Concluir compra" (e também num botão "O que estou esquecendo?" dentro da
  lista), o app mostra os itens do catálogo frequentes para aquele tipo de lista que não
  estão nela, e cada um pode ser adicionado com um toque.
- Heurística inicial *(chamada minha)*: itens comprados em ≥ 2 listas concluídas do
  mesmo tipo, ordenados por frequência e por tempo desde a última compra; no máximo ~10.
- **Começo sem histórico** *(chamada minha)*: como o usuário está montando a primeira
  casa, enquanto houver menos de ~3 listas concluídas daquele tipo, as sugestões são
  completadas com os itens marcados como **básico** no dicionário para aquele tipo e que
  ainda não estão na lista. Um item descartado nas sugestões ("não preciso") deixa de ser
  sugerido.

### 8.5 Concluir compra

- Itens não marcados: perguntar "mover para uma nova lista / manter nesta lista /
  descartar". *(Chamada minha.)*
- A lista vai para o Histórico, e o catálogo é atualizado (contagem e última data dos
  itens marcados).

### 8.6 Exportação para WhatsApp

Texto simples, agrupado por seção, com os itens pendentes primeiro:

```
🛒 Compra da semana
🥬 Hortifrúti
☐ Tomate (4)
☐ Cebola
🧴 Limpeza
☐ Detergente
```

Usa `navigator.share({ text })`; se não estiver disponível, copia para a área de
transferência e mostra um aviso. Opção de incluir ou não os itens já marcados.

### 8.7 Backup e restauração

- **Exportar**: gera `lista-mercado-backup-AAAA-MM-DD.json` com
  `{ formatVersion, exportedAt, lists, templates, catalog, settings }` e entrega pela
  folha de compartilhamento (arquivo), para salvar em Arquivos/iCloud ou mandar no
  WhatsApp; fallback: download.
- **Importar**: escolher o arquivo, validar o formato/versão, mostrar um resumo
  ("5 listas, 2 modelos, 84 itens no catálogo"), confirmar e **substituir tudo**.
  *(Chamada minha: substituir, não mesclar, na v1, por simplicidade e previsibilidade.)*
- **Lembrete**: se o último backup tiver mais de 14 dias *(chamada minha)*, um aviso
  discreto aparece na tela inicial.
- Pedir armazenamento persistente (`navigator.storage.persist()`) quando disponível.

### 8.8 PWA / offline / atualização

- Funciona 100% offline após a primeira visita.
- Manifest com nome, ícones e `display: standalone`; meta tags da Apple para a tela de
  início.
- Quando houver uma versão nova, o app avisa "Nova versão disponível — atualizar" em vez
  de recarregar no meio de uma compra.
- Na primeira abertura pelo Safari (fora do modo instalado), mostrar uma dica de como
  "Adicionar à Tela de Início".

## 9. Deploy

- **Cloudflare Pages**, ligado ao repositório GitHub, com build automático a cada push no
  branch principal e previews por branch.
- Fallback de rotas para `index.html` (SPA) via `_redirects` ou rotas do Angular
  configuradas para isso.
- Cabeçalhos via arquivo `_headers`: sem cache longo para `index.html`, `ngsw.json`,
  `ngsw-worker.js` e `manifest.webmanifest`; cache longo e imutável para os assets com hash.
- Se no futuro vier o backup em nuvem (C), o backend fica à parte (ex.: Railway ou
  Cloudflare Workers), sem mudar a hospedagem do app.

## 10. Porta aberta para C (não construir agora)

- Toda a persistência passa por uma camada de repositório única.
- O formato de backup é versionado e contém tudo, então já serve como payload de backup
  em nuvem.
- IDs gerados no cliente (UUID) e `updatedAt` em cada entidade, para facilitar uma
  futura mesclagem.

## 11. Deixado para o construtor

- Versão do Angular e bibliotecas (sugestão: Angular atual com standalone components e
  signals; Dexie para IndexedDB; Angular Material ou CSS próprio leve, com prioridade para
  interface limpa e alvos de toque grandes).
- Estrutura do projeto e estratégia de testes.
- Design visual (cores, tipografia, ícones), respeitando o espírito "simples e fluido",
  com tema claro e escuro seguindo o sistema.
- Conteúdo exato dos modelos de fábrica e do dicionário de seções.
- Gestos (ex.: deslizar para apagar) e animações.
