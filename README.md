# Agropecuária Mundo Pet

Aplicativo web/PWA para gestão de **produtos, estoque, vendas (PDV), clientes, controle de fiado e análise mensal** da Agropecuária Mundo Pet.

Funciona **100% offline no navegador** usando **IndexedDB**, com exportação/importação de backup em **JSON** e planilhas **CSV** (compatíveis com Excel), além de base pronta para sincronização opcional com **Supabase**.

## Funcionalidades

- **Painel inicial (`Dashboard`)**
  - Faturamento e lucro estimado do mês, ticket médio, estoque baixo, capital em estoque e recebimentos pendentes (fiado).
  - Gráfico de faturamento × lucro dos últimos 6 meses.
  - Alertas de reposição, produtos vencendo em até 30 dias, lembrete semanal de backup JSON, vendas recentes e atalhos rápidos.
- **Vendas e PDV**
  - Seleção rápida de produtos com busca/categoria, controle de quantidade limitado ao estoque, edição de preço unitário e desconto em R$.
  - Formas de pagamento: Pix, Dinheiro (com **cálculo de troco**), Débito, Crédito e Fiado (com marcação automática de pendente).
  - Baixa automática no estoque ao finalizar e estorno automático ao cancelar.
  - Histórico com filtros, detalhes da venda, **comprovante não fiscal imprimível**, **envio rápido pelo WhatsApp** e exportação CSV.
- **Produtos e Estoque**
  - Catálogo com busca sem acento, filtro por categoria, estoque baixo e produtos vencendo/vencidos (≤ 30 dias).
  - Cálculo de margem, alerta de validade próxima (≤ 30 dias) e status ativo/inativo.
  - Movimentações manuais (`entrada`, `saida`, `ajuste`) com prévia do saldo resultante e histórico completo.
  - **Lista de compras (reposição)** agrupada por fornecedor, com quantidade editável, custo estimado, cópia em texto, WhatsApp e exportação CSV.
- **Clientes**
  - Cadastro completo com telefone/WhatsApp, endereço/propriedade, informações dos pets ou criação e observações.
  - Resumo automático por cliente (compras, total gasto, última compra e fiado em aberto).
  - Modal de histórico de compras com baixa rápida de vendas pendentes e **lembrete de fiado no WhatsApp**.
  - Exportação CSV.
- **Análise Mensal**
  - Período selecionável: 3, 6 ou 12 meses.
  - Gráficos de faturamento × lucro mensal, formas de pagamento (rosca) e receita por categoria.
  - Ranking de produtos mais vendidos e principais clientes.
  - Exportação do resumo mensal em CSV.
- **Configurações e Backup**
  - Dados exibidos da loja e preferência de alerta de estoque baixo.
  - Exportação e restauração de backup completo em JSON.
  - Exportações CSV (Produtos, Clientes e Vendas).
  - Botões manuais de **envio e download (push/pull)** para o Supabase quando `.env` estiver configurado.
  - Carregamento de dados de exemplo e limpeza dos dados locais.
- **Acabamento e resiliência (PWA)**
  - Botão de **instalação do aplicativo** (quando disponível pelo navegador) e aviso de **modo offline**.
  - Proteção global contra erros de interface (`ErrorBoundary`) preservando os dados locais.

## Stack

- React 19 + TypeScript 5
- Vite 6
- Tailwind CSS v4
- Recharts (gráficos)
- Lucide React (ícones)
- IndexedDB (persistência local offline-first)
- Supabase JS (opcional, pronto para nuvem)
- PWA (`manifest.json` + service worker `public/sw.js`)

## Como executar localmente

```powershell
npm install
npm run dev
```

## Build de produção

```powershell
npm run build
npm run preview
```

## Banco na nuvem opcional (Supabase)

Enquanto o arquivo `.env` estiver vazio, o app funciona localmente no navegador (IndexedDB). Quando quiser preparar o banco no Supabase:

1. Crie um projeto gratuito no Supabase.
2. Copie `.env.example` para `.env` e preencha:
   ```env
   VITE_SUPABASE_URL=sua_url
   VITE_SUPABASE_ANON_KEY=sua_chave_anon
   ```
3. Execute o script [`supabase/schema.sql`](supabase/schema.sql) no SQL Editor do Supabase e configure as políticas RLS conforme o modelo de autenticação desejado.

## Estrutura do projeto

```text
src/
  components/
    layout/AppShell.tsx
    products/RestockModal.tsx
    ui/{EmptyState,ErrorBoundary,FeedbackToast,Modal}.tsx
  context/StoreContext.tsx
  hooks/useNetworkStatus.ts
  lib/{db,format,receipt,seedData,supabase,sync}.ts
  pages/{Analytics,Customers,Dashboard,Products,Sales,Settings}Page.tsx
  types/domain.ts
  App.tsx
  index.css
  main.tsx
public/
  icon.svg
  manifest.json
  sw.js
supabase/
  schema.sql
```
