# Diário de Dormência

App web (PWA) para registrar episódios de dormência: toque no corpo 3D onde o membro adormeceu, o cronômetro liga na hora, e ao voltar ao normal toque em **Voltou ao normal**. Marque a posição em que estava, há quanto tempo, o que sentiu e exporte um resumo para a consulta.

## Instalar no celular
1. Abra o endereço da pasta `dormencia/` no navegador do celular (Safari no iPhone, Chrome no Android).
2. iPhone: **Compartilhar → Adicionar à Tela de Início**. Android: **menu ⋮ → Instalar app**.
3. Abra pelo ícone. Depois da primeira vez funciona sem internet.

Os dados ficam só no aparelho (localStorage). Use **Histórico → Salvar backup** de vez em quando.

## Desenvolvimento
```
npm install
npm run build   # gera app.js a partir de src/main.js (three.js embutido)
```
Mexeu no código? Rode o build e suba o `app.js` junto. Se mudar arquivos do app, aumente a versão em `CACHE` no `sw.js`.
