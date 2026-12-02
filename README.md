# Lista de Mercado

App pessoal de lista de compras (mercado, farmácia, feira, casa e outros), feito como PWA: funciona offline depois da primeira visita, sem login e sem servidor. Os dados ficam no próprio aparelho (IndexedDB). Interface em pt-BR.

Stack: Angular 22 (componentes standalone, signals, zoneless), Dexie, Service Worker do Angular.

## Desenvolvimento

```bash
npm install
npm start          # servidor de desenvolvimento em http://localhost:4200
npm test           # testes unitários (Vitest via ng test)
npm run build      # build de produção em dist/lista-mercado/browser
npm run e2e        # teste de fumaça offline com Playwright (requer npm run build antes)
```

O teste e2e serve o build com `npx serve` na porta 4300, adiciona itens, fica offline e confirma que o app continua funcionando. Se o Chromium do Playwright não estiver instalado, use `npx playwright install chromium` uma vez (ou aponte `PW_CHROMIUM_PATH` para um Chromium existente).

## Deploy no Cloudflare Pages

1. Conecte o repositório do GitHub em Workers & Pages > Create > Pages > Connect to Git.
2. Framework preset: **None**.
3. Build command: `npm run build`
4. Build output directory: `dist/lista-mercado/browser`
5. Variável de ambiente: `NODE_VERSION=22`

Não há `_redirects`: sem `404.html` no build, o Cloudflare Pages já trata o site como SPA e serve `index.html` para rotas desconhecidas (a regra `/* /index.html 200` seria sinalizada como loop). `public/_headers` mantém `ngsw.json`, `ngsw-worker.js` e `manifest.webmanifest` sem cache, para que atualizações cheguem; JS e CSS têm hash e cache longo.

Verificar após o deploy:

- `curl -I https://<seu-site>/ngsw-worker.js` deve mostrar `Cache-Control: no-cache`.
- Abrir um link direto como `https://<seu-site>/historico` (aba nova, sem passar pela home) deve carregar o app, não um 404.

## Instalar no iPhone

1. Abra o endereço do app no **Safari**.
2. Toque em **Compartilhar** (quadrado com seta para cima).
3. Toque em **Adicionar à Tela de Início** e confirme.
4. Abra pelo ícone na Tela de Início; a partir daí ele funciona offline.

Quando houver uma nova versão, o app mostra "Nova versão disponível — atualizar". Ele nunca recarrega sozinho.

## Backup

Os dados existem apenas neste aparelho. O iOS pode apagar dados de sites que ficam muito tempo sem uso, e desinstalar o app ou limpar os dados do Safari remove tudo. Faça backup com frequência: no app, use a tela de backup para exportar o arquivo `lista-mercado-backup-AAAA-MM-DD.json` e guarde-o no iCloud Drive, e-mail ou outro lugar seguro. O app lembra de fazer backup a cada 14 dias. Para restaurar, importe esse arquivo na mesma tela.
