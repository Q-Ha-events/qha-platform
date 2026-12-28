# Importação do No Cartaz (packages/ingest)

Importa uma vez por dia os eventos do No Cartaz para o Supabase. O esquema está em `supabase/`, na raiz deste repositório.

## Correr no computador (Node 22.9 ou superior, dentro de packages/ingest)

    npm install
    cp .env.example .env    # preencher; o .env nunca vai para o Git
    npm test
    npm run dry-run         # descarrega e valida, sem gravar (só precisa de NOCARTAZ_URL)
    npm start               # grava

## Agendamento

Em Settings > Secrets and variables > Actions, criar `NOCARTAZ_URL`, `SUPABASE_URL` e
`SUPABASE_SECRET_KEY`. Testar em Actions > Importar No Cartaz > Run workflow.
O GitHub desativa agendamentos em repositórios públicos após 60 dias sem atividade.

## O que faz

- Interrompe se não houver eventos válidos ou se menos de 90% passarem.
- Grava em lotes de 500, sem duplicar (`source`, `external_id`).
- Publica os eventos novos. Para retirar um, pôr `status = 'rejected'`.
- Esconde (`hidden_at`) os que deixam de vir, sem os apagar.
- Não toca nos eventos dos organizadores.
